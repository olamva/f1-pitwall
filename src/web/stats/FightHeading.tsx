import { useMemo, useState, type Ref } from "react";
import {
  fights,
  settled,
  type Championship,
  type Standing,
  type Upcoming,
} from "../../shared/clinch.ts";
import { Tabs } from "../Tabs.tsx";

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
  const done = options.includes(chosen) ? chosen : (options[0] ?? won);
  return { won, options, done, setChosen };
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

interface FightHeadingProps {
  options: number[];
  done: number;
  onChange: (n: number) => void;
  gain: number;
  events: number;
  ref: Ref<HTMLDivElement>;
}

export const FightHeading = ({
  options,
  done,
  onChange,
  gain,
  events,
  ref,
}: FightHeadingProps) => (
  <div
    ref={ref}
    className="flex scroll-mt-3 flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1 pt-2"
  >
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="font-f1 text-xl font-bold sm:text-2xl">
        The fight for
        {options.length < 2 && ` ${done ? `P${done + 1}` : "the title"}`}
      </h2>
      {options.length > 1 && (
        <Tabs
          items={options.map((n) => `P${n + 1}`)}
          value={`P${done + 1}`}
          onChange={(p) => onChange(Number(p.slice(1)) - 1)}
          small
        />
      )}
    </div>
    <p className="font-f1 flex items-baseline gap-2 uppercase">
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
