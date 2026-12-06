import { useEffect, useMemo, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import type { Calendar, Season } from "../../shared/season.ts";
import { useJson } from "../api.ts";
import { useConfetti } from "../confetti.ts";
import { useFavourite } from "../favourite.ts";
import { Flag } from "../Flag.tsx";
import { BUST, Figure } from "../Headshot.tsx";
import { Loading } from "../Loading.tsx";
import { Spoiler } from "../Spoiler.tsx";
import { KINDS } from "../spoilers.ts";
import { logoSrc } from "../TeamLogo.tsx";
import { GOLD } from "../stats/Champion.tsx";
import { TeamNumber } from "../stats/TeamNumber.tsx";
import { Countdown } from "./Countdown.tsx";
import { offSeason, raceAt, recap, standing, startAt } from "./recap.ts";

const DAY = 86_400_000;
const KICKER = "font-f1-wide text-sm uppercase xl:text-[1.1vw]";
const LABEL = `${KICKER} text-zinc-300`;
const TITLE = "font-f1 text-xl font-bold sm:text-3xl xl:text-[2.6vw]";
const NOTE = "max-w-md text-zinc-400 xl:max-w-[40vw] xl:text-[1.4vw]";

const date = (ms: number) =>
  new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });

interface StatProps {
  label: string;
  big: ReactNode;
  title: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
}

const Stat = ({ label, big, title, note, children }: StatProps) => (
  <>
    <span className={LABEL}>{label}</span>
    <span className="tabular font-f1 text-[15vw] leading-none font-bold whitespace-nowrap md:text-9xl xl:text-[9vw]">
      {big}
    </span>
    <h2 className={TITLE}>{title}</h2>
    {note && <p className={NOTE}>{note}</p>}
    {children}
  </>
);

type Summary = ReturnType<typeof recap>;

interface ChampionSlideProps {
  season: Season;
  champion: NonNullable<Summary["champion"]>;
}

const ChampionSlide = ({ season, champion }: ChampionSlideProps) => {
  const d = season.drivers.find((x) => x.id === champion.id);
  const team = season.teams.find((t) => t.id === d?.team)?.name;
  const decider = season.rounds.find((r) => r.round === champion.decider);
  useConfetti(
    true,
    season.year,
    `champion-${season.year}-drivers-${champion.id}`,
  );
  const stats = [
    ["Points", champion.points],
    ["Wins", champion.wins],
    ["Podiums", champion.podiums],
    ["Margin", `+${champion.margin}`],
  ] as const;
  return (
    <>
      <span className={`${KICKER} text-[#ebd08a]`}>
        {season.year} World Champion
      </span>
      <div className="relative h-56 w-64 sm:h-72 sm:w-80 xl:h-[22vw] xl:w-[26vw]">
        {d && (
          <TeamNumber
            id={d.id}
            number={d.number}
            color={GOLD}
            className="absolute inset-x-0 top-0 flex h-[70%] justify-center text-[10rem] opacity-90"
          />
        )}
        <Figure
          id={champion.id}
          pose="front"
          transform={BUST(0.42)}
          className="absolute inset-x-0 bottom-0 mx-auto h-full mask-b-from-70%"
        />
      </div>
      <h2
        className="font-f1 bg-clip-text text-4xl leading-none font-black text-transparent sm:text-6xl xl:text-[4.5vw]"
        style={{ backgroundImage: GOLD }}
      >
        {d?.name ?? champion.id}
      </h2>
      <p className={NOTE}>
        {team}
        {decider && (
          <>
            {" · clinched at "}
            <Flag country={decider.country} />
            {decider.name}
          </>
        )}
      </p>
      <dl className="mt-2 grid w-full max-w-md grid-cols-4 gap-2 border-t border-zinc-700 pt-3 xl:max-w-[40vw]">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[10px] tracking-wider text-zinc-400 uppercase xl:text-[0.8vw]">
              {label}
            </dt>
            <dd className="tabular font-f1 text-2xl font-bold sm:text-3xl xl:text-[2.4vw]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
};

interface TeamSlideProps {
  season: Season;
  team: NonNullable<Summary["team"]>;
}

const TeamSlide = ({ season, team }: TeamSlideProps) => {
  const src = logoSrc(team.id, 600);
  return (
    <Stat
      label="Constructors' Champions"
      big={
        src ? (
          <img
            src={src}
            alt=""
            className="mx-auto h-32 object-contain sm:h-44 xl:h-[12vw]"
          />
        ) : (
          team.points
        )
      }
      title={season.teams.find((t) => t.id === team.id)?.name ?? team.id}
      note={`${team.points} points · ${team.wins} wins`}
    />
  );
};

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
      first
        ? `Round 1 · ${first.name.replace(/Grand Prix$/, "GP")}`
        : "Round 1",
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
        {steps.map(([title, when, reached]) => (
          <li key={title} className="flex items-center gap-3">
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
  const name = (id: string) =>
    season.drivers.find((d) => d.id === id)?.name ?? id;
  const surname = (id: string) => name(id).split(" ").at(-1);
  const teamName = (id: string) =>
    season.teams.find((t) => t.id === id)?.name ?? id;
  const round = (n: number) => season.rounds.find((x) => x.round === n);
  const where = (n: number) => (
    <>
      <Flag country={round(n)?.country} />
      {round(n)?.name.replace(/Grand Prix$/, "GP")}
    </>
  );
  const code = (id: string) =>
    season.drivers.find((d) => d.id === id)?.code ?? id;
  const summary = (s: NonNullable<ReturnType<typeof standing>>) => (
    <>
      {s.points} points
      {s.best && (
        <>
          {` · best finish P${s.best.position} at `}
          {where(s.best.round)}
        </>
      )}
    </>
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
        note={r.winners.map((w) => `${code(w.id)} ${w.count}`).join(" · ")}
      />
    ),
    drive && (
      <Stat
        label="Drives of the year"
        big={`P${drive.grid} → P${drive.position}`}
        title={name(drive.driver)}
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
              <span className="font-semibold">{code(d.driver)}</span>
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
        title={name(r.mover.id)}
        note={`from the grid to the flag in ${r.mover.races} races`}
      />
    ),
    r.pole && (
      <Stat
        label="Most poles"
        big={r.pole.count}
        title={name(r.pole.id)}
        note={`pole positions in ${season.year}`}
      />
    ),
    duel && (
      <Stat
        label="Closest teammates"
        big={`${duel.quali[0]}–${duel.quali[1]}`}
        title={`${surname(duel.a)} vs ${surname(duel.b)}`}
        note={`${teamName(duel.team)} · qualifying head-to-head${duel.gap === null ? "" : ` · ${Math.abs(duel.gap).toFixed(3)}s median gap`}`}
      />
    ),
    r.rest && rest && (
      <Stat
        label="Best of the rest"
        big={`P${rest.position}`}
        title={name(r.rest.id)}
        note={
          <>
            {teamName(r.rest.team)} · {summary(rest)}
          </>
        }
      />
    ),
    mine && (
      <Stat
        label="Your driver"
        big={`P${mine.position}`}
        title={name(fav.id)}
        note={summary(mine)}
      />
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
    <section className="fixed inset-0 isolate grid content-center justify-items-center gap-3 px-4 pb-20 text-center sm:pb-0 xl:gap-[1vw]">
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
