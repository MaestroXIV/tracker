import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import "@fontsource-variable/red-hat-display";
import "@fontsource-variable/red-hat-text";
import { demoData } from "./demo.ts";
import { localDate } from "./model/dates.ts";
import { Store } from "./store/store.ts";
import { Engine } from "./sync/engine.ts";
import { Google } from "./sync/google.ts";
import { makeApi } from "./sync/sheets.ts";
import { App } from "./ui/app.tsx";
import "./ui/style.css";

const demo = new URLSearchParams(location.search).has("demo");
const google = new Google();
// The demo has its own database, so sample data can never mix with real entries or reach Drive.
const store = await Store.open(demo ? "household-tracker-demo" : "household-tracker");
const engine = new Engine(store, makeApi(google.value), google.valid, google.forget);

if (demo) {
  const today = localDate();
  if (store.meta.lastSync !== today) {
    await store.wipe(); await store.setMeta({ me: "gregor", lastSync: today });
    const d = demoData(today, new Date().getHours() * 60 + new Date().getMinutes()); await store.apply(d.trackers, d.entries, []);
  }
} else {
  store.onLocalChange = () => engine.soon();
  const wake = () => { if (document.visibilityState === "visible" && store.meta.connected) { void google.prepare().catch(() => { /* tried again on the next wake */ }); engine.soon(100); } };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wake(); else if (store.pending && google.valid()) void engine.sync(); });
  addEventListener("online", wake); addEventListener("offline", () => store.meta.connected && engine.set({ phase: "offline" }));
  setInterval(wake, 5 * 60000);
  wake();
  if (!store.meta.connected) void google.prepare().catch(() => { /* offline: Settings says so when tapped */ });
  if (store.meta.me) void navigator.storage?.persist?.();
}
createRoot(document.getElementById("root")!).render(<App {...{ store, engine, google, demo }} />);
registerSW({ immediate: true });
