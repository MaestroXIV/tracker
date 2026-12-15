import { useState } from "react";
import { range } from "../model/dates.ts";
import { pairs, pearson, type Metric } from "../model/metrics.ts";
import { S } from "../strings.ts";
import { Overlay, Scatter } from "./charts.tsx";
import { personName, useApp, useTone } from "./context.tsx";
import { RangeSwitch } from "./home.tsx";

export function Compare() {
  const { store, metrics, me, today } = useApp(), tone = useTone();
  const own = new Set(store.trackers.filter((t) => !t.archived).map((t) => t.id)), list = metrics.filter((m) => own.has(m.tracker.id) && m.values.size > 0);
  const pick = (k: string, i: number) => (list.find((m) => m.key === `${me}.${k}`) ?? list[i])?.key;
  const [ka, setA] = useState(() => pick("workout/minutes", 0)), [kb, setB] = useState(() => pick("sleep/score", 1)), [lag, setLag] = useState<0 | 1>(1), [days, setDays] = useState(90);
  const a = list.find((m) => m.key === ka) ?? list[0], b = list.find((m) => m.key === kb) ?? list[1];
  const label = (m: Metric) => `${m.tracker.owner !== me ? `${personName(m.tracker.owner)}: ` : ""}${m.name === m.tracker.name ? m.name : `${m.tracker.name}, ${m.name.toLowerCase()}`}`;
  if (!a || !b) return <><header className="top"><h1>{S.compare.title}</h1></header><p className="card empty">{S.compare.need}</p></>;
  const ds = range(today, days), p = pairs(a, b, ds, lag), r = pearson(p), n = p.length, names: [string, string] = [label(a), label(b)];
  const ta = tone(a.tracker), tb = tone(b.tracker);
  const select = (l: string, v: string, set: (s: string) => void) => <label className="lab">{l}<select className="field" value={v} onChange={(e) => set(e.target.value)}>{list.map((m) => <option key={m.key} value={m.key}>{label(m)}</option>)}</select></label>;
  return (
    <div className="compare">
      <header className="top"><h1>{S.compare.title}</h1></header>
      <section className="card form"><div className="form">{select(S.compare.first, a.key, setA)}{select(S.compare.second, b.key, setB)}</div>
        <label className="check"><input type="checkbox" checked={lag === 1} onChange={(e) => setLag(e.target.checked ? 1 : 0)} /><span>{S.compare.lag}<br /><span className="mut">{S.compare.lagNote(names[0], names[1])}</span></span></label><RangeSwitch n={days} set={setDays} /></section>
      <section className="card"><h2>{S.compare.r}</h2>
        {r !== null && n >= 20 && <div className="headline"><span className="num">{r.toFixed(2).replace("-", "−")}</span><span className="mut">{S.compare.n(n)}</span></div>}
        <p className="note">{n < 20 ? S.compare.small(n) : r === null ? S.compare.undef : `${Math.abs(r) < 0.2 ? S.compare.weak : r > 0 ? S.compare.pos : S.compare.neg} ${S.compare.cause}`}</p></section>
      <section className="card"><h2>{S.compare.together}</h2><Overlay a={a} b={b} ta={ta} tb={tb} days={ds} lag={lag} names={names} /><p className="mut note">{S.detail.rolling}. {S.compare.ownScale}</p></section>
      {n > 0 && <section className="card"><h2>{S.compare.scatter}</h2><Scatter pairs={p} a={a} b={b} tone={tb} names={names} /></section>}
    </div>
  );
}
