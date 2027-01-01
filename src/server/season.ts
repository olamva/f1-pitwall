import { all, get, json } from "./jolpica.ts";
import { calendar as openCalendar, pendingRace, portraits } from "./openf1.ts";
import type {
  Calendar,
  Classified,
  DriverInfo,
  Pace,
  QualiResult,
  Round,
  Season,
} from "../shared/season.ts";

const races = (d: any): any[] => d.RaceTable.Races;

function byRound(rows: any[], key: string): Map<number, any[]> {
  const out = new Map<number, any[]>();
  for (const r of rows) {
    const round = Number(r.round);
    out.set(round, [...(out.get(round) ?? []), ...r[key]]);
  }
  return out;
}

export const seats = (rows: any[] = []) =>
  new Map<string, string>(
    rows.map((r) => [r.Driver.driverId, r.Constructor.constructorId]),
  );

const position = (text: string): number | null =>
  /^\d+$/.test(text) ? Number(text) : null;

const classified = (r: any): Classified => ({
  driver: r.Driver.driverId,
  team: r.Constructor.constructorId,
  grid: Number(r.grid),
  position: position(r.positionText),
  order: Number(r.position),
  points: Number(r.points),
  status: r.status,
});

const quali = (r: any): QualiResult => ({
  driver: r.Driver.driverId,
  team: r.Constructor.constructorId,
  position: Number(r.position),
  q1: r.Q1 ?? null,
  q2: r.Q2 ?? null,
  q3: r.Q3 ?? null,
});

export const when = (s: any): string | null =>
  s ? `${s.date}T${s.time ?? "00:00:00Z"}` : null;

const alpha = "https://api.jolpi.ca/f1/alpha";
const alphaGet = (path: string): Promise<any> => json(`${alpha}/${path}`);

const alphaDriverName = (r: any): string =>
  `${r.driver.given_name} ${r.driver.family_name}`.toLocaleLowerCase();

export async function sprintQualifying(
  year: number,
  rounds: Round[],
  drivers: DriverInfo[],
) {
  const events: any[] = (await alphaGet(`schedules/${year}/`)).data.events;
  const byName = new Map(
    drivers.map((d) => [d.name.toLocaleLowerCase(), d.id]),
  );
  const sprints = rounds
    .filter((r) => r.sessions.sprintQualifying)
    .map((round) => {
      const event = events.find((e) => e.round.number === round.round);
      return { round, id: event?.round.id };
    })
    .filter((x) => x.id);
  const results = await Promise.all(
    sprints.map(async ({ round, id }) => {
      const entries: any[] = (await alphaGet(`results/${id}/SQ/`)).data.results;
      return {
        round: round.round,
        results: entries.flatMap((r) => {
          const driver = byName.get(alphaDriverName(r));
          const position = Number(r.position);
          return driver && Number.isFinite(position)
            ? [
                {
                  driver,
                  team: drivers.find((d) => d.id === driver)?.team ?? "",
                  position,
                  q1: null,
                  q2: null,
                  q3: null,
                },
              ]
            : [];
        }),
      };
    }),
  );
  return results.filter((r) => r.results.length);
}

const schedule = (r: any): Round => ({
  round: Number(r.round),
  name: r.raceName,
  circuit: r.Circuit.circuitName,
  circuitId: r.Circuit.circuitId,
  country: r.Circuit.Location.country,
  lat: Number(r.Circuit.Location.lat),
  long: Number(r.Circuit.Location.long),
  sessions: {
    fp1: when(r.FirstPractice),
    fp2: when(r.SecondPractice),
    fp3: when(r.ThirdPractice),
    sprintQualifying: when(r.SprintQualifying ?? r.SprintShootout),
    sprint: when(r.Sprint),
    qualifying: when(r.Qualifying),
    race: when(r),
  },
});

export async function calendar(year: number): Promise<Calendar> {
  const [jolpica, open] = await Promise.all([
    get(`${year}.json?limit=100`).then(
      (d) => races(d).map(schedule),
      () => [],
    ),
    openCalendar(year).catch(() => ({ rounds: [], testing: null })),
  ]);
  return { ...open, rounds: jolpica.length ? jolpica : open.rounds };
}

