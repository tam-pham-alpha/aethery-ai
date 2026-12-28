import { Pool } from "pg";
import { app } from "./app.ts";
const env = process.env;
if (!env.DATABASE_URL) throw Error("DATABASE_URL required");
const db = new Pool({ connectionString: env.DATABASE_URL });
const server = await app(db, {
  admin: env.ADMIN_TOKEN!,
  ai: env.AI_TOKEN!,
  device: env.DEVICE_TOKEN!,
});
await server.listen({
  host: env.HOST ?? "127.0.0.1",
  port: Number(env.PORT ?? 3000),
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, async () => {
    await server.close();
    await db.end();
  });
