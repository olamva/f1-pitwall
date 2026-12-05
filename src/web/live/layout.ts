export const ROW = 8;
export const GAP = 16;
export const NEW_WIDTH = 4;
const MIN_WIDTH = 2;
const EDGE = 64;
const ZONE = 40;
const REACH = 64;
const TURN = 24;
const MIN_SHRINK = 160;

export type Size = "phone" | "tablet" | "desktop" | "display";
export type Tile = { id: string; h: number | null; span?: number };
export type Column = { w: number; tiles: Tile[] };
export type Spot = { col: number; top: number; height: number; span: number };
export type Edge = "left" | "right";
export type Drag = {
  kind: "move" | "size";
  id: string;
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  x: number;
  y: number;
  start: Column[];
  near: number;
  since: number;
  gap: number;
  live: boolean;
  natural: number;
  tail: number;
};
export type Target =
  { col: number; top: number; bottom: number } | { at: number };

export const SIZES: Size[] = ["phone", "tablet", "desktop", "display"];
export const MAX_COLUMNS: Record<Size, number> = {
  phone: 2,
  tablet: 3,
  desktop: 4,
  display: 6,
};

const owners = (columns: Column[]) => {
  let [owner, end] = [0, 0];
  return columns.map((c, i) => {
    if (i >= end) [owner, end] = [i, i + (c.tiles[0]?.span ?? 1)];
    return owner;
  });
};

const across = (owner: number[], col: number) =>
  Math.max(1, owner.lastIndexOf(col) - col + 1);

export const place = (columns: Column[], height: (id: string) => number) => {
  const owner = owners(columns);
  const spots = new Map<string, Spot>();
  const ends = columns.map((c, col) =>
    c.tiles.reduce(
      (top, t, k) => {
        const h = height(t.id);
        if (!h) return top;
        const span = k ? 1 : across(owner, col);
        spots.set(t.id, { col, top, height: h, span });
        return top + h;
      },
      owner[col] === col
        ? 0
        : (spots.get(columns[owner[col]!]!.tiles[0]!.id)?.height ?? 0),
    ),
  );
  return { spots, ends };
};

