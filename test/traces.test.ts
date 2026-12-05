import assert from "node:assert/strict";
import { test } from "node:test";
import { Session } from "../src/server/timing.ts";
import type { Json } from "../src/shared/merge.ts";

test("a reconnect snapshot keeps the trace of a best lap that ended before it", () => {
  const session = new Session();
  const line = {
    NumberOfLaps: 2,
    LastLapTime: { Value: "1:20.000" },
    BestLapTime: { Value: "1:20.000" },
  };
  const car = (t: number) =>
    session.apply({ t, topic: "CarData", data: { "1": [t / 1000, 0, 0, 0] } });
  const timing = (t: number, lines: Json) =>
    session.apply({ t, topic: "TimingData", data: { Lines: { "1": lines } } });
  timing(0, { NumberOfLaps: 1 });
  for (let t = 1000; t < 90_000; t += 1000) car(t);
  timing(90_000, line);
  for (let t = 90_000; t < 100_000; t += 1000) car(t);
  const before = structuredClone(session.traces.laps["1"]![2]);
  timing(200_000, line);
  for (let t = 200_000; t < 210_000; t += 1000) car(t);
  assert.ok(before?.car.length);
  assert.deepEqual(session.traces.laps["1"]![2], before);
});
