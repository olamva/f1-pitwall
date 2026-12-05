import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clinchMatrix,
  constructorNeeds,
  finishesAtLeast,
  finishesAtMost,
  othersAfterWin,
  outscoreBy,
  earliestClinch,
  hasClinched,
  isEliminated,
  lockMatrix,
  simulate,
  tieBreak,
  type Standing,
  type Upcoming,
} from "../src/shared/clinch.ts";
import { fights, reach, settled, split } from "../src/shared/fight.ts";

const s = (id: string, points: number, wins: number): Standing => ({
  id,
  points,
  countback: [wins],
});

const race = (round: number, name: string): Upcoming => ({
  round,
  name,
  kind: "race",
});
const sprint = (round: number, name: string): Upcoming => ({
  round,
  name,
  kind: "sprint",
});

const beforeAbuDhabi2025 = [
  s("norris", 408, 7),
  s("max_verstappen", 396, 7),
  s("piastri", 392, 7),
  s("russell", 309, 2),
];
const abuDhabi = [race(24, "Abu Dhabi")];

test("2025 finale: Norris had not clinched, Russell was out", () => {
  assert.equal(
    hasClinched(beforeAbuDhabi2025, abuDhabi, "norris", "drivers"),
    false,
  );
  assert.equal(
    isEliminated(beforeAbuDhabi2025, abuDhabi, "russell", "drivers"),
    true,
  );
  assert.equal(
    isEliminated(beforeAbuDhabi2025, abuDhabi, "piastri", "drivers"),
    false,
  );
});

test("2025 finale matrix: P3 behind a Verstappen win was enough, P4 knocked Norris out", () => {
  const m = clinchMatrix(
    beforeAbuDhabi2025,
    abuDhabi,
    "norris",
    "max_verstappen",
  );
  const at = (mine: number | null, theirs: number) =>
    m.cells[m.mine.indexOf(mine)]![m.theirs.indexOf(theirs)];
  assert.equal(at(3, 1), "clinched");
  assert.equal(at(4, 1), "out");
  assert.equal(at(4, 2), "clinched");
  assert.equal(at(null, 11), "rival-out");
  assert.equal(at(2, 2), null);
});

const beforeAustin2026 = [
  s("antonelli", 340, 8),
  s("russell", 238, 3),
  s("hamilton", 229, 1),
  s("max_verstappen", 221, 2),
];
const austinOnwards = [
  race(18, "United States"),
  race(19, "Mexico City"),
  race(20, "Brazil"),
  race(21, "Las Vegas"),
  race(22, "Qatar"),
  race(23, "Abu Dhabi"),
];

test("2026 Austin: a win with Russell P9 puts Russell out, and Hamilton must finish P5 or lower", () => {
  const m = clinchMatrix(
    beforeAustin2026,
    austinOnwards,
    "antonelli",
    "russell",
  );
  const at = (mine: number | null, theirs: number) =>
    m.cells[m.mine.indexOf(mine)]![m.theirs.indexOf(theirs)];
  assert.equal(at(1, 8), "open");
  assert.equal(at(1, 9), "rival-out");
  assert.equal(at(2, 11), "open");
  assert.deepEqual(
    othersAfterWin(beforeAustin2026, austinOnwards, "antonelli", "russell"),
    [{ id: "hamilton", from: 5 }],
  );
});

test("2025 finale simulated with the real result crowns Norris", () => {
  const picks = [
    { max_verstappen: [1], piastri: [2], norris: [3], russell: [5] },
  ];
  const r = simulate(beforeAbuDhabi2025, abuDhabi, picks, "drivers");
  assert.deepEqual(r.decided, {
    index: 0,
    id: "norris",
    rival: "max_verstappen",
    left: 0,
    countback: null,
  });
  assert.equal(r.final[0]!.points, 423);
});

test("2025 Qatar weekend: Norris could clinch at the Qatar race at the earliest", () => {
  const table = [
    s("norris", 390, 7),
    s("piastri", 366, 7),
    s("max_verstappen", 366, 6),
    s("russell", 294, 2),
  ];
  const events = [
    sprint(23, "Qatar sprint"),
    race(23, "Qatar"),
    race(24, "Abu Dhabi"),
  ];
  assert.deepEqual(earliestClinch(table, events, "norris", "drivers"), {
    state: "possible",
    index: 1,
  });
});

