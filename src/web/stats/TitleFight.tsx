import { Fragment, useMemo, useRef } from "react";
import { Hint } from "../Hint.tsx";
import {
  clinchMatrix,
  constructorNeeds,
  lockMatrix,
  finishesAtLeast,
  finishesAtMost,
  maxGain,
  OUTSIDE,
  othersAfterWin,
  outscoreBy,
  tieBreak,
  type Cell,
  type Championship,
  type Finish,
  type Standing,
  type Upcoming,
} from "../../shared/clinch.ts";
import { reach } from "../../shared/fight.ts";
import { pointsFor } from "../../shared/points.ts";
import type { Season } from "../../shared/season.ts";
import { Pick } from "../Pick.tsx";
import { Champion } from "./Champion.tsx";
import { Contenders } from "./Contenders.tsx";
import { Faceoff } from "./Faceoff.tsx";
import { FightHeading, label, usePair, usePosition } from "./FightHeading.tsx";
import { Lineup } from "./Lineup.tsx";
import { lockKeys, OPEN } from "./locks.ts";
import { Level, Margin } from "./Margin.tsx";
import { Simulator } from "./Simulator.tsx";
import type { Who } from "./derive.ts";

interface TitleFightProps {
  champ: Championship;
  season: Season;
  table: Standing[];
  events: Upcoming[];
  who: Map<string, Who>;
}

interface MatrixProps {
  table: Standing[];
  events: Upcoming[];
  focus: string;
  rival: string;
  who: Map<string, Who>;
  prize: string;
  slack: number;
  base?: number;
  worst?: number;
}

const pos = (p: number | null) =>
  p === null ? "P11+ / DNF" : p === OUTSIDE ? "P11+" : `P${p}`;

const STYLE: Record<NonNullable<Cell>, string> = {
  clinched: "bg-emerald-600 font-semibold text-white",
  "rival-out": "bg-emerald-950 text-emerald-300",
  open: OPEN,
  out: "bg-red-950 text-red-300 light:bg-red-900 light:text-white",
};

const list = (items: string[]) =>
  items.length > 2
    ? `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`
    : items.join(" and ");

