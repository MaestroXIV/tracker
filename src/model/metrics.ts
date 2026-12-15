import { addDays, range, weekStart } from "./dates.ts";
import type { Agg, Field, Target, Tracker } from "./types.ts";

export type Kind = "number" | "money" | "duration" | "time" | "rating" | "yesno" | "span";
/** One daily series: a field, or something computed from fields (total spending, overnight fast). */
export interface Metric {
  key: string; id: string; tracker: Tracker; field?: Field; name: string; kind: Kind; agg: Agg; unit: string; decimals: number; latest: boolean;
  values: Map<string, number>;
}
export type Lookup = (date: string, tracker: string, field: string) => number | null;

/** A last meal after midnight belongs to the evening before. */
const lastMeal = (first: number | null, last: number | null) => (last === null ? null : first !== null && last < first ? last + 1440 : last);

export interface Series { entries: Iterable<{ date: string; tracker: string; field: string; value: number | null }> }
export function buildMetrics(trackers: Tracker[], entries: Series["entries"]): Metric[] {
  const raw = new Map<string, Map<string, number>>();
  for (const e of entries) {
    if (e.value === null) continue;
    const k = `${e.tracker}/${e.field}`;
    let m = raw.get(k); if (!m) raw.set(k, (m = new Map()));
    m.set(e.date, e.value);
  }
  return trackers.flatMap((t) => {
    const get = (f: string) => raw.get(`${t.id}/${f}`) ?? new Map<string, number>();
    const own: Metric[] = t.fields.map((f) => ({
      key: `${t.id}/${f.id}`, id: f.id, tracker: t, field: f, name: f.name, kind: f.unit === "€" ? "money" : f.type, agg: f.agg,
      unit: f.unit ?? "", decimals: f.decimals ?? (f.type === "rating" ? 1 : 0), latest: !!f.latest, values: get(f.id),
    }));
    const derived = (id: string, name: string, kind: Kind, agg: Agg, values: Map<string, number>, unit = ""): Metric => ({ key: `${t.id}/${id}`, id, tracker: t, name, kind, agg, unit, decimals: 0, latest: false, values });
    if (t.derive === "sum") {
      const total = new Map<string, number>();
      for (const m of own) for (const [d, v] of m.values) total.set(d, (total.get(d) ?? 0) + v);
      return [derived("total", t.name, own[0].kind, "sum", total, own[0].unit), ...own];
    }
    if (t.derive === "fast") {
      const first = get("first"), last = get("last"), win = new Map<string, number>(), fast = new Map<string, number>();
      for (const [d, f] of first) {
        const l = lastMeal(f, last.get(d) ?? null);
        if (l !== null) win.set(d, l - f);
        const y = addDays(d, -1), prev = lastMeal(first.get(y) ?? null, last.get(y) ?? null);
        if (prev !== null) fast.set(d, f + 1440 - prev);
      }
      return [...own, derived("window", "Eating window", "span", "mean", win), derived("fast", "Overnight fast", "span", "mean", fast)];
    }
    return own;
  });
}
export const primaryOf = (ms: Metric[], t: Tracker) => ms.find((m) => m.tracker.id === t.id && m.id === t.primary) ?? ms.find((m) => m.tracker.id === t.id)!;

export const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
export const valuesIn = (m: Metric, days: string[]) => days.flatMap((d) => { const v = m.values.get(d); return v === undefined ? [] : [v]; });
/** Combined value of a set of days, or null if nothing was logged. Yes/no counts the yes days. */
export function combine(m: Metric, days: string[]): number | null {
  const v = valuesIn(m, days);
  return !v.length ? null : m.agg === "mean" ? mean(v) : sum(v);
}
/** Today counts once something is logged; until then the last seven days end yesterday. */
export const lastDay = (m: Metric, today: string) => (m.values.has(today) ? today : addDays(today, -1));

export interface Summary { value: number | null; shown: number | null; delta: number | null; days: number }
export function summary(m: Metric, today: string, n = 7): Summary {
  const end = lastDay(m, today), value = combine(m, range(end, n)), before = combine(m, range(addDays(end, -n), n));
  let shown = value;
  if (m.latest) { const d = [...m.values.keys()].filter((x) => x <= today).sort().at(-1); shown = d ? m.values.get(d)! : null; }
  return { value, shown, delta: value === null || before === null ? null : value - before, days: valuesIn(m, range(end, n)).length };
}
export interface Goal { met: boolean; level: number }
/** level: how far the tile is filled, 0 to 1. For "at most" goals it is the share of the limit used, unless there is a starting point. */
export function goal(t: Target | undefined, value: number | null): Goal | null {
  if (!t || value === null) return null;
  const met = t.op === "min" ? value >= t.value : value <= t.value;
  const raw = t.start !== undefined && t.start !== t.value ? (t.start - value) / (t.start - t.value) : t.value ? value / t.value : met ? 1 : 0;
  return { met, level: Math.min(1, Math.max(0, raw)) };
}

/** 7-day rolling value: an average, or a 7-day total for things that add up. */
export const rolling = (m: Metric, days: string[], n = 7): (number | null)[] => days.map((d) => combine(m, range(d, n)));

export interface Period { start: string; mean: number | null; min: number | null; max: number | null; total: number | null; days: number }
export function periods(m: Metric, days: string[], by: "week" | "month"): Period[] {
  const g = new Map<string, number[]>();
  for (const d of days) {
    const k = by === "week" ? weekStart(d) : d.slice(0, 7) + "-01";
    const v = m.values.get(d);
    g.set(k, [...(g.get(k) ?? []), ...(v === undefined ? [] : [v])]);
  }
  return [...g].map(([start, v]) => ({ start, days: v.length, mean: mean(v), min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null, total: v.length ? sum(v) : null })).reverse();
}

export interface Pair { date: string; a: number; b: number }
/** lag 1 pairs yesterday's a with today's b. */
export const pairs = (a: Metric, b: Metric, days: string[], lag: 0 | 1): Pair[] =>
  days.flatMap((d) => { const x = a.values.get(addDays(d, -lag)), y = b.values.get(d); return x === undefined || y === undefined ? [] : [{ date: d, a: x, b: y }]; });
/** Pearson correlation; null when it is undefined (fewer than 3 pairs, or a series that never changes). */
export function pearson(p: Pair[]): number | null {
  if (p.length < 3) return null;
  const ma = mean(p.map((x) => x.a))!, mb = mean(p.map((x) => x.b))!;
  let ab = 0, aa = 0, bb = 0;
  for (const { a, b } of p) { ab += (a - ma) * (b - mb); aa += (a - ma) ** 2; bb += (b - mb) ** 2; }
  return aa < 1e-12 || bb < 1e-12 ? null : Math.max(-1, Math.min(1, ab / Math.sqrt(aa * bb)));
}
