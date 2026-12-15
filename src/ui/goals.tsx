import { useState, type FormEvent } from "react";
import { show } from "../model/dates.ts";
import { goalText, withUnit } from "../model/format.ts";
import { goal, primaryOf, summary, type Metric } from "../model/metrics.ts";
import type { Target, Tracker } from "../model/types.ts";
import { S } from "../strings.ts";
import { Switch, useApp, useTone } from "./context.tsx";
import { Icon } from "./icons.tsx";

const meaning = (m: Metric) => (m.agg === "sum" ? S.goals.meaning.weekSum : m.agg === "count" ? S.goals.meaning.weekCount : S.goals.meaning.mean);
export function Goals() {
  const { store, metrics, me, today } = useApp(), tone = useTone(), [open, setOpen] = useState<string | null>(null);
  return (
    <div className="goals">
      <header className="top"><h1>{S.goals.title}</h1></header>
      {store.trackers.filter((t) => t.owner === me && !t.archived).map((t) => {
        const m = primaryOf(metrics, t), s = summary(m, today), g = goal(t.target, s.value), c = tone(t), x = t.target;
        const label = `${m.name === t.name || t.fields.length === 1 ? "" : `${m.name}, `}${meaning(m)}`;
        return <section key={t.id} className="card goal"><div className="loghead"><span className="badge" style={{ background: c.fill, color: c.ink }}><Icon name={t.icon} /></span><h2>{t.name}</h2><button type="button" className="btn soft" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)}>{x ? S.goals.edit : S.goals.set}</button></div>
          {x && <><p className="note">{S.goals.reach(x.op === "min" ? S.goals.atLeast : S.goals.atMost, goalText(m, x.value))} <span className="mut">{label}{x.by && `, ${S.goals.byDate(show(x.by, { day: "numeric", month: "short", year: "numeric" }))}`}</span></p>
            <div className="bar" style={{ background: c.pale }}><span style={{ width: `${(g?.level ?? 0) * 100}%`, background: c.mark }} /></div><p className="mut note">{S.goals.now(withUnit(m, s.value))}{g?.met && `. ${S.review.met}.`}</p></>}
          {open === t.id && <Form t={t} m={m} label={label} now={s.value} close={() => setOpen(null)} />}</section>;
      })}
    </div>
  );
}
function Form({ t, m, label, now, close }: { t: Tracker; m: Metric; label: string; now: number | null; close: () => void }) {
  const { store } = useApp(), x = t.target, round = now === null ? "" : String(Number(now.toFixed(1)));
  const [op, setOp] = useState<Target["op"]>(x?.op ?? (m.kind === "money" || m.latest ? "max" : "min")), [value, setValue] = useState(x ? String(x.value) : ""), [start, setStart] = useState(x?.start !== undefined ? String(x.start) : m.latest ? round : ""), [by, setBy] = useState(x?.by ?? ""), [error, setError] = useState("");
  const num = (s: string) => Number(s.replace(",", "."));
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim() || !Number.isFinite(num(value)) || num(value) < 0) return setError(S.log.bad);
    const target: Target = { op, value: num(value), ...(m.latest && start.trim() && Number.isFinite(num(start)) ? { start: num(start) } : {}), ...(by ? { by } : {}) };
    void store.saveTrackers([{ ...t, target }]); close();
  };
  const box = (l: string, v: string, set: (s: string) => void) => <label className="lab">{l}<span className="with-unit"><input className="field" inputMode="decimal" value={v} onChange={(e) => { set(e.target.value); setError(""); }} /><span className="mut">{m.kind === "yesno" ? S.daysInSeven : m.kind === "rating" ? S.ofFive : m.unit}</span></span></label>;
  return <form className="form" onSubmit={save}><p className="mut note">{label}</p><Switch label={S.goals.value} value={op} onChange={setOp} options={[["min", S.goals.atLeast], ["max", S.goals.atMost]]} />
    <div className="pair">{box(S.goals.value, value, setValue)}{m.latest && box(S.goals.start, start, setStart)}<label className="lab">{S.goals.by}<input className="field" type="date" value={by} onChange={(e) => setBy(e.target.value)} /></label></div>{error && <span className="err" role="alert">{error}</span>}
    <div className="ctl"><button className="btn" type="submit">{S.save}</button><button className="btn soft" type="button" onClick={close}>{S.cancel}</button>{x && <button className="link" type="button" onClick={() => { const { target: _, ...rest } = t; void store.saveTrackers([rest]); close(); }}>{S.goals.remove}</button>}</div></form>;
}
