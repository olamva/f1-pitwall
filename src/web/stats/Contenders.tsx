import {
  earliestClinch,
  type Championship,
  type Earliest,
  type Standing,
  type Upcoming,
} from "../../shared/clinch.ts";
import { DriverHover } from "../DriverCard.tsx";
import { TeamHover } from "../TeamCard.tsx";
import { TeamLogo } from "../TeamLogo.tsx";
import type { Who } from "./derive.ts";

const HOVER = { drivers: DriverHover, constructors: TeamHover };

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
  done: number;
  gain: number;
}

export const Contenders = ({
  champ,
  table,
  events,
  alive,
  who,
  done,
  gain,
}: ContendersProps) => {
  const Hover = HOVER[champ];
  const place = done ? `P${done + 1}` : "";
  const won = place || (champ === "drivers" ? "Champion" : "Champions");
  const early = events.length > 1;
  return (
    <table className="tabular w-full text-xs sm:text-sm">
      <thead className="text-left text-xs text-zinc-500">
        <tr>
          <th className="w-8 pb-2">Pos</th>
          <th className="pb-2">{champ === "drivers" ? "Driver" : "Team"}</th>
          <th className="pb-2 pl-2 text-right">Pts</th>
          <th className="pb-2 pl-2 text-right">Max</th>
          {early && <th className="pb-2 pl-4">Earliest {place || "title"}</th>}
        </tr>
      </thead>
      <tbody className="*:border-t *:border-zinc-800">
        {table.slice(0, 10).map((s, i) => (
          <tr key={s.id} className={alive.includes(s.id) ? "" : "opacity-40"}>
            <td className="py-2 font-semibold">{done + i + 1}</td>
            <td className="py-2">
              <Hover id={s.id} className="flex w-fit items-center gap-2">
                <TeamLogo
                  team={who.get(s.id)?.team ?? s.id}
                  className="block h-4 w-6"
                />
                <span className="whitespace-nowrap">
                  {who.get(s.id)?.name ?? s.id}
                </span>
              </Hover>
            </td>
            <td className="py-2 pl-2 text-right">{s.points}</td>
            <td className="py-2 pl-2 text-right text-zinc-400">
              {s.points + gain}
            </td>
            {early && (
              <td className="py-2 pl-4 text-zinc-400">
                {earliestText(
                  earliestClinch(table, events, s.id, champ),
                  events,
                  won,
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
};
