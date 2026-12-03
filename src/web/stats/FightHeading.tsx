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
  ref: Ref<HTMLDivElement>;
}

export const FightHeading = ({
  options,
  done,
  onChange,
  ref,
}: FightHeadingProps) => (
  <div
    ref={ref}
    className="flex scroll-mt-3 flex-wrap items-center justify-between gap-2 px-1 pt-2"
  >
    <h2 className="font-f1 text-lg font-bold">
      {done ? `The fight for P${done + 1}` : "The title fight"}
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
);
