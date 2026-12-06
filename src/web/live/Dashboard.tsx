import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { RotateCcw } from "lucide-react";
import { createPortal } from "react-dom";
import { claim } from "../Swipe.tsx";
import { EditBar } from "./EditBar.tsx";
import { Splits, track } from "./Splits.tsx";
import { Tile, TOP } from "./Tile.tsx";
import { useCentered } from "./useCentered.ts";
import { useHeights } from "./useHeights.ts";
import { useDiscard, useLayout } from "./useLayout.ts";
import { stick } from "./stick.ts";
import { useSize } from "./useSize.ts";
import { floor, pin, settle, useSlide } from "./useSlide.ts";
import {
  add,
  anchor,
  aim,
  autoscroll,
  drop,
  edges,
  GAP,
  gapAt,
  MAX_COLUMNS,
  pairs,
  place,
  remove,
  resize,
  ROW,
  same,
  SIZES,
  split,
  extend,
  widen,
  type Column,
  type Drag,
  type Edge,
  type Side,
  type Size,
} from "./layout.ts";
import {
  DEFAULT_LAYOUT,
  height,
  rowsFor,
  WIDGETS,
  type WidgetId,
} from "./widgets.ts";

const PREVIEW: Record<Size, string | undefined> = {
  phone: "430px",
  tablet: "calc(1210px - 2rem)",
  desktop: "calc(1512px - 2rem)",
  display: undefined,
};
const ESTIMATE = 30;
const EDIT_MIN = 12;
const DWELL = 250;

const prevent = (e: TouchEvent) => e.preventDefault();

interface DashboardProps {
  tiles: Record<WidgetId, () => ReactNode>;
  off: Partial<Record<WidgetId, boolean>>;
  editing: boolean;
  slot: HTMLElement | null;
  onEdit: () => void;
  onDone: () => void;
}