const Matrix = ({
  table,
  events,
  focus,
  rival,
  who,
  prize,
  slack,
  base = 0,
  worst,
}: MatrixProps) => {
  const m = useMemo(
    () => clinchMatrix(table, events, focus, rival, slack),
    [table, events, focus, rival, slack],
  );
  const limits = useMemo(
    () => othersAfterWin(table, events, focus, rival),
    [table, events, focus, rival],
  );
  const locks = useMemo(
    () => (worst ? lockMatrix(table, events, focus, rival) : null),
    [table, events, focus, rival, worst],
  );
  const code = (id: string) => who.get(id)?.code ?? id;
  const [a, b] = [code(focus), code(rival)];
  const states = new Set(m.cells.flat());
  const gap =
    table.find((s) => s.id === focus)!.points -
    table.find((s) => s.id === rival)!.points;
  const margin = (mine: number | null, theirs: number) =>
    gap + pointsFor(events[0]!.kind, mine) - pointsFor(events[0]!.kind, theirs);
  const { keys, order, style, legend, found } = locks
    ? lockKeys(locks, base, worst!, a)
    : {
        keys: m.cells,
        order: ["clinched", "rival-out", "open", "out"],
        style: STYLE as Record<string, string>,
        legend: {
          clinched: `${a} secures ${prize}`,
          "rival-out": `${b} is out, ${a} needs other results`,
          open: "Still open",
          out: `${a} is out`,
        } as Record<string, string>,
        found: states.has("clinched") || states.has("rival-out"),
      };
  const present = new Set(keys.flat());
  if (!found)
    return (
      <p className="text-sm text-zinc-400">
        {who.get(focus)?.name ?? focus} cannot secure{" "}
        {worst ? `better than P${worst}` : prize} at the {events[0]!.name}.
      </p>
    );
  return (
    <div className="space-y-3">
      <div className="grid max-w-lg grid-cols-[auto_auto_repeat(11,minmax(0,1fr))] gap-0.5 text-[11px] tracking-tight">
        <span className="col-span-2" />
        <span className="col-span-11 pb-1 text-center text-[10px] tracking-wider text-zinc-500 uppercase">
          {b} finish
        </span>
        <span className="col-start-1 row-span-12 row-start-2 rotate-180 pl-1 text-center text-[10px] tracking-wider text-zinc-500 uppercase [writing-mode:vertical-rl]">
          {a} finish
        </span>
        <span />
        {m.theirs.map((t) => (
          <span
            key={t}
            className="pb-0.5 text-center text-[10px] text-zinc-500"
          >
            {t === OUTSIDE ? "P11+" : `P${t}`}
          </span>
        ))}
        {m.mine.map((mine, i) => (
          <Fragment key={String(mine)}>
            <span className="flex items-center justify-end pr-1 text-[10px] text-zinc-500">
              {mine === null ? "P11+" : `P${mine}`}
            </span>
            {keys[i]!.map((c, j) => {
              const n = margin(mine, m.theirs[j]!);
              return (
                <Hint
                  key={j}
                  label={
                    c === null
                      ? "Same finish position"
                      : `${a} ${pos(mine)}, ${b} ${pos(m.theirs[j]!)}: ${n < 0 ? `−${-n}` : n} ${Math.abs(n) === 1 ? "point" : "points"}`
                  }
                  text={c === null ? undefined : `${legend[c]}.`}
                  className={`tabular flex h-7 items-center justify-center rounded ${c === null ? "" : style[c]}`}
                >
                  {c === null ? "" : n < 0 ? `−${-n}` : n}
                </Hint>
              );
            })}
          </Fragment>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
        {order
          .filter((k) => present.has(k))
          .map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className={`size-3 rounded-sm ${style[k]}`} />
              {legend[k]}
            </span>
          ))}
      </div>
      {!slack &&
        !worst &&
        !limits.some((l) => l.from === null) &&
        states.has("rival-out") &&
        limits.length > 0 && (
          <p className="text-sm text-zinc-400">
            {`If ${a} wins, ${a} also needs ${list(limits.map((l) => `${code(l.id)} to finish P${l.from} or lower`))}.`}
          </p>
        )}
    </div>
  );
};

const pts = (n: number) => `${n} ${n === 1 ? "pt" : "pts"}`;

const Places = ({ list, empty }: { list: Finish[]; empty: string }) => (
  <span className="flex flex-wrap gap-x-3 text-xs text-zinc-400">
    {list.length
      ? list.map((f) => (
          <span key={f.best} className="whitespace-nowrap">
            {f.other ? `P${f.best} + P${f.other}` : `P${f.best}`}
          </span>
        ))
      : empty}
  </span>
);

const Needs = ({
  table,
  events,
  focus,
  rival,
  who,
  prize,
  slack,
}: MatrixProps) => {
  const all = useMemo(
    () => constructorNeeds(table, events, focus, rival, slack),
    [table, events, focus, rival, slack],
  );
  const needs = all.filter(
    (n, i) => n.need !== null && n.need !== all[i - 1]?.need,
  );
  const margins = useMemo(
    () => (slack ? null : outscoreBy(table, events, focus, rival)),
    [table, events, focus, rival, slack],
  );
  const [a, b] = [who.get(focus)?.name ?? focus, who.get(rival)?.name ?? rival];
  const [mine, theirs] = [focus, rival].map((id) =>
    table.find((s) => s.id === id)!,
  ) as [Standing, Standing];
  if (
    !slack &&
    events.length === 1 &&
    mine.points === theirs.points &&
    table.every(
      (s) =>
        s === mine ||
        s === theirs ||
        s.points + maxGain(events, "constructors") < mine.points,
    )
  )
    return (
      <Level
        ties={[
          [focus, rival],
          [rival, focus],
        ].map(([id, r]) => ({
          id: id!,
          rival: r!,
          tie: tieBreak(table, events, id!, r!),
        }))}
        who={who}
        prize={prize}
        event={events[0]!.name}
      />
    );
  if (!needs.length)
    return (
      <p className="text-sm text-zinc-400">
        {a} cannot secure {prize} at the {events[0]!.name}.
      </p>
    );
  return (
    <div>
      {margins && (
        <Margin
          margins={margins}
          focus={focus}
          who={who}
          prize={prize}
          event={events[0]!.name}
        />
      )}
      <table className="tabular mt-2 w-full text-sm">
        <thead className="text-left text-xs text-zinc-500">
          <tr>
            <th className="w-1/2 py-1 pr-4">{b} at most</th>
            <th className="w-1/2 py-1">{a} at least</th>
          </tr>
        </thead>
        <tbody>
          {needs.map((n) => (
            <tr key={n.rival} className="border-t border-zinc-800 align-top">
              <td className="py-1.5 pr-4">
                {pts(n.rival)}
                <Places
                  list={finishesAtMost(events[0]!.kind, n.rival)}
                  empty="No points"
                />
              </td>
              <td className="py-1.5">
                <span className="font-semibold text-emerald-400">
                  {pts(n.need!)}
                </span>
                <Places
                  list={n.need ? finishesAtLeast(events[0]!.kind, n.need) : []}
                  empty="Any finish"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

interface PickersProps {
  label: string;
  alive: string[];
  focus: string;
  rival: string;
  who: Map<string, Who>;
  onFocus: (id: string) => void;
  onRival: (id: string) => void;
}

const Pickers = ({
  label,
  alive,
  focus,
  rival,
  who,
  onFocus,
  onRival,
}: PickersProps) =>
  alive.length > 2 && (
    <div className="grid max-w-lg grid-cols-2 gap-3">
      <Pick
        label={label}
        value={focus}
        ids={alive}
        who={who}
        onChange={onFocus}
      />
      <Pick
        label="Against"
        value={rival}
        ids={alive.filter((id) => id !== focus)}
        who={who}
        onChange={onRival}
      />
    </div>
  );

export const TitleFight = ({
  champ,
  season,
  table: full,
  events,
  who,
}: TitleFightProps) => {
  const {
    won,
    base,
    options,
    fight,
    done,
    setChosen,
    rest: table,
    alive,
  } = usePosition(full, events, champ);
  const slack = done - base;
  const place = done ? `P${done + 1}` : "";
  const prize = place || "the title";
  const { focus, rival, setFocus, setRival } = usePair(alive);
  const gain = maxGain(events, champ);
  const nextRef = useRef<HTMLDivElement>(null);
  return (
    <div className="space-y-4">
      {won > 0 && (
        <Champion
          champ={champ}
          season={season}
          table={full}
          who={who}
          next={fight && label(fight)}
          onNext={() =>
            nextRef.current?.scrollIntoView({
              behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "auto"
                : "smooth",
            })
          }
        />
      )}
      {!won && !events.length && (
        <p className="text-zinc-400">The season is over.</p>
      )}
      {fight && (
        <>
          <FightHeading
            ref={nextRef}
            options={options}
            fight={fight}
            onChange={setChosen}
            gain={gain}
            events={events.length}
          />
          <section className="bg-surface rounded-xl p-3">
            <Lineup
              champ={champ}
              table={table}
              field={alive}
              who={who}
              gain={gain}
            />
            <Contenders
              champ={champ}
              table={table}
              events={events}
              alive={alive}
              who={who}
              base={base}
              done={done}
              gain={gain}
            />
          </section>
          {alive.length > 1 && (
            <section className="bg-surface space-y-3 rounded-xl p-3">
              <h2 className="font-f1 text-xs tracking-wider text-zinc-400 uppercase">
                What it takes at {events[0]!.name}
              </h2>
              <Faceoff
                focus={focus}
                rival={rival}
                table={table}
                who={who}
                gain={gain}
                cars={champ === "constructors"}
              />
              <Pickers
                label={
                  !place
                    ? "Title for"
                    : champ === "drivers"
                      ? "Driver"
                      : `${place} for`
                }
                alive={alive}
                focus={focus}
                rival={rival}
                who={who}
                onFocus={setFocus}
                onRival={setRival}
              />
              {champ === "drivers" ? (
                <Matrix
                  table={table}
                  events={events}
                  focus={focus}
                  rival={rival}
                  who={who}
                  prize={prize}
                  slack={slack}
                  base={base}
                  worst={
                    done
                      ? reach(table, events, focus, champ)[1] + base
                      : undefined
                  }
                />
              ) : (
                <Needs
                  table={table}
                  events={events}
                  focus={focus}
                  rival={rival}
                  who={who}
                  prize={prize}
                  slack={slack}
                />
              )}
            </section>
          )}
          <Simulator
            champ={champ}
            table={table}
            events={events}
            contenders={alive}
            who={who}
            prize={prize}
            settled={base}
            slack={slack}
          />
        </>
      )}
    </div>
  );
};
