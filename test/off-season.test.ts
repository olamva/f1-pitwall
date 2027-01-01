import assert from "node:assert/strict";
import { test } from "node:test";
import type { Round, Season } from "../src/shared/season.ts";
import { openCalendar } from "../src/server/openf1.ts";
import { seasonYear } from "../src/server/season.ts";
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

test("offSeason picks the season to recap", () => {
  const cases = [
    ["mid-season", season(2026, 1), "2026-06-01T00:00:00Z", null],
    ["finale still running", season(2026, 1), "2026-12-06T15:00:00Z", null],
    ["after the finale", season(2026, 2), "2026-12-06T16:00:00Z", 2026],
    ["new calendar out", season(2027, 0), "2027-01-10T00:00:00Z", 2026],
    ["first practice started", season(2027, 0), "2027-03-06T02:00:00Z", null],
  ] as const;
  for (const [name, s, now, year] of cases)
    assert.equal(offSeason(s, at(now)), year, name);
});

test("the last season stays current until the new calendar is out", async (t) => {
  let now = at("2027-01-01T12:00:00Z");
  let races: unknown[] = [];
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ MRData: { RaceTable: { season: "2027", Races: races } } }),
  );
  assert.equal(await seasonYear(), 2026);
  races = [{}];
  now = at("2027-01-10T12:00:00Z");
  await seasonYear();
  await new Promise((done) => setTimeout(done, 500));
  assert.equal(await seasonYear(), 2027);
});

test("openCalendar numbers the rounds without testing", () => {
  const meeting = (key: number, name: string, is_cancelled = false) => ({
    meeting_key: key,
    meeting_name: name,
    circuit_short_name: name,
    country_name: "Bahrain",
    is_cancelled,
  });
  const session = (key: number, name: string, start: string) => ({
    meeting_key: key,
    session_name: name,
    date_start: `${start}+00:00`,
    is_cancelled: false,
  });
  const { rounds, testing } = openCalendar(
    [
      meeting(1, "Pre-Season Testing"),
      meeting(2, "Bahrain Grand Prix"),
      meeting(3, "Cancelled Grand Prix", true),
      meeting(4, "Saudi Arabian Grand Prix"),
    ],
    [
      session(1, "Day 1", "2027-02-24T04:00:00"),
      session(2, "Practice 1", "2027-03-12T08:00:00"),
      session(2, "Race", "2027-03-14T11:00:00"),
      session(4, "Race", "2027-03-21T11:00:00"),
    ],
  );
  assert.equal(testing, "2027-02-24T04:00:00.000Z");
  assert.deepEqual(
    rounds.map((r) => [r.round, r.name, r.sessions.fp1, r.sessions.race]),
    [
      [
        1,
        "Bahrain Grand Prix",
        "2027-03-12T08:00:00.000Z",
        "2027-03-14T11:00:00.000Z",
      ],
      [2, "Saudi Arabian Grand Prix", null, "2027-03-21T11:00:00.000Z"],
    ],
  );
});
