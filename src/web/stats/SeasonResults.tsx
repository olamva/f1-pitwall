import { ArrowRight } from "lucide-react";
import type { Classified, Season } from "../../shared/season.ts";
import { Flag } from "../Flag.tsx";
import { Hint } from "../Hint.tsx";
import { ink } from "../ink.ts";
import { METALS } from "../Podium.tsx";

export const SHORT: Record<string, string> = {
  "Did not start": "DNS",
  Disqualified: "DSQ",
};

interface PlaceProps {
  label: string;
  result: Classified | undefined;
  quali: number | undefined;
  pitLane: boolean;
  sprint: boolean;
}

const Place = ({ label, result, quali, pitLane, sprint }: PlaceProps) => {
  const start = pitLane ? "PLS" : result?.grid || quali;
  const place = typeof start === "number" ? start : 0;
  const penalty = quali && place > quali ? place - quali : 0;
  return (
    <span className="font-f1 flex w-full flex-wrap items-center justify-between gap-x-0.5 text-[10px] font-bold">
      <span className="text-zinc-100 uppercase">{label}</span>
      <span className="ml-auto flex items-center text-xs">
        {penalty > 0 && (
          <span className="mr-px rounded bg-[#e10600] px-0.5 text-[9px] tracking-tighter text-white">
            +{penalty}
          </span>
        )}
        {start && (
          <>
            <span
              className={place > (sprint ? 8 : 10) ? "text-zinc-500" : ""}
              style={{ color: ink(METALS[place - 1]) }}
            >
              {start}
            </span>
            <ArrowRight aria-hidden className="size-3 text-zinc-100" />
          </>
        )}
        <span
          className={result?.points ? "" : "text-zinc-500"}
          style={{ color: ink(METALS[(result?.position ?? 0) - 1]) }}
        >
          {result ? (result.position ?? SHORT[result.status] ?? "DNF") : "–"}
        </span>
      </span>
    </span>
  );
};

interface SeasonResultsProps {
  season: Season;
  driver?: string;
  team?: string;
}

export const SeasonResults = ({ season, driver, team }: SeasonResultsProps) => {
  const standing = (id: string) =>
    season.driverStandings.findIndex((d) => d.id === id) >>> 0;
  const code = (id: string) =>
    season.drivers.find((d) => d.id === id)?.code ?? id.slice(0, 3);
  const entries = (rows: Classified[]) =>
    driver
      ? [{ driver, result: rows.find((r) => r.driver === driver) }]
      : rows
          .filter((r) => r.team === team)
          .sort((a, b) => standing(a.driver) - standing(b.driver))
          .map((r) => ({ driver: r.driver, result: r }));
  const weekends = season.rounds
    .map((round) => ({
      round,
      sessions: (
        [
          ["Race", season.races, season.qualifying],
          ["Sprint", season.sprints, season.sprintQualifying],
        ] as const
      ).flatMap(([name, all, qualifying]) => {
        const rows = all.find((s) => s.round === round.round)?.results;
        const grid = qualifying.find((s) => s.round === round.round)?.results;
        return rows
          ? [
              {
                name,
                entries: entries(rows).map((e) => ({
                  ...e,
                  pitLane: e.result?.grid === 0 && rows.some((r) => r.grid),
                  quali: grid?.find((r) => r.driver === e.driver)?.position,
                })),
              },
            ]
          : [];
      }),
    }))
    .filter((weekend) => weekend.sessions.length);
  if (
    !weekends.some((w) =>
      w.sessions.some((s) => s.entries.some((e) => e.result)),
    )
  )
    return null;
  return (
    <section className="bg-surface rounded-xl p-3 sm:p-4">
      <h3 className="font-f1 mb-2 text-xs tracking-wider text-zinc-400 uppercase">
        {season.year} results
      </h3>
      <ol className="tabular grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-1">
        {weekends.map(({ round, sessions }) => (
          <li key={round.round} className="rounded-md bg-zinc-800/60">
            <Hint
              label={round.name}
              text={sessions
                .flatMap((s) =>
                  s.entries.map(
                    (e) =>
                      `${s.name}${driver ? "" : ` ${code(e.driver)}`}: ${e.result?.status ?? "Did not race"}`,
                  ),
                )
                .join("\n")}
              className="flex h-full flex-col items-center gap-1 px-1 py-1.5 *:mr-0"
            >
              <Flag country={round.country} />
              {sessions.map((s) => [
                !driver && sessions.length > 1 && (
                  <span
                    key={s.name}
                    className="font-f1 w-full text-[9px] font-bold tracking-wider text-zinc-500 uppercase"
                  >
                    {s.name}
                  </span>
                ),
                ...s.entries.map((e) => (
                  <Place
                    key={`${s.name}-${e.driver}`}
                    label={driver ? s.name : code(e.driver)}
                    result={e.result}
                    quali={e.quali}
                    pitLane={e.pitLane}
                    sprint={s.name === "Sprint"}
                  />
                )),
              ])}
            </Hint>
          </li>
        ))}
      </ol>
    </section>
  );
};
