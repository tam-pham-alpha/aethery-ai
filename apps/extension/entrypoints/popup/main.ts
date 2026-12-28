import { clean } from "../../../../packages/privacy/index.ts";
import { destination } from "../../defaults.ts";
import {
  draft,
  setDraft,
  clearDraft,
  type Draft,
  type status,
} from "../../sync.ts";
declare const __AETHERY_SERVER__: string;
const hosted = __AETHERY_SERVER__;
const el = (id: string) => document.getElementById(id)!;
const field = (id: string) => el(id) as HTMLInputElement;
const text = (id: string, value: string) => (el(id).textContent = value);
let current: Awaited<ReturnType<typeof status>> = null;
let settings: Draft = {
  server: destination(false, "", hosted),
  custom: false,
  token: "",
  days: 30,
  exclude: [],
  allow: [],
};
let page = "home",
  busy = false;
function display(next: string) {
  page = next;
  for (const id of ["home", "prefs", "review"]) el(id).hidden = id !== next;
  text("error", "");
  const title = next === "home" ? "Settings" : "Back to home";
  el("settings").title = title;
  el("settings").setAttribute("aria-label", title);
  window.scrollTo(0, 0);
}
function action(id: string, fn: () => unknown) {
  el(id).onclick = async () => {
    if (busy) return;
    busy = true;
    field(id).disabled = true;
    text("error", "");
    try {
      await fn();
    } catch (e) {
      text(
        "error",
        e instanceof InputError
          ? e.message
          : "Could not complete this step. Check permissions and try again.",
      );
    } finally {
      busy = false;
      field(id).disabled = false;
    }
  };
}
class InputError extends Error {}
function domains(id: string) {
  const list = field(id)
    .value.toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.some((d) => !/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(d)))
    throw new InputError("Enter domain names separated by commas.");
  return list;
}
function home() {
  display("home");
  const c = current;
  el("active").hidden = !c;
  el("preview").hidden = !!c;
  document.body.dataset.state = c?.paused ? "paused" : c ? "active" : "new";
  if (!c) {
    text("headline", "Find that page again.");
    text(
      "intro",
      "Take a peek at your recent links.\nNothing leaves your browser yet.",
    );
    text(
      "destination",
      (settings.custom ? settings.server : "Aethery") + " · Local preview",
    );
    return;
  }
  text(
    "headline",
    c.paused
      ? "Taking a breather."
      : c.error
        ? "Let’s reconnect."
        : c.last
          ? "Your links, in sync."
          : "Ready to sync.",
  );
  text(
    "intro",
    c.paused
      ? "Resuming will include visits from the break."
      : c.error
        ? "Check your server and permissions in Settings."
        : (c.last
            ? "Last delivery " + new Date(c.last).toLocaleString()
            : "Waiting for the first delivery.") +
          "\n" +
          (c.pending ? c.pending + " batches waiting" : "No batches waiting"),
  );
  el("sync").hidden = c.paused;
  text("toggle", c.paused ? "Resume" : "Pause");
  text("destination", c.server);
}
async function send(action: string, data = {}) {
  const result = await chrome.runtime.sendMessage({ action, ...data });
  if (result === undefined || result?.failed) throw Error();
  current = result;
  if (current) await clearDraft();
  home();
}
function mode() {
  const custom = field("mode").value === "custom";
  el("custom").hidden = !custom;
  el("credential").hidden = !!current || (!custom && !hosted);
  text(
    "endpoint",
    custom
      ? ""
      : hosted ||
          "Aethery hosting isn’t connected yet. Local preview is available.",
  );
}
function prefs() {
  display("prefs");
  const c = current ?? settings;
  const custom = current ? current.server !== hosted : settings.custom;
  field("mode").value = custom ? "custom" : "default";
  field("server").value = custom ? c.server : "";
  field("token").value = current ? "" : settings.token;
  field("days").value = String(c.days);
  field("exclude").value = c.exclude.join(", ");
  field("allow").value = c.allow.join(", ");
  for (const id of ["mode", "server", "days", "exclude", "allow"])
    field(id).disabled = !!current;
  el("paired").hidden = !current;
  el("done").hidden = !!current;
  if (current)
    text(
      "details",
      [
        current.server,
        current.error,
        "Scanned through " + new Date(current.start).toLocaleString(),
      ]
        .filter(Boolean)
        .join("\n"),
    );
  mode();
}
field("mode").onchange = () => {
  field("token").value = "";
  mode();
};
field("server").oninput = () => {
  field("token").value = "";
};
action("settings", () => (page === "home" ? prefs() : home()));
action("done", async () => {
  const custom = field("mode").value === "custom";
  let server;
  try {
    server = destination(custom, field("server").value.trim(), hosted);
  } catch {
    throw new InputError("Enter an HTTPS server address or HTTP on localhost.");
  }
  const token = server ? field("token").value.trim() : "";
  if (token && token.length < 32)
    throw new InputError(
      "Check the device token. It needs at least 32 characters.",
    );
  const next = {
    custom,
    server,
    token,
    days: Number(field("days").value),
    exclude: domains("exclude"),
    allow: domains("allow"),
  };
  await setDraft(next);
  settings = next;
  field("token").value = "";
  home();
});
action("preview", async () => {
  const c = settings;
  if (!(await chrome.permissions.request({ permissions: ["history"] })))
    throw new InputError("Allow history access for a local preview.");
  const rows = await chrome.history.search({
    text: "",
    startTime: c.days ? Date.now() - c.days * 86400000 : 0,
    maxResults: 100,
  });
  const list = rows
    .map((r) => clean(r.url ?? "", r.title, c.exclude, c.allow))
    .filter(Boolean)
    .slice(0, 10);
  display("review");
  text(
    "summary",
    (c.days ? "Past " + c.days + " days" : "All available history") +
      " · Sample of up to 100 recent URLs. Nothing sent.",
  );
  text(
    "sample",
    list
      .map((s) => [s?.title, s?.url].filter(Boolean).join("\n"))
      .join("\n\n") || "No matching links yet.",
  );
  const ready = !!(c.server && c.token);
  el("connect").hidden = !ready;
  el("configure").hidden = ready;
  text(
    "notice",
    !c.server
      ? "Aethery hosting isn’t connected yet. Preview stays on this device."
      : !c.token
        ? "Add a device token in Settings to sync with " + c.server + "."
        : "Send filtered URLs, titles and visit times continuously to " +
          c.server +
          " and allow its AI client to search them. Filters may miss private data. Removing a URL can delete all its visits.",
  );
});
action("connect", async () => {
  if (page !== "review" || current || !settings.server || !settings.token)
    throw Error();
  const u = new URL(settings.server);
  if (
    !(await chrome.permissions.request({
      origins: [u.protocol + "//" + u.hostname + "/*"],
    }))
  )
    throw new InputError("Server access was not granted.");
  await send("connect", settings);
});
action("configure", prefs);
action("back", home);
action("sync", () => send("sync"));
action("toggle", () => send(current?.paused ? "resume" : "pause"));
action("disconnect", async () => {
  if (confirm("Disconnect and discard pending jobs?")) {
    await send("disconnect");
    location.reload();
  }
});
async function start() {
  const saved = await draft();
  if (saved && (saved.custom || saved.server === settings.server))
    settings = saved;
  else if (saved) await clearDraft();
  await send("status");
}
field("settings").disabled = true;
start()
  .then(() => (field("settings").disabled = false))
  .catch(() => text("error", "Could not load Aethery. Reopen the popup."));
