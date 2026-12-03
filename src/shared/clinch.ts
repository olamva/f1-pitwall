import {
  pointsFor,
  RACE_POINTS,
  SPRINT_POINTS,
  type EventKind,
} from "./points.ts";

export type Championship = "drivers" | "constructors";
export type Standing = { id: string; points: number; countback: number[] };
export type Upcoming = {
  round: number;
  name: string;
  kind: EventKind;
  country?: string;
};
export type Picks = Record<string, number[]>[];

const CARS: Record<Championship, number> = { drivers: 1, constructors: 2 };

const topPositions = (champ: Championship): number[] =>
  Array.from({ length: CARS[champ] }, (_, i) => i + 1);

const score = (kind: EventKind, positions: number[]): number =>
  positions.reduce((sum, p) => sum + pointsFor(kind, p), 0);

const withFinishes = (countback: number[], positions: number[]): number[] => {
  const out = [...countback];
  for (const p of positions) out[p - 1] = (out[p - 1] ?? 0) + 1;
  return out;
};

export const addResult = (
  s: Standing,
  kind: EventKind,
  positions: number[],
): Standing => ({
  id: s.id,
  points: s.points + score(kind, positions),
  countback:
    kind === "race" ? withFinishes(s.countback, positions) : s.countback,
});

type Edge = { position: number; mine: number; theirs: number };

const edge = (a: number[], b: number[]): Edge => {
  const i = Array.from({ length: Math.max(a.length, b.length) }).findIndex(
    (_, i) => (a[i] ?? 0) !== (b[i] ?? 0),
  );
  return { position: i + 1, mine: a[i] ?? 0, theirs: b[i] ?? 0 };
};

export function beatsOnCountback(a: number[], b: number[]): boolean {
  const { mine, theirs } = edge(a, b);
  return mine > theirs;
}

const ahead = (a: Standing, b: Standing): boolean =>
  a.points > b.points ||
  (a.points === b.points && beatsOnCountback(a.countback, b.countback));

const memo = new WeakMap<
  Upcoming[],
  Map<string, WeakMap<Standing, Standing>>
>();

const ceiling = (s: Standing, events: Upcoming[], champ: Championship) => {
  const byChamp = memo.get(events) ?? new Map();
  memo.set(events, byChamp);
  const cache: WeakMap<Standing, Standing> =
    byChamp.get(champ) ?? new WeakMap();
  byChamp.set(champ, cache);
  const top =
    cache.get(s) ??
    events.reduce((l, e) => addResult(l, e.kind, topPositions(champ)), s);
  cache.set(s, top);
  return top;
};

const find = (table: Standing[], id: string): Standing => {
  const s = table.find((x) => x.id === id);
  if (!s) throw new Error(`no standing for ${id}`);
  return s;
};

const beatsAll = (
  me: Standing,
  rivals: Standing[],
  remaining: Upcoming[],
  champ: Championship,
  slack = 0,
) =>
  rivals.filter(
    (r) => r.id !== me.id && !ahead(me, ceiling(r, remaining, champ)),
  ).length <= slack;

export const hasClinched = (
  table: Standing[],
  remaining: Upcoming[],
  id: string,
  champ: Championship,
  slack = 0,
): boolean => beatsAll(find(table, id), table, remaining, champ, slack);

export const isEliminated = (
  table: Standing[],
  remaining: Upcoming[],
  id: string,
  champ: Championship,
  slack = 0,
): boolean => {
  const best = ceiling(find(table, id), remaining, champ);
  return table.filter((r) => r.id !== id && ahead(r, best)).length > slack;
};

export const settled = (
  table: Standing[],
  remaining: Upcoming[],
  champ: Championship,
): number => {
  let n = 0;
  while (
    n < table.length - 1 &&
    hasClinched(table.slice(n), remaining, table[n]!.id, champ)
  )
    n++;
  return n;
};

export const contenders = (
  table: Standing[],
  remaining: Upcoming[],
  champ: Championship,
  slack: number,
): string[] =>
  table
    .filter(
      (s) =>
        !isEliminated(table, remaining, s.id, champ, slack) &&
        !(slack && hasClinched(table, remaining, s.id, champ, slack - 1)),
    )
    .map((s) => s.id);

export const split = (
  table: Standing[],
  remaining: Upcoming[],
  champ: Championship,
  position: number,
): number => {
  const tops = table.map((s) => ceiling(s, remaining, champ));
  let n = position;
  while (
    n > 0 &&
    !table.slice(0, n).every((a) => tops.slice(n).every((t) => ahead(a, t)))
  )
    n--;
  return n;
};

export const positions = (
  table: Standing[],
  remaining: Upcoming[],
  champ: Championship,
): number[] => {
  let above: string[] = [];
  return table.slice(0, 10).flatMap((s, k) => {
    if (above.includes(s.id)) return [];
    const base = split(table, remaining, champ, k);
    const ids = contenders(table.slice(base), remaining, champ, k - base);
    if (ids.length < 2) return [];
    above = ids;
    return [k];
  });
};

