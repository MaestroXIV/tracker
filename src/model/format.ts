import type { Metric } from "./metrics.ts";
import { S } from "../strings.ts";

const num = (v: number, d: number) => v.toLocaleString(S.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
export const clock = (v: number) => { const m = ((Math.round(v) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export const span = (v: number) => { const m = Math.round(v); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
type M = Pick<Metric, "kind" | "decimals" | "unit" | "agg">;

/** The bare number, for large figures with the unit beside it. */
export function short(m: M, v: number | null): string {
  if (v === null) return S.none;
  if (m.kind === "money") return `€${num(v, Number.isInteger(Math.round(v * 100) / 100) || v >= 100 ? 0 : 2)}`;
  if (m.kind === "time") return clock(v);
  if (m.kind === "span") return span(v);
  if (m.kind === "yesno") return num(v, Number.isInteger(v) ? 0 : 1);
  if (m.kind === "duration") return num(v, 0);
  return num(v, m.decimals);
}
export const withUnit = (m: M, v: number | null): string =>
  v === null ? S.none : ["money", "time", "span"].includes(m.kind) ? short(m, v) : m.kind === "yesno" ? S.days(v) : m.unit ? `${short(m, v)} ${m.unit}` : short(m, v);
/** A goal as it was typed: 80 kg, not 80.0 kg. */
export const goalText = (m: M, v: number): string => {
  if (["money", "time", "span", "yesno"].includes(m.kind)) return withUnit(m, v);
  const n = v.toLocaleString(S.locale, { maximumFractionDigits: 2 });
  return m.unit ? `${n} ${m.unit}` : n;
};
/** One day's value. */
export const dayValue = (m: M, v: number | null | undefined): string => (v === null || v === undefined ? S.none : m.kind === "yesno" ? (v ? S.yes : S.no) : m.kind === "rating" ? `${v}` : withUnit(m, v));
export function delta(m: M, v: number | null): string | null {
  if (v === null) return null;
  const a = Math.abs(v);
  const s = m.kind === "time" ? `${Math.round(a)} min` : m.kind === "span" ? (a < 60 ? `${Math.round(a)} min` : span(a)) : withUnit(m, a);
  const zero = m.kind === "time" || m.kind === "span" || m.kind === "duration" ? Math.round(a) === 0 : Number(a.toFixed(m.kind === "money" ? 0 : m.decimals)) === 0;
  return zero ? S.noChange : `${v > 0 ? "+" : "−"}${s}`;
}
export const unitText = (m: Metric): string =>
  m.kind === "rating" ? S.ofFive : m.kind === "yesno" ? S.daysInSeven : m.agg === "sum" ? (m.kind === "money" ? S.inSevenDays : S.unitInSevenDays(m.unit)) : m.latest ? m.unit : m.unit ? S.unitADay(m.unit) : S.average;
