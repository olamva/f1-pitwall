import {
  SESSION_MS,
  type Calendar,
  type Round,
  type SeasonStandings,
  type StandingRow,
} from "../shared/season.ts";
import { startingGrid } from "./archive.ts";
import { when } from "./season.ts";

const BASE = "https://api.openf1.org/v1/";
const ART = "https://media.formula1.com/image/upload";
const FRESH_MS = 10 * 60_000;
const SPACING_MS = 400;

const cache = new Map<string, { at: number; body: Promise<any> }>();
let queue: Promise<unknown> = Promise.resolve();

function get(path: string): Promise<any> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.body;
  const body = queue
    .then(() =>
      fetch(BASE + path, {
        headers: { "User-Agent": "f1.ola-vassbotn.no" },
        signal: AbortSignal.timeout(10_000),
      }),
    )
    .then((res) => {
      if (!res.ok) throw new Error(`openf1 ${res.status} ${path}`);
      return res.json();
    });
  queue = body
    .catch(() => cache.delete(path))
    .then(() => new Promise((r) => setTimeout(r, SPACING_MS)));
  cache.set(path, { at: Date.now(), body });
  return body;
}

const update = (
  rows: StandingRow[],
  next: Map<unknown, any>,
  winner: unknown,
) =>
  rows
    .map((row) => {
      const total = next.get(row.id);
      return total
        ? {
            ...row,
            points: total.points_current,
            wins: row.wins + Number(row.id === winner),
          }
        : row;
    })
    .sort(
      (a, b) =>
        (next.get(a.id)?.position_current ?? Infinity) -
        (next.get(b.id)?.position_current ?? Infinity),
    );

export async function provisional(
  table: SeasonStandings,
  codes: Map<string, string>,
  after: number,
): Promise<SeasonStandings> {
  const sessions: any[] = await get(
    `sessions?year=${table.year}&session_type=Race`,
  );
  const session = sessions
    .filter((s) => !s.is_cancelled && Date.parse(s.date_end) < Date.now())
    .sort((a, b) => Date.parse(a.date_start) - Date.parse(b.date_start))
    .at(-1);
  if (!session || Date.parse(session.date_start) <= after) return table;
  const key = `session_key=${session.session_key}`;
  const entrants: any[] = await get(`drivers?${key}`);
  const drivers: any[] = await get(`championship_drivers?${key}`);
  const teams: any[] = await get(`championship_teams?${key}`);
  const [first] =
    session.session_name === "Race"
      ? await get(`session_result?${key}&position=1`)
      : [];
  const id = new Map(
    entrants.map((e) => [e.driver_number, codes.get(e.name_acronym)]),
  );
  const team = (driver: unknown) =>
    table.drivers.find((d) => d.id === driver)?.team;
  const teamId = new Map(
    entrants.map((e) => [e.team_name, team(id.get(e.driver_number))]),
  );
  const winner = id.get(first?.driver_number);
  return {
    ...table,
    drivers: update(
      table.drivers,
      new Map(drivers.map((d) => [id.get(d.driver_number), d])),
      winner,
    ),
    constructors: update(
      table.constructors,
      new Map(teams.map((t) => [teamId.get(t.team_name), t])),
      winner && team(winner),
    ),
  };
}

type Face = { portrait: string; headshot: string; art: string | null };

const faces = new Map<number, Map<string, Face>>();

const face = (year: number, e: any): Face => {
  const ref = e.headshot_url.match(/\/([a-z]+\d+)\.png/)?.[1];
  const team = e.team_name?.toLowerCase().replace(/[^a-z0-9]/g, "");
  const art =
    year >= 2024 && ref && team
      ? `common/f1/${year}/${team}/${ref}/${year}${team}${ref}`
      : null;
  const headshot = e.headshot_url.replace("/1col/", "/4col/");
  return {
    portrait: art
      ? `${ART}/c_thumb,g_face,w_432,h_432,z_0.5/q_auto/${art}front.webp`
      : headshot,
    headshot: art
      ? `${ART}/c_crop,g_north,w_0.75,h_0.32/c_scale,h_432/q_auto/${art}right.webp`
      : headshot,
    art,
  };
};

async function headshots(year: number): Promise<Map<string, Face>> {
  const sessions: any[] = (await get(`sessions?year=${year}`)).filter(
    (s: any) => !s.is_cancelled && Date.parse(s.date_end) < Date.now(),
  );
  const entrants: any[][] = await Promise.all(
    [...new Set([sessions[0], sessions.at(-1)])]
      .filter(Boolean)
      .map((s) => get(`drivers?session_key=${s.session_key}`)),
  );
  return new Map(
    entrants
      .flat()
      .filter((e) => e.headshot_url)
      .map((e) => [e.name_acronym, face(year, e)]),
  );
}

