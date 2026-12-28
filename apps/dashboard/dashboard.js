const el = (id) => document.getElementById(id);
let token = "",
  cursor = 0,
  query = "";
async function api(path, method = "GET", body) {
  const r = await fetch("/api/v1/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: JSON.stringify(body),
    redirect: "error",
  });
  if (!r.ok)
    throw Error(
      "Request failed (" + r.status + "). Check your access and settings.",
    );
  return r.json();
}
function on(id, fn) {
  const node = el(id);
  node.addEventListener(
    node.tagName === "FORM" ? "submit" : "click",
    async (e) => {
      e.preventDefault();
      el("message").textContent = "";
      try {
        await fn();
      } catch (err) {
        el("message").textContent = err.message;
      }
    },
  );
}
function add(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  (typeof parent === "string" ? el(parent) : parent).append(node);
  return node;
}
async function refresh() {
  ++revision;
  const { settings, stats, audit } = await api("sync/status");
  el("login").hidden = true;
  el("workspace").hidden = false;
  el("tools").hidden = false;
  el("overview").hidden = false;
  el("heading").textContent = "Overview";
  el("days").value = settings.retention;
  el("device").checked = settings.device_enabled;
  el("ai").checked = settings.ai_enabled;
  el("metrics").replaceChildren();
  for (const [key, title] of [
    ["total", "visits"],
    ["urls", "URLs"],
    ["domains", "domains"],
  ]) {
    const metric = add("metrics", "div", "");
    add(metric, "strong", stats[key].toLocaleString());
    add(metric, "span", title);
  }
  el("last").textContent =
    "Last import · " +
    (stats.last_sync ? new Date(stats.last_sync).toLocaleString() : "None");
  el("audit").replaceChildren();
  const labels = new Map([
    ["search_history", "Search"],
    ["get_recent_visits", "Recent"],
    ["get_browsing_stats", "Stats"],
    ["get_domain_history", "Domain"],
  ]);
  const stamp = new Intl.DateTimeFormat(undefined, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  for (const row of audit) {
    const item = add("audit", "details", "");
    const line = add(item, "summary", "");
    const date = new Date(row.at);
    const time = add(line, "time", stamp.format(date));
    time.dateTime = row.at;
    add(line, "b", labels.get(row.tool) ?? row.tool);
    add(line, "span", row.count.toLocaleString()).setAttribute(
      "aria-label",
      row.count + " results",
    );
    const status = add(line, "em", row.status === "ok" ? "OK" : row.status);
    if (row.status !== "ok") status.className = "failed";
    add(
      item,
      "p",
      [
        date.toLocaleString(),
        row.client,
        row.tool,
        row.status,
        row.count + " results",
      ].join(" · "),
    );
  }
  if (!audit.length)
    add("audit", "p", "No AI queries yet.").className = "empty";
  el("results").replaceChildren();
  add(
    "results",
    "p",
    stats.total ? "Leave blank for recent visits." : "No synced visits yet.",
  ).className = "empty";
  el("more").hidden = true;
}
let revision = 0;
async function find() {
  const request = ++revision;
  const data = await api("history/search", "POST", { query, cursor });
  if (request !== revision) return;
  el("results").replaceChildren();
  for (const v of data.visits) {
    const item = add("results", "article", "");
    const info = add(item, "div", "");
    add(info, "b", v.title || v.domain);
    add(info, "span", v.url);
    add(info, "small", new Date(v.visitedAt).toLocaleString());
    const button = add(item, "button", "Delete URL");
    button.className = "danger";
    button.setAttribute("aria-label", "Delete all visits to " + v.url);
    button.onclick = async () => {
      if (confirm("Delete all visits to " + v.url + "?"))
        try {
          await api("history", "DELETE", { urls: [v.url] });
          await refresh();
        } catch {
          el("message").textContent = "Deletion failed";
        }
    };
  }
  if (!data.visits.length) add("results", "p", "No matches.");
  cursor = data.nextCursor;
  el("more").hidden = cursor === null;
}
on("login", async () => {
  token = el("key").value.trim();
  el("key").value = "";
  await refresh();
});
on("lock", () => {
  token = "";
  document.body.replaceChildren();
  location.reload();
});
on("preferences", () => {
  const panel = el("panel");
  panel.hidden = !panel.hidden;
  el("preferences").setAttribute("aria-expanded", String(!panel.hidden));
  if (!panel.hidden) panel.scrollIntoView({ block: "nearest" });
});
on("refresh", refresh);
on("settings", async () => {
  const retention = Number(el("days").value);
  if (
    !confirm(
      "Apply access settings and permanently delete visits older than " +
        retention +
        " days?",
    )
  )
    return;
  await api("settings", "PATCH", {
    retention,
    device_enabled: el("device").checked,
    ai_enabled: el("ai").checked,
  });
  await refresh();
});
on("search", () => {
  el("more").hidden = true;
  query = el("query").value;
  cursor = 0;
  return find();
});
on("more", find);
on("clear", async () => {
  if (prompt("Type DELETE to clear all stored visits") === "DELETE") {
    await api("history", "DELETE", { all: true });
    await refresh();
  }
});
