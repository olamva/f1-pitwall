import {
  ahead,
  ceiling,
  find,
  hasClinched,
  isEliminated,
  type Championship,
  type Standing,
  type Upcoming,
} from "./clinch.ts";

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

export type Fight = { at: number; to: number; ids: string[] };

export const fights = (
  table: Standing[],
  remaining: Upcoming[],
  champ: Championship,
): Fight[] =>
  table.slice(0, 10).reduce<Fight[]>((list, s, k) => {
    const last = list.at(-1);
    const base = split(table, remaining, champ, k);
    const found = contenders(table.slice(base), remaining, champ, k - base);
    const merge = !!last?.at && found.some((id) => last.ids.includes(id));
    if (!merge && (last?.ids.includes(s.id) || found.length < 2)) return list;
    const ids = table
      .map((r) => r.id)
      .filter((id) => found.includes(id) || (merge && last!.ids.includes(id)));
    const fight = {
      at: merge ? last!.at : k,
      to: table.findIndex((r) => r.id === ids.at(-1)),
      ids,
    };
    return merge ? list.with(-1, fight) : [...list, fight];
  }, []);

export const reach = (
  table: Standing[],
  remaining: Upcoming[],
  id: string,
  champ: Championship,
): [number, number] => {
  const me = find(table, id);
  const top = ceiling(me, remaining, champ);
  const others = table.filter((r) => r.id !== id);
  return [
    others.filter((r) => ahead(r, top)).length + 1,
    table.length -
      others.filter((r) => ahead(me, ceiling(r, remaining, champ))).length,
  ];
};
