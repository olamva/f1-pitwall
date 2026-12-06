import assert from "node:assert/strict";
import { test } from "node:test";
import type { Round, Season } from "../src/shared/season.ts";
import { offSeason } from "../src/web/live/recap.ts";

const round = (n: number, fp1: string, race: string): Round => ({
  round: n,
  name: `Round ${n}`,
  circuit: "",
  circuitId: "",
  country: "",
  lat: 0,
  long: 0,
  sessions: {
    fp1,
    fp2: null,
    fp3: null,
    sprintQualifying: null,
    sprint: null,
    qualifying: null,
    race,
  },
});

const season = (year: number, raced: number): Season => ({
  year,
  rounds: [
    round(1, `${year}-03-06T01:30:00Z`, `${year}-03-08T04:00:00Z`),
    round(2, `${year}-12-04T09:30:00Z`, `${year}-12-06T13:00:00Z`),
  ],
  drivers: [],
  teams: [],
  races: Array.from({ length: raced }, (_, i) => ({
    round: i + 1,
    results: [],
  })),
  sprints: [],
  qualifying: [],
  sprintQualifying: [],
  driverStandings: [],
  constructorStandings: [],
});

const at = (iso: string) => Date.parse(iso);

test("offSeason picks the recap season and the next calendar", () => {
  const cases = [
    ["mid-season", season(2026, 1), "2026-06-01T00:00:00Z", null],
    ["finale still running", season(2026, 1), "2026-12-06T15:00:00Z", null],
    ["after the finale", season(2026, 2), "2026-12-06T16:00:00Z", 2026],
    ["new calendar out", season(2027, 0), "2027-01-10T00:00:00Z", 2026],
    ["first practice started", season(2027, 0), "2027-03-06T02:00:00Z", null],
  ] as const;
  for (const [name, s, now, year] of cases) {
    const off = offSeason(s, at(now));
    assert.equal(off?.year ?? null, year, name);
    assert.equal(off?.next.length ?? 0, year === s.year - 1 ? 2 : 0, name);
  }
});
