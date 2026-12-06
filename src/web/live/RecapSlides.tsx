import type { ReactNode } from "react";
import type { DriverInfo, Season } from "../../shared/season.ts";
import { useConfetti } from "../confetti.ts";
import { chip, useFavourite } from "../favourite.ts";
import { Flag } from "../Flag.tsx";
import { BUST, Figure } from "../Headshot.tsx";
import { logoSrc } from "../TeamLogo.tsx";
import { GOLD } from "../stats/Champion.tsx";
import { TeamNumber } from "../stats/TeamNumber.tsx";
import type { recap } from "./recap.ts";

const KICKER = "font-f1-wide text-sm uppercase xl:text-[1.1vw]";
export const LABEL = `${KICKER} text-zinc-300`;
const TITLE = "font-f1 text-xl font-bold sm:text-3xl xl:text-[2.6vw]";
const NOTE = "max-w-md text-zinc-400 xl:max-w-[40vw] xl:text-[1.4vw]";
const LOGO = "h-6 w-9 xl:h-[2vw] xl:w-[3vw]";

const Logo = ({ team, className }: { team: string; className: string }) => (
  <img
    src={logoSrc(team)}
    alt=""
    aria-hidden
    className={`block shrink-0 object-contain ${className}`}
  />
);

interface TagProps {
  d: DriverInfo | undefined;
  full?: boolean;
}

export const Tag = ({ d, full }: TagProps) => {
  const fav = useFavourite();
  if (!d) return null;
  return (
    <span className="inline-flex items-center gap-2 align-middle">
      <Logo team={d.team} className={full ? LOGO : "h-4 w-6"} />
      <span className={`font-semibold ${chip(d.id, fav?.id)}`}>
        {full ? d.name : d.code}
      </span>
    </span>
  );
};

export type Fact = readonly [string, ReactNode, ReactNode?];

export const Facts = ({ items }: { items: Fact[] }) => (
  <dl
    className="mt-2 grid w-full max-w-md gap-2 border-t border-zinc-700 pt-3 xl:max-w-[40vw]"
    style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
  >
    {items.map(([label, value, sub]) => (
      <div key={label}>
        <dt className="text-[10px] tracking-wider text-zinc-400 uppercase xl:text-[0.8vw]">
          {label}
        </dt>
        <dd className="tabular font-f1 text-2xl font-bold sm:text-3xl xl:text-[2.4vw]">
          {value}
        </dd>
        {sub && (
          <dd className="text-xs text-zinc-400 xl:text-[0.9vw]">{sub}</dd>
        )}
      </div>
    ))}
  </dl>
);

interface StatProps {
  label: string;
  big: ReactNode;
  title: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
}

export const Stat = ({ label, big, title, note, children }: StatProps) => (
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

export const TeamTitle = ({
  team,
  children,
}: {
  team: string;
  children: ReactNode;
}) => (
  <span className="inline-flex items-center gap-2 align-middle">
    <Logo team={team} className={LOGO} />
    {children}
  </span>
);

type Summary = ReturnType<typeof recap>;

interface ChampionSlideProps {
  season: Season;
  champion: NonNullable<Summary["champion"]>;
}

export const ChampionSlide = ({ season, champion }: ChampionSlideProps) => {
  const d = season.drivers.find((x) => x.id === champion.id);
  const decider = season.rounds.find((r) => r.round === champion.decider);
  useConfetti(
    true,
    season.year,
    `champion-${season.year}-drivers-${champion.id}`,
  );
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
        <TeamTitle team={d?.team ?? ""}>
          {decider && (
            <span>
              Clinched at <Flag country={decider.country} />
              {decider.name}
            </span>
          )}
        </TeamTitle>
      </p>
      <Facts
        items={[
          ["Points", champion.points],
          ["Wins", champion.wins],
          ["Podiums", champion.podiums],
          ["Margin", `+${champion.margin}`],
        ]}
      />
    </>
  );
};

interface TeamSlideProps {
  season: Season;
  team: NonNullable<Summary["team"]>;
}

export const TeamSlide = ({ season, team }: TeamSlideProps) => {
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
    >
      <Facts
        items={[
          ["Points", team.points],
          ["Wins", team.wins],
        ]}
      />
    </Stat>
  );
};
