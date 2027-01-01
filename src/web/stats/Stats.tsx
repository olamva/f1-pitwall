import { ChartLine, Gauge, Swords, Trophy, Users } from "lucide-react";
import { Fragment, useMemo, useRef, useState, type ReactNode } from "react";
import type { Championship } from "../../shared/clinch.ts";
import type { Season } from "../../shared/season.ts";
import { useJson } from "../api.ts";
import { SeasonData } from "../DriverCard.tsx";
import { Loading } from "../Loading.tsx";
import { pathPart, pathSegment, setSearchParam } from "../path.ts";
import { Standings } from "../Standings.tsx";
import { Swipe } from "../Swipe.tsx";
import { Tabs } from "../Tabs.tsx";
import { TeamSeason } from "../TeamCard.tsx";
import { YEARS, YearSelect } from "../YearSelect.tsx";
import {
  driverTables,
  drivers,
  duels,
  gains,
  latest,
  official,
  remaining,
  teamTables,
  teams,
} from "./derive.ts";
import { ConstructorProfile } from "./ConstructorProfile.tsx";
import { DriverProfile } from "./DriverProfile.tsx";
import { RacePace } from "./RacePace.tsx";
import { SeasonCharts } from "./SeasonCharts.tsx";
import { Teammates } from "./Teammates.tsx";
import { TitleFight } from "./TitleFight.tsx";

const VIEWS = [
  "Standings",
  "Title fight",
  "H2H",
  "Season",
  "Race pace",
] as const;
type View = (typeof VIEWS)[number];
const CHAMPS = ["drivers", "constructors"] as const;
const PACE_FROM = 2018;

const ICONS = {
  Standings: Trophy,
  "Title fight": Swords,
  H2H: Users,
  Season: ChartLine,
  "Race pace": Gauge,
};

const slug = (v: View) => v.toLowerCase().replace(" ", "-");
const fit = (v: View, year: string): View =>
  v === "Race pace" && Number(year) < PACE_FROM ? "Standings" : v;

interface StatsProps {
  season: Season;
}

