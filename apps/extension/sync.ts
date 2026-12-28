import { openDB } from "idb";
import { clean, origin } from "../../packages/privacy/index.ts";
import type { Visit } from "../../packages/shared/index.ts";
export type Rules = { exclude: string[]; allow: string[]; days: number };
export type Config = Rules & {
  server: string;
  token: string;
  start: number;
  paused: boolean;
  retry: number;
  failures: number;
  last?: number;
  error?: string;
};
type Job = { visits: Visit[] } | { urls: string[] } | { all: true };
const connect = () =>
  openDB("aethery", 1, {
    upgrade(db) {
      db.createObjectStore("state");
      db.createObjectStore("jobs", { autoIncrement: true });
    },
  });
let connection: ReturnType<typeof connect> | undefined;
const database = () =>
  (connection ??= connect().catch((error) => {
    connection = undefined;
    throw error;
  }));
export async function state(): Promise<Config | undefined> {
  return (await database()).get("state", "config");
}
export async function save(c: Config) {
  await (await database()).put("state", c, "config");
}
export async function disconnect() {
  const tx = (await database()).transaction(["jobs", "state"], "readwrite");
  await tx.objectStore("jobs").clear();
  await tx.objectStore("state").clear();
  await tx.done;
}
export async function status() {
  const c = await state();
  if (!c) return null;
  const { token, ...rest } = c;
  return { ...rest, pending: await (await database()).count("jobs") };
}
export async function queue(job: Job) {
  const db = await database();
  const tx = db.transaction("jobs", "readwrite");
  if ("all" in job) await tx.store.clear();
  if ("urls" in job) {
    const removed = new Set(job.urls);
    let cursor = await tx.store.openCursor();
    while (cursor) {
      const value: Job = cursor.value;
      if ("visits" in value) {
        const visits = value.visits.filter((v) => !removed.has(v.url));
        if (!visits.length) await cursor.delete();
        else if (visits.length !== value.visits.length)
          await cursor.update({ visits });
      }
      cursor = await cursor.continue();
    }
  }
  await tx.store.add(job);
  await tx.done;
}
export async function flush(c: Config) {
  const db = await database();
  for (let i = 0; i < 10 && !c.paused; i++) {
    const cursor = await db.transaction("jobs").store.openCursor();
    if (!cursor) break;
    const job: Job = cursor.value,
      upload = "visits" in job;
    const response = await fetch(
      origin(c.server) + "/api/v1/device/" + (upload ? "batch" : "history"),
      {
        method: upload ? "POST" : "DELETE",
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
        headers: {
          Authorization: "Bearer " + c.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(job),
      },
    );
    if (!response.ok) throw Error("HTTP " + response.status);
    const data = await response.json();
    if (!Number.isInteger(upload ? data.inserted : data.deleted))
      throw Error("Unexpected response");
    await db.delete("jobs", cursor.key);
    c.last = Date.now();
  }
}
export async function scan(c: Config) {
  // Bound each alarm's work. Split dense windows instead of skipping URLs.
  const now = Date.now();
  for (let i = 0; i < 5 && c.start < now; i++) {
    let end = now;
    let rows;
    while (true) {
      rows = await chrome.history.search({
        text: "",
        startTime: c.start,
        endTime: end,
        maxResults: 201,
      });
      if (rows.length < 201) break;
      if (end - c.start <= 1) throw Error("History window too dense");
      end = Math.floor((c.start + end) / 2);
    }
    const visits: Visit[] = [];
    for (const row of rows) {
      const safe = clean(row.url ?? "", row.title, c.exclude, c.allow);
      if (!safe || !row.url) continue;
      for (const v of await chrome.history.getVisits({ url: row.url })) {
        if (
          !v.isLocal ||
          !v.visitTime ||
          v.visitTime < c.start ||
          v.visitTime >= end
        )
          continue;
        visits.push({
          url: safe.url,
          title: safe.title,
          id: v.visitId,
          visitedAt: new Date(v.visitTime).toISOString(),
        });
      }
    }
    // Commit jobs and the watermark together so worker termination cannot split them.
    const tx = (await database()).transaction(["state", "jobs"], "readwrite");
    for (let i = 0; i < visits.length; i += 100)
      await tx.objectStore("jobs").add({ visits: visits.slice(i, i + 100) });
    await tx.objectStore("state").put({ ...c, start: end }, "config");
    await tx.done;
    c.start = end;
    if (visits.length >= 1000) break;
  }
}
export async function sync(manual = false) {
  const c = await state();
  if (!c || c.paused || (!manual && c.retry > Date.now())) return;
  try {
    if (
      !(await chrome.permissions.contains({
        permissions: ["history"],
        origins: [
          new URL(c.server).protocol + "//" + new URL(c.server).hostname + "/*",
        ],
      }))
    ) {
      c.paused = true;
      throw Error("Permission revoked");
    }
    if ((await (await database()).count("jobs")) < 20) await scan(c);
    await flush(c);
    c.failures = 0;
    c.retry = 0;
    delete c.error;
  } catch (e) {
    c.error =
      e instanceof Error && /^HTTP [0-9]{3}$/.test(e.message)
        ? e.message
        : "Sync unavailable";
    c.retry = Date.now() + 60000 * 2 ** Math.min(c.failures++, 6);
  }
  await save(c);
}

// Never reuse a pending credential for a different destination.
export type Draft = Rules & { server: string; custom: boolean; token: string };
export async function draft(): Promise<Draft | undefined> {
  return (await database()).get("state", "draft");
}
export async function setDraft(value: Draft) {
  await (await database()).put("state", value, "draft");
}
export async function clearDraft() {
  await (await database()).delete("state", "draft");
}