export type Earliest =
  | { state: "clinched" }
  | { state: "eliminated" }
  | { state: "possible"; index: number }
  | { state: "last-race-only" };

export function earliestClinch(
  table: Standing[],
  events: Upcoming[],
  id: string,
  champ: Championship,
  slack = 0,
): Earliest {
  if (hasClinched(table, events, id, champ, slack))
    return { state: "clinched" };
  if (isEliminated(table, events, id, champ, slack))
    return { state: "eliminated" };
  const me = find(table, id);
  for (let k = 0; k < events.length; k++) {
    const best = ceiling(me, events.slice(0, k + 1), champ);
    if (beatsAll(best, table, events.slice(k + 1), champ, slack))
      return { state: "possible", index: k };
  }
  return { state: "last-race-only" };
}

export const OUTSIDE = 11;

const firstFree = (taken: Set<number>): number => {
  let p = 1;
  while (taken.has(p)) p++;
  return p;
};

export type Cell = "clinched" | "rival-out" | "open" | "out" | null;

const knockedOut = (
  table: Standing[],
  me: Standing,
  rival: Standing,
  rest: Upcoming[],
  slack: number,
) => {
  const best = ceiling(me, rest, "drivers");
  return (
    [rival, ...table.filter((r) => r.id !== me.id && r.id !== rival.id)].filter(
      (r) => ahead(r, best),
    ).length > slack
  );
};

function cell(
  table: Standing[],
  events: Upcoming[],
  id: string,
  rivalId: string,
  mine: number | null,
  theirs: number,
  slack: number,
): Cell {
  if (mine === theirs) return null;
  const [next, ...rest] = events as [Upcoming, ...Upcoming[]];
  const taken = new Set([mine ?? 0, theirs]);
  const me = addResult(find(table, id), next.kind, mine === null ? [] : [mine]);
  const safe = (r: Standing, pos: number) =>
    ahead(me, ceiling(addResult(r, next.kind, [pos]), rest, "drivers"));
  const rival = addResult(find(table, rivalId), next.kind, [theirs]);
  if (knockedOut(table, me, rival, rest, slack)) return "out";
  const held = safe(find(table, rivalId), theirs);
  const others = table.filter(
    (r) => r.id !== id && r.id !== rivalId && !safe(r, firstFree(taken)),
  ).length;
  if (others + (held ? 0 : 1) <= slack) return "clinched";
  return held ? "rival-out" : "open";
}

export type Matrix = {
  mine: (number | null)[];
  theirs: number[];
  cells: Cell[][];
};

export function clinchMatrix(
  table: Standing[],
  events: Upcoming[],
  id: string,
  rivalId: string,
  slack = 0,
): Matrix {
  const top = Array.from({ length: 10 }, (_, i) => i + 1);
  const mine = [...top, null];
  const theirs = [...top, OUTSIDE];
  return {
    mine,
    theirs,
    cells: mine.map((m) =>
      theirs.map((t) => cell(table, events, id, rivalId, m, t, slack)),
    ),
  };
}

export type Limit = { id: string; from: number | null };

export function othersAfterWin(
  table: Standing[],
  events: Upcoming[],
  id: string,
  rivalId: string,
): Limit[] {
  const [next, ...rest] = events as [Upcoming, ...Upcoming[]];
  const me = addResult(find(table, id), next.kind, [1]);
  return table
    .filter((r) => r.id !== id && r.id !== rivalId)
    .map((r) => ({
      id: r.id,
      from:
        Array.from({ length: OUTSIDE - 1 }, (_, i) => i + 2).find((p) =>
          ahead(me, ceiling(addResult(r, next.kind, [p]), rest, "drivers")),
        ) ?? null,
    }))
    .filter((l) => l.from !== 2);
}

const teamScores = (kind: EventKind): number[] => {
  const table = Array.from({ length: 12 }, (_, i) => pointsFor(kind, i + 1));
  const all = new Set<number>([0]);
  table.forEach((a, i) => {
    all.add(a);
    table.slice(i + 1).forEach((b) => all.add(a + b));
  });
  return [...all].sort((a, b) => b - a);
};

export type Need = { rival: number; need: number | null };

export function constructorNeeds(
  table: Standing[],
  events: Upcoming[],
  id: string,
  rivalId: string,
  slack = 0,
): Need[] {
  const [next, ...rest] = events as [Upcoming, ...Upcoming[]];
  const scores = teamScores(next.kind);
  const me = find(table, id);
  const others = table
    .filter((r) => r.id !== id && r.id !== rivalId)
    .map((r) => ceiling(r, events, "constructors"));
  const rival = find(table, rivalId);
  const top = ceiling(rival, events, "constructors");
  const restMax = ceiling({ ...rival, points: 0 }, rest, "constructors").points;
  return scores.map((theirs) => {
    const bars = [
      { ...top, points: rival.points + theirs + restMax },
      ...others,
    ];
    const fit = scores.filter(
      (s) =>
        bars.filter((b) => !ahead({ ...me, points: me.points + s }, b))
          .length <= slack,
    );
    return { rival: theirs, need: fit.length ? Math.min(...fit) : null };
  });
}

