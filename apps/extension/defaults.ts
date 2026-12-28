import { origin } from "../../packages/privacy/index.ts";
export function destination(custom: boolean, url: string, hosted: string) {
  if (custom) return origin(url);
  if (!hosted) return "";
  const server = origin(hosted);
  if (!server.startsWith("https://")) throw Error("Aethery requires HTTPS");
  return server;
}