export const Stats = ({ season }: StatsProps) => {
  const current = String(season.year);
  const [year, setYear] = useState(() => {
    const path = pathSegment("stats", 3);
    return path && YEARS.includes(path) ? path : current;
  });
  const [view, setView] = useState<View>(() =>
    fit(VIEWS.find((v) => slug(v) === pathPart("stats")) ?? "Standings", year),
  );
  const [profile, setProfile] = useState(() => {
    const kind = pathPart("stats");
    const id = pathSegment("stats", 3);
    return id && (kind === "drivers" || kind === "constructors")
      ? { kind, id }
      : null;
  });
  const [table] = useState<Championship>(
    profile?.kind === "constructors" ? "constructors" : "drivers",
  );
  const [champ, setChamp] = useState<Championship>(() =>
    new URLSearchParams(location.search).get("champ") === "constructors"
      ? "constructors"
      : "drivers",
  );
  const pickChamp = (c: Championship) => {
    setSearchParam("champ", c === "drivers" ? null : c);
    setChamp(c);
  };
  const go = (v: View, y: string) => {
    const next = fit(v, y);
    history.replaceState(
      null,
      "",
      `/stats/${slug(next)}${y === current ? "" : `/${y}`}${next === "Title fight" && champ !== "drivers" ? `?champ=${champ}` : ""}`,
    );
    setView(next);
    setYear(y);
    setProfile(null);
  };
  const show = (v: View) => go(v, year);
  const viewBlob = useRef<(offset: number, held: boolean) => void>(null);
  const champBlob = useRef<(offset: number, held: boolean) => void>(null);
  const now = year === current;
  const past = useJson<Season>(now ? null : `/api/season/${year}`);
  const shown = now
    ? season
    : past.data?.year === Number(year)
      ? past.data
      : null;
  const views =
    Number(year) < PACE_FROM ? VIEWS.filter((v) => v !== "Race pace") : VIEWS;
  const d = useMemo(() => {
    if (!shown) return null;
    const dt = driverTables(shown);
    const tt = teamTables(shown);
    return {
      s: shown,
      who: drivers(shown),
      teamWho: teams(shown),
      dt,
      tables: {
        drivers: now ? latest(dt) : official(latest(dt), shown.driverStandings),
        constructors: now
          ? latest(tt)
          : official(latest(tt), shown.constructorStandings),
      },
      champs: shown.constructorStandings.length ? CHAMPS : CHAMPS.slice(0, 1),
      events: remaining(shown),
      duels: duels(shown),
      gains: gains(shown),
    };
  }, [shown, now]);
  const select = <YearSelect value={year} onChange={(y) => go(view, y)} />;
  const row = (tabs?: ReactNode) => (
    <div className="flex items-center gap-3">
      {tabs && <div className="grow">{tabs}</div>}
      {select}
    </div>
  );
  return (
    <div className="space-y-4">
      <Tabs
        items={views}
        value={view}
        onChange={show}
        icons={ICONS}
        small
        stretch
        drive={viewBlob}
      />
      <SeasonData value={shown}>
        <TeamSeason value={shown}>
          <Swipe
            items={views}
            value={view}
            onChange={show}
            drive={viewBlob}
            render={(v) =>
              v === "Standings" ? (
                profile?.kind === "drivers" ? (
                  <DriverProfile
                    key={profile.id}
                    id={profile.id}
                    season={season}
                    onBack={() => show("Standings")}
                  />
                ) : profile ? (
                  <ConstructorProfile
                    key={profile.id}
                    id={profile.id}
                    season={season}
                    onBack={() => show("Standings")}
                  />
                ) : (
                  <Standings
                    season={season}
                    year={year}
                    select={select}
                    champ={table}
                  />
                )
              ) : !d ? (
                <div className="space-y-4">
                  {row()}
                  <Loading error={past.error} />
                </div>
              ) : !d.s.races.length ? (
                <div className="space-y-4">
                  {row()}
                  <p className="bg-surface rounded-xl p-4 text-sm text-zinc-400">
                    No race results are available for {year}.
                  </p>
                </div>
              ) : (
                <Fragment key={d.s.year}>
                  {v === "Title fight" && (
                    <div className="space-y-4">
                      {row(
                        d.champs.length > 1 && (
                          <Tabs
                            items={CHAMPS}
                            value={champ}
                            onChange={pickChamp}
                            small
                            stretch
                            drive={champBlob}
                          />
                        ),
                      )}
                      <Swipe
                        items={d.champs}
                        value={d.champs.includes(champ) ? champ : "drivers"}
                        onChange={pickChamp}
                        drive={champBlob}
                        render={(c) => (
                          <TitleFight
                            champ={c}
                            season={d.s}
                            table={d.tables[c]}
                            events={d.events}
                            who={c === "drivers" ? d.who : d.teamWho}
                          />
                        )}
                      />
                    </div>
                  )}
                  {v === "H2H" && (
                    <div className="space-y-4">
                      {row()}
                      <Teammates
                        duels={d.duels}
                        who={d.who}
                        hasSprints={
                          d.s.sprints.length > 0 ||
                          d.s.sprintQualifying.length > 0
                        }
                        hasSprintQualifying={d.s.sprintQualifying.length > 0}
                      />
                    </div>
                  )}
                  {v === "Season" && (
                    <div className="space-y-4">
                      {row()}
                      <SeasonCharts tables={d.dt} who={d.who} gains={d.gains} />
                    </div>
                  )}
                  {v === "Race pace" && (
                    <RacePace season={d.s} who={d.who} select={select} />
                  )}
                </Fragment>
              )
            }
          />
        </TeamSeason>
      </SeasonData>
    </div>
  );
};
