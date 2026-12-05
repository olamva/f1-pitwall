import type { ReactNode } from "react";
import {
  earliestClinch,
  type Championship,
  type Earliest,
  type Standing,
  type Upcoming,
} from "../../shared/clinch.ts";
import { reach } from "../../shared/fight.ts";
import { DriverHover } from "../DriverCard.tsx";
import { TeamHover } from "../TeamCard.tsx";
import { TeamLogo } from "../TeamLogo.tsx";
import type { Who } from "./derive.ts";

const HOVER = { drivers: DriverHover, constructors: TeamHover };

export const Logo = ({ id, who }: { id: string; who: Map<string, Who> }) => (
  <TeamLogo team={who.get(id)?.team ?? id} className="block h-4 w-6 shrink-0" />
);

export interface Column {
  label: string;
  cell: (s: Standing, i: number) => ReactNode;
  muted?: boolean;
  left?: boolean;
}

interface StandingTableProps {
  champ: Championship;
  rows: Standing[];
  first: number;
  alive?: string[];
  who: Map<string, Who>;
  columns: Column[];
}

export const StandingTable = ({
  champ,
  rows,
  first,
  alive,
  who,
  columns,
}: StandingTableProps) => {
  const Hover = HOVER[champ];
  return (
    <table className="tabular w-full text-xs sm:text-sm">
      <thead className="text-left text-xs text-zinc-500">
        <tr>
          <th className="w-8 pb-2">Pos</th>
          <th className="pb-2">{champ === "drivers" ? "Driver" : "Team"}</th>
          {columns.map((c) => (
            <th
              key={c.label}
              className={`pb-2 ${c.left ? "pl-4" : "pl-2 text-right"}`}
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="*:border-t *:border-zinc-800">
        {rows.map((s, i) => (
          <tr
            key={s.id}
            className={!alive || alive.includes(s.id) ? "" : "opacity-40"}
          >
            <td className="py-2 font-semibold">{first + i}</td>
            <td className="py-2">
              <Hover id={s.id} className="flex w-fit items-center gap-2">
                <Logo id={s.id} who={who} />
                <span className="whitespace-nowrap">
                  {who.get(s.id)?.name ?? s.id}
                </span>
              </Hover>
            </td>
            {columns.map((c) => (
              <td
                key={c.label}
                className={`py-2 ${c.left ? "pl-4" : "pl-2 text-right"} ${c.muted ? "text-zinc-400" : ""}`}
              >
                {c.cell(s, i)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const earliestText = (e: Earliest, events: Upcoming[], won: string): string =>
  e.state === "clinched"
    ? won
    : e.state === "eliminated"
      ? "Out of contention"
      : e.state === "last-race-only"
        ? "Only on a tiebreaker"
        : events[e.index]!.name.replace("Grand Prix", "GP");

interface ContendersProps {
  champ: Championship;
  table: Standing[];
  events: Upcoming[];
  alive: string[];
  who: Map<string, Who>;
  base: number;
  done: number;
  gain: number;
}

export const Contenders = ({
  champ,
  table,
  events,
  alive,
  who,
  base,
  done,
  gain,
}: ContendersProps) => {
  const place = done ? `P${done + 1}` : "";
  const label = place || (champ === "drivers" ? "Champion" : "Champions");
  const from = Math.max(
    0,
    table.findIndex((s) => alive.includes(s.id)),
  );
  const columns: Column[] = [
    { label: "Pts", cell: (s) => s.points },
    { label: "Max", cell: (s) => s.points + gain, muted: true },
    {
      label: "Range",
      muted: true,
      cell: (s) => {
        const [hi, lo] = reach(table, events, s.id, champ).map((p) => p + base);
        return hi === lo ? `P${hi}` : `P${hi}–P${lo}`;
      },
    },
  ];
  if (events.length > 1)
    columns.push({
      label: `Earliest ${place || "title"}`,
      left: true,
      muted: true,
      cell: (s) =>
        earliestText(
          earliestClinch(table, events, s.id, champ, done - base),
          events,
          label,
        ),
    });
  return (
    <StandingTable
      champ={champ}
      rows={table.slice(from, from + 10)}
      first={base + from + 1}
      alive={alive}
      who={who}
      columns={columns}
    />
  );
};
