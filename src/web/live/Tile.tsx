import { Minus, Pin, WandSparkles } from "lucide-react";
import { useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { Hint } from "../Hint.tsx";
import { GAP, ROW, type Edge, type Spot } from "./layout.ts";
import { WIDGETS, type WidgetId } from "./widgets.ts";

export const TOP = "var(--tile-top, var(--top-bar))";
const DOUBLE_TAP = 350;
let tap = { id: "", at: 0 };

type Bind = (el: HTMLDivElement | null) => void;

const place = (
  col: number,
  spot: Spot | undefined,
  lift: number | null,
  fixed: boolean,
  push: number,
): CSSProperties =>
  spot
    ? {
        transform: push ? `translateY(${push}px)` : undefined,
        marginBottom: Math.min(0, push) || undefined,
        gridColumn: `${spot.col + 1} / span ${spot.span}`,
        gridRow: `${spot.top + 1} / ${lift === null ? `span ${spot.height}` : -1}`,
        paddingBottom: GAP,
        ...(lift !== null && {
          position: "sticky",
          top: `calc(${TOP} + ${spot.top * ROW - lift}px)`,
          alignSelf: "start",
          height: fixed ? spot.height * ROW : undefined,
        }),
      }
    : { gridColumn: col + 1 };

const layer = (spot: Spot | undefined, editing: boolean) => {
  if (!spot) return "absolute inset-x-0 top-0";
  if (!spot.pinned) return "relative";
  return editing
    ? "pointer-events-none relative z-[19] bg-zinc-950 *:pointer-events-auto"
    : `relative z-[19] bg-zinc-950 ${spot.top ? "" : "pinned-top"}`;
};

interface TileProps {
  id: WidgetId;
  index: number;
  col: number;
  spot: Spot | undefined;
  lift: number | null;
  tall: number | null;
  push: number | undefined;
  fixed: boolean;
  editing: boolean;
  moving: boolean;
  held: boolean;
  render: (() => ReactNode) | null;
  cell: Bind;
  card: Bind;
  content: Bind;
  onPress: (kind: "move" | "size", e: PointerEvent<HTMLElement>) => void;
  onRemove: () => void;
  onAuto: () => void;
  onSplit: ((e: PointerEvent<HTMLElement>) => void) | null;
  edges: Edge[];
  onEdge: (edge: Edge, e: PointerEvent<HTMLElement>) => void;
  onPin: () => void;
}

const PinButton = ({
  id,
  pinned,
  onPin,
}: Pick<TileProps, "id" | "onPin"> & { pinned: boolean }) => (
  <button
    type="button"
    aria-label={`${pinned ? "Unpin" : "Pin"} ${WIDGETS[id].title}`}
    aria-pressed={pinned}
    onPointerDown={(e) => e.stopPropagation()}
    onClick={onPin}
    className={`absolute -top-2.5 -right-2.5 z-20 grid size-7 cursor-pointer place-items-center rounded-full text-white shadow-md transition-opacity after:absolute after:-inset-2.5 focus-visible:opacity-100 ${pinned ? "bg-[#e10600]" : "light:bg-zinc-400 bg-zinc-500 opacity-0 group-hover/tile:opacity-100 pointer-coarse:opacity-100"}`}
  >
    <Pin aria-hidden="true" className="size-4" strokeWidth={2.5} />
  </button>
);

export const Tile = ({
  id,
  index,
  col,
  spot,
  lift,
  tall,
  push,
  fixed,
  editing,
  moving,
  held,
  render,
  cell,
  card,
  content,
  onPress,
  onRemove,
  onAuto,
  onSplit,
  edges,
  onEdge,
  onPin,
}: TileProps) => (
  <div
    ref={cell}
    onPointerDown={(e) => !editing && onPress("move", e)}
    data-held={held}
    className={`group/tile min-w-0 has-[.map-fullscreen]:z-50 data-[held=true]:z-30 ${layer(spot, editing)}`}
    style={{
      ...place(col, spot, lift, fixed, push ?? 0),
    }}
  >
    {moving && (
      <div className="absolute inset-x-0 top-0 bottom-4 rounded-xl border-2 border-dashed border-zinc-600 bg-zinc-500/10" />
    )}
    <div
      ref={card}
      className={`relative ${spot && (fixed || editing) ? "h-full" : ""} ${moving ? "z-30 scale-[1.03] rounded-xl shadow-2xl transition-[scale]" : editing && !held ? "jiggle" : ""}`}
      style={
        editing
          ? {
              animationDelay: `${-index * 0.09}s, ${-index * 0.13}s`,
              animationDuration: `${0.14 + ((index % 3) - 1) * 0.025}s, ${0.18 - ((index % 3) - 1) * 0.025}s`,
            }
          : undefined
      }
    >
      <div
        ref={content}
        data-fill={fixed || tall !== null || undefined}
        inert={editing}
        className={fixed ? "h-full" : undefined}
        style={tall === null ? undefined : { height: tall }}
      >
        {render ? (
          render()
        ) : (
          <section className="bg-surface flex h-full flex-col justify-center rounded-xl p-4 text-center">
            <h2 className="font-f1 text-sm font-bold tracking-wider uppercase">
              {WIDGETS[id].title}
            </h2>
            <p className="text-sm text-zinc-400">{WIDGETS[id].only}</p>
          </section>
        )}
      </div>
      {editing && (
        <div
          onPointerDown={(e) => onPress("move", e)}
          className={`absolute inset-0 z-10 rounded-xl ${moving ? "cursor-grabbing" : "cursor-grab"}`}
        />
      )}
    </div>
    <Controls
      id={id}
      shown={editing && !moving}
      spot={spot}
      edges={edges}
      onEdge={onEdge}
      onPin={onPin}
      onRemove={onRemove}
    />
    <Split onSplit={onSplit} />
    <Handle
      id={id}
      shown={editing && !moving && !!spot}
      auto={!fixed}
      onPress={onPress}
      onAuto={onAuto}
    />
  </div>
);

const Controls = ({
  id,
  shown,
  spot,
  edges,
  onEdge,
  onPin,
  onRemove,
}: Pick<
  TileProps,
  "id" | "spot" | "edges" | "onEdge" | "onPin" | "onRemove"
> & { shown: boolean }) => (
  <>
    {edges.map((edge) => (
      <Hint
        key={edge}
        label="Drag to span columns"
        className={`absolute top-[calc(50%-8px)] z-20 h-16 w-6 -translate-y-1/2 ${edge === "left" ? "left-0" : "right-0"}`}
      >
        <span
          role="presentation"
          onPointerDown={(e) => onEdge(edge, e)}
          className="absolute inset-0 grid cursor-ew-resize touch-none place-items-center"
        >
          <span className="light:bg-zinc-400 h-10 w-[5px] rounded-full bg-zinc-500 drop-shadow" />
        </span>
      </Hint>
    ))}
    {shown && (
      <>
        <PinButton id={id} pinned={!!spot?.pinned} onPin={onPin} />
        <button
          type="button"
          aria-label={`Remove ${WIDGETS[id].title}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onRemove}
          className="light:bg-zinc-400 absolute -top-2.5 -left-2.5 z-20 grid size-7 cursor-pointer place-items-center rounded-full bg-zinc-500 text-white shadow-md after:absolute after:-inset-2.5"
        >
          <Minus aria-hidden="true" className="size-4" strokeWidth={3} />
        </button>
      </>
    )}
  </>
);

const Split = ({ onSplit }: Pick<TileProps, "onSplit">) =>
  onSplit && (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Drag to resize the widgets"
      onPointerDown={onSplit}
      className="group absolute inset-x-0 bottom-0 z-20 cursor-row-resize touch-none"
      style={{ height: GAP }}
    >
      <Hint
        label="Drag to resize the widgets"
        className="flex h-full items-center justify-center"
      >
        <span className="light:bg-zinc-500 h-1.5 w-12 rounded-full bg-zinc-400 opacity-0 transition-opacity group-hover:opacity-100 group-active:opacity-100 pointer-coarse:opacity-100" />
      </Hint>
    </div>
  );

interface HandleProps {
  id: WidgetId;
  shown: boolean;
  auto: boolean;
  onPress: TileProps["onPress"];
  onAuto: () => void;
}

const Handle = ({ id, shown, auto, onPress, onAuto }: HandleProps) => {
  const [taps, setTaps] = useState(0);
  return (
    shown &&
    WIDGETS[id].height !== "content" && (
      <Hint
        label="Drag to resize"
        text={
          auto
            ? "The height is automatic."
            : "Double-tap to use automatic height."
        }
        className="absolute right-0 bottom-0 z-20 size-20"
      >
        <span
          role="presentation"
          onPointerDown={(e) => onPress("size", e)}
          onPointerUp={(e) => {
            if (tap.id === id && e.timeStamp - tap.at < DOUBLE_TAP) {
              onAuto();
              setTaps((n) => n + 1);
            }
            tap = { id, at: e.timeStamp };
          }}
          className="absolute inset-0 cursor-nwse-resize touch-none"
        >
          {auto && (
            <span
              key={taps}
              className="light:bg-zinc-400 animate-pop absolute right-10 bottom-5 flex items-center gap-1 rounded-full bg-zinc-500 py-0.5 pr-2 pl-1.5 text-[11px] font-bold tracking-wide text-white uppercase shadow-md"
            >
              <WandSparkles aria-hidden="true" className="size-3" />
              Auto
            </span>
          )}
          <span className="light:border-zinc-400 absolute right-1 bottom-5 size-7 rounded-br-xl border-r-[5px] border-b-[5px] border-zinc-500 drop-shadow" />
        </span>
      </Hint>
    )
  );
};