const entrants = async (year: number) =>
  new Map(
    Object.values<any>(
      ((await import("./live.ts")).shared.session.state.DriverList ??
        {}) as object,
    )
      .filter((e) => e?.HeadshotUrl)
      .map((e) => [
        e.Tla,
        face(year, { headshot_url: e.HeadshotUrl, team_name: e.TeamName }),
      ]),
  );

export const portraits = (year: number): Promise<Map<string, Face>> => {
  const last = () => faces.get(year) ?? entrants(year);
  const fresh = headshots(year).then((found) => faces.set(year, found));
  const wait = new Promise((r) => setTimeout(r, faces.has(year) ? 0 : 2000));
  return Promise.race([fresh, wait]).then(last, last);
};

const KEYS: Record<string, keyof Round["sessions"]> = {
  "Practice 1": "fp1",
  "Practice 2": "fp2",
  "Practice 3": "fp3",
  "Sprint Qualifying": "sprintQualifying",
  Sprint: "sprint",
  Qualifying: "qualifying",
  Race: "race",
};

export const openCalendar = (meetings: any[], sessions: any[]): Calendar => {
  const live = sessions.filter((s) => !s.is_cancelled);
  const at = (s: any) => new Date(s.date_start).toISOString();
  const testing = meetings.filter((m) => /testing/i.test(m.meeting_name));
  const rounds = meetings
    .filter((m) => !m.is_cancelled && !testing.includes(m))
    .map((m, i): Round => {
      const own = live.filter((s) => s.meeting_key === m.meeting_key);
      const find = (key: string) =>
        own.find((s) => KEYS[s.session_name] === key);
      return {
        round: i + 1,
        name: m.meeting_name,
        circuit: m.circuit_short_name,
        circuitId: "",
        country: m.country_name,
        lat: 0,
        long: 0,
        sessions: Object.fromEntries(
          Object.values(KEYS).map((k) => [k, find(k) ? at(find(k)) : null]),
        ) as Round["sessions"],
      };
    });
  const first = live.find((s) =>
    testing.some((m) => m.meeting_key === s.meeting_key),
  );
  return { rounds, testing: first ? at(first) : null };
};

export const calendar = async (year: number) =>
  openCalendar(
    await get(`meetings?year=${year}`),
    await get(`sessions?year=${year}`),
  );

const outcome = (row: any, laps: number): [string, string] =>
  row.dsq
    ? ["D", "Disqualified"]
    : row.dns
      ? ["W", "Did not start"]
      : row.dnf
        ? ["R", "Retired"]
        : row.number_of_laps < laps
          ? ["R", "Lapped"]
          : ["R", "Finished"];

export async function pendingRace(
  year: number,
  calendar: any[],
  rows: any[],
): Promise<any[]> {
  const race = calendar.findLast(
    (r) => Date.parse(when(r)!) + SESSION_MS <= Date.now(),
  );
  if (!race || rows.some((r) => r.round === race.round)) return [];
  const sessions: any[] = await get(`sessions?year=${year}&session_type=Race`);
  const session = sessions.find(
    (s) =>
      s.session_name === "Race" &&
      Math.abs(Date.parse(s.date_start) - Date.parse(when(race)!)) <
        60 * 60_000,
  );
  if (!session) return [];
  const key = `session_key=${session.session_key}`;
  const entrants: any[] = await get(`drivers?${key}`);
  const results: any[] = await get(`session_result?${key}`);
  const grid = await startingGrid(year, Number(race.round)).catch(
    () => new Map<string, number>(),
  );
  const known = new Map(
    rows.flatMap((r) => r.Results).map((r: any) => [r.Driver.code, r]),
  );
  const entrant = new Map(entrants.map((e) => [e.driver_number, e]));
  return [
    {
      ...race,
      Results: results.map((row, i) => {
        const e = entrant.get(row.driver_number);
        const before = known.get(e?.name_acronym);
        return {
          Driver: before?.Driver ?? {
            driverId: e?.name_acronym?.toLowerCase() ?? "",
            code: e?.name_acronym ?? "",
            givenName: e?.first_name ?? "",
            familyName: e?.last_name ?? "",
          },
          Constructor: before?.Constructor ?? {
            constructorId: "",
            name: e?.team_name ?? "",
          },
          number: String(row.driver_number),
          grid: String(grid.get(String(row.driver_number)) ?? 0),
          position: String(row.position ?? i + 1),
          positionText: row.position
            ? String(row.position)
            : outcome(row, 0)[0],
          points: String(row.points),
          status: outcome(row, results[0].number_of_laps)[1],
        };
      }),
    },
  ];
}
