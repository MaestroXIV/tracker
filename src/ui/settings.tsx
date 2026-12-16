import { useEffect, useState, type FormEvent } from "react";
import { todo } from "../model/todo.ts";
import { current, deviceCode, pushSupported, readTimes, reminderText, saveTimes, secretName, SECRETS_URL, subscribe, VAPID_PUBLIC_KEY, type Slot, type Times } from "../reminders.ts";
import type { Field, FieldType, Tracker } from "../model/types.ts";
import { toCell } from "../sync/sheets.ts";
import { S } from "../strings.ts";
import { other, personName, Switch, useApp, useStatus, useTone } from "./context.tsx";
import { Icon } from "./icons.tsx";
import { COLOURS, tone as toneOf } from "./palette.ts";

export const connectError = (e: unknown) => { const m = e instanceof Error ? e.message : ""; return m === "scope" ? S.settings.failScope : m === "popup_failed_to_open" ? S.settings.failPopup : m === "load" ? S.settings.failLoad : S.settings.failConnect; };

export function Settings() {
  const { store, demo, theme, setTheme } = useApp();
  return (
    <div className="settings">
      <header className="top"><h1>{S.settings.title}</h1></header>
      {!demo && <Drive />}
      {!demo && <Reminders />}
      <Trackers />
      <section className="card"><h2>{S.settings.appearance}</h2><Switch label={S.settings.appearance} value={theme} onChange={setTheme} options={[["auto", S.settings.auto], ["light", S.settings.light], ["dark", S.settings.dark]]} /></section>
      <section className="card"><h2>{S.settings.data}</h2><div className="stackbtns"><button type="button" className="btn soft" onClick={() => exportCsv(store)}>{S.settings.csv}</button>{!demo && <><a className="btn soft" href="?demo">{S.settings.demo}</a><Reset /></>}</div></section>
      <p className="center note"><a href="privacy.html">{S.settings.privacy}</a></p>
    </div>
  );
}

function Drive() {
  const { store, engine, google, me, connect } = useApp(), st = useStatus(), m = store.meta, [busy, setBusy] = useState(false), [error, setError] = useState("");
  const go = () => { setBusy(true); setError(""); connect().catch((e) => setError(connectError(e))).finally(() => setBusy(false)); };
  const wrong = st.phase === "error" && st.error === "wrong-account";
  return (
    <section className="card"><h2>{S.settings.drive}</h2>
      <p className="note" role="status">{wrong ? S.settings.wrong(personName(other(me)), personName(me)) : S.settings.state[m.connected ? (st.phase === "off" ? "syncing" : st.phase) : "off"]}</p>
      {m.connected ? <p className="mut note">{m.account && S.settings.account(m.account)}{m.lastSync && <><br />{S.settings.last(new Date(m.lastSync).toLocaleString(S.locale, { dateStyle: "medium", timeStyle: "short" }))}</>}{store.pending > 0 && <><br />{S.settings.pending(store.pending)}</>}</p> : <p className="mut note">{S.settings.offNote}</p>}
      {st.phase === "error" && st.detail && <p className="mut note small">{st.detail}</p>}
      <div className="ctl"><button type="button" className="btn" disabled={busy} onClick={go}>{busy ? S.settings.connecting : m.connected ? S.settings.reconnect : S.settings.connect}</button>{m.connected && google.valid() && <button type="button" className="btn soft" disabled={st.phase === "syncing"} onClick={() => void engine.sync()}>{S.settings.syncNow}</button>}</div>
      {error && <p className="err" role="alert">{error}</p>}
      {(m.privateUrl || m.sharedUrl) && <p className="note links">{m.privateUrl && <a href={m.privateUrl} target="_blank" rel="noreferrer">{S.settings.openPrivate}</a>}{m.sharedUrl && <a href={m.sharedUrl} target="_blank" rel="noreferrer">{S.settings.openShared}</a>}</p>}
      {m.connected && me === "gregor" && m.sharedId && <Share />}
      {m.connected && me === "hana" && m.privateId && !m.sharedId && <p className="note warn">{S.settings.joinWait}</p>}
    </section>
  );
}
function Share() {
  const { engine } = useApp(), [mail, setMail] = useState(""), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [busy, setBusy] = useState(false);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(mail.trim())) return setMsg({ ok: false, t: S.settings.badEmail });
    setBusy(true); setMsg(null);
    engine.share(mail.trim(), (id) => `${location.origin}${location.pathname}#join=${id}`, S.settings.shareMail).then(() => setMsg({ ok: true, t: S.settings.sent }), (x) => setMsg({ ok: false, t: x instanceof Error ? x.message : String(x) })).finally(() => setBusy(false));
  };
  return <details><summary>{S.settings.share}</summary><p className="mut note">{S.settings.shareNote}</p><form className="form" noValidate onSubmit={send}><label className="lab">{S.settings.email}<input className="field" type="email" autoComplete="off" value={mail} onChange={(e) => setMail(e.target.value)} /></label><button className="btn" disabled={busy}>{S.settings.send}</button>{msg && <p className={msg.ok ? "note" : "err"} role="status">{msg.t}</p>}</form></details>;
}

