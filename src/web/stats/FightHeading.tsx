import { useMemo, useState, type Ref } from "react";
import type { Championship, Standing, Upcoming } from "../../shared/clinch.ts";
import { fights, settled, split, type Fight } from "../../shared/fight.ts";

export const usePosition = (
  table: Standing[],
  events: Upcoming[],
  champ: Championship,
) => {
  const won = useMemo(
    () => settled(table, events, champ),
    [table, events, champ],
  );
  const options = useMemo(
    () => fights(table, events, champ),
    [table, events, champ],
  );
  const [chosen, setChosen] = useState(won);
  const fight = options.find((f) => f.at === chosen) ?? options[0];
  const done = fight?.at ?? won;
  const base = useMemo(
    () => split(table, events, champ, done),
    [table, events, champ, done],
  );
  const rest = useMemo(() => table.slice(base), [table, base]);
  const alive = fight?.ids ?? [];
  return { won, base, options, fight, done, setChosen, rest, alive };
};

export const usePair = (alive: string[]) => {
  const [a, setFocus] = useState("");
  const [b, setRival] = useState("");
  const focus = alive.includes(a) ? a : (alive[0] ?? "");
  const rival =
    b !== focus && alive.includes(b)
      ? b
      : (alive.find((id) => id !== focus) ?? "");
  return { focus, rival, setFocus, setRival };
};

export const label = ({ at, to }: Fight) =>
  at ? `P${at + 1}${to > at ? `–P${to + 1}` : ""}` : "the title";

interface FightHeadingProps {
  options: Fight[];
  fight: Fight;
  onChange: (n: number) => void;
  gain: number;
  events: number;
  ref: Ref<HTMLDivElement>;
}

export const FightHeading = ({
  options,
  fight,
  onChange,
  gain,
  events,
  ref,
}: FightHeadingProps) => (
  <div
    ref={ref}
    className="flex scroll-mt-3 flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1 pt-2"
  >
    <h2 className="font-f1 flex flex-wrap items-center gap-x-3 gap-y-2 text-xl font-bold sm:text-2xl">
      The fight for
      {options.length > 1 ? (
        <span className="relative inline-flex">
          <select
            aria-label="Position"
            value={fight.at}
            onChange={(e) => onChange(Number(e.target.value))}
            className="glass-control cursor-pointer px-3 py-1"
            style={{ color: "transparent" }}
          >
            {options.map((f) => (
              <option key={f.at} value={f.at}>
                {f.at ? label(f) : "The Title"}
              </option>
            ))}
          </select>
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-3.25 flex items-center"
          >
            {label(fight)}
          </span>
        </span>
      ) : (
        ` ${label(fight)}`
      )}
    </h2>
    <p className="font-f1 flex items-center gap-2 uppercase">
      <span className="tabular text-3xl leading-none font-black sm:text-4xl">
        {gain}
      </span>
      <span className="text-[10px] leading-tight font-bold tracking-[0.15em] text-zinc-400 sm:text-xs">
        pts left
        <br />
        {events} {events === 1 ? "event" : "events"}
      </span>
    </p>
  </div>
);
