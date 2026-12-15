import { addDays, isDate } from "../model/dates.ts";
import type { Entry, FieldType, Owner, Tracker } from "../model/types.ts";
import { isEmpty, isGone, type Row, type Sheet, type SheetWrites, type TrackerRow, type Writes } from "./merge.ts";

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const APP = "household-tracker";
const ENTRIES = { id: 1, title: "Entries", head: ["date", "tracker", "field", "value", "author", "updated at"] };
const TRACKERS = { id: 2, title: "Trackers", head: ["id", "name", "owner", "visibility", "order", "archived", "colour", "target", "fields", "settings", "updated at"] };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export type Api = (url: string, init?: { method?: string; body?: unknown }) => Promise<any>;
export const makeApi = (token: () => string | null): Api => async (url, { method = "GET", body } = {}) => {
  const t = token();
  if (!t) throw new ApiError(401, "Not connected");
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${t}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { /* not JSON: the status is enough */ }
  if (!r.ok) throw new ApiError(r.status, data.error?.message ?? r.statusText);
  return data;
};

/* ---------- files ---------- */
export interface FileRef { id: string; role: "private" | "shared"; owner: Owner; url?: string }
export async function findFiles(api: Api): Promise<FileRef[]> {
  const q = `appProperties has { key='app' and value='${APP}' } and trashed=false`;
  const r = await api(`${DRIVE}?q=${encodeURIComponent(q)}&orderBy=createdTime&pageSize=50&fields=files(id,appProperties,webViewLink)`);
  return (r.files ?? []).map((f: any) => ({ id: f.id, role: f.appProperties?.role, owner: f.appProperties?.owner, url: f.webViewLink }));
}
export async function createFile(api: Api, role: FileRef["role"], owner: Owner, title: string): Promise<FileRef> {
  const tab = (t: typeof ENTRIES) => ({
    properties: { sheetId: t.id, title: t.title, gridProperties: { frozenRowCount: 1 } },
    data: [{ startRow: 0, startColumn: 0, rowData: [{ values: t.head.map((h) => ({ userEnteredValue: { stringValue: h }, userEnteredFormat: { textFormat: { bold: true } } })) }] }],
  });
  const s = await api(`${SHEETS}?fields=spreadsheetId,spreadsheetUrl`, { method: "POST", body: { properties: { title }, sheets: [tab(ENTRIES), tab(TRACKERS)] } });
  await api(`${DRIVE}/${s.spreadsheetId}?fields=id`, { method: "PATCH", body: { appProperties: { app: APP, role, owner } } });
  return { id: s.spreadsheetId, role, owner, url: s.spreadsheetUrl };
}
export const shareFile = (api: Api, id: string, email: string, message: string) =>
  api(`${DRIVE}/${id}/permissions?sendNotificationEmail=true&emailMessage=${encodeURIComponent(message)}`, { method: "POST", body: { type: "user", role: "writer", emailAddress: email } });
export const account = async (api: Api): Promise<string> => (await api("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)")).user.emailAddress;

/* ---------- cells ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
/** Readable in the sheet: times as 12:05, yes/no as words, everything else as a number. */
export function toCell(v: number | null, type?: FieldType): string | number | null {
  if (v === null) return null;
  if (type === "time") return `${pad(Math.floor(v / 60) % 24)}:${pad(v % 60)}`;
  if (type === "yesno") return v ? "yes" : "no";
  return v;
}
/** Also accepts what Google Sheets makes of a cell edited by hand: a time becomes a fraction of a day. undefined = unreadable. */
export function fromCell(c: unknown, type?: FieldType): number | null | undefined {
  if (c === "" || c === null || c === undefined) return null;
  if (typeof c === "boolean") return c ? 1 : 0;
  if (typeof c === "number") return type === "time" ? (c < 1 ? Math.round(c * 1440) % 1440 : undefined) : Number.isFinite(c) ? c : undefined;
  const s = String(c).trim().toLowerCase();
  const t = /^(\d{1,2}):(\d{2})(:\d{2})?$/.exec(s);
  if (t) return Number(t[1]) < 24 && Number(t[2]) < 60 ? Number(t[1]) * 60 + Number(t[2]) : undefined;
  if (s === "yes" || s === "no") return s === "yes" ? 1 : 0;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}
const dateCell = (c: unknown) => (typeof c === "number" && c > 20000 ? addDays("1899-12-30", Math.floor(c)) : c);
const isOwner = (o: unknown): o is Owner => o === "gregor" || o === "hana";
const isTime = (s: unknown): s is string => typeof s === "string" && !Number.isNaN(Date.parse(s));
const json = (c: unknown) => { try { return c ? JSON.parse(String(c)) : undefined; } catch { return undefined; } };

