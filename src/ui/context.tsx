import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Store } from "../store/store.ts";
import type { Engine } from "../sync/engine.ts";
import type { Google } from "../sync/google.ts";
import { localDate } from "../model/dates.ts";
import { buildMetrics, type Metric } from "../model/metrics.ts";
import type { Owner, Tracker } from "../model/types.ts";
import { S } from "../strings.ts";
import { NEUTRAL, tone, type Tone } from "./palette.ts";

export type ThemeChoice = "auto" | "light" | "dark";
export interface Ctx {
  store: Store; engine: Engine; google: Google; demo: boolean; me: Owner; today: string; now: number; dark: boolean;
  theme: ThemeChoice; setTheme: (t: ThemeChoice) => void; metrics: Metric[]; connect: () => Promise<void>;
}
const C = createContext<Ctx>(null!);
export const useApp = () => useContext(C);
export const useTone = () => { const { dark } = useApp(); return (t: Pick<Tracker, "colour">): Tone => tone(t.colour, dark); };
export const useNeutral = () => NEUTRAL[useApp().dark ? "dark" : "light"];
export const personName = (o: Owner) => (o === "gregor" ? S.gregor : S.hana);
export const other = (o: Owner): Owner => (o === "gregor" ? "hana" : "gregor");

const THEME = "household-tracker.theme";
export function useTheme() {
  const [theme, set] = useState<ThemeChoice>(() => { try { return (localStorage.getItem(THEME) as ThemeChoice) || "auto"; } catch { return "auto"; } });
  const query = useMemo(() => matchMedia("(prefers-color-scheme: dark)"), []);
  const system = useSyncExternalStore((f) => { query.addEventListener("change", f); return () => query.removeEventListener("change", f); }, () => query.matches);
  const dark = theme === "auto" ? system : theme === "dark";
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", NEUTRAL[dark ? "dark" : "light"].bg);
  }, [dark]);
  return { theme, dark, setTheme: (t: ThemeChoice) => { set(t); try { localStorage.setItem(THEME, t); } catch { /* kept until reload */ } } };
}
function useClock() {
  const read = () => { const d = new Date(); return { today: localDate(d), now: d.getHours() * 60 + d.getMinutes() }; };
  const [c, set] = useState(read);
  useEffect(() => { const i = setInterval(() => set(read()), 30000), f = () => set(read()); document.addEventListener("visibilitychange", f); return () => { clearInterval(i); document.removeEventListener("visibilitychange", f); }; }, []);
  return c;
}
export function Provider({ store, engine, google, demo, connect, children }: { store: Store; engine: Engine; google: Google; demo: boolean; connect: () => Promise<void>; children: ReactNode }) {
  const version = useSyncExternalStore(store.subscribe, store.getVersion), clock = useClock(), theme = useTheme();
  const metrics = useMemo(() => buildMetrics(store.trackers, store.entries.values()), [store, version]);
  return <C.Provider value={{ store, engine, google, demo, me: store.meta.me ?? "gregor", metrics, connect, ...clock, ...theme }}>{children}</C.Provider>;
}
export const useStatus = () => { const { engine } = useApp(); return useSyncExternalStore(engine.subscribe, engine.getStatus); };

/** Charts are drawn at the width they really get, so text in them is never stretched. */
export function Sized({ children, height }: { children: (w: number) => ReactNode; height: number }) {
  const ref = useRef<HTMLDivElement>(null), [w, set] = useState(0);
  useEffect(() => { const o = new ResizeObserver(([e]) => set(Math.floor(e.contentRect.width))); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return <div ref={ref} style={{ minHeight: height, width: "100%" }}>{w > 0 && children(w)}</div>;
}
export function Switch<T extends string>({ label, value, options, onChange, className = "" }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; className?: string }) {
  return <div className={`switch ${className}`} role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