export const stick = (
  columns: Column[],
  spots: Map<string, Spot>,
  ends: number[],
  avail: number,
  kind: (id: string) => string,
  px: (id: string) => number,
) => {
  const over = ends.map((end) => Math.max(0, end * ROW - GAP - avail - 1));
  const sticky = new Set(columns.length < 2 ? [] : columns.keys());
  const stretch = new Map<string, number>();
  const push = new Map<string, number>();
  const fit = [...ends];
  const moved = new Map(spots);
  sticky.forEach((i) => {
    const tiles = columns[i]!.tiles.filter((t) => spots.has(t.id));
    const want = over[i] ? "shrink" : "fill";
    const at = tiles.findLastIndex(
      (t) => t.h === null && kind(t.id) === want && spots.get(t.id)!.span === 1,
    );
    const last = tiles[at];
    if (!last) return;
    const after = tiles.slice(at + 1).reverse();
    const spot = spots.get(last.id)!;
    const prev = tiles[at - 1];
    const slack =
      over[i] && prev
        ? Math.max(
            0,
            Math.min(
              ROW - 1,
              spots.get(prev.id)!.height * ROW - px(prev.id) - GAP,
            ),
          )
        : 0;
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
  const lift = new Map(
    [...moved].map(([id, s]) => [
      id,
      Math.min(...over.slice(s.col, s.col + s.span)),
    ]),
  );
  return { over, lift, sticky, stretch, push, ends: fit, spots: moved };
};

export const autoscroll = (
  y: number,
  start: number,
  end: number,
  view: number,
) => {
  const top = Math.min(EDGE, start);
  const bottom = Math.max(view - EDGE, start);
  if (y < top) return -(top - y) / 3;
  if (y <= bottom) return 0;
  return Math.min((y - bottom) / 3, Math.max(0, end - view));
};

export const bounds = (columns: Column[], width: number) => {
  const unit =
    (width - GAP * (columns.length - 1)) / columns.reduce((n, c) => n + c.w, 0);
  let left = 0;
  return columns.map((c) => {
    const span = { left, width: c.w * unit };
    left += span.width + GAP;
    return span;
  });
};

export const columnAt = (columns: Column[], width: number, x: number) => {
  const spans = bounds(columns, width);
  const i = spans.findIndex((s) => x < s.left + s.width + GAP / 2);
  return i < 0 ? columns.length - 1 : i;
};

export const gapAt = (columns: Column[], width: number, x: number) =>
  bounds(columns, width).findIndex(
    (s, i, all) =>
      i > 0 &&
      Math.abs(x - s.left + GAP / 2) <
        GAP / 2 + Math.min(REACH, all[i - 1]!.width / 4, s.width / 4),
  );

const without = (columns: Column[], id: string) =>
  columns.map((c) => ({ ...c, tiles: c.tiles.filter((t) => t.id !== id) }));

export const drop = (
  columns: Column[],
  height: (id: string) => number,
  id: string,
  target: Target,
) => {
  const tile = columns.flatMap((c) => c.tiles).find((t) => t.id === id)!;
  const rest = without(columns, id);
  if ("at" in target)
    return rest.toSpliced(target.at, 0, { w: NEW_WIDTH, tiles: [tile] });
  const others = rest[target.col]!.tiles;
  const home = columns[target.col]!.tiles.findIndex((t) => t.id === id);
  const { spots } = place(home < 0 ? rest : columns, height);
  const middle = (i: number) => {
    const s = spots.get(others[i]!.id);
    return s ? s.top + s.height / 2 : NaN;
  };
  let at =
    home < 0 ? others.filter((_, i) => middle(i) < target.top).length : home;
  if (home >= 0) {
    while (at > 0 && target.top < middle(at - 1)) at--;
    while (at >= home && at < others.length && target.bottom > middle(at)) at++;
  }
  return rest.map((c, i) =>
    i === target.col
      ? { ...c, tiles: [...others.slice(0, at), tile, ...others.slice(at)] }
      : c,
  );
};

export const tidy = (columns: Column[]) => {
  const covered = owners(columns);
  const kept = columns.filter((c, i) => c.tiles.length || covered[i] !== i);
  const owner = owners(kept);
  return kept.map((c, i) => ({
    ...c,
    tiles: c.tiles.map(({ id, h }, k) => {
      const span = k ? 1 : across(owner, i);
      return span > 1 ? { id, h, span } : { id, h };
    }),
  }));
};

const reach = (columns: Column[], id: string) => {
  const col = columns.findIndex((c) => c.tiles[0]?.id === id);
  const owner = owners(columns);
  if (col < 0 || owner[col] !== col) return null;
  const last = owner.lastIndexOf(col);
  let [min, max] = [col, last];
  while (min > 0 && owner[min - 1] === min - 1) min--;
  while (owner.lastIndexOf(max + 1) === max + 1) max++;
  return { col, last, min, max };
};

export const edges = (columns: Column[], id: string) => {
  const r = reach(columns, id);
  return (["left", "right"] as const).filter(
    (e) => r && (e === "left" ? r.min < r.last : r.max > r.col),
  );
};

export const extend = (
  columns: Column[],
  width: number,
  id: string,
  edge: Edge,
  x: number,
) => {
  const r = reach(columns, id)!;
  const spans = bounds(columns, width);
  const nearest = (from: number, to: number, at: (j: number) => number) =>
    Array.from({ length: to - from + 1 }, (_, k) => from + k).reduce((a, b) =>
      Math.abs(x - at(b)) < Math.abs(x - at(a)) ? b : a,
    );
  const [from, to] =
    edge === "left"
      ? [nearest(r.min, r.last, (j) => spans[j]!.left), r.last]
      : [r.col, nearest(r.col, r.max, (j) => spans[j]!.left + spans[j]!.width)];
  const tile = { ...columns[r.col]!.tiles[0]!, span: to - from + 1 };
  return without(columns, id).map((c, i) =>
    i === from ? { ...c, tiles: [tile, ...c.tiles] } : c,
  );
};

export const remove = (columns: Column[], id: string) =>
  tidy(without(columns, id));

export const aim = (
  d: {
    id: string;
    start: Column[];
    x: number;
    y: number;
    sx: number;
    dy: number;
    near: number;
    gap: number;
  },
  box: { left: number; right: number; top: number; width: number },
  max: number,
  rows: number,
  lift: (col: number) => number,
): Target | null => {
  const room = remove(d.start, d.id).length < max;
  if (room && d.x < box.left + ZONE && d.x < d.sx - TURN) return { at: 0 };
  if (room && d.x > box.right - ZONE && d.x > d.sx + TURN)
    return { at: d.start.length };
  if (room && d.near > 0) return d.gap > 0 ? { at: d.gap } : null;
  const col = columnAt(d.start, box.width, d.x - box.left);
  const top = (d.y - d.dy - box.top - lift(col)) / ROW;
  return { col, top, bottom: top + rows - GAP / ROW };
};

export const add = (
  columns: Column[],
  height: (id: string) => number,
  id: string,
) => {
  if (!columns.length) return [{ w: 12, tiles: [{ id, h: null }] }];
  const { ends } = place(columns, height);
  const col = ends.indexOf(Math.min(...ends));
  return columns.map((c, i) =>
    i === col ? { ...c, tiles: [...c.tiles, { id, h: null }] } : c,
  );
};

export const widen = (
  columns: Column[],
  width: number,
  col: number,
  right: number,
) => {
  const next = columns[col + 1];
  if (!next) return columns;
  const spans = bounds(columns, width);
  const unit = spans[col]!.width / columns[col]!.w;
  const pair = columns[col]!.w + next.w;
  const w = Math.max(
    MIN_WIDTH,
    Math.min(pair - MIN_WIDTH, Math.round((right - spans[col]!.left) / unit)),
  );
  return columns.map((c, i) =>
    i === col ? { ...c, w } : i === col + 1 ? { ...c, w: pair - w } : c,
  );
};

export const resize = (columns: Column[], id: string, h: number | null) =>
  columns.map((c) => ({
    ...c,
    tiles: c.tiles.map((t) => (t.id === id ? { ...t, h } : t)),
  }));

export const pairs = (
  columns: Column[],
  spots: Map<string, Spot>,
  kind: (id: string) => string,
) =>
  new Map(
    columns.flatMap(({ tiles }) => {
      const ids = tiles.map((t) => t.id).filter((id) => spots.has(id));
      return ids
        .slice(1)
        .map((next, i) => [ids[i]!, next] as const)
        .filter(
          (pair) =>
            spots.get(pair[0])!.span === 1 &&
            pair.every((id) => kind(id) !== "content"),
        );
    }),
  );

export type Side = { id: string; px: number; max: number };

export const split = (
  columns: Column[],
  [a, b]: [Side, Side],
  min: number,
  dy: number,
) => {
  const total = a.px + b.px;
  const top = Math.max(
    min,
    total - b.max,
    Math.min(total - min, a.max, a.px + dy),
  );
  return resize(
    resize(columns, a.id, Math.round(top / ROW)),
    b.id,
    Math.round((total - top) / ROW),
  );
};

export const same = (a: Column[], b: Column[]) =>
  JSON.stringify(a) === JSON.stringify(b);
