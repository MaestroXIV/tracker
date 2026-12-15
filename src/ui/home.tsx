import { useState, type ReactNode } from "react";
import { addDays, range, show } from "../model/dates.ts";
import { goalText, clock, delta, short, span, unitText, withUnit } from "../model/format.ts";
import { goal, mean, primaryOf, rolling, summary, type Metric } from "../model/metrics.ts";
import type { Group, Owner, Tracker } from "../model/types.ts";
import { S } from "../strings.ts";
import { Calendar, PartBars, smooth, Spark, Trend } from "./charts.tsx";
import { personName, Sized, Switch, useApp, useTone } from "./context.tsx";
import { Icon } from "./icons.tsx";

export const RANGES = [7, 30, 90, 365];
export const tail = (m: Metric, today: string) => (m.values.has(today) ? today : addDays(today, -1));
export function PersonSwitch({ who, set }: { who: Owner; set: (o: Owner) => void }) {
  return <Switch className="person" label={`${S.gregor}, ${S.hana}`} value={who} onChange={set} options={[["gregor", S.gregor], ["hana", S.hana]]} />;
}
export const RangeSwitch = ({ n, set }: { n: number; set: (n: number) => void }) =>
  <Switch className="ranges" label={S.detail.range(n)} value={String(n)} onChange={(v) => set(Number(v))} options={RANGES.map((r) => [String(r), S.detail.range(r)])} />;

export function Home() {
  const { store, metrics, me, today } = useApp(), tone = useTone();
  const [who, setWho] = useState<Owner>(me), [days, setDays] = useState(30);
  const ts = store.trackers.filter((t) => t.owner === who && !t.archived);
  const of = (t: Tracker) => primaryOf(metrics, t), by = (id: string) => metrics.find((m) => m.key === id);
  const food = ts.find((t) => t.derive === "fast"), [first, ...rest] = ts;
  const sleep = ts.find((t) => t.fields.some((f) => f.partOf));
  const sleepPart = sleep?.fields.find((f) => f.partOf), whole = sleep && by(`${sleep.id}/${sleepPart!.partOf}`), part = sleep && by(`${sleep.id}/${sleepPart!.id}`);
  const calendars = ts.map(of).filter((m) => m.kind === "rating" || m.kind === "yesno");
  const trend = first && !["rating", "yesno"].includes(of(first).kind) ? of(first) : undefined;
  return (
    <div className="home">
      <header className="top"><h1><img className="brand light" src={`${import.meta.env.BASE_URL}logo-mark.png`} alt={S.app} width="48" height="20" /><img className="brand dark" src={`${import.meta.env.BASE_URL}logo-mark-dark.png`} alt="" width="48" height="20" />{show(today, { weekday: "long", day: "numeric", month: "long" })}</h1><a className="iconbtn" href="#/settings" aria-label={S.nav.settings}><Icon name="gear" size={24} /></a></header>
      <PersonSwitch who={who} set={setWho} />
      {!ts.length ? <p className="card empty">{S.home.empty(personName(who))}</p> : <>
        {food && <section className="card dialcard"><Dial first={by(`${food.id}/first`)!} last={by(`${food.id}/last`)!} fast={by(`${food.id}/fast`)!} win={by(`${food.id}/window`)!} tracker={food} /></section>}
        <section className="tiles" aria-label={S.nav.home}>
          {first && (trend ? <Wide m={trend} /> : <Tile m={of(first)} />)}
          {rest.map((t) => <Tile key={t.id} m={of(t)} />)}
        </section>
        {who === me && <Todo trackers={ts} />}
        {trend && <section className="card trend"><h2>{trend.tracker.name}</h2><Trend m={trend} days={range(tail(trend, today), days)} target={trend.tracker.target} tone={tone(trend.tracker)} /><RangeSwitch n={days} set={setDays} /></section>}
        {whole && part && whole.values.size > 0 && <section className="card"><h2>{sleep!.name}</h2><p className="mut note">{S.home.sleepNote}{sleep!.target && `, ${S.home.target.toLowerCase()} ${goalText(whole, sleep!.target.value)}`}</p><PartBars whole={whole} part={part} days={range(tail(whole, today), 14)} target={sleep!.primary === whole.id ? sleep!.target : undefined} tone={tone(sleep!)} /></section>}
        <section className="cals">{calendars.map((m) => <a key={m.key} href={`#/t/${m.tracker.id}`} className="card"><h2 className="small">{m.kind === "rating" && m.name !== m.tracker.name ? `${m.tracker.name}: ${m.name.toLowerCase()}` : m.tracker.name}</h2><Calendar m={m} weeks={5} tone={tone(m.tracker)} today={today} /></a>)}</section>
      </>}
    </div>
  );
}