const afterBaku2025 = [
  s("mclaren", 623, 12),
  s("mercedes", 290, 1),
  s("ferrari", 286, 0),
  s("red_bull", 272, 4),
];
const restOf2025 = [
  race(18, "Singapore"),
  sprint(19, "US sprint"),
  race(19, "US"),
  race(20, "Mexico"),
  sprint(21, "Brazil sprint"),
  race(21, "Brazil"),
  race(22, "Las Vegas"),
  sprint(23, "Qatar sprint"),
  race(23, "Qatar"),
  race(24, "Abu Dhabi"),
];

test("2025 constructors: McLaren clinched at Singapore with the real result", () => {
  assert.deepEqual(
    earliestClinch(afterBaku2025, restOf2025, "mclaren", "constructors"),
    {
      state: "possible",
      index: 0,
    },
  );
  const picks = [
    { mercedes: [1, 5], red_bull: [2], mclaren: [3, 4], ferrari: [6, 8] },
  ];
  const r = simulate(afterBaku2025, restOf2025, picks, "constructors");
  assert.deepEqual(r.decided, {
    index: 0,
    id: "mclaren",
    rival: "mercedes",
    left: 303,
    countback: null,
  });
  assert.equal(r.final[0]!.points, 650);
});

test("a title won on a tie names the countback place against the rival's best case", () => {
  const table: Standing[] = [
    { id: "lead", points: 75, countback: [2, 2] },
    { id: "rival", points: 75, countback: [2, 1] },
  ];
  const events = [race(1, "A"), race(2, "B")];
  const r = simulate(table, events, [{ lead: [1] }], "drivers");
  assert.deepEqual(r.decided, {
    index: 0,
    id: "lead",
    rival: "rival",
    left: 25,
    countback: { position: 2, mine: 2, theirs: 1 },
  });
});

test("2025 constructors: McLaren's real 27 points met the need against Mercedes' 35", () => {
  const needs = constructorNeeds(
    afterBaku2025,
    restOf2025,
    "mclaren",
    "mercedes",
  );
  const need = needs.find((n) => n.rival === 35)!.need;
  assert.ok(need !== null && need <= 27);
});

test("2026 constructors: Mercedes win in Brazil when they outscore Ferrari by 3 and keep the countback", () => {
  const table = [s("mercedes", 630, 12), s("ferrari", 504, 2)];
  const events = [20, 21, 22, 23].map((n) => race(n, `R${n}`));
  const needs = constructorNeeds(table, events, "mercedes", "ferrari");
  assert.equal(needs.find((n) => n.rival === 18)!.need, 21);
  assert.deepEqual(outscoreBy(table, events, "mercedes", "ferrari"), [
    { id: "ferrari", by: 3 },
  ]);
});

test("2026 constructors: Ferrari secure P2 in Las Vegas if they trail Red Bull by 8 or less and McLaren by 25 or less", () => {
  const table = [
    s("ferrari", 510, 2),
    s("red_bull", 415, 3),
    s("mclaren", 398, 3),
    s("rb", 114, 0),
  ];
  const events = [21, 22, 23].map((n) => race(n, `R${n}`));
  assert.deepEqual(outscoreBy(table, events, "ferrari", "red_bull"), [
    { id: "red_bull", by: -8 },
    { id: "mclaren", by: -25 },
  ]);
});

test("2026 constructors: level Red Bull keep P3 on a tie, because a McLaren win still loses on P2 finishes", () => {
  const table: Standing[] = [
    { id: "red_bull", points: 456, countback: [4, 5, 7] },
    { id: "mclaren", points: 456, countback: [3, 3, 5] },
  ];
  const events = [race(24, "Abu Dhabi")];
  assert.equal(tieBreak(table, events, "red_bull", "mclaren"), "win");
  assert.equal(tieBreak(table, events, "mclaren", "red_bull"), "lose");
});

test("a position joins the fight above when its holder can still reach that fight", () => {
  const table = [
    s("a", 100, 0),
    s("b", 90, 0),
    s("c", 80, 0),
    s("d", 60, 0),
    s("e", 50, 0),
  ];
  const events = [race(24, "R24")];
  assert.deepEqual(fights(table, events, "drivers"), [
    { at: 0, to: 2, ids: ["a", "b", "c"] },
    { at: 3, to: 4, ids: ["c", "d", "e"] },
  ]);
  assert.equal(split(table, events, "drivers", 3), 0);
});

