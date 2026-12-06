import {
  useEffect,
  useLayoutEffect,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Hint } from "../Hint.tsx";
import { claim } from "../Swipe.tsx";
import { GAP, same, widen, type Column } from "./layout.ts";
import { TOP } from "./Tile.tsx";

interface SplitsProps {
  columns: Column[];
  onDraft: (columns: Column[] | null) => void;
  onSave: (columns: Column[]) => void;
}

export const track = (
  event: ReactPointerEvent<HTMLElement>,
  columns: Column[],
  next: (e: PointerEvent) => Column[],
  onDraft: SplitsProps["onDraft"],
  onSave: SplitsProps["onSave"],
) => {
  if (event.button !== 0) return;
  event.preventDefault();
  const bar = event.currentTarget;
  let last = columns;
  bar.setPointerCapture(event.pointerId);
  const moved = (e: PointerEvent) => {
    claim(e);
    const now = next(e);
    if (same(now, last)) return;
    last = now;
    onDraft(now);
  };
  const ended = (e: PointerEvent) => {
    bar.removeEventListener("pointermove", moved);
    bar.removeEventListener("pointerup", ended);
    bar.removeEventListener("pointercancel", ended);
    if (e.type === "pointerup" && last !== columns) onSave(last);
    onDraft(null);
  };
  bar.addEventListener("pointermove", moved);
  bar.addEventListener("pointerup", ended);
  bar.addEventListener("pointercancel", ended);
};

const open = (bar: Element, tiles: Element[]) => {
  const { left, right, top, bottom } = bar.getBoundingClientRect();
  const end = Math.min(bottom, innerHeight);
  const cuts = tiles
    .map((t) => t.getBoundingClientRect())
    .filter((r) => r.left < right - 1 && r.right > left + 1)
    .toSorted((a, b) => a.top - b.top);
  let at = Math.max(top, 0);
  let best = [at, at];
  for (const r of [...cuts, { top: end, bottom: end }]) {
    const stop = Math.min(r.top, end);
    if (stop - at > best[1]! - best[0]!) best = [at, stop];
    at = Math.max(at, r.bottom);
  }
  return best;
};

export const Splits = ({ columns, onDraft, onSave }: SplitsProps) => {
  const [first, setFirst] = useState<HTMLDivElement | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const read = () => {
    const grid = first?.parentElement;
    if (!grid) return;
    const tiles = [...grid.querySelectorAll(":scope > [data-held]")];
    grid
      .querySelectorAll<HTMLElement>(
        ":scope > div > [aria-orientation=vertical]",
      )
      .forEach((bar) => {
        const [top, bottom] = open(bar, tiles);
        bar.style.setProperty("--split-top", `${top}px`);
        bar.style.setProperty("--split-bottom", `${bottom}px`);
      });
  };

  useLayoutEffect(read);

  useLayoutEffect(() => {
    const grid = first?.parentElement;
    if (!grid) return;
    const observer = new ResizeObserver(read);
    observer.observe(grid);
    addEventListener("scroll", read, { passive: true });
    addEventListener("resize", read);
    return () => {
      observer.disconnect();
      removeEventListener("scroll", read);
      removeEventListener("resize", read);
    };
  }, [first]);

  useEffect(() => {
    const bar =
      hover !== null &&
      first?.parentElement?.querySelectorAll("[role=separator]")[hover];
    if (!bar) return;
    const moved = (e: PointerEvent) => {
      const r = bar.getBoundingClientRect();
      if (e.buttons) return;
      if (
        e.clientX < r.left ||
        e.clientX >= r.right ||
        e.clientY < r.top ||
        e.clientY >= r.bottom
      )
        setHover(null);
    };
    addEventListener("pointermove", moved);
    return () => removeEventListener("pointermove", moved);
  }, [hover, first]);

  const begin = (col: number, event: ReactPointerEvent<HTMLElement>) => {
    const bar = event.currentTarget;
    track(
      event,
      columns,
      (e) => {
        const box = bar.parentElement!.parentElement!.getBoundingClientRect();
        return widen(columns, box.width, col, e.clientX - box.left - GAP / 2);
      },
      onDraft,
      onSave,
    );
  };

  return columns.slice(1).map((_, i) => (
    <div
      key={`split-${i}`}
      ref={i ? undefined : setFirst}
      className="relative"
      style={{ gridColumn: i + 1, gridRow: "1 / -1" }}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Drag to resize the columns"
        onPointerDown={(e) => begin(i, e)}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}
        className="group absolute inset-y-0 left-full cursor-col-resize touch-none"
        style={{ width: GAP }}
      >
        <Hint label="Drag to resize the columns" className="h-full">
          <span
            className={`light:bg-zinc-500 fixed h-12 w-1.5 rounded-full bg-zinc-400 transition-opacity group-active:opacity-100 pointer-coarse:opacity-100 ${hover === i ? "" : "opacity-0"}`}
            style={{
              marginLeft: GAP / 2 - 3,
              top: `calc((max(var(--split-top), ${TOP}) + min(var(--split-bottom), 100dvh)) / 2 - 1.5rem)`,
            }}
          />
        </Hint>
      </div>
    </div>
  ));
};
