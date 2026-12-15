import { useEffect, useState, useSyncExternalStore } from "react";
import { startingTrackers } from "../model/defaults.ts";
import type { Owner } from "../model/types.ts";
import type { Store } from "../store/store.ts";
import type { Engine } from "../sync/engine.ts";
import type { Google } from "../sync/google.ts";
import { S } from "../strings.ts";
import { Compare } from "./compare.tsx";
import { other, personName, Provider, useApp, useStatus, useTheme } from "./context.tsx";
import { Detail } from "./detail.tsx";
import { Goals } from "./goals.tsx";
import { Home } from "./home.tsx";
import { Icon } from "./icons.tsx";
import { Log } from "./log.tsx";
import { tone } from "./palette.ts";
import { Review } from "./review.tsx";
import { connectError, Settings } from "./settings.tsx";

const useHash = () => useSyncExternalStore((f) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, () => location.hash);

export function App({ store, engine, google, demo }: { store: Store; engine: Engine; google: Google; demo: boolean }) {
  const hash = useHash(); useSyncExternalStore(store.subscribe, store.getVersion);
  const join = /^#join=([\w-]+)$/.exec(hash)?.[1];
  if (join && !demo) return <Join id={join} store={store} engine={engine} google={google} />;
  if (!store.meta.me) return <Start store={store} />;
  const connect = async () => {
    await google.connect(store.meta.connected ? store.meta.account : undefined);
    const before = store.meta.account;
    await store.setMeta({ connected: true });
    await engine.readAccount().catch(() => { /* only used to skip the account chooser next time */ });
    // Another account has other files: look them up again, which also catches the wrong person's account.
    if (before && store.meta.account !== before) await store.setMeta({ privateId: undefined, sharedId: undefined, privateUrl: undefined, sharedUrl: undefined });
    void engine.sync();
  };
  return <Provider {...{ store, engine, google, demo, connect }}><Shell hash={hash} /></Provider>;
}

function Shell({ hash }: { hash: string }) {
  const [, page = "", a, b] = hash.split("/").map(decodeURIComponent), { demo } = useApp();
  useEffect(() => { if (!(page === "log" && b)) scrollTo(0, 0); }, [page, a, b]);
  useEffect(() => { document.title = page && page in S.nav ? `${S.nav[page as keyof typeof S.nav]} | ${S.app}` : S.app; }, [page]);
  const nav = [["", "home", S.nav.home], ["compare", "compare", S.nav.compare], ["log", "plus", S.nav.log], ["review", "review", S.nav.review], ["goals", "goals", S.nav.goals]];
  return <>
    {demo && <div className="demo"><span>{S.demo.banner}</span><a href="./">{S.demo.leave}</a></div>}
    <Chip />
    <main>{page === "log" ? <Log key={a} date={a} focus={b} /> : page === "t" ? <Detail key={a} id={a} /> : page === "compare" ? <Compare /> : page === "review" ? <Review /> : page === "goals" ? <Goals /> : page === "settings" ? <Settings /> : <Home />}</main>
    <nav className="bar-nav" aria-label={S.nav.main}>{nav.map(([p, icon, label]) => <a key={p} href={`#/${p}`} className={p === "log" ? "plus" : ""} aria-current={page === p ? "page" : undefined} aria-label={p === "log" ? label : undefined}><Icon name={icon} size={p === "log" ? 26 : 22} w={p === "log" ? 2.4 : 1.8} />{p !== "log" && label}</a>)}</nav>
  </>;
}
/** The only sync message outside Settings. It never covers or blocks anything. */
function Chip() {
  const { store, connect, demo } = useApp(), st = useStatus(), [note, setNote] = useState("");
  if (store.failure) return <div className="chip bad" role="alert">{S.chip.storage}</div>;
  if (demo || !store.meta.connected) return null;
  if (st.phase === "expired") return <button type="button" className="chip" onClick={() => { setNote(""); connect().catch((e) => setNote(connectError(e))); }}>{note || S.chip.reconnect}</button>;
  if (st.phase === "error") return <a className="chip bad" href="#/settings">{S.chip.failed}</a>;
  return null;
}

function Start({ store }: { store: Store }) {
  const { dark } = useTheme(), [me, setMe] = useState<Owner | null>(null), [priv, setPriv] = useState<string[]>([]);
  if (!me) return <main className="start"><img className="logo light" src={`${import.meta.env.BASE_URL}logo.png`} alt={S.app} width="320" height="189" /><img className="logo dark" src={`${import.meta.env.BASE_URL}logo-dark.png`} alt="" width="320" height="189" /><h1>{S.start.title}</h1><p>{S.start.intro}</p><button type="button" className="btn big" onClick={() => void store.start("gregor")}>{S.gregor}</button><button type="button" className="btn big" onClick={() => setMe("hana")}>{S.hana}</button><a className="link" href="?demo">{S.start.demo}</a></main>;
  return <main className="start"><h1>{S.start.privateTitle}</h1><p>{S.start.privateIntro(personName(other(me)))}</p>
    <ul className="tlist card">{startingTrackers(me).map((t) => { const c = tone(t.colour, dark); return <li key={t.id}><span className="badge" style={{ background: c.fill, color: c.ink }}><Icon name={t.icon} /></span><b>{t.name}</b><label className="private"><input type="checkbox" role="switch" aria-label={`${t.name}: ${S.settings.private}`} checked={priv.includes(t.id)} onChange={(e) => setPriv(e.target.checked ? [...priv, t.id] : priv.filter((x) => x !== t.id))} /><span>{S.settings.private}</span></label></li>; })}</ul>
    <button type="button" className="btn big" onClick={() => void store.start(me, priv)}>{S.start.begin}</button><button type="button" className="link" onClick={() => setMe(null)}>{S.back}</button></main>;
}

/** Opened once from the email, on any computer. It only grants access; it sets nothing up on that computer. */
function Join({ id, store, engine, google }: { id: string; store: Store; engine: Engine; google: Google }) {
  useTheme();
  const [step, setStep] = useState<"connect" | "pick" | "done">("connect"), [ready, setReady] = useState(google.ready), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => { google.prepare().then(() => setReady(true), () => setError(S.settings.failLoad)); }, [google]);
  const run = (f: () => Promise<void>) => { setBusy(true); setError(""); f().catch((e) => setError(connectError(e))).finally(() => setBusy(false)); };
  const connect = () => run(async () => { await google.connect(undefined, store.meta.me !== "hana"); setStep("pick"); });
  const pick = () => run(async () => {
    if (!(await google.pick(id))) return setError(S.settings.joinFail);
    if (store.meta.me === "hana") { await store.setMeta({ connected: true, sharedId: undefined }); void engine.sync(); }
    setStep("done");
  });
  return <main className="start"><h1>{S.settings.joinTitle}</h1>{step === "done" ? <><p role="status">{S.settings.joined}</p><a className="btn big" href="#/">{S.done}</a></> : <><p>{S.settings.joinNote}</p>{step === "connect" ? <button type="button" className="btn big" disabled={!ready || busy} onClick={connect}>{busy ? S.settings.connecting : S.settings.connect}</button> : <button type="button" className="btn big" disabled={busy} onClick={pick}>{S.settings.joinStep}</button>}{error && <p className="err" role="alert">{error}</p>}</>}</main>;
}
