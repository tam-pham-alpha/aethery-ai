import { clean, origin } from "../../../../packages/privacy/index.ts";
const el = (id: string) => document.getElementById(id)!;
const value = (id: string) => (el(id) as HTMLInputElement).value.trim();
function domains(id: string) {
  const list = value(id)
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.some((d) => !/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(d)))
    throw Error("Enter hostnames only");
  return list;
}
function options() {
  return {
    server: origin(value("server")),
    token: value("token"),
    days: Number(value("days")),
    allow: domains("allow"),
    exclude: domains("exclude"),
  };
}
function action(id: string, fn: () => Promise<void>) {
  el(id).onclick = async () => {
    el("error").textContent = "";
    try {
      await fn();
    } catch {
      el("error").textContent =
        "Check the server address, device token, domains and permissions.";
    }
  };
}
async function show(action: string, data = {}) {
  const c = await chrome.runtime.sendMessage({ action, ...data });
  if (c?.failed || c === undefined) throw Error();
  el("setup").hidden = !!c;
  el("active").hidden = !c;
  if (!c) return;
  el("info").textContent = [
    c.server,
    c.paused ? "Paused" : "Enabled",
    c.error || "",
    c.pending + " batches pending",
    "Last delivery: " + (c.last ? new Date(c.last).toLocaleString() : "none"),
    "Scanned through: " + new Date(c.start).toLocaleString(),
    "Excluded: " + c.exclude.join(", "),
    "Allowed: " + (c.allow.join(", ") || "all"),
  ]
    .filter(Boolean)
    .join("\n");
  el("pause").hidden = c.paused;
  el("resume").hidden = !c.paused;
  el("sync").hidden = c.paused;
}
let revision = 0;
el("setup").oninput = () => {
  revision++;
  el("review").hidden = true;
};
action("preview", async () => {
  const n = ++revision,
    c = options(),
    u = new URL(c.server);
  el("review").hidden = true;
  if (
    c.token.length < 32 ||
    !(await chrome.permissions.request({
      permissions: ["history"],
      origins: [u.protocol + "//" + u.hostname + "/*"],
    }))
  )
    throw Error();
  const rows = await chrome.history.search({
    text: "",
    startTime: c.days ? Date.now() - c.days * 86400000 : 0,
    maxResults: 100,
  });
  const sample = rows
    .map((r) => clean(r.url ?? "", r.title, c.exclude, c.allow))
    .filter(Boolean)
    .slice(0, 10);
  if (revision !== n) return;
  el("sample").textContent = [
    "Destination: " + c.server,
    "Sample from up to 100 recent URLs (local visits only during sync)",
    ...sample.map((s) => [s?.title, s?.url].filter(Boolean).join("\n")),
  ].join("\n\n");
  el("review").hidden = false;
});
action("connect", async () => {
  await show("connect", options());
  (el("token") as HTMLInputElement).value = "";
  el("review").hidden = true;
});
for (const name of ["pause", "resume", "sync"]) action(name, () => show(name));
action("disconnect", async () => {
  if (confirm("Discard pending jobs and disconnect?")) await show("disconnect");
});
show("status").catch(() => (el("error").textContent = "Worker unavailable"));