test("2026 before Abu Dhabi: fights that share drivers merge into the fight for P3–P6", () => {
  const table = [
    s("antonelli", 400, 0),
    s("max_verstappen", 350, 0),
    s("russell", 282, 0),
    s("hamilton", 275, 0),
    s("norris", 274, 0),
    s("leclerc", 256, 0),
    s("piastri", 182, 0),
  ];
  const events = [race(24, "Abu Dhabi")];
  assert.deepEqual(fights(table, events, "drivers"), [
    { at: 2, to: 5, ids: ["russell", "hamilton", "norris", "leclerc"] },
  ]);
  assert.deepEqual(
    ["russell", "hamilton", "leclerc"].map((id) =>
      reach(table, events, id, "drivers"),
    ),
    [
      [3, 5],
      [3, 6],
      [4, 6],
    ],
  );
  const rest = table.slice(2);
  const ham = lockMatrix(rest, events, "hamilton", "norris");
  const lec = lockMatrix(rest, events, "leclerc", "norris");
  assert.deepEqual(
    [ham[0]![1], ham[6]![0], lec[0]![6], lec[1]![6]],
    [0, 2, 2, 3],
  );
});

test("2026 constructors before Abu Dhabi: the fights are for P3, P5 and P7", () => {
  const table = [
    ["mercedes", 709],
    ["ferrari", 531],
    ["red_bull", 456],
    ["mclaren", 456],
    ["rb", 116],
    ["alpine", 87],
    ["haas", 31],
    ["audi", 29],
    ["williams", 16],
    ["aston_martin", 7],
    ["cadillac", 0],
  ].map(([id, points]) => s(id as string, points as number, 0));
  const events = [race(24, "Abu Dhabi")];
  assert.deepEqual(fights(table, events, "constructors"), [
    { at: 2, to: 3, ids: ["red_bull", "mclaren"] },
    { at: 4, to: 5, ids: ["rb", "alpine"] },
    {
      at: 6,
      to: 10,
      ids: ["haas", "audi", "williams", "aston_martin", "cadillac"],
    },
  ]);
  assert.deepEqual(split(table, events, "constructors", 4), 4);
});

test("a tie between teams with equal countbacks depends on the finishes", () => {
  const table = [s("a", 100, 2), s("b", 100, 2)];
  assert.equal(tieBreak(table, [race(24, "R24")], "a", "b"), "depends");
});

test("a rival points cap lists the best finish pairs that stay within it", () => {
  assert.deepEqual(finishesAtMost("race", 27), [
    { best: 1, other: 9 },
    { best: 2, other: 6 },
    { best: 3, other: 4 },
  ]);
  assert.deepEqual(finishesAtMost("race", 25), [
    { best: 1, other: null },
    { best: 2, other: 7 },
    { best: 3, other: 5 },
  ]);
  assert.deepEqual(finishesAtMost("sprint", 7), [
    { best: 2, other: null },
    { best: 3, other: 8 },
    { best: 4, other: 7 },
    { best: 5, other: 6 },
  ]);
  assert.deepEqual(finishesAtMost("race", 0), []);
});

test("a team points need lists the lowest finish pairs that reach it", () => {
  assert.deepEqual(finishesAtLeast("race", 26), [
    { best: 1, other: 10 },
    { best: 2, other: 6 },
    { best: 3, other: 4 },
  ]);
  assert.deepEqual(finishesAtLeast("race", 13), [
    { best: 3, other: null },
    { best: 4, other: 10 },
    { best: 5, other: 8 },
    { best: 6, other: 7 },
  ]);
  assert.deepEqual(finishesAtLeast("sprint", 15), [{ best: 1, other: 2 }]);
  assert.deepEqual(finishesAtLeast("race", 44), []);
});

test("2026 after Mexico: Antonelli has the title, so the fight moves to P2", () => {
  const afterMexico2026 = [
    s("antonelli", 380, 9),
    s("max_verstappen", 261, 2),
    s("hamilton", 259, 1),
  ];
  const left = [
    sprint(20, "Brazil"),
    race(20, "Brazil"),
    race(21, "Las Vegas"),
    race(22, "Qatar"),
    race(23, "Abu Dhabi"),
  ];
  assert.equal(settled(afterMexico2026, left, "drivers"), 1);
  assert.equal(settled(beforeAbuDhabi2025, abuDhabi, "drivers"), 0);
});
