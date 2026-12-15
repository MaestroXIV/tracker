import { openDB, type IDBPDatabase } from "idb";
import { SEED_TIME, startingTrackers } from "../model/defaults.ts";
import { entryKey, type Entry, type Owner, type Tracker } from "../model/types.ts";

/** An entry as kept on this device. `dirty` marks changes not yet confirmed in Google Drive. */
type Stored = Entry & { key: string; dirty?: boolean };
export interface Meta { me?: Owner; account?: string; privateId?: string; sharedId?: string; privateUrl?: string; sharedUrl?: string; lastSync?: string; connected?: boolean }

const later = (prev?: string) => {
  const now = Date.now(), p = prev ? Date.parse(prev) : 0;
  // A device with a slow clock must still produce a later time than the value it replaces.
  return new Date(Math.max(now, p + 1)).toISOString();
};

/**
 * All data, in memory for the screens and in IndexedDB for keeps. Reads are synchronous; every write goes
 * to memory and IndexedDB straight away and never waits for the network.
 */
export class Store {
  meta: Meta = {};
  trackers: Tracker[] = [];
  entries = new Map<string, Stored>();
  version = 0;
  private listeners = new Set<() => void>();
  private db!: IDBPDatabase;
  private channel: BroadcastChannel | null = null;
  /** Called after a change made by the user on this device. */
  onLocalChange: () => void = () => {};
  /** Set when IndexedDB refuses a write, so the app can say so instead of pretending it saved. */
  failure = "";

