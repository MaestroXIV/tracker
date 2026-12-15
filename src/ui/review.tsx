import { useState } from "react";
import { addDays, range, show, weekday, weekStart } from "../model/dates.ts";
import { goalText, delta, withUnit } from "../model/format.ts";
import { combine, goal, primaryOf, type Metric } from "../model/metrics.ts";
import type { Owner } from "../model/types.ts";
import { S } from "../strings.ts";
import { useApp, useTone } from "./context.tsx";
import { PersonSwitch } from "./home.tsx";
import { Icon } from "./icons.tsx";

export function Review() {
  const { store, metrics, me, today } = useApp(), tone = useTone(), [who, setWho] = useState<Owner>(me), [back, setBack] = useState(0);
  const start = addDays(weekStart(today), -7 * back), partial = back === 0 && weekday(today) < 6, n = partial ? weekday(today) + 1 : 7, end = addDays(start, n - 1);
  const ts = store.trackers.filter((t) => t.owner === who && !t.archived);
  const row = (m: Metric) => {
    const now = combine(m, range(end, n)), before = combine(m, range(addDays(end, -7), n)), g = goal(m.tracker.target, now), c = tone(m.tracker), t = m.tracker.target;
    // A total cannot have missed an "at least" goal before the week is over.
    const open = partial && t?.op === "min" && m.agg !== "mean" && !g?.met;
    // A weight goal is a destination, not a weekly pass or fail.
    const going = !!g && !g.met && t?.start !== undefined;
    return <a key={m.key} className="rev" href={`#/t/${m.tracker.id}`}><span className="badge" style={{ background: c.fill, color: c.ink }}><Icon name={m.tracker.icon} /></span>
      <span className="revname"><b>{m.tracker.name}</b>{t && <span className="mut">{t.op === "max" && t.start === undefined ? S.detail.limit : S.detail.target} {goalText(m, t.value)}</span>}</span>
      <span className="revval"><b>{withUnit(m, now)}</b><span className="mut">{S.review.last} {withUnit(m, before)}{now !== null && before !== null && `, ${delta(m, now - before)!.replace(S.noChange, S.noChange.toLowerCase())}`}</span></span>
      <span className={`status ${g ? (g.met ? "met" : open || going ? "" : "off") : ""}`}>{g && <><Icon name={g.met ? "check" : open || going ? "goals" : "close"} size={15} w={2.4} />{g.met ? S.review.met : open ? S.review.soFar : going ? S.home.toTarget(goalText(m, Math.round(Math.abs(now! - t!.value) * 10) / 10)) : S.review.notMet}</>}</span></a>;
  };
  return (
    <div className="review">
      <header className="top"><h1>{S.review.title}</h1></header>
      <PersonSwitch who={who} set={(w) => setWho(w)} />
      <div className="daynav"><button type="button" className="iconbtn" aria-label={S.review.prev} onClick={() => setBack(back + 1)}><Icon name="left" size={24} /></button><b>{show(start, { day: "numeric", month: "short" })} to {show(addDays(start, 6), { day: "numeric", month: "short" })}</b><button type="button" className="iconbtn" aria-label={S.review.next} disabled={!back} onClick={() => setBack(back - 1)}><Icon name="right" size={24} /></button></div>
      <p className="mut note center">{!partial ? S.review.full : n === 1 ? S.review.partialOne : S.review.partial(show(end, { weekday: "long" }))}</p>
      <section className="card list">{ts.length ? ts.map((t) => row(primaryOf(metrics, t))) : <p className="empty">{S.home.empty(who === "gregor" ? S.gregor : S.hana)}</p>}</section>
    </div>
  );
}
