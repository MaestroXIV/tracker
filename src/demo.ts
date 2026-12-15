import { range, weekday } from "./model/dates.ts";
import { startingTrackers } from "./model/defaults.ts";
import type { Entry, Owner, Target, Tracker } from "./model/types.ts";

/** Invented data for the demo, the same on every visit. */
function randoms(seed: number) {
  const next = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, gauss: (m: number, s: number) => m + s * Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next()), pick: <T,>(x: T[]) => x[Math.floor(next() * x.length)] };
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const GOALS: Record<string, Target> = {
  weight: { op: "max", value: 80, start: 85 }, sleep: { op: "min", value: 7.5 }, workout: { op: "min", value: 150 }, children: { op: "min", value: 90 },
  eating: { op: "min", value: 4 }, water: { op: "min", value: 4 }, spending: { op: "max", value: 300 }, bridge: { op: "min", value: 2 },
};
export function demoData(today: string, now = 1439): { trackers: Tracker[]; entries: Entry[] } {
  const entries: Entry[] = [], trackers: Tracker[] = [], days = range(today, 400);
  (["gregor", "hana"] as Owner[]).forEach((me, who) => {
    const r = randoms(11 + who * 7);
    for (const t of startingTrackers(me)) {
      const id = t.id.split(".")[1];
      if (who && id === "sex") continue;
      const target = GOALS[id];
      trackers.push({ ...t, ...(target && !(who && id === "weight") ? { target } : {}) });
    }
    const put = (date: string, t: string, field: string, value: number) => entries.push({ date, tracker: `${me}.${t}`, field, value, author: me, updatedAt: `${date}T20:00:00.000Z` });
    let lastWorkout = 0;
    days.forEach((d, i) => {
      const weekend = weekday(d) >= 5, isToday = d === today, skip = () => r.next() < 0.05;
      const w = who ? 61 + 0.5 * Math.sin(i / 40) : 88.5 - (5.9 * i) / 399 + 0.5 * Math.sin(i / 23);
      if (!skip() || isToday) put(d, "weight", "kg", Math.round(r.gauss(w, 0.22) * 10) / 10);
      const h = clamp(7 + (weekend ? 0.6 : 0) + (lastWorkout > 0 ? 0.35 : 0) + 0.3 * Math.sin(i / 9) + r.gauss(0, 0.45), 4.8, 9.3);
      put(d, "sleep", "hours", Math.round(h * 60) / 60);
      put(d, "sleep", "score", Math.round(clamp(40 + h * 5.4 + (lastWorkout ? 4 : 0) + r.gauss(0, 5), 30, 99)));
      if (r.next() < 0.85) { put(d, "sleep", "deep", Math.round(h * 60 * clamp(r.gauss(0.17, 0.02), 0.1, 0.25))); put(d, "sleep", "rem", Math.round(h * 60 * clamp(r.gauss(0.22, 0.03), 0.12, 0.3))); }
      const meal = Math.round(r.gauss(700, 32));
      if (!isToday || now > 480) put(d, "eating", "first", isToday ? Math.min(meal, now - 25) : meal);
      if (isToday) return;
      lastWorkout = r.next() < 0.5 ? r.pick([25, 30, 35, 40, 45, 60]) : 0;
      if (lastWorkout) put(d, "workout", "minutes", lastWorkout);
      put(d, "children", "minutes", Math.round(clamp(r.gauss(weekend ? 150 : 75, 22), 15, 300) / 5) * 5);
      put(d, "eating", "last", Math.round(r.gauss(1194, 36)));
      put(d, "eating", "healthy", clamp(Math.round(r.gauss(weekend ? 3.1 : 3.9, 0.8)), 1, 5));
      put(d, "eating", "amount", clamp(Math.round(r.gauss(3.1, 0.8)), 1, 5));
      put(d, "water", "amount", clamp(Math.round(r.gauss(3.6, 0.8)), 1, 5));
      put(d, "spending", "groceries", Math.round(r.pick([0, 0, 14, 22, 31, 48]) * (1 + r.next() * 0.3)));
      put(d, "spending", "online", r.pick([0, 0, 0, 0, 0, 12, 25, 39]));
      put(d, "bridge", "played", (weekday(d) === 1 || weekday(d) === 3 ? r.next() < (who ? 0.4 : 0.75) : r.next() < 0.08) ? 1 : 0);
      if (!who) put(d, "sex", "yes", r.next() < 0.25 ? 1 : 0);
    });
  });
  return { trackers, entries };
}