export type Margin = { id: string; by: number };

export function outscoreBy(
  table: Standing[],
  events: Upcoming[],
  id: string,
  rivalId: string,
): Margin[] | null {
  const [next, ...rest] = events as [Upcoming, ...Upcoming[]];
  const scores = teamScores(next.kind);
  const top = scores[0]!;
  const restMax = maxGain(rest, "constructors");
  const me = find(table, id);
  const out: Margin[] = [];
  for (const r of [
    find(table, rivalId),
    ...table.filter((r) => r.id !== id && r.id !== rivalId),
  ]) {
    const bar = ceiling(r, events, "constructors");
    const need = (t: number) =>
      scores
        .filter((s) =>
          ahead(
            { ...me, points: me.points + s },
            { ...bar, points: r.points + t + restMax },
          ),
        )
        .at(-1);
    const fits = scores.flatMap((t) => {
      const s = need(t);
      return s === undefined ? [] : [s - t];
    });
    if (!fits.length) return null;
    const by = Math.min(...fits);
    if (scores.some((t) => need(t) === undefined && t + by <= top)) return null;
    if (r.id === rivalId || by > -top) out.push({ id: r.id, by });
  }
  return out;
}

export type Tie = "win" | "lose" | "depends";

const PAIRS = Array.from({ length: 10 }, (_, i) => i + 1).flatMap((a) => [
  [a],
  ...Array.from({ length: 10 - a }, (_, j) => [a, a + 1 + j]),
]);

export function tieBreak(
  table: Standing[],
  events: Upcoming[],
  id: string,
  rivalId: string,
): Tie {
  const kind = events[0]!.kind;
  const [me, them] = [find(table, id), find(table, rivalId)];
  const seen = new Set<boolean>();
  for (const p of [[], ...PAIRS])
    for (const q of [[], ...PAIRS]) {
      if (p.some((x) => q.includes(x))) continue;
      const [a, b] = [addResult(me, kind, p), addResult(them, kind, q)];
      if (a.points === b.points) seen.add(ahead(a, b));
    }
  return seen.size > 1 ? "depends" : seen.has(true) ? "win" : "lose";
}

export type Finish = { best: number; other: number | null };

const below = (kind: EventKind, best: number): number[] =>
  Array.from(
    { length: (kind === "race" ? RACE_POINTS : SPRINT_POINTS).length - best },
    (_, i) => best + 1 + i,
  );

const pair = (kind: EventKind, best: number, other: number | null) =>
  pointsFor(kind, best) + pointsFor(kind, other);

export function finishesAtLeast(kind: EventKind, need: number): Finish[] {
  const out: Finish[] = [];
  for (let best = 1; best <= below(kind, 0).length; best++) {
    const other = [null, ...below(kind, best).reverse()].find(
      (p) => pair(kind, best, p) >= need,
    );
    if (other === undefined) break;
    if (out.at(-1)?.other === other) out.pop();
    out.push({ best, other });
  }
  return out;
}

export function finishesAtMost(kind: EventKind, cap: number): Finish[] {
  const out: Finish[] = [];
  for (let best = 1; best <= below(kind, 0).length; best++) {
    if (pointsFor(kind, best) > cap) continue;
    const other = [...below(kind, best), null].find(
      (p) => pair(kind, best, p) <= cap,
    )!;
    const last = out.at(-1);
    if (!last || (other ?? OUTSIDE) < (last.other ?? OUTSIDE))
      out.push({ best, other });
  }
  return out;
}

export type Decided = {
  index: number;
  id: string;
  rival: string;
  left: number;
  countback: Edge | null;
};

export type Simulation = {
  final: Standing[];
  decided: Decided | null;
};

const rank = (table: Standing[]): Standing[] =>
  [...table].sort((a, b) => (ahead(a, b) ? -1 : ahead(b, a) ? 1 : 0));

export function simulate(
  table: Standing[],
  events: Upcoming[],
  picks: Picks,
  champ: Championship,
  slack = 0,
  ids = table.map((s) => s.id),
): Simulation {
  let current = table;
  let decided: Simulation["decided"] = null;
  events.forEach((e, i) => {
    current = current.map((s) => addResult(s, e.kind, picks[i]?.[s.id] ?? []));
    const rest = events.slice(i + 1);
    const winner = current.find(
      (s) =>
        ids.includes(s.id) && hasClinched(current, rest, s.id, champ, slack),
    );
    if (decided || !winner) return;
    const order = rank(current);
    const lead = order[slack]!;
    const next = order[slack + 1] ?? lead;
    const best = ceiling(next, rest, champ);
    decided = {
      index: i,
      id: winner.id,
      rival: next.id,
      left: best.points - next.points,
      countback:
        lead.points === best.points
          ? edge(lead.countback, best.countback)
          : null,
    };
  });
  return { final: rank(current), decided };
}

export const maxGain = (events: Upcoming[], champ: Championship): number =>
  ceiling({ id: "", points: 0, countback: [] }, events, champ).points;
