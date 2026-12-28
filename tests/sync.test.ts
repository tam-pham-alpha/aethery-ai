import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  save,
  state,
  status,
  sync,
  queue,
  disconnect,
} from "../apps/extension/sync.ts";
test("filtered local import, offline replay, pause, deletion and server isolation", async () => {
  const now = Date.now();
  const local = { visitId: "1", visitTime: now - 100, isLocal: true };
  const history = {
    search: async ({ startTime }: any) =>
      startTime < local.visitTime
        ? [
            { url: "https://example.org/a?x=1" },
            { url: "https://mail.example.org" },
          ]
        : [],
    getVisits: async () => [local, { ...local, isLocal: false, visitId: "2" }],
  };
  Object.assign(globalThis, {
    chrome: { history, permissions: { contains: async () => true } },
  });
  const c = {
    server: "https://server.example.org",
    token: crypto.randomUUID(),
    days: 7,
    allow: [],
    exclude: [],
    start: now - 5000,
    paused: false,
    failures: 0,
    retry: 0,
  };
  await save(c);
  const calls: any[] = [];
  globalThis.fetch = async () => {
    throw Error("offline");
  };
  await sync();
  assert.equal((await status())?.pending, 1);
  assert.ok((await state())!.retry > now);
  globalThis.fetch = async (url, opt) => {
    calls.push([url, JSON.parse(String(opt?.body))]);
    return Response.json({ inserted: 1, deleted: 1 });
  };
  await sync();
  assert.equal(calls.length, 0);
  await sync(true);
  assert.equal(calls[0][1].visits.length, 1);
  assert.equal(calls[0][1].visits[0].url, "https://example.org/a");
  assert.equal((await status())?.pending, 0);
  await save({ ...c, paused: true, start: now });
  await queue(calls[0][1]);
  await queue({ urls: ["https://example.org/a"] });
  await sync(true);
  assert.equal(calls.length, 1);
  assert.equal((await status())?.pending, 1);
  await disconnect();
  await save({ ...c, start: now, server: "https://other.example.org" });
  await sync();
  assert.equal(calls.length, 1);
  assert.ok(!JSON.stringify(await status()).includes(c.token));
});
