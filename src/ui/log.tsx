import { useEffect, useRef, useState } from "react";
import { addDays, isDate, show } from "../model/dates.ts";
import { clock, short } from "../model/format.ts";
import type { Field, Group, Tracker } from "../model/types.ts";
import { S } from "../strings.ts";
import { useApp, useTone } from "./context.tsx";
import { Icon } from "./icons.tsx";
import type { Tone } from "./palette.ts";

const parse = (s: string) => { const n = Number(s.trim().replace(",", ".")); return s.trim() === "" ? null : Number.isFinite(n) ? n : undefined; };
const plain = (v: number | null, d = 2) => (v === null ? "" : String(Number(v.toFixed(d))));

export function Log({ date, focus }: { date?: string; focus?: string }) {
  const { store, today, me } = useApp(), day = date && isDate(date) && date <= today ? date : today;
  const ts = store.trackers.filter((t) => t.owner === me && !t.archived);
  const go = (d: string) => { location.hash = d === today ? "#/log" : `#/log/${d}`; };
  useEffect(() => { if (focus) document.getElementById(`log-${focus}`)?.scrollIntoView({ block: "center" }); }, [focus]);
  return (
    <div className="log">
      <header className="top"><h1>{S.log.title}</h1></header>
      <div className="daynav">
        <button type="button" className="iconbtn" aria-label={S.log.previous} onClick={() => go(addDays(day, -1))}><Icon name="left" size={24} /></button>
        <label><span>{day === today ? S.log.today : day === addDays(today, -1) ? S.log.yesterday : show(day, { weekday: "long" })}, {show(day, { day: "numeric", month: "long" })}</span><input type="date" aria-label={S.log.pick} value={day} max={today} onChange={(e) => e.target.value && e.target.value <= today && go(e.target.value)} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* the field still opens its own picker */ } }} /></label>
        <button type="button" className="iconbtn" aria-label={S.log.next} disabled={day >= today} onClick={() => go(addDays(day, 1))}><Icon name="right" size={24} /></button>
      </div>
      {(["morning", "day", "evening"] as Group[]).map((g) => {
        const here = ts.flatMap((t) => { const f = t.fields.filter((x) => x.group === g); return f.length ? [{ t, f }] : []; });
        return here.length > 0 && <section key={g}><h2 className="part">{S.log[g]}</h2>{here.map(({ t, f }) => <Card key={t.id} t={t} fields={f} day={day} g={g} />)}</section>;
      })}
      <p className="mut note center">{S.log.saved}</p>
    </div>
  );
}

function Card({ t, fields, day, g }: { t: Tracker; fields: Field[]; day: string; g: Group }) {
  const tone = useTone()(t), solo = fields.length === 1 && t.fields.length === 1;
  return (
    <div className="card logcard" id={`log-${t.id}.${g}`}>
      <div className="loghead"><span className="badge" style={{ background: tone.fill, color: tone.ink }}><Icon name={t.icon} /></span><h3>{t.name}</h3>{t.visibility === "private" && <span className="mut lock"><Icon name="lock" size={15} />{S.log.onlyPrivate}</span>}</div>
      {fields.map((f) => <Row key={`${day}/${f.id}`} t={t} f={f} day={day} tone={tone} solo={solo} />)}
    </div>
  );
}

function Row({ t, f, day, tone, solo }: { t: Tracker; f: Field; day: string; tone: Tone; solo: boolean }) {
  const { store, today, now } = useApp(), v = store.value(day, t.id, f.id), id = `${t.id}.${f.id}`;
  const set = (x: number | null) => void store.setValue(day, t.id, f.id, x).catch(() => { /* shown by the storage warning */ });
  const name = <span className={solo ? "sr" : "fname"} id={`${id}-l`}>{f.name}{f.optional && <span className="mut"> ({S.log.optional})</span>}</span>;
  const on = { background: tone.fill, color: tone.ink, borderColor: tone.mark };
  if (f.type === "rating") return <div className="row stack">{name}<div className="five" role="group" aria-labelledby={`${id}-l`}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={v === n} aria-label={S.log.rate(n, 5)} style={v === n ? on : undefined} onClick={() => set(v === n ? null : n)}>{n}</button>)}</div></div>;
  if (f.type === "yesno") return <div className="row">{name}<div className="two" role="group" aria-labelledby={`${id}-l`}>{[[1, S.yes], [0, S.no]].map(([n, l]) => <button key={l} type="button" aria-pressed={v === n} style={v === n ? on : undefined} onClick={() => set(v === n ? null : Number(n))}>{l}</button>)}</div></div>;
  if (f.type === "time") return <div className="row">{name}<div className="ctl"><input className="field time" type="time" aria-labelledby={`${id}-l`} value={v === null ? "" : clock(v)} onChange={(e) => { const m = /^(\d\d):(\d\d)/.exec(e.target.value); set(m ? Number(m[1]) * 60 + Number(m[2]) : null); }} />{day === today && v === null && <button type="button" className="btn soft" onClick={() => set(now)}>{S.log.now}</button>}</div></div>;
  if (f.type === "duration") return <div className="row">{name}<div className="ctl"><Num id={id} v={v} f={f} set={set} unit={f.unit ?? S.log.minutes} />{[15, 30].map((n) => <button key={n} type="button" className="btn soft" onClick={() => set(Math.min(1440, (store.value(day, t.id, f.id) ?? 0) + n))}>{S.log.plus(n)}</button>)}</div></div>;
  if (f.input === "hm") return <div className="row">{name}<Hm id={id} v={v} set={set} /></div>;
  if (f.input === "add") return <Add id={id} name={name} v={v} f={f} set={set} read={() => store.value(day, t.id, f.id)} />;
  return <div className="row">{name}<div className="ctl"><Num id={id} v={v} f={f} set={set} unit={f.unit} /></div></div>;
}