  static async open(name = "household-tracker") {
    const s = new Store();
    s.db = await openDB(name, 1, {
      upgrade(db) {
        db.createObjectStore("entries", { keyPath: "key" });
        db.createObjectStore("trackers", { keyPath: "id" });
        db.createObjectStore("meta");
      },
    });
    await s.load();
    if (typeof BroadcastChannel !== "undefined") {
      s.channel = new BroadcastChannel(name);
      s.channel.onmessage = () => void s.load().then(() => s.emit());
      (s.channel as { unref?: () => void }).unref?.();
    }
    return s;
  }
  private async load() {
    const [entries, trackers, meta] = await Promise.all([this.db.getAll("entries"), this.db.getAll("trackers"), this.db.get("meta", "meta")]);
    this.entries = new Map((entries as Stored[]).map((e) => [e.key, e]));
    this.trackers = (trackers as Tracker[]).sort(byOrder);
    this.meta = (meta as Meta) ?? {};
  }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => void this.listeners.delete(f); };
  getVersion = () => this.version;
  private emit() { this.version++; for (const f of this.listeners) f(); }
  private async persist(work: () => Promise<unknown>) {
    this.emit();
    try { await work(); this.channel?.postMessage(1); if (this.failure) { this.failure = ""; this.emit(); } }
    catch (e) { this.failure = e instanceof Error ? e.message : String(e); this.emit(); throw e; }
  }

  get pending() { let n = 0; for (const e of this.entries.values()) if (e.dirty) n++; return n; }
  value(date: string, tracker: string, field: string) { return this.entries.get(`${date}|${tracker}|${field}`)?.value ?? null; }
  mine() { return this.trackers.filter((t) => t.owner === this.meta.me); }

  async setMeta(m: Partial<Meta>) {
    this.meta = { ...this.meta, ...m };
    await this.persist(() => this.db.put("meta", this.meta, "meta"));
  }
  async start(me: Owner, privateIds: string[] = []) {
    const now = later();
    const set = startingTrackers(me).map((t) => (privateIds.includes(t.id) ? { ...t, visibility: "private" as const, updatedAt: now } : t));
    this.trackers = set;
    this.meta = { ...this.meta, me };
    await this.persist(async () => {
      const tx = this.db.transaction(["trackers", "meta"], "readwrite");
      for (const t of set) void tx.objectStore("trackers").put(t);
      void tx.objectStore("meta").put(this.meta, "meta");
      await tx.done;
    });
  }

  async setValue(date: string, tracker: string, field: string, value: number | null) {
    const key = `${date}|${tracker}|${field}`, prev = this.entries.get(key);
    if ((prev?.value ?? null) === value) return;
    const e: Stored = { key, date, tracker, field, value, author: this.meta.me!, updatedAt: later(prev?.updatedAt), dirty: true };
    this.entries.set(key, e);
    await this.persist(() => this.db.put("entries", e));
    this.onLocalChange();
  }
  async saveTrackers(ts: Tracker[]) {
    const next = ts.map((t) => ({ ...t, updatedAt: later(this.trackers.find((x) => x.id === t.id)?.updatedAt) }));
    const ids = new Set(next.map((t) => t.id));
    this.trackers = [...this.trackers.filter((t) => !ids.has(t.id)), ...next].sort(byOrder);
    await this.persist(async () => {
      const tx = this.db.transaction("trackers", "readwrite");
      for (const t of next) void tx.store.put(t);
      await tx.done;
    });
    this.onLocalChange();
  }

  /** Applies a sync result. Anything the user changed while the sync was running is newer and stays. */
  async apply(trackers: Tracker[], entries: Entry[], drop: string[]) {
    if (!trackers.length && !entries.length && !drop.length) return;
    const t = trackers.filter((x) => { const c = this.trackers.find((y) => y.id === x.id); return !c || x.updatedAt >= c.updatedAt; });
    const e = entries.filter((x) => { const c = this.entries.get(entryKey(x)); return !c || x.updatedAt >= c.updatedAt; }).map((x) => ({ ...x, key: entryKey(x) }));
    const dropped = new Set(drop), dropKeys = [...this.entries.values()].filter((x) => dropped.has(x.tracker)).map((x) => x.key);
    const ids = new Set(t.map((x) => x.id));
    this.trackers = [...this.trackers.filter((x) => !ids.has(x.id) && !dropped.has(x.id)), ...t].sort(byOrder);
    for (const k of dropKeys) this.entries.delete(k);
    for (const x of e) this.entries.set(x.key, x);
    await this.persist(async () => {
      const tx = this.db.transaction(["trackers", "entries"], "readwrite");
      const T = tx.objectStore("trackers"), E = tx.objectStore("entries");
      for (const id of drop) void T.delete(id);
      for (const k of dropKeys) void E.delete(k);
      for (const x of t) void T.put(x);
      for (const x of e) void E.put(x);
      await tx.done;
    });
  }
  /** Clears the "not yet synced" mark on what was just written, unless it changed again meanwhile. */
  async markSynced(sent: Entry[]) {
    const done = sent.flatMap((s) => { const c = this.entries.get(entryKey(s)); return c?.dirty && c.updatedAt === s.updatedAt ? [{ ...c, dirty: false }] : []; });
    if (!done.length) return;
    for (const d of done) this.entries.set(d.key, d);
    await this.persist(async () => {
      const tx = this.db.transaction("entries", "readwrite");
      for (const d of done) void tx.store.put(d);
      await tx.done;
    });
  }
  snapshot(): { trackers: Tracker[]; entries: Entry[] } {
    return { trackers: this.trackers, entries: [...this.entries.values()].map(({ date, tracker, field, value, author, updatedAt }) => ({ date, tracker, field, value, author, updatedAt })) };
  }
  async wipe() {
    const tx = this.db.transaction(["trackers", "entries", "meta"], "readwrite");
    await Promise.all([tx.objectStore("trackers").clear(), tx.objectStore("entries").clear(), tx.objectStore("meta").clear(), tx.done]);
    await this.load();
    this.channel?.postMessage(1);
    this.emit();
  }
}
const byOrder = (a: Tracker, b: Tracker) => a.order - b.order || (a.id < b.id ? -1 : 1);
export { SEED_TIME };
