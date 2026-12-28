import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
const values = [
  "POSTGRES_PASSWORD",
  "ADMIN_TOKEN",
  "DEVICE_TOKEN",
  "AI_TOKEN",
].map((key) => key + "=" + randomBytes(32).toString("hex"));
writeFileSync(".env", values.join("\n") + "\n", { flag: "wx", mode: 0o600 });
console.log("Created private .env. Keep it out of source control.");