function Reminders() {
  const { store, me, today } = useApp(), [sub, setSub] = useState<PushSubscription | null>(null), [times, setTimes] = useState(readTimes), [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [copied, setCopied] = useState(false), [offNote, setOffNote] = useState(false), ok = pushSupported();
  useEffect(() => { if (ok) void current().then(setSub, () => setSub(null)); }, [ok]);
  const R = S.reminders, name = secretName(me), code = sub ? deviceCode(sub, times) : "";
  const pick = (slot: Slot, h: number) => { const t: Times = { ...times, [slot]: h }; setTimes(t); saveTimes(t); if (sub) setChanged(true); setCopied(false); };
  const on = () => { setBusy(true); setError(""); setOffNote(false); subscribe().then(setSub, (e) => setError(e instanceof Error && e.message === "denied" ? R.denied : R.failed)).finally(() => setBusy(false)); };
  const off = () => { void sub?.unsubscribe().finally(() => { setSub(null); setChanged(false); setOffNote(true); }); };
  const copy = () => void navigator.clipboard.writeText(code).then(() => setCopied(true), () => setCopied(false));
  const example = async (slot: Slot) => {
    const reg = await navigator.serviceWorker.ready, items = todo(store.mine().filter((t) => !t.archived).sort((a, b) => a.order - b.order), (t, f) => store.value(today, t, f), S.home.ratings), x = reminderText(slot, items);
    await reg.showNotification(x.title, { body: x.body, tag: "reminder", icon: `${import.meta.env.BASE_URL}icon-192.png` });
  };
  const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return (
    <section className="card"><h2>{R.heading}</h2>
      <p className="mut note">{R.intro}</p>
      {!VAPID_PUBLIC_KEY ? <p className="note warn">{R.notSetUp}</p> : !ok ? <p className="note warn">{R.unsupported}</p> : <>
        <div className="pair">{(["morning", "evening"] as const).map((slot) => <label key={slot} className="lab">{R[slot]}<select className="field" value={times[slot]} onChange={(e) => pick(slot, Number(e.target.value))}>{(slot === "morning" ? hours(5, 12) : hours(16, 23)).map((h) => <option key={h} value={h}>{R.hour(h)}</option>)}</select></label>)}</div>
        {sub ? <>
          <p className="note">{R.step} {me === "gregor" ? R.stepMe(name) : R.stepOther(name)}</p>
          {changed && <p className="note warn">{R.changed}</p>}
          <label className="lab">{R.code}<textarea className="field code" readOnly rows={3} value={code} onFocus={(e) => e.target.select()} /></label>
          <div className="ctl"><button type="button" className="btn" onClick={copy}>{copied ? R.copied : R.copy}</button>
            {me === "gregor" ? <a className="btn soft" href={SECRETS_URL} target="_blank" rel="noreferrer">{R.github}</a> : "share" in navigator && <button type="button" className="btn soft" onClick={() => void navigator.share({ text: code }).catch(() => undefined)}>{R.send}</button>}</div>
          <div className="ctl"><button type="button" className="link" onClick={() => void example("morning")}>{R.example}</button><button type="button" className="link" onClick={off}>{R.off}</button></div>
        </> : <div className="ctl"><button type="button" className="btn" disabled={busy} onClick={on}>{busy ? R.turning : R.on}</button></div>}
        {offNote && <p className="mut note small">{R.offNote(name)}</p>}
        {error && <p className="err" role="alert">{error}</p>}
      </>}
    </section>
  );
}

function Trackers() {
  const { store, me } = useApp(), tone = useTone(), [edit, setEdit] = useState<Tracker | "new" | null>(null);
  const mine = store.trackers.filter((t) => t.owner === me), live = mine.filter((t) => !t.archived), old = mine.filter((t) => t.archived);
  const move = (i: number, d: -1 | 1) => { const x = [...live]; [x[i], x[i + d]] = [x[i + d], x[i]]; void store.saveTrackers(x.flatMap((t, order) => (t.order === order ? [] : [{ ...t, order }]))); };
  const flip = (t: Tracker) => void store.saveTrackers([{ ...t, visibility: t.visibility === "private" ? "shared" : "private" }]);
  return (
    <section className="card"><h2>{S.settings.trackers}</h2>
      <ul className="tlist">{live.map((t, i) => { const c = tone(t); return <li key={t.id}><span className="badge" style={{ background: c.fill, color: c.ink }}><Icon name={t.icon} /></span><b>{t.name}</b>
        <label className="private"><input type="checkbox" role="switch" checked={t.visibility === "private"} onChange={() => flip(t)} aria-label={`${t.name}: ${S.settings.private}`} /><span>{S.settings.private}</span></label>
        <span className="tacts"><button type="button" className="iconbtn" aria-label={`${S.settings.up}: ${t.name}`} disabled={!i} onClick={() => move(i, -1)}><Icon name="up" /></button><button type="button" className="iconbtn" aria-label={`${S.settings.down}: ${t.name}`} disabled={i === live.length - 1} onClick={() => move(i, 1)}><Icon name="down" /></button><button type="button" className="link" aria-label={`${S.settings.edit}: ${t.name}`} onClick={() => setEdit(t)}>{S.settings.edit}</button></span></li>; })}</ul>
      <p className="mut note small">{S.settings.privateNote}</p>
      {edit ? <TrackerForm key={edit === "new" ? "new" : edit.id} t={edit === "new" ? null : edit} close={() => setEdit(null)} /> : <button type="button" className="btn soft" onClick={() => setEdit("new")}>{S.settings.addTracker}</button>}
      {old.length > 0 && <><h3 className="gap">{S.settings.archived}</h3><ul className="tlist">{old.map((t) => <li key={t.id}><b>{t.name}</b><button type="button" className="link" onClick={() => void store.saveTrackers([{ ...t, archived: false }])}>{S.settings.restore}</button></li>)}</ul></>}
    </section>
  );
}

const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20) || "value";
const code = () => Math.random().toString(36).slice(2, 6);
const blank = (): Field => ({ id: "", name: "", type: "number", group: "day", agg: "mean" });
function TrackerForm({ t, close }: { t: Tracker | null; close: () => void }) {
  const { store, me, dark } = useApp(), used = store.mine().map((x) => x.colour);
  const [name, setName] = useState(t?.name ?? ""), [colour, setColour] = useState(t?.colour ?? COLOURS.find((c) => !used.includes(c)) ?? "blue"), [fields, setFields] = useState<Field[]>(t?.fields ?? [blank()]), [error, setError] = useState("");
  const put = (i: number, x: Partial<Field>) => setFields(fields.map((f, j) => (j === i ? { ...f, ...x } : f)));
  const retype = (i: number, type: FieldType) => put(i, { type, agg: type === "yesno" ? "count" : type === "duration" ? "sum" : "mean", unit: type === "duration" ? "min" : type === "number" ? fields[i].unit : undefined });
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError(S.form.needName);
    const named = fields.length === 1 && !fields[0].name.trim() ? [{ ...fields[0], name: name.trim() }] : fields;
    if (!named.length || named.some((f) => !f.name.trim())) return setError(S.form.needField);
    const taken = new Set(named.map((f) => f.id).filter(Boolean));
    const done = named.map((f) => { if (f.id) return { ...f, name: f.name.trim() }; let id = slug(f.name); while (taken.has(id)) id += "-2"; taken.add(id); return { ...f, id, name: f.name.trim(), ...(f.type === "number" ? { decimals: f.decimals ?? 1 } : {}) }; });
    const keep = t && (done.some((f) => f.id === t.primary) || t.derive) ? t.primary : done[0].id;
    void store.saveTrackers([{ ...(t ?? { id: `${me}.${slug(name)}-${code()}`, owner: me, visibility: "shared" as const, icon: "dot", order: 1 + Math.max(0, ...store.mine().map((x) => x.order)), archived: false, updatedAt: "" }), name: name.trim(), colour, fields: done, primary: keep }]);
    close();
  };
  return (
    <form className="form boxed" onSubmit={save}><h3>{t ? S.form.edit : S.form.add}</h3>
      <label className="lab">{S.form.name}<input className="field" value={name} onChange={(e) => { setName(e.target.value); setError(""); }} /></label>
      <fieldset><legend>{S.form.colour}</legend><div className="swatches">{COLOURS.map((c) => <label key={c} style={{ background: toneOf(c, dark).fill, color: toneOf(c, dark).ink }}><input type="radio" name="colour" checked={colour === c} onChange={() => setColour(c)} aria-label={c} />{colour === c && <Icon name="check" w={2.6} />}</label>)}</div></fieldset>
      <fieldset><legend>{S.form.fields}</legend>{fields.map((f, i) => <div className="fieldbox" key={f.id || `n${i}`}>
        {(fields.length > 1 || t) && <label className="lab">{S.form.fieldName}<input className="field" value={f.name} onChange={(e) => put(i, { name: e.target.value })} /></label>}
        <div className="pair"><label className="lab">{S.form.type}<select className="field" value={f.type} disabled={!!f.id} onChange={(e) => retype(i, e.target.value as FieldType)}>{Object.entries(S.form.types).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          {f.type === "number" && <label className="lab">{S.form.unit}<input className="field" value={f.unit ?? ""} disabled={!!f.id} onChange={(e) => put(i, { unit: e.target.value })} /></label>}
          <label className="lab">{S.form.when}<select className="field" value={f.group} onChange={(e) => put(i, { group: e.target.value as Field["group"] })}>{(["morning", "day", "evening"] as const).map((g) => <option key={g} value={g}>{S.log[g]}</option>)}</select></label>
          {(f.type === "number" || f.type === "duration") && !t?.derive && <label className="lab">{S.form.agg}<select className="field" value={f.agg} onChange={(e) => put(i, { agg: e.target.value as Field["agg"] })}><option value="mean">{S.form.aggMean}</option><option value="sum">{S.form.aggSum}</option></select></label>}</div>
        <div className="split"><label className="check"><input type="checkbox" checked={!!f.optional} onChange={(e) => put(i, { optional: e.target.checked || undefined })} /><span>{S.form.optional}</span></label>{fields.length > 1 && !t?.derive && <button type="button" className="link" onClick={() => setFields(fields.filter((_, j) => j !== i))}>{S.form.remove}</button>}</div></div>)}
        {!t?.derive && <button type="button" className="btn soft" onClick={() => setFields([...fields, blank()])}>{S.form.addField}</button>}{t && <p className="mut note small">{S.form.keep}</p>}</fieldset>
      {error && <p className="err" role="alert">{error}</p>}
      <div className="ctl"><button className="btn">{S.save}</button><button type="button" className="btn soft" onClick={close}>{S.cancel}</button>{t && <button type="button" className="link" onClick={() => { void store.saveTrackers([{ ...t, archived: true }]); close(); }}>{S.settings.archive}</button>}</div>
    </form>
  );
}

