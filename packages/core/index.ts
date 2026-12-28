import type { Pool } from "pg";
import { clean } from "../privacy/index.ts";
import { batch, search, deletion, range } from "../shared/index.ts";
import { z } from "zod";
export class Store {
  constructor(public db: Pool) {}
  async settings() {
    return (await this.db.query("SELECT * FROM settings")).rows[0];
  }
  async purge() {
    await this.db.query(
      "DELETE FROM visits USING settings WHERE visited_at < now()-make_interval(days=>retention)",
    );
    await this.db.query(
      "DELETE FROM removed USING settings WHERE until_time < now()-make_interval(days=>retention)",
    );
  }
  async ingest(raw: unknown) {
    const items = batch.parse(raw).visits.flatMap((v) => {
      const safe = clean(v.url, v.title);
      return safe && Date.parse(v.visitedAt) <= Date.now() + 60000
        ? [{ ...v, ...safe }]
        : [];
    });
    return this.write(async (db) => {
      const result = await db.query(
        `INSERT INTO visits(id,url,domain,title,visited_at)
 SELECT DISTINCT ON (id) id,url,domain,title,"visitedAt" FROM jsonb_to_recordset($1)
 AS v(id text,url text,domain text,title text,"visitedAt" timestamptz), settings
 WHERE "visitedAt">=now()-make_interval(days=>retention)
 AND (cleared_at IS NULL OR "visitedAt">cleared_at)
 AND NOT EXISTS (SELECT FROM removed WHERE url_hash=encode(sha256(convert_to(url,'UTF8')),'hex') AND until_time>="visitedAt")
 ON CONFLICT(id) DO NOTHING`,
        [JSON.stringify(items)],
      );
      return { inserted: result.rowCount };
    });
  }
  private async write<T>(fn: (db: import("pg").PoolClient) => Promise<T>) {
    const db = await this.db.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT FROM settings FOR UPDATE");
      const result = await fn(db);
      await db.query("COMMIT");
      return result;
    } catch (e) {
      await db.query("ROLLBACK");
      throw e;
    } finally {
      db.release();
    }
  }
  async remove(raw: unknown) {
    const op = deletion.parse(raw);
    return this.write(async (db) => {
      if ("all" in op) {
        await db.query("UPDATE settings SET cleared_at=clock_timestamp()");
        await db.query("DELETE FROM removed");
        return { deleted: (await db.query("DELETE FROM visits")).rowCount };
      }
      const urls = op.urls.map((u) => clean(u)?.url).filter(Boolean);
      await db.query(
        `INSERT INTO removed SELECT DISTINCT encode(sha256(convert_to(u,'UTF8')),'hex'),statement_timestamp() FROM unnest($1::text[]) u
 ON CONFLICT(url_hash) DO UPDATE SET until_time=excluded.until_time`,
        [urls],
      );
      return {
        deleted: (
          await db.query("DELETE FROM visits WHERE url=ANY($1)", [urls])
        ).rowCount,
      };
    });
  }
  async find(input: unknown) {
    const p = search.parse(input);
    const { rows } = await this.db.query(
      `SELECT url,title,domain,visited_at AS "visitedAt" FROM visits,settings
 WHERE visited_at>=greatest(coalesce($1::timestamptz,'-infinity'),now()-make_interval(days=>retention))
 AND visited_at<coalesce($2::timestamptz,'infinity')
 AND ($3::text[] IS NULL OR domain=ANY($3))
 AND strpos(lower(url||' '||coalesce(title,'')),lower($4))>0
 ORDER BY visited_at DESC,id LIMIT $5 OFFSET $6`,
      [p.from, p.to, p.domains, p.query ?? "", p.limit + 1, p.cursor],
    );
    return {
      visits: rows.slice(0, p.limit),
      nextCursor: rows.length > p.limit ? p.cursor + p.limit : null,
    };
  }
  async stats(input: unknown) {
    const p = z.object(range).parse(input);
    return (
      await this.db.query(
        `WITH filtered AS (SELECT * FROM visits,settings WHERE visited_at>=greatest(coalesce($1::timestamptz,'-infinity'),now()-make_interval(days=>retention)) AND visited_at<coalesce($2::timestamptz,'infinity'))
 SELECT count(*)::int AS total,count(distinct domain)::int AS domains,count(distinct url)::int AS urls,max(ingested_at) AS last_sync,
 (SELECT json_agg(t) FROM (SELECT domain,count(*)::int AS visits FROM filtered GROUP BY domain ORDER BY visits DESC, domain LIMIT 10)t) AS top,
 (SELECT json_agg(d) FROM (SELECT (visited_at AT TIME ZONE 'UTC')::date AS day,count(*)::int AS visits FROM filtered GROUP BY day ORDER BY day DESC LIMIT 31)d) AS daily FROM filtered`,
        [p.from, p.to],
      )
    ).rows[0];
  }
}
