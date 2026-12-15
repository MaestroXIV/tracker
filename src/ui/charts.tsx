import { useState, type PointerEvent } from "react";
import { addDays, range, show, weekStart, weekday } from "../model/dates.ts";
import { goalText, clock, dayValue, short, withUnit } from "../model/format.ts";
import { rolling, type Metric, type Pair } from "../model/metrics.ts";
import type { Target } from "../model/types.ts";
import { S } from "../strings.ts";
import { Sized, useApp, useNeutral } from "./context.tsx";
import { half, step, type Tone } from "./palette.ts";

type Pt = [number, number];
/** A smooth line that never overshoots the points it joins. */
export function smooth(p: Pt[]): string {
  if (!p.length) return "";
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
    const lo = Math.min(b[1], c[1]), hi = Math.max(b[1], c[1]), k = (y: number) => Math.min(hi, Math.max(lo, y));
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${k(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${k(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d;
}
/** Splits a series at gaps, so nothing is drawn where nothing was logged. */
function runs(v: (number | null)[], x: (i: number) => number, y: (v: number) => number): Pt[][] {
  const out: Pt[][] = []; let cur: Pt[] = [];
  v.forEach((q, i) => { if (q === null) { if (cur.length) out.push(cur); cur = []; } else cur.push([x(i), y(q)]); });
  if (cur.length) out.push(cur);
  return out;
}
const extent = (v: (number | null)[]): [number, number] => { const x = v.filter((q): q is number => q !== null); return x.length ? [Math.min(...x), Math.max(...x)] : [0, 1]; };
function ticks(lo: number, hi: number, minutes: boolean, n = 3): number[] {
  const raw = (hi - lo) / n || 1;
  const steps = minutes ? [5, 10, 15, 30, 60, 120, 180, 240, 360] : [1, 2, 5].flatMap((k) => [-2, -1, 0, 1, 2, 3].map((e) => k * 10 ** e)).sort((a, b) => a - b);
  const s = steps.find((x) => x >= raw) ?? steps.at(-1)!;
  const out = []; for (let t = Math.ceil(lo / s) * s; t <= hi + 1e-9; t += s) out.push(Number(t.toFixed(6)));
  return out;
}
const tickText = (m: Metric, v: number) => (m.kind === "time" ? clock(v) : m.kind === "span" ? `${Number((v / 60).toFixed(1))} h` : v.toLocaleString(S.locale));

export function Spark({ values, colour, ring, width, height }: { values: (number | null)[]; colour: string; ring: string; width: number; height: number }) {
  const [lo, hi] = extent(values), y = (v: number) => (hi === lo ? height / 2 : 6 + (height - 12) * (1 - (v - lo) / (hi - lo))), x = (i: number) => 3 + ((width - 12) * i) / Math.max(1, values.length - 1);
  const r = runs(values, x, y), end = r.at(-1)?.at(-1);
  return <svg width={width} height={height} aria-hidden="true">{r.map((p, i) => <path key={i} d={smooth(p)} fill="none" stroke={colour} strokeWidth="2.6" strokeLinecap="round" />)}{end && <circle cx={end[0]} cy={end[1]} r="4.500" fill={colour} stroke={ring} strokeWidth="2" />}</svg>;
}

/** Daily values, the 7-day line and the target. Totals show daily bars under a 7-day total, on the same scale. */
export function Trend({ m, days, target, tone, height = 220 }: { m: Metric; days: string[]; target?: Target; tone: Tone; height?: number }) {
  const [at, setAt] = useState<number | null>(null), n = useNeutral();
  const daily = days.map((d) => m.values.get(d) ?? null), line = rolling(m, days), total = m.agg === "sum", minutes = m.kind === "time" || m.kind === "span";
  if (daily.every((v) => v === null)) return <p className="mut empty">{S.nothingYet}</p>;
  let [lo, hi] = extent([...daily, ...line, ...(target ? [target.value] : [])]);
  if (m.kind === "rating") [lo, hi] = [1, 5]; else if (total) lo = 0;
  const padY = (hi - lo || 1) * 0.08; if (m.kind !== "rating") { if (!total) lo -= padY; hi += padY; }
  const pl = minutes ? 40 : 34, pr = 10, pt = 10, pb = 24, ih = height - pt - pb, y = (v: number) => pt + ih * (1 - (v - lo) / (hi - lo));
  const i = at ?? days.length - 1, latest = line[i];
  return (
    <Sized height={height + 30}>{(w) => {
      const iw = w - pl - pr, x = (k: number) => pl + (iw * (k + (total ? 0.5 : 0))) / Math.max(1, days.length - (total ? 0 : 1)), segs = runs(line, x, y), id = `fill-${m.key.replace(/\W/g, "")}`;
      const move = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(days.length - 1, Math.round(((e.clientX - r.left - pl) / iw) * (days.length - 1))))); };
      const labels = days.length <= 7 ? days.map((_, k) => k) : [0, Math.floor((days.length - 1) / 2), days.length - 1];
      const bw = Math.max(1, Math.min(22, iw / days.length - 2));
      return <>
        <p className="readout"><b>{show(days[i], { day: "numeric", month: "short" })}</b> {dayValue(m, daily[i])}{latest !== null && <span className="mut"> {total ? S.detail.rollingSum : S.detail.rolling} {withUnit(m, latest)}</span>}</p>
        <svg width={w} height={height} role="img" aria-label={`${m.name}, ${S.detail.rangeLabel(days.length)}. ${total ? S.detail.rollingSum : S.detail.rolling}: ${withUnit(m, line.at(-1) ?? null)}.${target ? ` ${S.detail.target} ${goalText(m, target.value)}.` : ""}`}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} style={{ touchAction: "pan-y" }} className="chart">
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={tone.chart} stopOpacity=".34" /><stop offset="1" stopColor={tone.chart} stopOpacity=".02" /></linearGradient></defs>
          {ticks(lo, hi, minutes).map((t) => <g key={t}><line x1={pl} x2={w - pr} y1={y(t)} y2={y(t)} className="grid" /><text x={pl - 6} y={y(t) + 4} textAnchor="end" className="axis">{tickText(m, t)}</text></g>)}
          {segs.filter((p) => p.length > 1).map((p, k) => <path key={k} d={`${smooth(p)}L${p.at(-1)![0]} ${pt + ih}L${p[0][0]} ${pt + ih}Z`} fill={`url(#${id})`} />)}
          {total && daily.map((v, k) => v ? <rect key={k} x={x(k) - bw / 2} y={y(v)} width={bw} height={Math.max(0, pt + ih - y(v))} rx={Math.min(3, bw / 3)} fill={tone.chart} fillOpacity=".55" /> : null)}
          {target && <line x1={pl} x2={w - pr} y1={y(target.value)} y2={y(target.value)} className="target" />}
          {!total && daily.map((v, k) => v === null ? null : <circle key={k} cx={x(k)} cy={y(v)} r={days.length > 120 ? 1.3 : days.length > 40 ? 1.9 : 2.6} fill={tone.chart} fillOpacity=".5" />)}
          {segs.map((p, k) => p.length > 1 ? <path key={k} d={smooth(p)} fill="none" stroke={tone.chart} strokeWidth="3" strokeLinecap="round" /> : <circle key={k} cx={p[0][0]} cy={p[0][1]} r="3" fill={tone.chart} />)}
          {at !== null && <line x1={x(i)} x2={x(i)} y1={pt} y2={pt + ih} className="cursor" />}
          {latest !== null && <circle cx={x(i)} cy={y(latest)} r="5.500" fill={tone.chart} stroke={n.card} strokeWidth="2.500" />}
          {target && <text x={pl + 4} y={y(target.value) + (y(target.value) < pt + 22 ? 16 : -6)} className="label">{target.op === "max" && target.start === undefined ? S.detail.limit : S.detail.target} {goalText(m, target.value)}</text>}
          {labels.map((k) => <text key={k} x={x(k)} y={height - 5} textAnchor={k === 0 && days.length > 7 ? "start" : k === days.length - 1 && days.length > 7 ? "end" : "middle"} className="axis">{show(days[k], days.length <= 7 ? { weekday: "short" } : days.length > 120 ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" })}</text>)}
        </svg>
      </>;
    }}</Sized>
  );
}

/** Hours with a part of them (deep sleep) at the base. */
export function PartBars({ whole, part, days, target, tone, height = 168 }: { whole: Metric; part: Metric; days: string[]; target?: Target; tone: Tone; height?: number }) {
  const { dark } = useApp(), n = useNeutral(), pl = 18, pt = 8, pb = 22, ih = height - pt - pb, max = Math.max(9, ...days.map((d) => whole.values.get(d) ?? 0)), y = (v: number) => pt + ih * (1 - v / max), b = pt + ih;
  return <Sized height={height}>{(w) => {
    const slot = (w - pl) / days.length, bw = Math.min(24, slot - 4);
    return <svg width={w} height={height} role="img" aria-label={`${whole.name}, ${S.detail.rangeLabel(days.length)}${target ? `. ${S.detail.target} ${goalText(whole, target.value)}` : ""}`} className="chart">
      {[4, 8].map((t) => <g key={t}><line x1={pl} x2={w} y1={y(t)} y2={y(t)} className="grid" /><text x="0" y={y(t) + 4} className="axis">{t}</text></g>)}
      {days.map((d, i) => {
        const v = whole.values.get(d), p = (part.values.get(d) ?? 0) / 60, x = pl + slot * (i + 0.5) - bw / 2;
        return <g key={d}>{v !== undefined && <><path d={`M${x} ${y(p) - (p ? 2 : 0)}V${y(v) + 5}q0 -5 5 -5h${bw - 10}q5 0 5 5V${y(p) - (p ? 2 : 0)}z`} fill={half(tone, n.card, dark)} /><rect x={x} y={y(p)} width={bw} height={Math.max(0, b - y(p))} fill={tone.chart} /></>}
          {(days.length - 1 - i) % 2 === 0 && <text x={x + bw / 2} y={height - 4} textAnchor="middle" className="axis">{Number(d.slice(8))}</text>}</g>;
      })}
      {target && <line x1={pl} x2={w} y1={y(target.value)} y2={y(target.value)} className="target" />}
    </svg>;
  }}</Sized>;
}

// Defined once, so it runs when the calendar appears and not again while someone is scrolling it.
const toNewest = (el: HTMLDivElement | null) => { if (el) el.scrollLeft = el.scrollWidth; };

/** Calendar of days: shades for ratings, filled or empty for yes/no. Weeks run Monday to Sunday. */
export function Calendar({ m, weeks, tone, today, big }: { m: Metric; weeks: number; tone: Tone; today: string; big?: boolean }) {
  const n = useNeutral(), start = addDays(weekStart(today), -7 * (weeks - 1)), rating = m.kind === "rating";
  const fill = (d: string) => { const v = m.values.get(d); return v === undefined ? "none" : rating ? step(tone, v, n.track) : v ? tone.chart : n.track; };
  const title = `${m.name}, ${weeks} ${S.detail.weekly.toLowerCase()}`;
  return <Sized height={big ? 120 : 130}>{(w) => {
    const g = big && weeks > 20 ? 2 : 4;
    if (!big) {
      const c = (w - 6 * g) / 7;
      return <svg width={w} height={14 + weeks * (c + g)} role="img" aria-label={title} className="chart">
        {Array.from({ length: 7 }, (_, j) => <text key={j} x={j * (c + g) + c / 2} y="9" textAnchor="middle" className="axis small">{show(addDays(start, j), { weekday: "narrow" })}</text>)}
        {range(addDays(start, weeks * 7 - 1), weeks * 7).filter((d) => d <= today).map((d, i) => { const f = fill(d); return <rect key={d} x={(i % 7) * (c + g) + (f === "none" ? 0.75 : 0)} y={14 + Math.floor(i / 7) * (c + g) + (f === "none" ? 0.75 : 0)} width={c - (f === "none" ? 1.5 : 0)} height={c - (f === "none" ? 1.5 : 0)} rx="6" fill={f} className={f === "none" ? (d === today ? "open today" : "open") : ""} />; })}
      </svg>;
    }
    const pl = 16, c = Math.max(11, Math.min(26, (w - pl - (weeks - 1) * g) / weeks)), full = Math.max(w, pl + weeks * (c + g)), months = Array.from({ length: weeks }, (_, i) => addDays(start, i * 7));
    // A year does not fit a phone at a readable size: it scrolls sideways and opens at the newest week.
    return <div className="side" tabIndex={full > w ? 0 : undefined} role={full > w ? "group" : undefined} aria-label={full > w ? title : undefined} ref={toNewest}><svg width={full} height={18 + 7 * (c + g)} role="img" aria-label={title} className="chart">
      {[0, 2, 4, 6].map((j) => <text key={j} x="0" y={18 + j * (c + g) + c / 2 + 4} className="axis small">{show(addDays(start, j), { weekday: "narrow" })}</text>)}
      {months.map((d, i) => (i === 0 || d.slice(0, 7) !== months[i - 1].slice(0, 7)) && (i === 0 ? d.slice(0, 7) === (months[Math.ceil(26 / (c + g))] ?? d).slice(0, 7) : true) && i * (c + g) + 24 < full - pl ? <text key={d} x={pl + i * (c + g)} y="11" className="axis small">{show(d, { month: "short" })}</text> : null)}
      {range(addDays(start, weeks * 7 - 1), weeks * 7).filter((d) => d <= today).map((d, i) => { const f = fill(d); return <rect key={d} x={pl + Math.floor(i / 7) * (c + g) + (f === "none" ? 0.5 : 0)} y={18 + (i % 7) * (c + g) + (f === "none" ? 0.5 : 0)} width={Math.max(1, c - (f === "none" ? 1 : 0))} height={Math.max(1, c - (f === "none" ? 1 : 0))} rx={Math.min(6, c / 4)} fill={f} className={f === "none" ? "open" : ""}><title>{`${show(d, { weekday: "short", day: "numeric", month: "short" })}: ${dayValue(m, m.values.get(d))}`}</title></rect>; })}
    </svg></div>;
  }}</Sized>;
}

export function WeekBars({ m, days, target, tone, height = 150 }: { m: Metric; days: string[]; target?: Target; tone: Tone; height?: number }) {
  const weeks = [...new Set(days.map(weekStart))], count = weeks.map((w) => range(addDays(w, 6), 7).reduce((a, d) => a + (m.values.get(d) ?? 0), 0)), max = Math.max(3, target?.value ?? 0, ...count), pt = 18, pb = 22, ih = height - pt - pb, y = (v: number) => pt + ih * (1 - v / max);
  return <Sized height={height}>{(w) => {
    const slot = w / weeks.length, bw = Math.min(24, Math.max(2, slot - 3));
    return <svg width={w} height={height} role="img" aria-label={`${S.detail.perWeek}: ${count.join(", ")}`} className="chart">
      <line x1="0" x2={w} y1={pt + ih} y2={pt + ih} className="grid" />
      {weeks.map((d, i) => <g key={d}>{count[i] > 0 && <path d={`M${slot * (i + 0.5) - bw / 2} ${pt + ih}V${y(count[i]) + 3}q0 -3 3 -3h${Math.max(0, bw - 6)}q3 0 3 3V${pt + ih}z`} fill={tone.chart} />}{weeks.length <= 14 && <text x={slot * (i + 0.5)} y={y(count[i]) - 5} textAnchor="middle" className="axis">{count[i]}</text>}
        {(weeks.length <= 6 || i === 0 || i === weeks.length - 1 || i === Math.floor(weeks.length / 2)) && <text x={i === 0 && weeks.length > 6 ? 0 : i === weeks.length - 1 && weeks.length > 6 ? w : slot * (i + 0.5)} y={height - 5} textAnchor={weeks.length > 6 && i === 0 ? "start" : weeks.length > 6 && i === weeks.length - 1 ? "end" : "middle"} className="axis">{show(d, { day: "numeric", month: "short" })}</text>}</g>)}
      {target && <line x1="0" x2={w} y1={y(target.value)} y2={y(target.value)} className="target" />}
    </svg>;
  }}</Sized>;
}

export function Overlay({ a, b, ta, tb, days, lag, names }: { a: Metric; b: Metric; ta: Tone; tb: Tone; days: string[]; lag: 0 | 1; names: [string, string] }) {
  const height = 200, pb = 22, pt = 12;
  return <Sized height={height}>{(w) => {
    const one = (m: Metric, shift: number, t: Tone, dash?: string) => {
      const v = rolling(m, days.map((d) => addDays(d, -shift))), [lo, hi] = extent(v), y = (q: number) => pt + (height - pt - pb) * (hi === lo ? 0.5 : 1 - (q - lo) / (hi - lo)), x = (i: number) => 2 + ((w - 8) * i) / (days.length - 1);
      return runs(v, x, y).map((p, i) => p.length > 1 && <path key={i} d={smooth(p)} fill="none" stroke={t.chart} strokeWidth="3" strokeDasharray={dash} strokeLinecap="round" />);
    };
    return <><p className="keys"><span><svg width="26" height="8" aria-hidden="true"><line x1="2" x2="24" y1="4" y2="4" stroke={ta.chart} strokeWidth="3" strokeLinecap="round" /></svg>{names[0]}</span><span><svg width="26" height="8" aria-hidden="true"><line x1="2" x2="24" y1="4" y2="4" stroke={tb.chart} strokeWidth="3" strokeDasharray="1 7" strokeLinecap="round" /></svg>{names[1]}</span></p>
      <svg width={w} height={height} role="img" aria-label={`${names[0]}, ${names[1]}: ${S.detail.rolling}`} className="chart">
        {one(a, lag, ta)}{one(b, 0, tb, "1 7")}
        {[0, days.length - 1].map((i) => <text key={i} x={i ? w - 2 : 2} y={height - 4} textAnchor={i ? "end" : "start"} className="axis">{show(days[i], { day: "numeric", month: "short" })}</text>)}
      </svg></>;
  }}</Sized>;
}
export function Scatter({ pairs, a, b, tone, names }: { pairs: Pair[]; a: Metric; b: Metric; tone: Tone; names: [string, string] }) {
  const height = 280, pl = 42, pr = 10, pt = 24, pb = 40, mins = (m: Metric) => m.kind === "time" || m.kind === "span";
  const dom = (v: number[]) => { const [lo, hi] = extent(v), p = (hi - lo || 1) * 0.07; return [lo - p, hi + p]; };
  return <Sized height={height}>{(w) => {
    const [ax, bx] = dom(pairs.map((p) => p.a)), [ay, by] = dom(pairs.map((p) => p.b)), x = (v: number) => pl + ((w - pl - pr) * (v - ax)) / (bx - ax), y = (v: number) => pt + (height - pt - pb) * (1 - (v - ay) / (by - ay));
    // Equal whole-number pairs fall on the same spot; a bigger dot shows how many.
    const at = new Map<string, Pair & { n: number }>(); for (const p of pairs) { const k = `${p.a}|${p.b}`, q = at.get(k); if (q) q.n++; else at.set(k, { ...p, n: 1 }); }
    return <svg width={w} height={height} role="img" aria-label={`${names[0]} / ${names[1]}, ${S.compare.n(pairs.length)}`} className="chart">
      {ticks(ay, by, mins(b)).map((t) => <g key={t}><line x1={pl} x2={w - pr} y1={y(t)} y2={y(t)} className="grid" /><text x={pl - 6} y={y(t) + 4} textAnchor="end" className="axis">{tickText(b, t)}</text></g>)}
      {ticks(ax, bx, mins(a)).map((t) => <text key={t} x={x(t)} y={height - pb + 17} textAnchor="middle" className="axis">{tickText(a, t)}</text>)}
      {[...at.values()].map((p) => <circle key={`${p.a}|${p.b}`} cx={x(p.a)} cy={y(p.b)} r={Math.min(13, 4 * Math.sqrt(p.n))} fill={tone.chart} fillOpacity=".55"><title>{`${short(a, p.a)} / ${short(b, p.b)}${p.n > 1 ? ` (${p.n})` : ""}`}</title></circle>)}
      <text x="0" y="13" className="label">{names[1]}</text><text x={w - pr} y={height - 5} textAnchor="end" className="label">{names[0]}</text>
    </svg>;
  }}</Sized>;
}
export const weeksFor = (n: number, today: string) => Math.ceil((n + (6 - weekday(today))) / 7);
