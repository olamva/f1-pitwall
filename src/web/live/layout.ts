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
export type Tile = {
  id: string;
  h: number | null;
  span?: number;
  pin?: boolean;
};
export type Column = { w: number; tiles: Tile[] };
export type Spot = {
  col: number;
  top: number;
  height: number;
  span: number;
  grown?: boolean;
  pinned?: boolean;
};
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

const homes = (columns: Column[], id: string) =>
  columns.flatMap((c, i) => (c.tiles.some((t) => t.id === id) ? [i] : []));

const fill = (
  spots: Map<string, Spot>,
  tile: Tile | undefined,
  top: number,
  kind: (id: string) => string,
) => {
  const s = tile && spots.get(tile.id);
  if (
    s?.span === 1 &&
    tile!.h === null &&
    kind(tile!.id) !== "content" &&
    s.top + s.height < top
  )
    spots.set(tile!.id, { ...s, height: top - s.top, grown: true });
};

export const place = (
  columns: Column[],
  height: (id: string) => number,
  kind: (id: string) => string = () => "content",
) => {
  const where = new Map<string, number[]>();
  const last: (Tile | undefined)[] = [];
  columns.forEach((c, i) =>
    c.tiles.forEach((t) => where.set(t.id, [...(where.get(t.id) ?? []), i])),
  );
  const spots = new Map<string, Spot>();
  const ends = columns.map(() => 0);
  const next = columns.map(() => 0);
  const open = columns.map(() => true);
  const head = (c: number) => columns[c]!.tiles[next[c]!]?.id;
  const ready = (c: number) =>
    !!head(c) && where.get(head(c)!)!.every((k) => head(k) === head(c));
  const busy = () => columns.findIndex((_, k) => head(k));
  for (let c = busy(); c >= 0; c = busy()) {
    const go = columns.findIndex((_, k) => ready(k));
    const id = head(go < 0 ? c : go)!;
    const cols = where.get(id)!;
    if (go < 0) {
      where.set(id, cols.toSpliced(cols.indexOf(c), 1));
      next[c]!++;
      continue;
    }
    const h = height(id);
    const top = Math.max(...cols.map((k) => ends[k]!));
    const span = cols.at(-1)! - cols[0]! + 1;
    const tile = columns[go]!.tiles[next[go]!]!;
    const pinned = cols.every((k) => open[k]) && (tile.pin ?? span > 1);
    const spot = { col: cols[0]!, top, height: h, span };
    if (h) spots.set(id, pinned ? { ...spot, pinned } : spot);
    cols.forEach((k) => {
      if (h) {
        fill(spots, last[k], top, kind);
        [ends[k], last[k], open[k]] = [top + h, tile, open[k]! && pinned];
      }
      next[k]!++;
    });
  }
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
  const past = (end: number) => Math.max(0, end * ROW - GAP - avail - 1);
  const over = ends.map(past);
  const sticky = new Set(columns.length < 2 ? [] : columns.keys());
  const stretch = new Map<string, number>();
  const push = new Map<string, number>();
  const fit = [...ends];
  const moved = new Map(spots);
  sticky.forEach((i) => {
    const tiles = columns[i]!.tiles.filter((t) => spots.has(t.id));
    const wide = (t: Tile) => spots.get(t.id)!.span > 1;
    const pick = (want: string) =>
      tiles.findLastIndex(
        (t) => t.h === null && kind(t.id) === want && !wide(t),
      );
    const [grow, squeeze] = [pick("fill"), pick("shrink")];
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

const unfold = (columns: Column[]) =>
  columns.map((c, i) =>
    columns
      .slice(0, i)
      .flatMap((p, k) =>
        p.tiles[0] && (p.tiles[0].span ?? 1) > i - k ? [p.tiles[0]] : [],
      )
      .concat(c.tiles),
  );

export const tidy = (columns: Column[]) => {
  const last = new Map<string, number>();
  const first = new Map<string, Tile>();
  let prev: string[] = [];
  return unfold(columns)
    .map((tiles, i) => {
      let after = -1;
      const ids = tiles.flatMap(({ id, h, pin }) => {
        const seen = last.get(id);
        const at = prev.indexOf(id);
        if (seen !== undefined && (seen !== i - 1 || at <= after)) return [];
        if (seen === undefined)
          first.set(id, pin === undefined ? { id, h } : { id, h, pin });
        after = Math.max(after, at);
        last.set(id, i);
        return [id];
      });
      prev = ids;
      return { ...columns[i]!, tiles: ids.map((id) => first.get(id)!) };
    })
    .filter((c) => c.tiles.length);
};

export const edges = (columns: Column[], id: string) => {
  const cols = homes(columns, id);
  const [i, j] = [cols[0]!, cols.at(-1)!];
  return (["left", "right"] as const).filter(
    (e) =>
      cols.length && (j > i || (e === "left" ? i > 0 : j < columns.length - 1)),
  );
};

export const extend = (
  columns: Column[],
  spots: Map<string, Spot>,
  width: number,
  id: string,
  edge: Edge,
  x: number,
) => {
  const cols = homes(columns, id);
  const [i, j] = [cols[0]!, cols.at(-1)!];
  const spans = bounds(columns, width);
  const nearest = (from: number, to: number, at: (k: number) => number) =>
    Array.from({ length: to - from + 1 }, (_, k) => from + k).reduce((a, b) =>
      Math.abs(x - at(b)) < Math.abs(x - at(a)) ? b : a,
    );
  const [from, to] =
    edge === "left"
      ? [nearest(0, j, (k) => spans[k]!.left), j]
      : [
          i,
          nearest(
            i,
            columns.length - 1,
            (k) => spans[k]!.left + spans[k]!.width,
          ),
        ];
  const tile = columns[i]!.tiles.find((t) => t.id === id)!;
  const top = spots.get(id)?.top ?? 0;
  const below = (t: Tile) => {
    const s = spots.get(t.id);
    return !!s && s.top + s.height / 2 >= top;
  };
  return columns.map((c, k) => {
    const has = cols.includes(k);
    if (k < from || k > to)
      return has ? { ...c, tiles: c.tiles.filter((t) => t.id !== id) } : c;
    if (has) return c;
    const at = c.tiles.findIndex(below);
    return {
      ...c,
      tiles: c.tiles.toSpliced(at < 0 ? c.tiles.length : at, 0, tile),
    };
  });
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

export const anchor = (
  columns: Column[],
  spots: Map<string, Spot>,
  id: string,
  on: boolean,
) =>
  columns.map((c) => {
    const at = c.tiles.findIndex((u) => u.id === id);
    const rest = c.tiles.toSpliced(at, 1);
    const top = rest.filter((u) => spots.get(u.id)?.pinned).length;
    const tile = { ...c.tiles[at]!, pin: on };
    return at < 0 ? c : { ...c, tiles: rest.toSpliced(on ? top : at, 0, tile) };
  });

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
        .filter((pair) =>
          pair.every(
            (id) => spots.get(id)!.span === 1 && kind(id) !== "content",
          ),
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