function Tile({ m }: { m: Metric }) {
  const { today } = useApp(), tone = useTone()(m.tracker), s = summary(m, today), g = goal(m.tracker.target, s.value), t = m.tracker.target, d = delta(m, s.delta), end = tail(m, today);
  return (
    <a className="tile" href={`#/t/${m.tracker.id}`} style={{ background: t ? tone.pale : tone.fill, color: tone.ink }}>
      {g && <span className="level" style={{ background: tone.fill, height: `calc((100% - 42px) * ${g.level})` }} />}
      <span className="tilehead">{m.tracker.name}<Icon name={m.tracker.icon} /></span>
      <span className="num">{short(m, s.shown)}</span>
      <span className="sub">{s.value === null ? S.nothingYet : `${unitText(m)}${d ? `, ${d === S.noChange ? d.toLowerCase() : m.unit && m.unit !== "€" ? d.replace(` ${m.unit}`, "") : d}` : ""}`}</span>
      <span className="plot">{m.kind === "yesno" ? <Dots m={m} end={end} colour={tone.mark} /> : <Sized height={42}>{(w) => <Spark values={rolling(m, range(end, 30), m.agg === "sum" ? 7 : 5)} colour={tone.mark} ring={tone.fill} width={w} height={42} />}</Sized>}</span>
      <span className="goalline">{t ? `${t.op === "max" && t.start === undefined ? S.home.limit : S.home.target} ${goalText(m, t.value)}` : S.home.noTarget}</span>
    </a>
  );
}
const Dots = ({ m, end, colour }: { m: Metric; end: string; colour: string }) => {
  const days = range(end, 14);
  return <svg width="134" height="40" viewBox="-1 0 134 40" role="img" aria-label={`${days.filter((d) => m.values.get(d)).length} / 14`}>{days.map((d, i) => { const v = m.values.get(d); return <circle key={d} cx={8 + (i % 7) * 19} cy={10 + Math.floor(i / 7) * 20} r={v ? 7 : 6} fill={v ? colour : "none"} stroke={colour} strokeWidth={v ? 0 : 1.8} strokeOpacity={v === 0 ? 0.65 : 0.3} />; })}</svg>;
};
/** First tracker, full width: the number sits above its own 30-day curve. */
function Wide({ m }: { m: Metric }) {
  const { today } = useApp(), tone = useTone()(m.tracker), s = summary(m, today), d = delta(m, s.delta), t = m.tracker.target, left = t && s.shown !== null ? Math.abs(s.shown - t.value) : null;
  const met = t && s.shown !== null && (t.op === "max" ? s.shown <= t.value : s.shown >= t.value), v = rolling(m, range(tail(m, today), 30)), real = v.filter((x): x is number => x !== null);
  return (
    <a className="tile wide" href={`#/t/${m.tracker.id}`} style={{ background: tone.pale, color: tone.ink }}>
      <span className="curve"><Sized height={126}>{(w) => {
        if (real.length < 2) return null;
        const lo = Math.min(...real), hi = Math.max(...real), p = v.flatMap((x, i): [number, number][] => (x === null ? [] : [[(w * i) / (v.length - 1), hi === lo ? 30 : 4 + 60 * (1 - (x - lo) / (hi - lo))]])), path = smooth(p);
        return <svg width={w} height={126} aria-hidden="true"><path d={`${path}L${p.at(-1)![0]} 126L${p[0][0]} 126Z`} fill={tone.fill} /><path d={path} fill="none" stroke={tone.mark} strokeWidth="3.500" /></svg>;
      }}</Sized></span>
      <span className="tilehead">{m.tracker.name}</span>
      <span className="wnum"><span className="num">{short(m, s.shown)}</span> {m.unit}</span>
      <span className="wfoot"><span>{s.value === null ? S.nothingYet : d ? `${d} ${S.vsBefore}` : ""}</span><span>{met ? S.home.reached : left !== null ? S.home.toTarget(withUnit(m, left)) : ""}</span></span>
    </a>
  );
}

