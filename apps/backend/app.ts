import Fastify from "fastify";
import { timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { Store } from "../../packages/core/index.ts";
import { rpc } from "../../packages/mcp/index.ts";
import type { Pool } from "pg";
export async function app(
  db: Pool,
  keys: Record<"admin" | "device" | "ai", string>,
) {
  if (
    new Set(Object.values(keys)).size !== 3 ||
    Object.values(keys).some((k) => !k || k.length < 32)
  )
    throw Error("Set three distinct tokens of at least 32 characters");
  const server = Fastify({ bodyLimit: 1024 * 1024 });
  const store = new Store(db);
  await db.query(await readFile("packages/database/schema.sql", "utf8"));
  await store.purge();
  const timer = setInterval(
    () => store.purge().catch(() => console.error("Retention cleanup failed")),
    3600000,
  );
  timer.unref();
  server.addHook("onClose", async () => {
    clearInterval(timer);
  });
  server.setErrorHandler((e: any, _, reply) => {
    const status = e instanceof z.ZodError ? 400 : e.statusCode || 500;
    reply
      .code(status)
      .send({ error: status < 500 ? "Invalid request" : "Service error" });
  });
  server.addHook("onRequest", async (req, reply) => {
    reply
      .header("Cache-Control", "no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header(
        "Content-Security-Policy",
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
      );
    const path = req.routeOptions.url;
    if (!path || ["/health", "/", "/dashboard.js", "/style.css"].includes(path))
      return;
    const role =
      path === "/mcp"
        ? "ai"
        : path.startsWith("/api/v1/device/")
          ? "device"
          : "admin";
    const actual = Buffer.from(req.headers.authorization ?? ""),
      expected = Buffer.from("Bearer " + keys[role]);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return reply.code(401).send({ error: "Unauthorized" });
    if (role === "ai" && req.headers.origin) return reply.code(403).send();
    if (role !== "admin" && !(await store.settings())[role + "_enabled"])
      return reply.code(403).send();
  });
  server.get("/health", async () => {
    await db.query("SELECT 1");
    return { ok: true };
  });
  for (const [url, file, type] of [
    ["/", "index.html", "text/html"],
    ["/dashboard.js", "dashboard.js", "text/javascript"],
    ["/style.css", "style.css", "text/css"],
  ]) {
    server.get(url, async (_, reply) =>
      reply
        .type(type + "; charset=utf-8")
        .send(await readFile("apps/dashboard/" + file)),
    );
  }
  for (const prefix of ["/api/v1/device", "/api/v1"]) {
    server.delete(prefix + "/history", (req) => store.remove(req.body));
  }
  server.post("/api/v1/device/batch", (req) => store.ingest(req.body));
  server.post("/api/v1/history/search", (req) => store.find(req.body));
  server.get("/api/v1/sync/status", async () => ({
    settings: await store.settings(),
    stats: await store.stats({}),
    audit: (await db.query("SELECT * FROM audit ORDER BY at DESC LIMIT 50"))
      .rows,
  }));
  server.patch("/api/v1/settings", async (req) => {
    const p = z
      .object({
        retention: z.number().int().min(1).max(3650),
        ai_enabled: z.boolean(),
        device_enabled: z.boolean(),
      })
      .strict()
      .parse(req.body);
    await db.query(
      "UPDATE settings SET retention=$1,ai_enabled=$2,device_enabled=$3",
      [p.retention, p.ai_enabled, p.device_enabled],
    );
    await store.purge();
    return store.settings();
  });
  server.post("/mcp", async (req, reply) => {
    const r = await rpc(
      store,
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: req.headers.accept ?? "",
        },
        body: JSON.stringify(req.body),
      }),
    );
    return reply.code(r.status).type(r.type).send(r.body);
  });
  return server;
}
