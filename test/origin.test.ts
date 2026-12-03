import assert from "node:assert/strict";
import { test } from "node:test";
import { archive, F1_ORIGIN } from "../src/server/origin.ts";
import * as token from "../src/server/token.ts";

const jwt = (claims: object) =>
  `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;

test("archive files that F1 denies come from the FastF1 mirror without the F1TV token", async (t) => {
  const value = jwt({ exp: Date.now() / 1000 + 3600 });
  await token.save(token.key("fan"), value);
  const sent: [string, RequestInit | undefined][] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init?: RequestInit) => {
      sent.push([url, init]);
      if (url.startsWith(F1_ORIGIN))
        return new Response("", {
          status: url.includes("/2022/") ? 403 : 401,
        });
      return new Response("mirror");
    },
  );
  const res = await archive("2022/Index.json");
  assert.equal(await res.text(), "mirror");
  assert.deepEqual(sent[0]?.[1], {
    headers: { authorization: `Bearer ${value}` },
  });
  assert.deepEqual(sent[1], [
    "https://livetiming-mirror.fastf1.dev/static/2022/Index.json",
    undefined,
  ]);
  assert.equal((await archive("2024/Index.json")).status, 401);
  assert.equal(sent.length, 3);
});