export const seasonYear = async (): Promise<number> => {
  const { season, Races } = (await get("current.json?limit=100")).RaceTable;
  return Number(season) - Number(!Races.length);
};

export async function season(year?: number): Promise<Season> {
  year ??= await seasonYear();
  const [calendar, results, sprints, qualifying, ds, cs] = await Promise.all([
    get(`${year}.json?limit=100`),
    all(`${year}/results.json`, races),
    all(`${year}/sprint.json`, races),
    all(`${year}/qualifying.json`, races),
    get(`${year}/driverstandings.json?limit=100`),
    get(`${year}/constructorstandings.json`),
  ]);
  const driverRows = ds.StandingsTable.StandingsLists[0]?.DriverStandings ?? [];
  const teamRows =
    cs.StandingsTable.StandingsLists[0]?.ConstructorStandings ?? [];
  const faces = await portraits(Number(calendar.RaceTable.season));
  const seat = seats(
    byRound(results, "Results").get(Number(results.at(-1)?.round)),
  );
  const drivers: DriverInfo[] = driverRows.map((d: any) => ({
    id: d.Driver.driverId,
    code: d.Driver.code,
    name: `${d.Driver.givenName} ${d.Driver.familyName}`,
    number: d.Driver.permanentNumber,
    team:
      seat.get(d.Driver.driverId) ?? d.Constructors.at(-1)?.constructorId ?? "",
    reserve: !seat.has(d.Driver.driverId),
    headshot: faces.get(d.Driver.code)?.headshot ?? null,
    art: faces.get(d.Driver.code)?.art ?? null,
  }));
  results.push(
    ...(await pendingRace(
      Number(calendar.RaceTable.season),
      races(calendar),
      results,
    ).catch(() => [])),
  );
  const rounds = races(calendar).map(schedule);
  const sprintQualifyingResults = await sprintQualifying(
    Number(calendar.RaceTable.season),
    rounds,
    drivers,
  ).catch(() => []);
  return {
    year: Number(calendar.RaceTable.season),
    rounds,
    drivers,
    teams: teamRows.map((t: any) => ({
      id: t.Constructor.constructorId,
      name: t.Constructor.name,
    })),
    races: [...byRound(results, "Results")].map(([round, rows]) => ({
      round,
      results: rows.map(classified),
    })),
    sprints: [...byRound(sprints, "SprintResults")].map(([round, rows]) => ({
      round,
      results: rows.map(classified),
    })),
    qualifying: [...byRound(qualifying, "QualifyingResults")].map(
      ([round, rows]) => ({ round, results: rows.map(quali) }),
    ),
    sprintQualifying: sprintQualifyingResults,
    driverStandings: driverRows.map((d: any) => ({
      id: d.Driver.driverId,
      points: Number(d.points),
    })),
    constructorStandings: teamRows.map((t: any) => ({
      id: t.Constructor.constructorId,
      points: Number(t.points),
    })),
  };
}

export const seconds = (t: string): number => {
  const [m, s] = t.includes(":") ? t.split(":") : ["0", t];
  return Number(m) * 60 + Number(s);
};

export async function racePace(year: number, round: number): Promise<Pace> {
  const day = 24 * 60 * 60_000;
  const [laps, stops] = await Promise.all([
    all(
      `${year}/${round}/laps.json`,
      (d) => races(d).flatMap((r) => r.Laps),
      day,
    ),
    all(
      `${year}/${round}/pitstops.json`,
      (d) => races(d).flatMap((r) => r.PitStops),
      day,
    ),
  ]);
  const pit = new Set(
    stops.flatMap((p: any) => [
      `${p.driverId}:${p.lap}`,
      `${p.driverId}:${Number(p.lap) + 1}`,
    ]),
  );
  const out: Pace = {};
  for (const lap of laps) {
    if (lap.number === "1") continue;
    for (const t of lap.Timings) {
      if (pit.has(`${t.driverId}:${lap.number}`)) continue;
      (out[t.driverId] ??= []).push(seconds(t.time));
    }
  }
  return out;
}
