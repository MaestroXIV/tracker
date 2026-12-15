import { entryKey, type Entry, type Owner, type Tracker } from "../model/types.ts";

/** A row as read from a sheet, with its row number so it can be updated in place. */
export interface Row<T> { row: number; item: T }
/** What other people see of a tracker that went private: no name, no fields, no values. */
export interface Tombstone { id: string; owner: Owner; updatedAt: string; gone: true }
export type TrackerRow = Tracker | Tombstone;
export const isGone = (t: TrackerRow): t is Tombstone => "gone" in t;

export interface Sheet { trackers: Row<TrackerRow>[]; entries: Row<Entry>[] }
export interface Writes<T> { update: Row<T>[]; append: T[]; clear: number[] }
export interface SheetWrites { trackers: Writes<TrackerRow>; entries: Writes<Entry> }
export interface Plan {
  applyTrackers: Tracker[];
  applyEntries: Entry[];
  dropTrackers: string[];
  private: SheetWrites;
  shared: SheetWrites;
}

const none = <T>(): Writes<T> => ({ update: [], append: [], clear: [] });
const emptyWrites = (): SheetWrites => ({ trackers: none(), entries: none() });
export const isEmpty = (w: SheetWrites) => [w.trackers, w.entries].every((x) => !x.update.length && !x.append.length && !x.clear.length);

/** Canonical JSON, so key order and undefined never look like a change. */
const canon = (v: unknown): string =>
  JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const same = (a: unknown, b: unknown) => canon(a) === canon(b);

/** Latest updated-at wins; on a tie the earlier candidate in the list wins. */
const latest = <T extends { updatedAt: string }>(xs: T[]) => xs.reduce<T | undefined>((a, b) => (!a || b.updatedAt > a.updatedAt ? b : a), undefined);

function group<T>(rows: Row<T>[], key: (t: T) => string) {
  const m = new Map<string, Row<T>[]>();
  for (const r of rows) m.set(key(r.item), [...(m.get(key(r.item)) ?? []), r]);
  return m;
}

/** Make one sheet hold exactly `want` for a key: one row, up to date. Extra copies are blanked. */
function settle<T>(w: Writes<T>, rows: Row<T>[], want: T) {
  if (!rows.length) return void w.append.push(want);
  const keep = rows.find((r) => same(r.item, want)) ?? rows[0];
  if (!same(keep.item, want)) w.update.push({ row: keep.row, item: want });
  for (const r of rows) if (r !== keep) w.clear.push(r.row);
}

/**
 * Decides everything one sync does, from a full read of both sheets. Pure: no network, no database.
 *
 * - Each person writes only their own trackers.
 * - A tracker's rows live in exactly one sheet. Changing visibility moves them and blanks the old rows.
 * - Anything local that is missing or older in the sheet is written again, so a lost write repairs itself.
 * - shared === null means this account cannot reach the shared sheet yet; shared trackers then wait locally.
 */
export function planSync(me: Owner, local: { trackers: Tracker[]; entries: Entry[] }, priv: Sheet, shared: Sheet | null): Plan {
  const plan: Plan = { applyTrackers: [], applyEntries: [], dropTrackers: [], private: emptyWrites(), shared: emptyWrites() };
  const localT = new Map(local.trackers.map((t) => [t.id, t]));
  const privT = group(priv.trackers, (t) => t.id);
  const sharedT = group(shared?.trackers ?? [], (t) => t.id);
  const final = new Map<string, Tracker>();
  const gone = new Set<string>();

  for (const id of new Set([...localT.keys(), ...privT.keys(), ...sharedT.keys()])) {
    const mine = localT.get(id), p = privT.get(id) ?? [], s = sharedT.get(id) ?? [];
    const owner = mine?.owner ?? p[0]?.item.owner ?? s[0]?.item.owner;
    const full = (rows: Row<TrackerRow>[]) => rows.map((r) => r.item).filter((t): t is Tracker => !isGone(t));

    if (owner !== me) {
      const win = latest(s.map((r) => r.item));
      if (win && isGone(win)) {
        gone.add(id);
        if (mine) plan.dropTrackers.push(id);
      } else if (win && win.visibility === "shared" && (!mine || win.updatedAt >= mine.updatedAt)) {
        final.set(id, win);
        if (!same(win, mine)) plan.applyTrackers.push(win);
      } else if (mine) final.set(id, mine);
      continue;
    }

    let win = latest([...full(p), ...full(s), ...(mine ? [mine] : [])]);
    if (!win) continue;
    const tomb = latest(s.map((r) => r.item).filter(isGone));
    if (tomb && tomb.updatedAt >= win.updatedAt && win.visibility === "shared") win = { ...win, visibility: "private", updatedAt: tomb.updatedAt };
    final.set(id, win);
    if (!same(win, mine)) plan.applyTrackers.push(win);

    if (win.visibility === "private") {
      settle(plan.private.trackers, p, win);
      // Only leave a marker if the tracker was ever shared; otherwise its existence stays private too.
      if (s.length) settle(plan.shared.trackers, s, { id, owner: me, updatedAt: win.updatedAt, gone: true });
    } else if (shared) {
      settle(plan.shared.trackers, s, win);
      plan.private.trackers.clear.push(...p.map((r) => r.row));
    }
  }

  const localE = new Map(local.entries.map((e) => [entryKey(e), e]));
  const privE = group(priv.entries, entryKey);
  const sharedE = group(shared?.entries ?? [], entryKey);
  for (const key of new Set([...localE.keys(), ...privE.keys(), ...sharedE.keys()])) {
    const mine = localE.get(key), p = privE.get(key) ?? [], s = sharedE.get(key) ?? [];
    const id = (mine ?? p[0]?.item ?? s[0]?.item)!.tracker;
    const tracker = final.get(id);
    if (!tracker || gone.has(id)) continue;
    // Sheets first: on equal times the sheet wins, so a value corrected by hand in Google Sheets is picked up.
    const win = latest([...(tracker.owner === me ? p : []), ...s].map((r) => r.item).concat(mine ?? []))!;
    if (!same(win, mine)) plan.applyEntries.push(win);
    if (tracker.owner !== me) continue;
    if (tracker.visibility === "private") {
      settle(plan.private.entries, p, win);
      plan.shared.entries.clear.push(...s.map((r) => r.row));
    } else if (shared) {
      settle(plan.shared.entries, s, win);
      plan.private.entries.clear.push(...p.map((r) => r.row));
    }
  }
  return plan;
}
