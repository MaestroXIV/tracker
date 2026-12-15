import type { Store } from "../store/store.ts";
import type { Entry, Owner } from "../model/types.ts";
import { planSync } from "./merge.ts";
import { account, ApiError, createFile, findFiles, readSheet, shareFile, writeSheet, type Api } from "./sheets.ts";

export type Phase = "off" | "idle" | "syncing" | "expired" | "offline" | "error";
export interface Status { phase: Phase; error?: "wrong-account" | "other"; detail?: string }

const TITLE: Record<Owner, string> = { gregor: "Gregor", hana: "Hana" };

/** Runs syncs one at a time. Never blocks the screens and never loses a change: what fails stays marked and is retried. */
export class Engine {
  status: Status = { phase: "off" };
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private again = false;
  private store: Store;
  private api: Api;
  private hasToken: () => boolean;
  private onExpired: () => void;
  constructor(store: Store, api: Api, hasToken: () => boolean, onExpired: () => void = () => {}) {
    this.store = store; this.api = api; this.hasToken = hasToken; this.onExpired = onExpired;
  }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => void this.listeners.delete(f); };
  getStatus = () => this.status;
  set(status: Status) { this.status = status; for (const f of this.listeners) f(); }

  /** Groups quick edits, like three taps on +15, into one sync. */
  soon(ms = 3000) { clearTimeout(this.timer); this.timer = setTimeout(() => void this.sync(), ms); }

  sync(): Promise<void> {
    if (this.running) { this.again = true; return this.running; }
    this.running = this.locked().finally(() => {
      this.running = null;
      if (this.again) { this.again = false; this.soon(500); }
    });
    return this.running;
  }
  private async locked() {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    return locks ? locks.request("household-tracker-sync", () => this.once()) : this.once();
  }
  private async once() {
    const { store, api } = this, me = store.meta.me;
    if (!me || !store.meta.connected) return this.set({ phase: "off" });
    if (typeof navigator !== "undefined" && navigator.onLine === false) return this.set({ phase: "offline" });
    if (!this.hasToken()) return this.set({ phase: "expired" });
    this.set({ phase: "syncing" });
    try {
      await this.files(me);
      const { privateId, sharedId } = store.meta;
      const typeOf = (t: string, f: string) => store.trackers.find((x) => x.id === t)?.fields.find((x) => x.id === f)?.type;
      // Both sheets are read before anything is written: deciding from half the picture could put private rows in the shared sheet.
      const [priv, shared] = await Promise.all([readSheet(api, privateId!, typeOf), sharedId ? readSheet(api, sharedId, typeOf) : null]);
      const snap = store.snapshot();
      const plan = planSync(me, snap, priv, shared);
      await store.apply(plan.applyTrackers, plan.applyEntries, plan.dropTrackers);
      // Private first: rows leaving the shared sheet are blanked only once their copy is safe.
      await writeSheet(api, privateId!, plan.private, typeOf);
      if (sharedId) await writeSheet(api, sharedId, plan.shared, typeOf);
      const home = new Map(store.trackers.map((t) => [t.id, t.visibility]));
      const safe = (e: Entry) => home.get(e.tracker) === "private" || !!sharedId;
      await store.markSynced(snap.entries.filter(safe));
      await store.setMeta({ lastSync: new Date().toISOString() });
      this.set({ phase: "idle" });
    } catch (e) {
      if (e instanceof WrongAccount) return this.set({ phase: "error", error: "wrong-account" });
      if (e instanceof ApiError && e.status === 401) { this.onExpired(); return this.set({ phase: "expired" }); }
      if (e instanceof ApiError && e.status === 404) await store.setMeta({ privateId: undefined, sharedId: undefined }); // look the files up again next time
      if (e instanceof TypeError) return this.set({ phase: "offline", detail: e.message });
      this.set({ phase: "error", error: "other", detail: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Finds this person's sheets, creating what only they may create. The shared one always belongs to Gregor. */
  private async files(me: Owner) {
    const { store, api } = this;
    if (store.meta.privateId && store.meta.sharedId) return;
    const found = await findFiles(api);
    const priv = found.find((f) => f.role === "private" && f.owner === me);
    if (!priv && found.some((f) => f.role === "private" && f.owner !== me)) throw new WrongAccount();
    const p = priv ?? (await createFile(api, "private", me, `Tracker: ${TITLE[me]}, private`));
    const s = found.find((f) => f.role === "shared") ?? (me === "gregor" ? await createFile(api, "shared", "gregor", "Tracker: shared") : undefined);
    await store.setMeta({ privateId: p.id, privateUrl: p.url, sharedId: s?.id, sharedUrl: s?.url });
  }
  async readAccount() { await this.store.setMeta({ account: await account(this.api) }); }
  async share(email: string, link: (id: string) => string, message: (link: string) => string) {
    const id = this.store.meta.sharedId;
    if (!id) throw new Error("no-shared-sheet");
    await shareFile(this.api, id, email, message(link(id)));
  }
}
class WrongAccount extends Error {}
