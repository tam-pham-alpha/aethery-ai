import test from "node:test";
import assert from "node:assert/strict";
import { Pool } from "pg";
import { app } from "../apps/backend/app.ts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
test(
  "isolated Postgres + HTTP + MCP",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const schema = "fixture_" + crypto.randomUUID().replaceAll("-", "");
    const db = new Pool({
      connectionString: process.env.TEST_DATABASE_URL,
      options: "-c search_path=" + schema,
    });
    await db.query("CREATE SCHEMA " + schema);
    t.after(async () => {
      await db.query("DROP SCHEMA " + schema + " CASCADE");
      await db.end();
    });
    const keys = {
      admin: crypto.randomUUID(),
      ai: crypto.randomUUID(),
      device: crypto.randomUUID(),
    };
    const server = await app(db, keys);
    t.after(() => server.close());
    const addr = await server.listen({ port: 0, host: "127.0.0.1" });
    const call = (url: string, token: string, body?: any, method = "POST") =>
      fetch(addr + "/api/v1/" + url, {
        method,
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
    const sample = {
      id: "v1",
      url: "https://news.example.org/a?private=yes",
      visitedAt: new Date(Date.now() - 3000).toISOString(),
      title: "Trees",
    };
    const batch = {
      visits: [
        sample,
        { ...sample, id: "v2", url: "https://mail.example.org" },
        { ...sample, id: "v3", url: "https://docs.example.org" },
      ],
    };
    assert.equal((await call("device/batch", keys.ai, batch)).status, 401);
    assert.equal((await call("history/search", keys.device, {})).status, 401);
    for (const inserted of [2, 0])
      assert.deepEqual(
        await (await call("device/batch", keys.device, batch)).json(),
        { inserted },
      );
    const client = new Client({ name: "fixture", version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(addr + "/mcp"), {
        requestInit: { headers: { Authorization: "Bearer " + keys.ai } },
      }),
    );
    t.after(() => client.close());
    const { tools } = await client.listTools();
    assert.equal(tools.length, 4);
    for (const tool of tools) {
      assert.ok(tool.annotations?.readOnlyHint);
      const result = await client.callTool({
        name: tool.name,
        arguments:
          tool.name === "get_domain_history"
            ? { domain: "news.example.org" }
            : tool.name === "get_browsing_stats"
              ? {}
              : { limit: 1 },
      });
      assert.ok(!result.isError, JSON.stringify(result));
      const data = JSON.parse((result.content as any)[0].text);
      assert.equal(data.total ?? data.visits.length, data.total ? 2 : 1);
      assert.ok(!JSON.stringify(data).includes("private"));
    }
    const status = await (
      await call("sync/status", keys.admin, undefined, "GET")
    ).json();
    assert.equal(status.audit.length, 4);
    assert.ok(!JSON.stringify(status.audit).includes("example"));
    for (const op of [{ urls: [sample.url] }, { all: true }]) {
      assert.deepEqual(
        await (await call("device/history", keys.device, op, "DELETE")).json(),
        { deleted: 1 },
      );
      assert.deepEqual(
        await (await call("device/batch", keys.device, batch)).json(),
        { inserted: 0 },
      );
    }
    await call(
      "settings",
      keys.admin,
      { retention: 7, device_enabled: false, ai_enabled: false },
      "PATCH",
    );
    assert.equal((await call("device/batch", keys.device, batch)).status, 403);
  },
);
