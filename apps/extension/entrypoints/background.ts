import { defineBackground } from "wxt/utils/define-background";
import { clean, origin } from "../../../packages/privacy/index.ts";
import { disconnect, queue, save, state, status, sync } from "../sync.ts";
export default defineBackground(() => {
  const lock = <T>(fn: () => Promise<T>) =>
    navigator.locks.request("aethery", fn);
  const schedule = () => chrome.alarms.create("sync", { periodInMinutes: 1 });
  chrome.runtime.onInstalled.addListener(schedule);
  chrome.runtime.onStartup.addListener(schedule);
  chrome.alarms.onAlarm.addListener(() => void lock(() => sync()));
  const removed = (event: chrome.history.RemovedResult) =>
    void lock(async () => {
      const c = await state();
      if (!c) return;
      if (event.allHistory) {
        await queue({ all: true });
        c.start = Date.now();
        await save(c);
      } else {
        const urls = [
          ...new Set(
            (event.urls ?? [])
              .map((u) => clean(u, null, c.exclude, c.allow)?.url)
              .filter((s): s is string => !!s),
          ),
        ];
        while (urls.length) await queue({ urls: urls.splice(0, 100) });
      }
    });
  const listen = () => {
    if (chrome.history && !chrome.history.onVisitRemoved.hasListener(removed))
      chrome.history.onVisitRemoved.addListener(removed);
  };
  listen();
  chrome.permissions.onAdded.addListener(listen);
  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.tab) return false;
    lock(async () => {
      const c = await state();
      if (msg.action === "connect" && !c) {
        const { server, token, allow, exclude, days } = msg;
        if (![0, 7, 30, 90].includes(days) || token.length < 32) throw Error();
        await save({
          server: origin(server),
          token,
          allow,
          exclude,
          days,
          start: days ? Date.now() - days * 86400000 : 0,
          paused: false,
          retry: 0,
          failures: 0,
        });
        await schedule();
      } else if (msg.action === "disconnect") await disconnect();
      else if (c && msg.action === "pause") {
        c.paused = true;
        await save(c);
      } else if (c && msg.action === "resume") {
        c.paused = false;
        c.retry = 0;
        await save(c);
      } else if (msg.action === "sync") await sync(true);
      return status();
    }).then(respond, () => respond({ failed: true }));
    return true;
  });
});
