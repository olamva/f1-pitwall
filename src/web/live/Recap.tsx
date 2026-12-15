import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { Calendar, Season } from "../../shared/season.ts";
import { useJson } from "../api.ts";
import { useFavourite } from "../favourite.ts";
import { Flag } from "../Flag.tsx";
import { Loading } from "../Loading.tsx";
import { Spoiler } from "../Spoiler.tsx";
import { KINDS } from "../spoilers.ts";
import { Countdown } from "./Countdown.tsx";
import { offSeason, raceAt, recap, standing, startAt } from "./recap.ts";
import {
  ChampionSlide,
  Facts,
  LABEL,
  Stat,
  Tag,
  TeamSlide,
  TeamTitle,
} from "./RecapSlides.tsx";

const DAY = 86_400_000;

const date = (ms: number) =>
  new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });

interface RoadProps {
  season: Season;
  next: Calendar;
  onReplay: () => void;
}

const Road = ({ season, next, onReplay }: RoadProps) => {
  const now = Date.now();
  const finale = raceAt(season.rounds.at(-1));
  const first = next.rounds[0];
  const target = first && startAt(first);
  const testing = next.testing && Date.parse(next.testing);
  const done = target
    ? Math.min(1, Math.max(0, (now - finale) / (target - finale)))
    : 0;
  const steps = [
    [`${season.year} season complete`, date(finale), true],
    [
      "Pre-season testing",
      testing ? date(testing) : "TBA",
      !!testing && now >= testing,
    ],
    [
      first ? (
        <>
          Round 1 in <Flag country={first.country} />
          {first.country}
        </>
      ) : (
        "Round 1"
      ),
      target ? date(target) : "TBA",
      false,
    ],
  ] as const;
  return (
    <>
      <span className={LABEL}>Road to {season.year + 1}</span>
      <div className="relative grid size-52 place-items-center max-sm:size-60 sm:size-64 xl:size-[18vw]">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            strokeWidth="4"
            className="stroke-zinc-800"
          />
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100"
            strokeDashoffset={100 - done * 100}
            className={`light:stroke-white stroke-[#e10600] ${done ? "" : "hidden"}`}
          />
        </svg>
        <div>
          <div className="tabular font-f1 text-5xl leading-none font-bold sm:text-6xl xl:text-[4.5vw]">
            {target
              ? Math.max(0, Math.ceil((target - now) / DAY))
              : season.year + 1}
          </div>
          <div className="font-f1-wide mt-2 text-[11px] text-zinc-400 uppercase xl:text-[0.9vw]">
            {target ? "days to go" : "next season"}
          </div>
        </div>
      </div>
      <ol className="w-full max-w-xs space-y-3 text-left xl:max-w-[24vw] xl:text-[1.1vw]">
        {steps.map(([title, when, reached], n) => (
          <li key={n} className="flex items-center gap-3">
            <span
              className={`size-3 shrink-0 rounded-full border-2 ${reached ? "light:border-white light:bg-white border-[#e10600] bg-[#e10600]" : "border-zinc-600"}`}
            />
            <span className="grow font-semibold">{title}</span>
            <span className="text-sm whitespace-nowrap text-zinc-400">
              {when}
            </span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onReplay}
        className="mt-2 flex cursor-pointer items-center gap-2 rounded-full bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700"
      >
        <RotateCcw aria-hidden="true" className="size-4" />
        Watch the {season.year} recap
      </button>
    </>
  );
};

const useSlides = (season: Season, next: Calendar, onReplay: () => void) => {
  const r = useMemo(() => recap(season), [season]);
  const fav = useFavourite();
  const mine = fav && standing(season, fav.id);
  const rest = r.rest && standing(season, r.rest.id);
  const driver = (id: string) => season.drivers.find((d) => d.id === id);
  const surname = (id: string) => (driver(id)?.name ?? id).split(" ").at(-1);
  const round = (n: number) => season.rounds.find((x) => x.round === n);
  const where = (n: number) => (
    <>
      <Flag country={round(n)?.country} />
      {round(n)?.name.replace(/Grand Prix$/, "GP")}
    </>
  );
  const facts = (s: NonNullable<ReturnType<typeof standing>>) => (
    <Facts
      items={[
        ["Points", s.points],
        ...(s.best
          ? [
              [
                "Best finish",
                `P${s.best.position}`,
                where(s.best.round),
              ] as const,
            ]
          : []),
      ]}
    />
  );
  const [drive, ...drives] = r.drives;
  const duel = r.teammates;
  return [
    r.champion && <ChampionSlide season={season} champion={r.champion} />,
    r.team && <TeamSlide season={season} team={r.team} />,
    r.winners.length > 0 && (
      <Stat
        label="Race winners"
        big={r.winners.length}
        title="different winners"
      >
        <ul className="mt-2 flex max-w-md flex-wrap justify-center gap-x-5 gap-y-3 xl:max-w-[40vw] xl:text-[1.1vw]">
          {r.winners.map((w) => (
            <li key={w.id} className="flex items-center gap-2">
              <Tag d={driver(w.id)} />
              <span className="tabular font-f1 font-bold">{w.count}</span>
            </li>
          ))}
        </ul>
      </Stat>
    ),
    drive && (
      <Stat
        label="Drives of the year"
        big={`P${drive.grid} → P${drive.position}`}
        title={<Tag d={driver(drive.driver)} full />}
        note={where(drive.round)}
      >
        <ol className="mt-3 w-full max-w-sm space-y-2 text-left text-sm xl:max-w-[30vw] xl:text-[1vw]">
          {drives.map((d) => (
            <li
              key={`${d.round}-${d.driver}`}
              className="flex items-center gap-3 rounded-lg bg-zinc-800 px-3 py-2"
            >
              <span className="tabular font-f1 w-24 font-bold whitespace-nowrap">
                P{d.grid} → P{d.position}
              </span>
              <Tag d={driver(d.driver)} />
              <span className="ml-auto truncate text-zinc-400">
                {where(d.round)}
              </span>
            </li>
          ))}
        </ol>
      </Stat>
    ),
    r.mover && (
      <Stat
        label="Places gained"
        big={`+${r.mover.total}`}
        title={<Tag d={driver(r.mover.id)} full />}
        note={`from the grid to the flag in ${r.mover.races} races`}
      />
    ),
    r.pole && (
      <Stat
        label="Most poles"
        big={r.pole.count}
        title={<Tag d={driver(r.pole.id)} full />}
        note={`pole positions in ${season.year}`}
      />
    ),
    duel && (
      <Stat
        label="Closest teammates"
        big={`${duel.quali[0]}–${duel.quali[1]}`}
        title={
          <TeamTitle team={duel.team}>
            {surname(duel.a)} vs {surname(duel.b)}
          </TeamTitle>
        }
        note="in the qualifying head-to-head"
      >
        <Facts
          items={[
            ["Races", `${duel.race[0]}–${duel.race[1]}`],
            ...(duel.gap === null
              ? []
              : [["Median gap", `${Math.abs(duel.gap).toFixed(3)}s`] as const]),
          ]}
        />
      </Stat>
    ),
    r.rest && rest && (
      <Stat
        label="Best of the rest"
        big={`P${rest.position}`}
        title={<Tag d={driver(r.rest.id)} full />}
      >
        {facts(rest)}
      </Stat>
    ),
    mine && (
      <Stat
        label="Your driver"
        big={`P${mine.position}`}
        title={<Tag d={driver(fav.id)} full />}
      >
        {facts(mine)}
      </Stat>
    ),
    <Road season={season} next={next} onReplay={onReplay} />,
  ].filter(Boolean);
};

interface RecapProps {
  season: Season;
  next: Calendar;
}

const Recap = ({ season, next }: RecapProps) => {
  const [at, setAt] = useState(() =>
    localStorage.getItem("recap") === String(season.year) ? Infinity : 0,
  );
  const slides = useSlides(season, next, () => setAt(0));
  const last = slides.length - 1;
  const i = Math.min(at, last);
  useEffect(() => {
    if (i === last) localStorage.setItem("recap", String(season.year));
  }, [i, last, season.year]);
  return (
    <section className="fixed inset-0 isolate grid content-center-safe justify-items-center gap-3 overflow-y-auto px-4 pb-20 text-center max-sm:pt-[calc(var(--page-top)+5.5rem)] sm:pb-0 xl:gap-[1vw]">
      <div className="spotlight fixed inset-0 -z-10" />
      {i < last && (
        <>
          <div className="absolute inset-x-4 top-[calc(var(--page-top)+4.5rem)] mx-auto flex max-w-md gap-1 sm:top-[calc(var(--page-top)+5.5rem)]">
            {slides.slice(0, -1).map((_, n) => (
              <span
                key={n}
                className={`h-1 grow rounded-full ${n <= i ? "bg-zinc-100" : "bg-zinc-700"}`}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label="Previous"
            onClick={() => setAt(Math.max(0, i - 1))}
            className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-pointer"
          />
          <button
            type="button"
            aria-label="Next"
            onClick={() => setAt(i + 1)}
            className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-pointer"
          />
        </>
      )}
      <div
        key={i}
        className="motion-safe:animate-slide grid justify-items-center gap-3 xl:gap-[1vw]"
      >
        {slides[i]}
      </div>
    </section>
  );
};

interface LandingProps {
  season: Season;
}

export const Landing = ({ season }: LandingProps) => {
  const year = offSeason(season, Date.now());
  const past = useJson<Season>(
    year && year !== season.year ? `/api/season/${year}` : null,
  );
  const next = useJson<Calendar>(year ? `/api/calendar/${year + 1}` : null);
  if (!year) return <Countdown rounds={season.rounds} />;
  const done = year === season.year ? season : past.data;
  if (!done) return <Loading error={past.error} />;
  return (
    <Spoiler season={done} year={done.year} kinds={KINDS}>
      <Recap season={done} next={next.data ?? { rounds: [], testing: null }} />
    </Spoiler>
  );
};
