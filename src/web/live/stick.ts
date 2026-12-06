import { GAP, ROW, type Column, type Spot, type Tile } from "./layout.ts";

const MIN_SHRINK = 160;

export const stick = (
  columns: Column[],
  spots: Map<string, Spot>,
  ends: number[],
  avail: number,
  kind: (id: string) => string,
  px: (id: string) => number,
) => {
  const past = (end: number) => Math.max(0, end * ROW - GAP - avail - 1);
  const bottom = (i: number) =>
    Math.max(
      0,
      ...[...spots]
        .filter(([, s]) => s.col <= i && i < s.col + s.span)
        .filter(([, s]) => s.top + s.height === ends[i])
        .map(([id, s]) =>
          Math.max(
            s.top * ROW + px(id),
            (s.top + s.height) * ROW - GAP - ROW + 1,
          ),
        ),
    );
  const over = ends.map((_, i) => Math.max(0, bottom(i) - avail - 1));
  const sticky = new Set(columns.length < 2 ? [] : columns.keys());
  const stretch = new Map<string, number>();
  const push = new Map<string, number>();
  const fit = [...ends];
  const moved = new Map(spots);
  sticky.forEach((i) => {
    const tiles = columns[i]!.tiles.filter((t) => spots.has(t.id));
    const wide = (t: Tile) => spots.get(t.id)!.span > 1;
    const pick = (...want: string[]) =>
      tiles.findLastIndex(
        (t) => t.h === null && want.includes(kind(t.id)) && !wide(t),
      );
    const [grow, squeeze] = [pick("fill", "grow"), pick("fill", "shrink")];
    const at = !over[i] ? grow : squeeze < 0 ? -1 : Math.max(squeeze, grow);
    const last = tiles[at];
    const after = tiles.slice(at + 1).reverse();
    if (!last || after.some(wide)) return;
    const spot = spots.get(last.id)!;
    const prev = tiles[at - 1];
    const room = prev
      ? spots.get(prev.id)!.height * ROW - px(prev.id) - GAP
      : 0;
    const slack = over[i] ? Math.max(0, Math.min(ROW - 1, room)) : 0;
    const tall =
      avail -
      spot.top * ROW +
      slack -
      after.reduce((n, t) => n + px(t.id) + GAP, 0);
    if (over[i] && tall < MIN_SHRINK) return;
    if (over[i]) {
      const cut = spot.height - Math.floor((tall - slack + GAP) / ROW);
      if (slack) push.set(last.id, -slack);
      moved.set(last.id, { ...spot, height: spot.height - cut });
      after.forEach((t) => {
        const s = spots.get(t.id)!;
        moved.set(t.id, { ...s, top: s.top - cut });
      });
      over[i] = 0;
      fit[i] -= cut;
    }
    let bottom = avail;
    after.forEach((t) => {
      bottom -= px(t.id);
      push.set(t.id, bottom - moved.get(t.id)!.top * ROW);
      bottom -= GAP;
    });
    stretch.set(last.id, Math.max(0, tall));
  });
  moved.forEach((s, id) => {
    if (s.grown) stretch.set(id, s.height * ROW - GAP);
  });
  const lift = lifts(columns, moved, over, past);
  moved.forEach((s, id) => {
    if (!sticky.has(s.col) && !s.pinned) lift.delete(id);
  });
  return { over, lift, sticky, stretch, push, ends: fit, spots: moved };
};

const lifts = (
  columns: Column[],
  spots: Map<string, Spot>,
  over: number[],
  past: (end: number) => number,
) => {
  const lift = new Map<string, number>();
  columns.forEach((c, i) => {
    let cap = 0;
    c.tiles.forEach(({ id }) => {
      const s = spots.get(id);
      if (!s) return;
      if (s.pinned) return lift.set(id, past(s.top + s.height));
      if (s.span === 1) return lift.set(id, Math.max(over[i]!, cap));
      const l = Math.max(...over.slice(s.col, s.col + s.span));
      lift.set(id, l);
      cap = Math.min(l, (s.top + s.height) * ROW);
    });
    let floor = 0;
    c.tiles.toReversed().forEach(({ id }) => {
      const s = spots.get(id);
      if (!s || s.pinned) return;
      if (s.span > 1) floor = lift.get(id)!;
      else lift.set(id, Math.max(lift.get(id)!, floor));
    });
  });
  return lift;
};