/** Text that follows the stored value, except while it is being typed in. */
function useText(v: number | null, toText: (v: number | null) => string) {
  const [text, setText] = useState(toText(v)), typing = useRef(false);
  useEffect(() => { if (!typing.current) setText(toText(v)); }, [v]);
  return { text, setText, focus: () => { typing.current = true; }, blur: () => { typing.current = false; } };
}
function Num({ id, v, f, set, unit }: { id: string; v: number | null; f: Field; set: (v: number | null) => void; unit?: string }) {
  const t = useText(v, (x) => plain(x)), [error, setError] = useState(""), lo = f.min ?? 0, hi = f.max ?? (f.type === "duration" ? 1440 : 1e6);
  const check = (s: string) => { const n = parse(s); return n === undefined ? S.log.bad : n !== null && (n < lo || n > hi) ? S.log.outside(lo, hi) : ""; };
  return <span className="num-in"><span className="with-unit"><input className="field" inputMode="decimal" autoComplete="off" aria-labelledby={`${id}-l`} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} value={t.text} onFocus={(e) => { t.focus(); e.target.select(); }}
    onChange={(e) => { t.setText(e.target.value); setError(""); if (!check(e.target.value)) set(parse(e.target.value)!); }} onBlur={() => { t.blur(); const bad = check(t.text); setError(bad); if (!bad) t.setText(plain(parse(t.text)!)); }} />{unit && <span className="mut">{unit}</span>}</span>{error && <span className="err" id={`${id}-e`} role="alert">{error}</span>}</span>;
}
function Hm({ id, v, set }: { id: string; v: number | null; set: (v: number | null) => void }) {
  const total = v === null ? null : Math.round(v * 60), h = useText(total === null ? null : Math.floor(total / 60), (x) => plain(x)), m = useText(total === null ? null : total % 60, (x) => plain(x)), [error, setError] = useState("");
  const save = (a: string, b: string) => {
    const x = parse(a), y = parse(b);
    if (x === undefined || y === undefined) return setError(S.log.bad);
    if ((x ?? 0) > 24 || (x ?? 0) < 0 || (y ?? 0) < 0 || (y ?? 0) > 59) return setError(S.log.outside(0, (y ?? 0) > 59 ? 59 : 24));
    setError(""); set(x === null && y === null ? null : (x ?? 0) + (y ?? 0) / 60);
  };
  const box = (t: typeof h, label: string, change: (s: string) => void) => <span className="with-unit"><input className="field tiny" inputMode="decimal" autoComplete="off" aria-label={label} aria-invalid={!!error} value={t.text} onFocus={(e) => { t.focus(); e.target.select(); }} onChange={(e) => { t.setText(e.target.value); change(e.target.value); }} onBlur={t.blur} /><span className="mut">{label === S.log.hours ? "h" : "min"}</span></span>;
  return <span className="num-in" role="group" aria-labelledby={`${id}-l`}><span className="ctl">{box(h, S.log.hours, (s) => save(s, m.text))}{box(m, S.log.minutes, (s) => save(h.text, s))}</span>{error && <span className="err" role="alert">{error}</span>}</span>;
}
/** Amounts add up over the day. Leaving the box adds it too, so a typed amount is never lost. */
function Add({ id, name, v, f, set, read }: { id: string; name: React.ReactNode; v: number | null; f: Field; set: (v: number | null) => void; read: () => number | null }) {
  const [text, setText] = useState(""), [edit, setEdit] = useState(false), [error, setError] = useState("");
  const add = () => { const n = parse(text); if (n === null) return setError(""); if (n === undefined) return setError(S.log.bad); set(Math.round(((read() ?? 0) + n) * 100) / 100); setText(""); setError(""); };
  return <div className="row stack"><div className="addhead">{name}<span><b>{v === null ? S.none : short({ kind: "money", decimals: 2, unit: "€", agg: "sum" }, v)}</b><button type="button" className="link" onClick={() => setEdit(!edit)}>{edit ? S.done : S.log.correct}</button></span></div>
    {edit ? <div className="ctl"><Num id={id} v={v} f={f} set={set} unit={f.unit} /></div>
      : <form className="ctl" onSubmit={(e) => { e.preventDefault(); add(); }}><span className="with-unit"><input className="field" inputMode="decimal" autoComplete="off" placeholder={S.log.amount} aria-labelledby={`${id}-l`} aria-invalid={!!error} value={text} onChange={(e) => setText(e.target.value)} onBlur={add} /><span className="mut">{f.unit}</span></span><button type="submit" className="btn soft">{S.log.add}</button></form>}
    {error && <span className="err" role="alert">{error}</span>}</div>;
}
