import assert from "node:assert/strict";
import { test } from "node:test";
import {
  anchor,
  edges,
  extend,
  place,
  tidy,
  type Column,
} from "../src/web/live/layout.ts";
import { stick } from "../src/web/live/stick.ts";

const heights: Record<string, number> = { tower: 100, a: 20, b: 30, c: 10 };
const height = (id: string) => heights[id] ?? 0;

const col = (w: number, ...ids: string[]): Column => ({
  w,
  tiles: ids.map((id) => ({ id, h: null })),
});

const ids = (columns: Column[]) => columns.map((c) => c.tiles.map((t) => t.id));

const sizes: Record<string, number> = {
  tower: 100,
  a: 20,
  m: 50,
  b: 30,
  d: 30,
  c: 10,
};
const rowsIn = (id: string) => sizes[id] ?? 0;
const three = [col(4, "tower"), col(4, "a", "m", "b"), col(4, "d", "c")];
const spanned = [col(4, "tower"), col(4, "a", "m", "b"), col(4, "d", "m", "c")];
const threeWidth = 3 * 400 + 2 * 16;
const stretched = (columns: Column[], edge: "left" | "right", x: number) =>
  extend(columns, place(columns, rowsIn).spots, threeWidth, "m", edge, x);

test("a widget in two columns starts below the lowest widget above it, and both columns continue below it", () => {
  const { spots, ends } = place(spanned, rowsIn);
  assert.deepEqual(spots.get("m"), { col: 1, top: 30, height: 50, span: 2 });
  assert.equal(spots.get("b")!.top, 80);
  assert.equal(spots.get("c")!.top, 80);
  assert.deepEqual(ends, [100, 110, 90]);
});

test("dragging the right edge of a widget splits the next column at the widget's top", () => {
  assert.deepEqual(edges(three, "m"), ["left", "right"]);
  assert.deepEqual(edges(three, "tower"), ["right"]);
  assert.deepEqual(edges([col(12, "a")], "a"), []);
  assert.deepEqual(stretched(three, "right", 1100), spanned);
  assert.deepEqual(stretched(three, "right", 700), three);
  assert.deepEqual(stretched(spanned, "right", 700), three);
});

test("dragging the left edge of a widget spans the left column, and dragging it back removes the span", () => {
  assert.deepEqual(ids(stretched(three, "left", 100)), [
    ["m", "tower"],
    ["a", "m", "b"],
    ["d", "c"],
  ]);
  assert.deepEqual(
    stretched(stretched(three, "left", 100), "left", 500),
    three,
  );
});

const lifted = (columns: Column[]) => {
  const { spots, ends } = place(columns, height);
  return stick(
    columns,
    spots,
    ends,
    600,
    () => "content",
    (id) => height(id) * 8 - 16,
  );
};

test("a spanning widget at the top is pinned, and a taller column scrolls under it", () => {
  const fitted = lifted([col(6, "a", "b"), col(6, "a", "tower")]);
  assert.equal(fitted.spots.get("a")!.pinned, true);
  assert.equal(fitted.lift.get("a"), 0);
  assert.equal(fitted.lift.get("b"), 0);
  assert.equal(fitted.lift.get("tower"), 120 * 8 - 16 - 601);
});

test("a span below other widgets lifts with its tallest column, and the widgets below it never slide under it", () => {
  const tall = 130 * 8 - 16 - 601;
  const fitted = lifted([col(6, "c", "a", "b"), col(6, "a", "tower")]);
  assert.equal(fitted.spots.get("a")!.pinned, undefined);
  assert.equal(fitted.lift.get("c"), tall);
  assert.equal(fitted.lift.get("a"), tall);
  assert.equal(fitted.lift.get("b"), 30 * 8);
  assert.equal(fitted.lift.get("tower"), tall);
});

const pin = (columns: Column[], id: string, on = true) =>
  anchor(columns, lifted(columns).spots, id, on);

test("pinning moves a widget to the top of its column and keeps it there, also in one column, and a tall pinned widget lifts only to show its bottom", () => {
  const pinned = tidy(pin([col(12, "tower", "b")], "b"));
  assert.deepEqual(pinned, [
    {
      w: 12,
      tiles: [{ id: "b", h: null, pin: true }, ...col(12, "tower").tiles],
    },
  ]);
  const fitted = lifted(pinned);
  assert.deepEqual([...fitted.lift], [["b", 0]]);
  const tall = lifted(pin([col(12, "b", "tower")], "tower"));
  assert.equal(tall.lift.get("tower"), 100 * 8 - 16 - 601);
  const top = [col(6, "a", "b"), col(6, "a", "tower")];
  assert.equal(lifted(pin(top, "a", false)).spots.get("a")!.pinned, undefined);
});

