import {
  addResult,
  beatsOnCountback,
  hasClinched,
  type Championship,
  type Standing,
  type Upcoming,
} from "../../shared/clinch.ts";
import type {
  Classified,
  DriverInfo,
  QualiResult,
  RaceArchive,
  Season,
  SeasonStandings,
} from "../../shared/season.ts";
import { lapSeconds } from "../../shared/timing.ts";
import { teamColor } from "../../shared/teams.ts";

export type Who = {
  id: string;
  code: string;
  name: string;
  team: string;
  color: string;
};

export const drivers = (s: Season): Map<string, Who> =>
  new Map(
    s.drivers.map((d) => [
      d.id,
      {
        id: d.id,
        code: d.code,
        name: d.name,
        team: d.team,
        color: teamColor(d.team),
      },
    ]),
  );

export const teams = (s: Season): Map<string, Who> =>
  new Map(
    s.teams.map((t) => [
      t.id,
      {
        id: t.id,
        code: t.name,
        name: t.name,
        team: t.id,
        color: teamColor(t.id),
      },
    ]),
  );

type Key = (r: Classified) => string;
const byDriver: Key = (r) => r.driver;
const byTeam: Key = (r) => r.team;

const rank = (a: Standing, b: Standing) =>
  b.points - a.points ||
  (beatsOnCountback(a.countback, b.countback)
    ? -1
    : beatsOnCountback(b.countback, a.countback)
      ? 1
      : 0);

function tables(s: Season, key: Key, ids: string[]): Map<number, Standing[]> {
  let table = new Map(
    ids.map((id) => [id, { id, points: 0, countback: [] } as Standing]),
  );
  const out = new Map<number, Standing[]>();
  const rounds = [
    ...new Set([...s.races, ...s.sprints].map((r) => r.round)),
  ].sort((a, b) => a - b);
  for (const round of rounds) {
    const apply = (kind: "race" | "sprint", rows: Classified[] = []) => {
      for (const r of rows) {
        const id = key(r);
        const cur = table.get(id) ?? { id, points: 0, countback: [] };
        const next = addResult(cur, kind, r.position ? [r.position] : []);
        table.set(id, { ...next, points: cur.points + r.points });
      }
    };
    table = new Map(table);
    apply("sprint", s.sprints.find((x) => x.round === round)?.results);
    apply("race", s.races.find((x) => x.round === round)?.results);
    out.set(round, [...table.values()].sort(rank));
  }
  return out;
}

export const driverTables = (s: Season) =>
  tables(
    s,
    byDriver,
    s.drivers.map((d) => d.id),
  );
export const teamTables = (s: Season) =>
  tables(
    s,
    byTeam,
    s.teams.map((t) => t.id),
  );

export const latest = (t: Map<number, Standing[]>): Standing[] =>
  [...t.values()].at(-1) ?? [];

export const official = (
  table: Standing[],
  rows: { id: string; points: number }[],
): Standing[] =>
  rows.map(({ id, points }) => ({
    countback: [],
    ...table.find((s) => s.id === id),
    id,
    points,
  }));

type Archived = RaceArchive["races"][number]["results"][number];

const classify = (r: Archived): Classified => ({
  driver: r.driver,
  team: r.team,
  grid: r.grid,
  position: /^\d+$/.test(r.positionText) ? r.position : null,
  order: r.position,
  points: r.points,
  status: r.status,
});

export const archiveSeason = (
  archive: RaceArchive,
  standings: SeasonStandings | null,
  faces: Map<string, DriverInfo>,
): Season => {
  const races = archive.races.toReversed();
  const rows = races.flatMap((r) => [...r.sprint, ...r.results]);
  const last = new Map(rows.map((r) => [r.driver, r]));
  const points = (table: SeasonStandings["drivers"] = []) =>
    table.map(({ id, points }) => ({ id, points }));
  return {
    year: archive.year,
    rounds: [],
    drivers: [...last.values()].map((r) => ({
      headshot: null,
      art: null,
      ...faces.get(r.driver),
      id: r.driver,
      code: r.code,
      name: r.name,
      number: r.number,
      team: r.team,
      reserve: false,
    })),
    teams: [...new Map(rows.map((r) => [r.team, r.teamName]))].map(
      ([id, name]) => ({ id, name }),
    ),
    races: races.map((r) => ({
      round: r.round,
      results: r.results.map(classify),
    })),
    sprints: races
      .filter((r) => r.sprint.length)
      .map((r) => ({ round: r.round, results: r.sprint.map(classify) })),
    qualifying: races.map((r) => ({
      round: r.round,
      results: r.results
        .filter((x) => x.grid === 1)
        .map((x) => ({
          driver: x.driver,
          team: x.team,
          position: 1,
          q1: null,
          q2: null,
          q3: null,
        })),
    })),
    sprintQualifying: [],
    driverStandings: points(standings?.drivers),
    constructorStandings: points(standings?.constructors),
  };
};

export function remaining(s: Season, after = Infinity): Upcoming[] {
  const done = (rows: { round: number }[]) =>
    new Set(rows.map((r) => r.round).filter((n) => n <= after));
  const raced = done(s.races);
  const sprinted = done(s.sprints);
  return s.rounds
    .filter((r) => !raced.has(r.round))
    .flatMap((r) => [
      ...(r.sessions.sprint && !sprinted.has(r.round)
        ? [
            {
              round: r.round,
              name: `${r.name} Sprint`,
              kind: "sprint" as const,
              country: r.country,
            },
          ]
        : []),
      {
        round: r.round,
        name: r.name,
        kind: "race" as const,
        country: r.country,
      },
    ]);
}

