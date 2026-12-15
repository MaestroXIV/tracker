import type { Field, Owner, Tracker } from "./types.ts";

/** Older than any real edit, so a starting set never overwrites what another device has changed. */
export const SEED_TIME = "2000-01-01T00:00:00.000Z";

type Seed = Pick<Tracker, "name" | "icon" | "colour" | "fields" | "primary" | "derive"> & { id: string };
const f = (id: string, name: string, type: Field["type"], group: Field["group"], agg: Field["agg"], more: Partial<Field> = {}): Field => ({ id, name, type, group, agg, ...more });

const SEEDS: Seed[] = [
  { id: "weight", name: "Weight", icon: "weight", colour: "blue", primary: "kg", fields: [f("kg", "Weight", "number", "morning", "mean", { unit: "kg", decimals: 1, latest: true, min: 20, max: 300 })] },
  {
    id: "sleep", name: "Sleep", icon: "sleep", colour: "violet", primary: "hours",
    fields: [
      f("hours", "Hours slept", "number", "morning", "mean", { unit: "h", decimals: 1, input: "hm", min: 0, max: 24 }),
      f("score", "Sleep score", "number", "morning", "mean", { decimals: 0, min: 0, max: 100 }),
      f("deep", "Deep sleep", "number", "morning", "mean", { unit: "min", decimals: 0, optional: true, partOf: "hours", min: 0, max: 900 }),
      f("rem", "REM", "number", "morning", "mean", { unit: "min", decimals: 0, optional: true, min: 0, max: 900 }),
    ],
  },
  { id: "workout", name: "Workout", icon: "workout", colour: "red", primary: "minutes", fields: [f("minutes", "Workout", "duration", "day", "sum", { unit: "min" })] },
  { id: "children", name: "Children", icon: "children", colour: "yellow", primary: "minutes", fields: [f("minutes", "Time with children", "duration", "day", "mean", { unit: "min" })] },
  {
    id: "eating", name: "Eating", icon: "eating", colour: "orange", primary: "healthy", derive: "fast",
    fields: [
      f("first", "First meal", "time", "day", "mean"),
      f("last", "Last meal", "time", "evening", "mean"),
      f("healthy", "How healthy", "rating", "evening", "mean"),
      f("amount", "How much", "rating", "evening", "mean"),
    ],
  },
  { id: "water", name: "Water", icon: "water", colour: "cyan", primary: "amount", fields: [f("amount", "Water", "rating", "evening", "mean")] },
  {
    id: "spending", name: "Spending", icon: "spending", colour: "lime", primary: "total", derive: "sum",
    fields: [
      f("online", "Online", "number", "day", "sum", { unit: "€", decimals: 2, input: "add" }),
      f("groceries", "Groceries", "number", "day", "sum", { unit: "€", decimals: 2, input: "add" }),
    ],
  },
  { id: "bridge", name: "Bridge", icon: "bridge", colour: "green", primary: "played", fields: [f("played", "Played bridge", "yesno", "evening", "count")] },
  { id: "sex", name: "Sex", icon: "heart", colour: "pink", primary: "yes", fields: [f("yes", "Sex", "yesno", "evening", "count")] },
];

export const startingTrackers = (owner: Owner): Tracker[] =>
  SEEDS.map((s, i) => ({ ...structuredClone(s), id: `${owner}.${s.id}`, owner, visibility: "shared", order: i, archived: false, updatedAt: SEED_TIME }));
