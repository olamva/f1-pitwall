import type { Round, Season } from "../../shared/season.ts";
import {
  driverTables,
  duels,
  gains,
  honours,
  latest,
  teamTables,
} from "../stats/derive.ts";

const AFTER = 150 * 60_000;

export const raceAt = (r?: Round) => Date.parse(r?.sessions.race ?? "");

export const startAt = (r: Round) =>
  Math.min(
    ...Object.values(r.sessions).flatMap((s) => (s ? [Date.parse(s)] : [])),
  );

export const offSeason = (s: Season, now: number) => {
  if (now > raceAt(s.rounds.at(-1)) + AFTER) return s.year;
  const first = s.rounds[0];
  if (!s.races.length && !(first && startAt(first) <= now)) return s.year - 1;
  return null;
};

const tally = (ids: string[]) =>
  [
    ...ids
      .reduce(
        (m, id) => m.set(id, (m.get(id) ?? 0) + 1),
        new Map<string, number>(),
      )
      .entries(),
  ]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count);

const drive = (d: { grid: number; position: number }) =>
  d.grid - d.position - 1.25 * d.position;

const drives = (s: Season) =>
  s.races
    .flatMap((r) =>
      r.results.flatMap((x) =>
        x.grid > 0 && x.position && x.grid > x.position
          ? [{ ...x, round: r.round, position: x.position }]
          : [],
      ),
    )
    .sort((a, b) => drive(b) - drive(a))
    .slice(0, 3);

const closest = (s: Season) =>
  duels(s)
    .filter((d) => d.quali[0] + d.quali[1] > 0)
    .sort(
      (a, b) =>
        Math.abs(a.quali[0] - a.quali[1]) - Math.abs(b.quali[0] - b.quali[1]) ||
        Math.abs(a.gap ?? 9) - Math.abs(b.gap ?? 9),
    )[0];

const bestOfRest = (s: Season) => {
  const big = new Set(
    latest(teamTables(s))
      .slice(0, 4)
      .map((t) => t.id),
  );
  const team = (id: string) => s.drivers.find((d) => d.id === id)?.team ?? "";
  const best = latest(driverTables(s)).find((t) => !big.has(team(t.id)));
  return best && { id: best.id, team: team(best.id) };
};

export const recap = (s: Season) => {
  const [first, second] = latest(driverTables(s));
  const [team] = latest(teamTables(s));
  const wins = s.races.flatMap((r) =>
    r.results.filter((x) => x.position === 1).map((x) => x.driver),
  );
  const poles = s.qualifying.flatMap((q) =>
    q.results.filter((x) => x.position === 1).map((x) => x.driver),
  );
  return {
    champion: first && {
      ...first,
      margin: first.points - (second?.points ?? 0),
      ...honours(s, "drivers", first.id),
    },
    team: team && { ...team, wins: honours(s, "constructors", team.id).wins },
    winners: tally(wins),
    drives: drives(s),
    mover: gains(s).find((g) => g.total > 0),
    pole: tally(poles)[0],
    teammates: closest(s),
    rest: bestOfRest(s),
  };
};

export const standing = (s: Season, id: string) => {
  const table = latest(driverTables(s));
  const at = table.findIndex((t) => t.id === id);
  if (at < 0) return null;
  const finishes = s.races.flatMap((r) =>
    r.results
      .filter((x) => x.driver === id && x.position)
      .map((x) => ({ position: x.position!, round: r.round })),
  );
  return {
    position: at + 1,
    points: table[at]!.points,
    best: finishes.sort((a, b) => a.position - b.position)[0],
  };
};
