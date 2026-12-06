import type { Round, Season } from "../../shared/season.ts";
import { driverTables, honours, latest, teamTables } from "../stats/derive.ts";

const AFTER = 150 * 60_000;

export const raceAt = (r?: Round) => Date.parse(r?.sessions.race ?? "");

export const startAt = (r: Round) =>
  Math.min(
    ...Object.values(r.sessions).flatMap((s) => (s ? [Date.parse(s)] : [])),
  );

export const offSeason = (s: Season, now: number) => {
  if (now > raceAt(s.rounds.at(-1)) + AFTER)
    return { year: s.year, next: [] as Round[] };
  const first = s.rounds[0];
  if (!s.races.length && !(first && startAt(first) <= now))
    return { year: s.year - 1, next: s.rounds };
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

export const recap = (s: Season) => {
  const [first, second] = latest(driverTables(s));
  const [team] = latest(teamTables(s));
  const wins = s.races.flatMap((r) =>
    r.results
      .filter((x) => x.position === 1)
      .map((x) => ({ ...x, round: r.round })),
  );
  const comeback = wins
    .filter((w) => w.grid > 3)
    .sort((a, b) => b.grid - a.grid)[0];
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
    winners: tally(wins.map((w) => w.driver)),
    comeback,
    pole: tally(poles)[0],
  };
};

export const favourite = (s: Season, id: string) => {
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
