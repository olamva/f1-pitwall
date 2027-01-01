import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChartColumn,
  Settings as SettingsIcon,
  Timer,
} from "lucide-react";
import type { Season } from "../shared/season.ts";
import { useJson } from "./api.ts";
import { Calendar } from "./Calendar.tsx";
import { SeasonData } from "./DriverCard.tsx";
import { LiveSession, type LiveInfo } from "./live/CurrentSession.tsx";
import { Faces, usePreload } from "./Headshot.tsx";
import { Loading } from "./Loading.tsx";
import { navigate } from "./path.ts";
import { Settings } from "./Settings.tsx";
import { Spoiler } from "./Spoiler.tsx";
import { KINDS } from "./spoilers.ts";
import { Stats } from "./stats/Stats.tsx";
import { Swipe } from "./Swipe.tsx";
import { Tabs } from "./Tabs.tsx";
import { useTokenHidden } from "./tokenHidden.ts";
import { UpdateToast } from "./UpdateToast.tsx";
import f1Logo from "./f1-logo.svg";

const TABS = ["Countdown", "Calendar", "Stats", "Settings"] as const;
type Tab = (typeof TABS)[number];

const SLUG: Record<Tab, string> = {
  Countdown: "session",
  Calendar: "calendar",
  Stats: "stats",
  Settings: "settings",
};

const ICONS = {
  Countdown: Timer,
  Calendar: CalendarDays,
  Stats: ChartColumn,
  Settings: SettingsIcon,
};

const [, standings] =
  location.pathname.match(/^\/results\/(\d+)\/standings/) ?? [];
if (location.pathname.startsWith("/results"))
  history.replaceState(
    null,
    "",
    standings
      ? `/stats/standings/${standings}`
      : location.pathname.replace("/results", "/calendar"),
  );

const fromPath = (): Tab =>
  TABS.find((t) => location.pathname.slice(1).startsWith(SLUG[t])) ??
  "Countdown";

export const App = () => {
  const [tab, setTab] = useState<Tab>(fromPath);
  const [visits, setVisits] = useState<Partial<Record<Tab, number>>>({});
  const [session, setSession] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const replayUrl = useRef("/calendar");
  const revisit = (t: Tab) =>
    setVisits((v) => ({ ...v, [t]: (v[t] ?? 0) + 1 }));
  const blob = useRef<(offset: number, held: boolean) => void>(null);
  const logo = useRef<HTMLButtonElement>(null);
  const season = useJson<Season>("/api/season", 10 * 60_000);
  const unraced = season.data && !season.data.races.length;
  const last = useJson<Season>(
    unraced ? `/api/season/${season.data!.year - 1}` : null,
  );
  const raced = unraced ? last : season;
  const faces = useMemo(
    () =>
      new Map(
        raced.data?.drivers.flatMap((d) => [
          [d.id, d],
          [d.code, d],
        ]),
      ),
    [raced.data],
  );
  usePreload(raced.data?.drivers);
  const info = useJson<LiveInfo>("/api/live", 30_000);
  const tokenHidden = useTokenHidden();
  useEffect(() => {
    const on = () => {
      setTab(fromPath());
      revisit(fromPath());
    };
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.tab = tab;
  }, [tab]);
  const go = (t: Tab) => {
    if (tab === "Calendar" && t !== "Calendar") {
      replayUrl.current = location.pathname + location.search;
      scrollTo(0, 0);
    }
    navigate(
      t === "Calendar" && tab !== t && replaying
        ? replayUrl.current
        : t === "Countdown"
          ? "/"
          : `/${SLUG[t]}`,
    );
    if (t === "Countdown" && tab === "Countdown") setSession((s) => s + 1);
    if (t === tab) revisit(t);
    setTab(t);
  };
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1600px] flex-col gap-4 p-4 pt-(--page-top) pb-24 sm:pb-4 2xl:has-[main:not([inert])_.board]:max-w-none [&>.swipe]:grow">
      <div className="top-band fixed inset-x-0 top-0 z-30 h-(--top-bar) bg-zinc-950 [:root[data-champion]_&]:hidden [:root[data-tab=Countdown]:has(.spotlight)_&]:hidden" />
      <header className="flex flex-wrap items-center gap-1.5 sm:h-13.5">
        <button
          ref={logo}
          onClick={() => go("Countdown")}
          className="relative top-1 z-10 flex cursor-pointer items-center gap-3 rounded-md sm:gap-3.5"
          aria-label={
            info.data?.live ? "Go to live session" : "Go to countdown"
          }
          type="button"
        >
          <img src={f1Logo} alt="F1" className="w-16 sm:w-20" />
          <span className="h-6 w-px bg-zinc-600 sm:h-7" />
          <span className="font-f1 text-[22px] leading-none font-black tracking-wide text-zinc-50 italic sm:text-[27px]">
            PITWALL
          </span>
        </button>
        <div className="tab-bar fixed inset-x-5.25 bottom-5.25 z-20 flex justify-center sm:pointer-events-none sm:inset-x-4 sm:top-(--page-top) sm:bottom-auto sm:justify-end sm:in-has-[main:not([inert])_.board]:absolute xl:justify-center max-sm:[&>nav]:h-[62px] max-sm:[&>nav]:w-full max-sm:[&>nav]:backdrop-blur-xl sm:[&>nav]:pointer-events-auto max-sm:[&>nav>button]:flex-1">
          <Tabs
            items={TABS}
            value={tab}
            onChange={go}
            onReselect={() =>
              scrollY > 0 ? scrollTo({ top: 0, behavior: "smooth" }) : go(tab)
            }
            icons={ICONS}
            labels={info.data?.live ? { Countdown: "Live" } : undefined}
            live={info.data?.live ? "Countdown" : undefined}
            alert={info.data?.token && !tokenHidden ? "Settings" : undefined}
            drive={blob}
          />
        </div>
      </header>
      <Faces value={faces}>
        <SeasonData value={season.data}>
          <Swipe
            items={TABS}
            value={tab}
            onChange={go}
            keep={replaying ? ["Countdown", "Calendar"] : ["Countdown"]}
            drive={blob}
            lift={logo}
            render={(t) =>
              t === "Countdown" ? (
                <LiveSession key={session} season={season} info={info} />
              ) : (
                <Fragment key={visits[t] ?? 0}>
                  {t === "Calendar" && (
                    <Calendar season={season} onPlaying={setReplaying} />
                  )}
                  {t === "Stats" &&
                    (raced.data ? (
                      <Spoiler
                        season={raced.data}
                        year={raced.data.year}
                        kinds={KINDS}
                      >
                        <Stats season={raced.data} />
                      </Spoiler>
                    ) : (
                      <Loading error={raced.error} />
                    ))}
                  {t === "Settings" && (
                    <Settings
                      drivers={raced.data?.drivers ?? []}
                      teams={raced.data?.teams ?? []}
                    />
                  )}
                </Fragment>
              )
            }
          />
        </SeasonData>
      </Faces>
      <UpdateToast />
    </div>
  );
};
