/// <reference lib="webworker" />
import { openDB } from "idb";
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { localDate } from "./model/dates.ts";
import { todo } from "./model/todo.ts";
import type { Entry, Owner, Tracker } from "./model/types.ts";
import { S } from "./strings.ts";
import { reminderText, type Slot } from "./reminders.ts";

declare const self: ServiceWorkerGlobalScope;

// The same offline behaviour the app had before reminders: everything precached, new versions take over at once.
self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL(`${import.meta.env.BASE_URL}index.html`), { denylist: [/\/(privacy|terms|about)\.html$/] }));

/** What is still to log today, read from this device only. The push itself carries nothing but "morning" or "evening". */
async function missing() {
  const db = await openDB("household-tracker");
  try {
    if (!db.objectStoreNames.contains("meta")) return null;
    const today = localDate(), meta = (await db.get("meta", "meta")) as { me?: Owner } | undefined;
    if (!meta?.me) return null;
    const trackers = ((await db.getAll("trackers")) as Tracker[]).filter((t) => t.owner === meta.me && !t.archived).sort((a, b) => a.order - b.order);
    const entries = (await db.getAll("entries", IDBKeyRange.bound(`${today}|`, `${today}|￿`))) as Entry[];
    const values = new Map(entries.map((e) => [`${e.tracker}|${e.field}`, e.value]));
    return { today, items: todo(trackers, (t, f) => values.get(`${t}|${f}`) ?? null, S.home.ratings) };
  } finally { db.close(); }
}

self.addEventListener("push", (e) => {
  let slot: Slot = "evening";
  try { if (e.data?.json()?.slot === "morning") slot = "morning"; } catch { /* no payload: treat as evening */ }
  e.waitUntil((async () => {
    const m = await missing().catch(() => null), text = reminderText(slot, m?.items);
    const first = m?.items.find((i) => slot === "evening" || i.g === "morning");
    const url = `${self.registration.scope}#/log${m ? `/${m.today}${first ? `/${first.t.id}.${first.g}` : ""}` : ""}`;
    await self.registration.showNotification(text.title, { body: text.body, tag: "reminder", icon: `${self.registration.scope}icon-192.png`, badge: `${self.registration.scope}icon-192.png`, data: { url } });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url: string = e.notification.data?.url ?? self.registration.scope;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })) as WindowClient[];
    const c = open.find((x) => x.url.startsWith(self.registration.scope));
    if (c) { await c.focus(); await c.navigate(url).catch(() => undefined); } else await self.clients.openWindow(url);
  })());
});
