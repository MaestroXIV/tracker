import type { TodoItem } from "./model/todo.ts";
import type { Owner } from "./model/types.ts";
import { S } from "./strings.ts";

/**
 * Morning and evening reminders. A scheduled GitHub Actions workflow (scripts/remind.mjs) sends a Web Push with
 * only "morning" or "evening" in it; the service worker then reads this device's own data to say what is still
 * to log. The public key comes from the repository variable VAPID_PUBLIC_KEY at build time and pairs with the
 * VAPID_PRIVATE_KEY secret, which only GitHub holds.
 */
export const VAPID_PUBLIC_KEY: string = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? "";
export const SECRETS_URL = "https://github.com/MaestroXIV/tracker/settings/secrets/actions/new";
export type Slot = "morning" | "evening";
export interface Times { morning: number; evening: number }
export const DEFAULT_TIMES: Times = { morning: 8, evening: 21 };

/** The text of a reminder. Without items (nothing on the device yet) it still says what to do. */
export function reminderText(slot: Slot, items?: TodoItem[]) {
  const list = items && (slot === "morning" ? items.filter((i) => i.g === "morning") : items);
  const names = list && [...new Set(list.map((i) => i.label))];
  const body = !names ? S.reminders.open[slot] : !names.length ? S.reminders.done[slot] : S.reminders.still(names.length > 5 ? [...names.slice(0, 4), S.reminders.more(names.length - 4)] : names);
  return { title: S.reminders.title[slot], body };
}

/** What the workflow needs for one phone, pasted into a repository secret. The subscription address is only usable with the private key. */
export const deviceCode = (sub: PushSubscription, t: Times) => JSON.stringify({ sub: sub.toJSON(), morning: t.morning, evening: t.evening, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
export const secretName = (me: Owner) => `REMIND_${me.toUpperCase()}`;

const KEY = "household-tracker.reminders";
export const readTimes = (): Times => { try { return { ...DEFAULT_TIMES, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return DEFAULT_TIMES; } };
export const saveTimes = (t: Times) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* kept for this visit */ } };

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

const key = (b64: string) => { const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64.length % 4)) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
export async function subscribe() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("denied");
  const ask = async () => { const reg = await navigator.serviceWorker.ready; return (await reg.pushManager.getSubscription()) ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(VAPID_PUBLIC_KEY) }); };
  // Without a service worker or the browser's push service this could wait forever.
  return Promise.race([ask(), new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 20000))]);
}