export function parseTracker(c: unknown[]): TrackerRow | null {
  const [id, name, owner, visibility, order, archived, colour, target, fields, settings, updatedAt] = c;
  if (typeof id !== "string" || !id || !isOwner(owner) || !isTime(updatedAt)) return null;
  if (visibility === "private" && !fields) return { id, owner, updatedAt, gone: true };
  const f = json(fields), s = json(settings) ?? {}, t = json(target);
  if (!Array.isArray(f) || !f.length || (visibility !== "private" && visibility !== "shared")) return null;
  return { id, name: String(name ?? id), owner, visibility, fields: f, primary: s.primary ?? f[0].id, icon: s.icon ?? "dot", ...(s.derive ? { derive: s.derive } : {}), colour: String(colour || "blue"), order: Number(order) || 0, ...(t ? { target: t } : {}), archived: archived === "yes" || archived === true, updatedAt };
}
const trackerCells = (t: TrackerRow) => isGone(t)
  ? [t.id, null, t.owner, "private", null, null, null, null, null, null, t.updatedAt]
  : [t.id, t.name, t.owner, t.visibility, t.order, t.archived ? "yes" : "no", t.colour, t.target ? JSON.stringify(t.target) : null, JSON.stringify(t.fields), JSON.stringify({ primary: t.primary, icon: t.icon, derive: t.derive }), t.updatedAt];

/* ---------- read and write ---------- */
export type TypeOf = (tracker: string, field: string) => FieldType | undefined;
const typesFrom = (ts: TrackerRow[], rest: TypeOf): TypeOf => {
  const m = new Map<string, FieldType>();
  for (const t of ts) if (!isGone(t)) for (const f of t.fields) m.set(`${t.id}|${f.id}`, f.type);
  return (t, f) => m.get(`${t}|${f}`) ?? rest(t, f);
};

export async function readSheet(api: Api, id: string, typeOf: TypeOf): Promise<Sheet> {
  const ranges = [`${ENTRIES.title}!A2:F`, `${TRACKERS.title}!A2:K`].map((r) => `ranges=${encodeURIComponent(r)}`).join("&");
  const r = await api(`${SHEETS}/${id}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`);
  const rows = (i: number): unknown[][] => r.valueRanges?.[i]?.values ?? [];
  const trackers: Row<TrackerRow>[] = rows(1).flatMap((c, i) => { const item = parseTracker(c); return item ? [{ row: i + 2, item }] : []; });
  const types = typesFrom(trackers.map((t) => t.item), typeOf);
  const entries: Row<Entry>[] = rows(0).flatMap((c, i) => {
    const [d, tracker, field, v, author, updatedAt] = c;
    const date = dateCell(d);
    if (!isDate(date) || typeof tracker !== "string" || typeof field !== "string" || !isOwner(author) || !isTime(updatedAt)) return [];
    const value = fromCell(v, types(tracker, field));
    return value === undefined ? [] : [{ row: i + 2, item: { date, tracker, field, value, author, updatedAt } }];
  });
  return { trackers, entries };
}

export async function writeSheet(api: Api, id: string, w: SheetWrites, typeOf: TypeOf) {
  if (isEmpty(w)) return;
  const cell = (v: string | number | null) => (v === null || v === undefined ? {} : { userEnteredValue: typeof v === "number" ? { numberValue: v } : { stringValue: v } });
  const requests: unknown[] = [];
  const add = <T>(tab: typeof ENTRIES, x: Writes<T>, cells: (t: T) => (string | number | null)[]) => {
    const row = (c: (string | number | null)[]) => ({ values: c.map(cell) });
    const at = (r: number, data: unknown) => requests.push({ updateCells: { start: { sheetId: tab.id, rowIndex: r - 1, columnIndex: 0 }, rows: [data], fields: "userEnteredValue" } });
    for (const u of x.update) at(u.row, row(cells(u.item)));
    // Blanked, not deleted: deleting would shift rows under another device that is writing at the same moment.
    for (const r of x.clear) at(r, { values: tab.head.map(() => ({})) });
    if (x.append.length) requests.push({ appendCells: { sheetId: tab.id, rows: x.append.map((t) => row(cells(t))), fields: "userEnteredValue" } });
  };
  add(TRACKERS, w.trackers, trackerCells);
  add(ENTRIES, w.entries, (e) => [e.date, e.tracker, e.field, toCell(e.value, typeOf(e.tracker, e.field)), e.author, e.updatedAt]);
  for (let i = 0; i < requests.length; i += 2000) await api(`${SHEETS}/${id}:batchUpdate?fields=spreadsheetId`, { method: "POST", body: { requests: requests.slice(i, i + 2000) } });
}
export type { Tracker };
