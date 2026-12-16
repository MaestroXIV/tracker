import type { Group, Tracker } from "./types.ts";

export interface TodoItem { t: Tracker; g: Group; label: string }
export const GROUPS: Group[] = ["morning", "day", "evening"];

/**
 * What is still to log on a day, in the order of the day. Used by Home and by the reminders, which run in the
 * service worker, so it reads values through a function instead of the store.
 */
export function todo(trackers: Tracker[], value: (tracker: string, field: string) => number | null, ratings: (name: string) => string): TodoItem[] {
  return GROUPS.flatMap((g) => trackers.flatMap((t) => {
    const missing = t.fields.filter((f) => f.group === g && !f.optional && value(t.id, f.id) === null);
    const times = missing.filter((f) => f.type === "time" && t.fields.length > 1), others = missing.filter((f) => !times.includes(f));
    // Any amount logged means spending is done for now; it can still grow during the day.
    const spent = t.derive === "sum" && t.fields.some((f) => value(t.id, f.id) !== null);
    return [...times.map((f) => ({ t, g, label: f.name })), ...(others.length && !spent ? [{ t, g, label: t.derive === "fast" ? ratings(t.name) : t.name }] : [])];
  }));
}