export const Dashboard = ({
  tiles,
  off,
  editing,
  slot,
  onEdit,
  onDone,
}: DashboardProps) => {
  const real = useSize();
  const sizes = SIZES.slice(0, SIZES.indexOf(real) + 1);
  const [view, setView] = useState<Size | null>(null);
  const size = editing && view && sizes.includes(view) ? view : real;
  const [saved, setSaved] = useLayout(size);
  const [draft, setDraft] = useState<Column[] | null>(null);
  const [active, setActive] = useState<Drag | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLDivElement>(null);
  const cells = useRef(new Map<string, HTMLDivElement>());
  const cards = useRef(new Map<string, HTMLDivElement>());
  const contents = useRef(new Map<string, HTMLDivElement>());
  const drag = useRef<Drag | null>(null);
  const draftRef = useRef<Column[] | null>(null);
  const discard = useDiscard(editing);
  const [hideOff, setHideOff] = useState(false);
  const hidden = (id: string) => !!off[id as WidgetId] && (!editing || hideOff);
  const columns = draft ?? saved;
  const { px, avail, frozen } = useHeights(
    contents,
    probe,
    (id) => latest.current.fixed.get(id) != null,
    [columns.flatMap((c) => c.tiles.map((t) => t.id)).join(), editing, size],
  );
  const fixed = new Map(
    columns.flatMap((c) =>
      c.tiles.map((t) => [t.id, height(t.id) === "content" ? null : t.h]),
    ),
  );
  const rows = (id: string) => {
    if (hidden(id)) return 0;
    const h = fixed.get(id);
    const r =
      h != null
        ? h + GAP / ROW
        : px[id] === undefined
          ? ESTIMATE
          : px[id]
            ? Math.ceil((px[id] + GAP) / ROW)
            : 0;
    return editing ? Math.max(EDIT_MIN, r) : r;
  };
  const { spots, ends } = place(columns, rows, height);
  const pixels = (id: string) =>
    fixed.get(id) == null ? (px[id] ?? 0) : fixed.get(id)! * ROW;
  const {
    lift,
    sticky,
    stretch,
    push,
    ends: fit,
    spots: placed,
  } = stick(columns, spots, ends, avail, height, pixels);
  frozen.current = stretch;
  const natural = (id: string) => {
    const shown = contents.current.get(id)!;
    return fixed.get(id) == null
      ? shown.offsetHeight
      : (px[id] ?? shown.firstElementChild?.scrollHeight ?? 0);
  };
  const latest = useRef({ rows, size, fixed, placed });
  latest.current = { rows, size, fixed, placed };

  useSlide(editing, columns, cells, () => drag.current?.id);

  useEffect(() => {
    if (!added) return;
    cells.current
      .get(added)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    setAdded(null);
  }, [added]);

  const follow = () => {
    const d = drag.current;
    const card = d && cards.current.get(d.id);
    const cell = d && cells.current.get(d.id);
    if (!d || !card || !cell || d.kind !== "move" || !d.live) return;
    const at = cell.getBoundingClientRect();
    card.style.translate = `${d.x - d.dx - at.left}px ${d.y - d.dy - at.top}px`;
  };

  useLayoutEffect(follow);

  const target = (d: Drag, box: DOMRect) => {
    const { rows, placed, size } = latest.current;
    return aim(
      d,
      box,
      MAX_COLUMNS[size],
      rows(d.id),
      (col) =>
        d.start[col]?.tiles.flatMap((t) => {
          const el = t.id !== d.id && cells.current.get(t.id);
          const spot = placed.get(t.id);
          return el && spot ? [el.offsetTop - spot.top * ROW] : [];
        })[0] ?? 0,
    );
  };

  const frame = () => {
    const d = drag.current;
    if (!d?.live) return;
    const end = floor(cells.current, contents.current, d.id) + d.tail;
    const scroll =
      d.kind === "move" ? autoscroll(d.y, d.sy, end, innerHeight) : 0;
    if (scroll) scrollBy(0, scroll);
    const box = grid.current!.getBoundingClientRect();
    const { rows } = latest.current;
    let next: Column[];
    if (d.kind === "move") {
      const near = gapAt(d.start, box.width, d.x - box.left);
      if (near !== d.near) [d.near, d.since] = [near, performance.now()];
      d.gap = performance.now() - d.since > DWELL ? near : -1;
      const to = target(d, box);
      const base = draftRef.current ?? d.start;
      next = to
        ? drop(
            "at" in to || base.length !== d.start.length ? d.start : base,
            rows,
            d.id,
            to,
          )
        : base;
    } else {
      const { col, span } = place(d.start, rows).spots.get(d.id)!;
      const content = d.y + d.dy - box.top - cells.current.get(d.id)!.offsetTop;
      next = resize(
        widen(d.start, box.width, col + span - 1, d.x + d.dx - box.left),
        d.id,
        rowsFor(d.id, content, d.natural),
      );
    }
    if (!same(next, draftRef.current ?? d.start)) {
      draftRef.current = next;
      setDraft(next);
    }
    follow();
    requestAnimationFrame(frame);
  };

  const finish = (keep: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    document.removeEventListener("touchmove", prevent);
    const card = cards.current.get(d.id);
    if (card) settle(card);
    if (keep && d.live && draftRef.current) setSaved(draftRef.current);
    draftRef.current = null;
    setDraft(null);
    setActive(null);
  };

  const begin = (
    kind: Drag["kind"],
    id: string,
    event: ReactPointerEvent<HTMLElement>,
  ) => {
    if (event.button !== 0 || drag.current) return;
    const mouse = event.pointerType === "mouse";
    if (mouse && !editing) return;
    if (kind === "size") event.preventDefault();
    if (editing) event.stopPropagation();
    const card = cards.current.get(id)!.getBoundingClientRect();
    const d: Drag = {
      kind,
      id,
      dx:
        kind === "move"
          ? event.clientX - card.left
          : card.right - event.clientX,
      dy:
        kind === "move"
          ? event.clientY - card.top
          : cells.current.get(id)!.getBoundingClientRect().top +
            contents.current.get(id)!.offsetHeight -
            event.clientY,
      sx: event.clientX,
      sy: event.clientY,
      x: event.clientX,
      y: event.clientY,
      start: saved,
      near: -1,
      since: 0,
      gap: -1,
      live: false,
      natural: natural(id),
      tail:
        document.documentElement.scrollHeight -
        scrollY -
        floor(cells.current, contents.current, id),
    };
    drag.current = d;
    let held = false;
    const go = () => {
      if (d.live || drag.current !== d) return;
      d.live = true;
      const el = cards.current.get(id)!;
      if (held) {
        const box = el.getBoundingClientRect();
        [d.dx, d.dy] = [d.sx - box.left, d.sy - box.top];
      }
      if (kind === "move") pin(el);
      document.addEventListener("touchmove", prevent, { passive: false });
      setActive({ ...d });
      requestAnimationFrame(frame);
    };
    const wake = () => {
      if (drag.current !== d) return;
      held = true;
      [d.sx, d.sy] = [d.x, d.y];
      document.addEventListener("touchmove", prevent, { passive: false });
      onEdit();
    };
    const hold =
      kind === "size" || mouse
        ? 0
        : window.setTimeout(editing ? go : wake, editing ? 150 : 500);
    const moved = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      if (d.live || held) claim(e);
      if (d.live) return;
      const far = Math.hypot(d.x - d.sx, d.y - d.sy);
      if (hold && !held) {
        if (far > 8) ended(e);
      } else if (far > 4) go();
    };
    const ended = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      clearTimeout(hold);
      finish(e.type === "pointerup");
      off();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      finish(false);
      off();
    };
    const off = () => {
      removeEventListener("pointermove", moved, true);
      removeEventListener("pointerup", ended);
      removeEventListener("pointercancel", ended);
      removeEventListener("keydown", key, true);
    };
    addEventListener("pointermove", moved, true);
    addEventListener("pointerup", ended);
    addEventListener("pointercancel", ended);
    addEventListener("keydown", key, true);
  };

  const share = (pair: string[], event: ReactPointerEvent<HTMLElement>) => {
    const sides = pair.map((id) => ({
      id,
      px: contents.current.get(id)!.offsetHeight,
      max: height(id) === "shrink" ? natural(id) : Infinity,
    })) as [Side, Side];
    track(
      event,
      saved,
      (e) =>
        split(saved, sides, EDIT_MIN * ROW - GAP, e.clientY - event.clientY),
      setDraft,
      setSaved,
    );
  };

  const spread = (
    id: string,
    edge: Edge,
    e: ReactPointerEvent<HTMLElement>,
  ) => {
    const box = grid.current!.getBoundingClientRect();
    const next = (m: PointerEvent) =>
      extend(saved, spots, box.width, id, edge, m.clientX - box.left);
    track(e, saved, next, setDraft, setSaved);
  };

  const below = pairs(columns, placed, height);
  useCentered(below, grid, cells.current, contents.current, push);

  const present = new Set(saved.flatMap((c) => c.tiles.map((t) => t.id)));
  const missing = (Object.keys(WIDGETS) as WidgetId[]).filter(
    (id) => !present.has(id),
  );
  const total = Math.max(1, ...fit);

  return (
    <>
      {slot &&
        createPortal(
          <EditBar
            editing={editing}
            onEdit={onEdit}
            sizes={sizes}
            size={size}
            onSize={setView}
            missing={missing}
            hideOff={
              [...present].some((id) => off[id as WidgetId])
                ? hideOff
                : undefined
            }
            onHideOff={setHideOff}
            onAdd={(id) => {
              setSaved(add(saved, rows, id));
              setAdded(id);
            }}
            onReset={() => setSaved(DEFAULT_LAYOUT[size])}
            onDiscard={
              discard &&
              (() => {
                discard();
                onDone();
              })
            }
            onDone={onDone}
          />,
          slot,
        )}
      <div
        className="mx-auto"
        data-preview={editing && size !== real ? size : undefined}
        style={{
          maxWidth: editing && size !== real ? PREVIEW[size] : undefined,
        }}
      >
        <div
          ref={grid}
          onClick={(e) => editing && e.target === e.currentTarget && onDone()}
          className={`relative grid [-webkit-touch-callout:none] pointer-coarse:select-none ${editing ? "[overflow-anchor:none]" : ""}`}
          style={{
            columnGap: GAP,
            gridTemplateColumns: columns
              .map((c) => `minmax(0, ${c.w}fr)`)
              .join(" "),
            gridTemplateRows: `repeat(${total}, ${ROW}px)`,
            marginBottom: sticky.size ? -GAP : undefined,
          }}
        >
          <div
            ref={probe}
            aria-hidden="true"
            className="pointer-events-none invisible absolute w-0"
            style={{
              height: `calc(100dvh - ${TOP} - 1rem)`,
            }}
          />
          {!columns.length && (
            <div className="col-span-full row-span-12 flex flex-col items-center gap-3 py-8 text-sm text-zinc-500">
              No widgets selected.
              <button
                type="button"
                onClick={() => setSaved(DEFAULT_LAYOUT[size])}
                className="glass-gear flex h-11 cursor-pointer items-center gap-1.5 px-4 font-semibold text-zinc-100"
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                Reset to default
              </button>
            </div>
          )}
          {editing && (
            <Splits columns={saved} onDraft={setDraft} onSave={setSaved} />
          )}
          {(Object.keys(WIDGETS) as WidgetId[]).flatMap((id, n) => {
            const spot = placed.get(id);
            const col = columns.findIndex((c) =>
              c.tiles.some((t) => t.id === id),
            );
            if (col < 0 || hidden(id)) return [];
            return [
              <Tile
                key={id}
                id={id}
                index={n}
                col={col}
                spot={spot}
                lift={lift.get(id) ?? null}
                tall={stretch.get(id) ?? null}
                push={push.get(id)}
                fixed={fixed.get(id) != null}
                editing={editing}
                moving={active?.id === id && active.kind === "move"}
                held={active?.id === id}
                render={off[id] ? null : tiles[id]}
                cell={(el) => {
                  if (el) cells.current.set(id, el);
                  else cells.current.delete(id);
                }}
                card={(el) => void (el && cards.current.set(id, el))}
                content={(el) => {
                  if (el) contents.current.set(id, el);
                  else contents.current.delete(id);
                }}
                onPress={(kind, e) => begin(kind, id, e)}
                onRemove={() => setSaved(remove(saved, id))}
                onAuto={() => setSaved(resize(saved, id, null))}
                onSplit={
                  editing && !active && below.has(id)
                    ? (e) => share([id, below.get(id)!], e)
                    : null
                }
                edges={editing && !active && spot ? edges(saved, id) : []}
                onEdge={(edge, e) => spread(id, edge, e)}
                onPin={() => setSaved(anchor(saved, placed, id, !spot?.pinned))}
              />,
            ];
          })}
        </div>
      </div>
    </>
  );
};
