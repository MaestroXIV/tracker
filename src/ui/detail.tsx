import { useState } from "react";
import { range, show } from "../model/dates.ts";
import { goalText, clock, span, withUnit } from "../model/format.ts";
import { goal, periods, primaryOf, summary, type Metric } from "../model/metrics.ts";
import { S } from "../strings.ts";
import { Calendar, Trend, WeekBars, weeksFor } from "./charts.tsx";
import { Switch, useApp, useTone } from "./context.tsx";
import { RangeSwitch, tail } from "./home.tsx";
import { Icon } from "./icons.tsx";

export function Detail({ id }: { id: string }) {
  const { store, metrics, today, me } = useApp(), tone = useTone(), t = store.trackers.find((x) => x.id === id);
  const [key, setKey] = useState<string | null>(null), [days, setDays] = useState(30), [by, setBy] = useState<"week" | "month">("week");
  if (!t) return <><Back /><p className="card empty">{S.detail.notFound}</p></>;
  const ms = metrics.filter((m) => m.tracker.id === id), m = ms.find((x) => x.key === key) ?? primaryOf(metrics, t), c = tone(t), target = m.id === t.primary ? t.target : undefined;
  const s = summary(m, today), g = goal(target, s.value), span_ = range(tail(m, today), days), yes = m.kind === "yesno";
  return (
    <div className="detail">
      <Back />
      <header className="top"><h1><span className="badge big" style={{ background: c.fill, color: c.ink }}><Icon name={t.icon} size={24} /></span>{t.name}</h1>{t.owner === me && <a className="btn soft" href={`#/log/${today}/${t.id}.${(m.field ?? t.fields[0]).group}`}>{S.nav.log}</a>}</header>
      {ms.length > 1 && <div className="tabs" role="group" aria-label={t.name}>{ms.map((x) => <button key={x.key} type="button" aria-pressed={x.key === m.key} onClick={() => setKey(x.key)}>{x.name === t.name && t.derive === "sum" ? S.detail.total : x.name}</button>)}</div>}
      <section className="card">
        <div className="headline"><span className="num">{m.kind === "yesno" ? S.days(s.value ?? 0) : withUnit(m, s.value)}</span><span className="mut">{m.agg === "sum" || yes ? S.inSevenDays : S.detail.rolling}{target && <><br />{target.op === "max" && target.start === undefined ? S.detail.limit : S.detail.target} {goalText(m, target.value)}{g?.met && <span className="met"><Icon name="check" size={16} w={2.4} />{S.review.met}</span>}</>}</span></div>
        {yes ? <><Calendar m={m} weeks={weeksFor(days, today)} tone={c} today={today} big /><h2 className="gap">{S.detail.perWeek}</h2><WeekBars m={m} days={span_} target={target} tone={c} /></> : <Trend m={m} days={span_} target={target} tone={c} height={250} />}
        <RangeSwitch n={days} set={setDays} />
      </section>
      <section className="card"><div className="split"><h2>{by === "week" ? S.detail.weekly : S.detail.monthly}</h2><Switch label={S.detail.week} value={by} onChange={setBy} options={[["week", S.detail.weekly], ["month", S.detail.monthly]]} /></div><Table m={m} days={span_} by={by} /></section>
    </div>
  );
}
const Back = () => <a className="back" href="#/"><Icon name="left" size={18} />{S.nav.home}</a>;

function Table({ m, days, by }: { m: Metric; days: string[]; by: "week" | "month" }) {
  const rows = periods(m, days, by), yes = m.kind === "yesno", tot = m.agg === "sum";
  const f = (v: number | null) => (v === null ? S.none : m.kind === "time" ? clock(v) : m.kind === "span" ? span(v) : m.kind === "money" ? withUnit(m, v) : v.toLocaleString(S.locale, { maximumFractionDigits: 1 }));
  return <div className="scroll"><table><thead><tr><th scope="col">{by === "week" ? S.detail.week : S.detail.month}</th>{yes ? <th scope="col">{S.detail.yesDays}</th> : <>{tot && <th scope="col">{S.detail.total}</th>}<th scope="col">{S.detail.mean}</th><th scope="col">{S.detail.min}</th><th scope="col">{S.detail.max}</th></>}<th scope="col">{S.detail.logged}</th></tr></thead>
    <tbody>{rows.map((p) => <tr key={p.start}><th scope="row">{show(p.start, by === "week" ? { day: "numeric", month: "short" } : { month: "short", year: "numeric" })}</th>{yes ? <td>{p.days ? p.total : S.none}</td> : <>{tot && <td>{f(p.total)}</td>}<td>{f(p.mean)}</td><td>{f(p.min)}</td><td>{f(p.max)}</td></>}<td>{p.days}</td></tr>)}</tbody></table></div>;
}