function Reset() {
  const { store, google } = useApp(), [ask, setAsk] = useState(false);
  const wipe = async () => { await store.wipe(); google.forget(); location.hash = "#/"; location.reload(); };
  return ask ? <div className="form boxed" role="alertdialog" aria-label={S.settings.reset}><p className="note">{S.settings.resetAsk}{store.pending > 0 && <b> {S.settings.resetPending(store.pending)}</b>}</p><div className="ctl"><button type="button" className="btn danger" onClick={() => void wipe()}>{S.settings.resetYes}</button><button type="button" className="btn soft" onClick={() => setAsk(false)}>{S.cancel}</button></div></div> : <button type="button" className="link" onClick={() => setAsk(true)}>{S.settings.reset}</button>;
}

export function toCsv(store: ReturnType<typeof useApp>["store"]) {
  // A leading apostrophe stops spreadsheet programs from running text as a formula.
  const cell = (v: unknown) => { const s = String(v ?? ""), safe = typeof v === "string" && /^[=+@\t\r-]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  const t = new Map(store.trackers.map((x) => [x.id, x]));
  const rows = [...store.entries.values()].filter((e) => e.value !== null && t.has(e.tracker)).sort((a, b) => (a.key < b.key ? -1 : 1)).map((e) => { const x = t.get(e.tracker)!, f = x.fields.find((y) => y.id === e.field); return [e.date, personName(x.owner), x.name, f?.name ?? e.field, toCell(e.value, f?.type), f?.unit, x.visibility, e.updatedAt]; });
  return [["date", "person", "tracker", "value name", "value", "unit", "visibility", "updated at"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
function exportCsv(store: ReturnType<typeof useApp>["store"]) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + toCsv(store)], { type: "text/csv" })); a.download = `tracker-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