test("pinning puts a widget below the widgets that are already pinned in its column", () => {
  assert.deepEqual(ids(pin(pin([col(12, "a", "b", "c")], "c"), "b")), [
    ["c", "b", "a"],
  ]);
  assert.deepEqual(ids(pin([col(6, "a", "b"), col(6, "a", "c")], "c")), [
    ["a", "b"],
    ["a", "c"],
  ]);
});

test("a fill widget below a shrink widget takes the cut in a column taller than the screen", () => {
  const columns = [col(7, "c"), col(5, "a", "tower")];
  const { spots, ends } = place(columns, height);
  const fitted = stick(
    columns,
    spots,
    ends,
    600,
    (id) => (id === "a" ? "shrink" : "fill"),
    (id) => height(id) * 8 - 16,
  );
  assert.equal(fitted.stretch.get("tower"), 600 - 20 * 8);
  assert.equal(fitted.spots.get("a")!.height, 20);
  assert.equal(fitted.over[1], 0);
});

test("an automatic widget above a span grows down to the span, and a widget with a set height keeps the gap", () => {
  const columns = [col(4, "a", "m"), col(4, "c", "m")];
  const grown = place(columns, rowsIn, () => "fill");
  assert.deepEqual(grown.spots.get("c"), {
    col: 1,
    top: 0,
    height: 20,
    span: 1,
    grown: true,
  });
  const fitted = stick(
    columns,
    grown.spots,
    grown.ends,
    600,
    () => "fill",
    rowsIn,
  );
  assert.equal(fitted.stretch.get("c"), 20 * 8 - 16);
  assert.equal(
    place(columns, rowsIn, () => "content").spots.get("c")!.height,
    10,
  );
  const set = [
    col(4, "a", "m"),
    {
      w: 4,
      tiles: [
        { id: "c", h: 10 },
        { id: "m", h: null },
      ],
    },
  ];
  assert.equal(place(set, rowsIn, () => "fill").spots.get("c")!.height, 10);
});

test("a widget above a span in its column does not stretch", () => {
  const columns = [col(6, "tower", "m"), col(6, "m", "a")];
  const { spots, ends } = place(columns, rowsIn);
  const fitted = stick(
    columns,
    spots,
    ends,
    600,
    (id) => (id === "tower" ? "shrink" : "content"),
    (id) => rowsIn(id) * 8 - 16,
  );
  assert.deepEqual([...fitted.stretch], []);
  assert.equal(fitted.lift.get("tower"), 170 * 8 - 16 - 601);
});

test("a fill widget shrinks to fit a column under a span, and the timing tower keeps its full height", () => {
  const columns = [col(4, "tower"), col(4, "m", "b"), col(4, "m", "d", "c")];
  const { spots, ends } = place(columns, rowsIn);
  const fitted = stick(
    columns,
    spots,
    ends,
    700,
    (id) => ({ tower: "grow", d: "fill" })[id] ?? "content",
    (id) => rowsIn(id) * 8 - 16,
  );
  assert.equal(fitted.stretch.get("d"), 700 - 50 * 8 - 10 * 8);
  assert.equal(fitted.stretch.has("tower"), false);
  assert.deepEqual(fitted.over, [100 * 8 - 16 - 701, 0, 0]);
});

test("a widget whose content fits the screen stretches, though its rounded rows end below the screen", () => {
  const columns = [col(6, "tower"), col(6, "a")];
  const { spots, ends } = place(columns, rowsIn);
  const fitted = stick(
    columns,
    spots,
    ends,
    780,
    () => "grow",
    (id) => (id === "tower" ? 777 : 144),
  );
  assert.deepEqual(fitted.over, [0, 0]);
  assert.equal(fitted.stretch.get("tower"), 780);
});

test("saving keeps each widget in one run of neighbour columns, in the same order in each column", () => {
  const legacy = [
    { w: 4, tiles: [{ id: "a", h: 10, span: 2 }, ...col(4, "b").tiles] },
    col(4, "c"),
  ];
  assert.deepEqual(tidy(legacy), [
    { w: 4, tiles: [{ id: "a", h: 10 }, ...col(4, "b").tiles] },
    { w: 4, tiles: [{ id: "a", h: 10 }, ...col(4, "c").tiles] },
  ]);
  assert.deepEqual(tidy([col(4, "a"), col(4, "b"), col(4, "a")]), [
    col(4, "a"),
    col(4, "b"),
  ]);
  assert.deepEqual(tidy([col(4, "a", "b"), col(4, "b", "a")]), [
    col(4, "a", "b"),
    col(4, "b"),
  ]);
});
