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
  el(parent).append(node);
  return node;
}
async function refresh() {
  const { settings, stats, audit } = await api("sync/status");
  el("login").hidden = true;
  el("workspace").hidden = false;
  el("lock").hidden = false;
  el("days").value = settings.retention;
  el("device").checked = settings.device_enabled;
  el("ai").checked = settings.ai_enabled;
  el("metrics").replaceChildren();
  for (const [key, title] of [
    ["total", "visits"],
    ["urls", "URLs"],
    ["domains", "domains"],
  ])
    add("metrics", "strong", stats[key] + " " + title);
  el("last").textContent =
    "Latest stored import · " +
    (stats.last_sync ? new Date(stats.last_sync).toLocaleString() : "None");
  el("audit").replaceChildren();
  for (const row of audit)
    add(
      "audit",
      "article",
      [
        new Date(row.at).toLocaleString(),
        row.client,
        row.tool,
        row.status,
        row.count + " results",
      ].join(" · "),
    );
  if (!audit.length) add("audit", "p", "No AI queries yet.");
  el("results").replaceChildren();
  el("more").hidden = true;
}
async function find() {
  const data = await api("history/search", "POST", { query, cursor });
  el("results").replaceChildren();
  for (const v of data.visits) {
    const item = add("results", "article", "");
    const text = document.createElement("span");
    text.textContent = [v.title, v.url, new Date(v.visitedAt).toLocaleString()]
      .filter(Boolean)
      .join("\n");
    const button = document.createElement("button");
    button.textContent = "Delete URL";
    button.className = "danger";
    button.onclick = async () => {
      if (confirm("Delete all visits to " + v.url + "?"))
        try {
          await api("history", "DELETE", { urls: [v.url] });
          await refresh();
        } catch {
          el("message").textContent = "Deletion failed";
        }
    };
    item.append(text, button);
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
on("lock", () => location.reload());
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