const C = 158, polar = (h: number, r: number): [number, number] => { const a = (h / 24) * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
/** from and to in minutes; to may run past midnight. */
function Arc({ from, to, r, w, c, o = 1 }: { from: number; to: number; r: number; w: number; c: string; o?: number }) {
  const pad = Math.min((w / 2 / r) * (1440 / (2 * Math.PI)), (to - from) / 2 - 0.5), a = from + Math.max(0, pad), b = to - Math.max(0, pad);
  if (to - from < 1) return null;
  const [x1, y1] = polar(a / 60, r), [x2, y2] = polar(b / 60, r);
  return <path d={`M${x1} ${y1}A${r} ${r} 0 ${b - a > 720 ? 1 : 0} 1 ${x2} ${y2}`} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeOpacity={o} />;
}
function Dial({ first, last, fast, win, tracker }: { first: Metric; last: Metric; fast: Metric; win: Metric; tracker: Tracker }) {
  const { today, now, me } = useApp(), tone = useTone()(tracker), y = addDays(today, -1);
  const f = first.values.get(today), l = last.values.get(today), yl = last.values.get(y), yf = first.values.get(y);
  const yesterdayEnd = yl === undefined ? undefined : yf !== undefined && yl < yf ? yl + 1440 : yl;
  const start = yesterdayEnd === undefined ? undefined : yesterdayEnd - 1440;     // relative to today's midnight
  const running = start !== undefined && f === undefined && now >= start, length = start === undefined ? null : f !== undefined ? f - start : running ? now - start : null;
  const usual = (m: Metric) => mean(range(y, 7).flatMap((d) => { const v = m.values.get(d); return v === undefined ? [] : [v]; }));
  const uf = usual(fast), uw = usual(win), eatEnd = f === undefined ? undefined : l !== undefined ? (l < f ? l + 1440 : l) : Math.max(f, now);
  const any = first.values.size > 0 || last.values.size > 0, text = length === null ? S.none : span(length);
  const item = (c: string, head: ReactNode, sub: string) => <div><i style={{ background: c }} /><span><b>{head}</b><br />{sub}</span></div>;
  return <>
    <svg viewBox="0 0 316 316" className="dial" role="img" aria-label={S.home.dialLabel(`${running ? S.home.sofar : S.home.overnight} ${text}`)}>
      {Array.from({ length: 24 }, (_, h) => h).filter((h) => h % 6).map((h) => { const [a, b] = polar(h, 134), [c, d] = polar(h, 139); return <line key={h} x1={a} y1={b} x2={c} y2={d} className="tick" />; })}
      {[["00", C, 26], ["06", 296, C + 5], ["12", C, 301], ["18", 20, C + 5]].map(([t, x, yy]) => <text key={t} x={x} y={yy} textAnchor="middle" className="axis hour">{t}</text>)}
      <circle cx={C} cy={C} r="112" fill="none" stroke="var(--track)" strokeWidth="20" />
      {start !== undefined && length !== null && <Arc from={start} to={start + length} r={112} w={20} c="var(--ink)" />}
      {f !== undefined && eatEnd !== undefined && <Arc from={f} to={Math.max(eatEnd, f + 40)} r={112} w={20} c={tone.chart} />}
      {range(y, 7).reverse().map((d, j) => { const a = first.values.get(d), w = win.values.get(d); return a === undefined || w === undefined ? null : <Arc key={d} from={a} to={a + w} r={95 - j * 4.6} w={3} c={tone.chart} o={1 - j * 0.11} />; })}
      <text x={C} y={C - 12} textAnchor="middle" className="dialnum">{text}</text>
      <text x={C} y={C + 9} textAnchor="middle" className="axis">{running ? S.home.sofar : S.home.overnight}</text>
    </svg>
    {any ? <div className="dialnotes">
      {item("var(--ink)", start === undefined ? S.none : f === undefined ? S.home.since(clock(start)) : S.home.to(clock(start), clock(f)), uf === null ? S.home.fasting : `${S.home.fasting}, ${S.home.usually(span(uf))}`)}
      {item(tone.chart, f === undefined ? S.none : l !== undefined ? S.home.to(clock(f), clock(l)) : S.home.since(clock(f)), uw === null ? S.home.eating : `${S.home.eating}, ${S.home.usually(span(uw))}`)}
    </div> : <p className="mut note center">{tracker.owner === me ? S.home.dialEmpty : S.nothingYet}</p>}
  </>;
}

function Todo({ trackers }: { trackers: Tracker[] }) {
  const { store, today } = useApp(), tone = useTone();
  const items = (["morning", "day", "evening"] as Group[]).flatMap((g) => trackers.flatMap((t) => {
    const missing = t.fields.filter((f) => f.group === g && !f.optional && store.value(today, t.id, f.id) === null);
    const times = missing.filter((f) => f.type === "time" && t.fields.length > 1), others = missing.filter((f) => !times.includes(f));
    // Any amount logged means spending is done for now; it can still grow during the day.
    const spent = t.derive === "sum" && t.fields.some((f) => store.value(today, t.id, f.id) !== null);
    return [...times.map((f) => ({ t, g, label: f.name })), ...(others.length && !spent ? [{ t, g, label: t.derive === "fast" ? S.home.ratings(t.name) : t.name }] : [])];
  }));
  return <section className="card"><h2>{S.home.todo}</h2>{items.length ? <div className="chips">{items.map(({ t, g, label }) => { const c = tone(t); return <a key={t.id + g + label} href={`#/log/${today}/${t.id}.${g}`} style={{ background: c.fill, color: c.ink }}><Icon name={t.icon} />{label}</a>; })}</div> : <p className="mut note">{S.home.allDone}</p>}</section>;
}