export const clinched = (s: Season, champ: Championship): boolean => {
  const table = latest(champ === "drivers" ? driverTables(s) : teamTables(s));
  return (
    table.length > 0 && hasClinched(table, remaining(s), table[0]!.id, champ)
  );
};

export function honours(s: Season, champ: Championship, id: string) {
  const mine = (r: { driver: string; team: string }) =>
    (champ === "drivers" ? r.driver : r.team) === id;
  const best = s.races.map((r) => {
    const rows = r.results.filter(mine);
    return {
      round: r.round,
      position: Math.min(...rows.map((x) => x.position ?? Infinity)),
      dsq: rows.length > 0 && rows.every((x) => x.status === "Disqualified"),
    };
  });
  const decider = [
    ...(champ === "drivers" ? driverTables(s) : teamTables(s)),
  ].find(([round, t]) => hasClinched(t, remaining(s, round), id, champ))?.[0];
  return {
    best,
    wins: best.filter((b) => b.position === 1).length,
    podiums: s.races
      .flatMap((r) => r.results)
      .filter((r) => mine(r) && r.position !== null && r.position <= 3).length,
    decider,
    left:
      decider === undefined
        ? 0
        : remaining(s, decider).filter((e) => e.kind === "race").length,
  };
}

export function gains(
  s: Season,
): { id: string; total: number; races: number }[] {
  const out = new Map<string, { id: string; total: number; races: number }>();
  for (const r of s.races.flatMap((x) => x.results)) {
    if (!r.position || !r.grid) continue;
    const g = out.get(r.driver) ?? { id: r.driver, total: 0, races: 0 };
    out.set(r.driver, {
      id: r.driver,
      total: g.total + r.grid - r.position,
      races: g.races + 1,
    });
  }
  return [...out.values()].sort((a, b) => b.total - a.total);
}

const best = (q: QualiResult, depth: "q3" | "q2" | "q1") =>
  lapSeconds(q[depth] ?? "");

function qualiGap(a: QualiResult, b: QualiResult): number | null {
  for (const depth of ["q3", "q2", "q1"] as const) {
    const [x, y] = [best(a, depth), best(b, depth)];
    if (x !== null && y !== null) return x - y;
  }
  return null;
}

export type Duel = {
  team: string;
  a: string;
  b: string;
  quali: [number, number];
  sprintQuali: [number, number];
  race: [number, number];
  sprint: [number, number];
  racePoints: [number, number];
  sprintPoints: [number, number];
  gap: number | null;
};

const median = (v: number[]) => {
  const s = [...v].sort((x, y) => x - y);
  return s.length
    ? (s[Math.floor((s.length - 1) / 2)]! + s[Math.ceil((s.length - 1) / 2)]!) /
        2
    : null;
};

export function qualifyingHeadToHead(
  events: { results: QualiResult[] }[],
  a: string,
  b: string,
): [number, number] {
  const wins: [number, number] = [0, 0];
  for (const q of events) {
    const [x, y] = [
      q.results.find((r) => r.driver === a),
      q.results.find((r) => r.driver === b),
    ];
    if (x && y) wins[x.position < y.position ? 0 : 1]++;
  }
  return wins;
}

const pairOf = (s: Season, team: string): [string, string] | null => {
  const count = new Map<string, number>();
  for (const r of [...s.races, ...s.sprints]
    .flatMap((x) => x.results)
    .filter((r) => r.team === team))
    count.set(r.driver, (count.get(r.driver) ?? 0) + 1);
  const top = [...count].sort((x, y) => y[1] - x[1]).map((x) => x[0]);
  return top.length >= 2 ? [top[0]!, top[1]!] : null;
};

function duel(s: Season, team: string, a: string, b: string): Duel {
  const d: Duel = {
    team,
    a,
    b,
    quali: [0, 0],
    sprintQuali: [0, 0],
    race: [0, 0],
    sprint: [0, 0],
    racePoints: [0, 0],
    sprintPoints: [0, 0],
    gap: null,
  };
  const gaps: number[] = [];
  for (const q of s.qualifying) {
    const [x, y] = [
      q.results.find((r) => r.driver === a),
      q.results.find((r) => r.driver === b),
    ];
    if (!x || !y) continue;
    d.quali[x.position < y.position ? 0 : 1]++;
    const g = qualiGap(x, y);
    if (g !== null && Math.abs(g) < 3) gaps.push(g);
  }
  d.sprintQuali = qualifyingHeadToHead(s.sprintQualifying, a, b);
  for (const [events, results, points] of [
    [s.races, d.race, d.racePoints],
    [s.sprints, d.sprint, d.sprintPoints],
  ] as const) {
    for (const r of events) {
      const [x, y] = [
        r.results.find((e) => e.driver === a),
        r.results.find((e) => e.driver === b),
      ];
      points[0] += x?.team === team ? x.points : 0;
      points[1] += y?.team === team ? y.points : 0;
      if (x?.position && y?.position)
        results[x.position < y.position ? 0 : 1]++;
    }
  }
  d.gap = median(gaps);
  return d;
}

export const duels = (s: Season): Duel[] =>
  s.teams.flatMap((t) => {
    const p = pairOf(s, t.id);
    return p ? [duel(s, t.id, ...p)] : [];
  });
