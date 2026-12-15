/** An in-memory Google Drive and Sheets, as far as this app uses them. Access is per account and per file, like drive.file. */
type Cell = string | number | null;
interface File { id: string; title: string; props: Record<string, string>; readers: Set<string>; opened: Set<string>; tabs: Map<number, { title: string; rows: Cell[][] }> }

export class FakeGoogle {
  files: File[] = [];
  calls: string[] = [];
  mails: string[] = [];
  fail: ((url: string, method: string) => number | undefined) | null = null;

  /** What the picker does: the account now lets this app open the file. */
  pick(id: string, account: string) { this.files.find((f) => f.id === id)!.opened.add(account); }
  rows(role: string, owner: string, tab: 1 | 2 = 1) { return this.files.find((f) => f.props.role === role && f.props.owner === owner)!.tabs.get(tab)!.rows.slice(1).filter((r) => r.some((c) => c !== null)); }

  /** token is simply the account name. */
  handle(url: string, method: string, body: any, account: string): { status: number; data: any } {
    const u = new URL(url), seg = u.pathname.split("/").filter(Boolean);
    this.calls.push(`${method} ${u.pathname}`);
    const bad = this.fail?.(url, method);
    if (bad) return { status: bad, data: { error: { message: "failed on purpose" } } };
    const ok = (data: any) => ({ status: 200, data });
    const open = (id: string) => this.files.find((f) => f.id === id && f.opened.has(account));
    if (u.pathname.endsWith("/about")) return ok({ user: { emailAddress: `${account}@example.com` } });
    if (u.pathname.startsWith("/drive/v3/files")) {
      const id = seg[3];
      if (!id) return ok({ files: this.files.filter((f) => f.opened.has(account) && f.props.app).map((f) => ({ id: f.id, appProperties: f.props, webViewLink: `https://docs/${f.id}` })) });
      const f = open(id);
      if (!f) return { status: 404, data: { error: { message: `File not found: ${id}` } } };
      if (seg[4] === "permissions") { f.readers.add(body.emailAddress); this.mails.push(u.searchParams.get("emailMessage")!); return ok({}); }
      Object.assign(f.props, body.appProperties);
      return ok({ id });
    }
    if (u.pathname === "/v4/spreadsheets") {
      const f: File = { id: `sheet${this.files.length + 1}`, title: body.properties.title, props: {}, readers: new Set([account]), opened: new Set([account]), tabs: new Map() };
      for (const s of body.sheets) f.tabs.set(s.properties.sheetId, { title: s.properties.title, rows: s.data[0].rowData.map((r: any) => r.values.map(cell)) });
      this.files.push(f);
      return ok({ spreadsheetId: f.id, spreadsheetUrl: `https://docs/${f.id}` });
    }
    const [id, verb] = seg[2].split(":"), f = open(id);
    if (!f) return { status: 404, data: { error: { message: "Requested entity was not found." } } };
    if (verb === "batchUpdate") {
      for (const r of body.requests) {
        if (r.updateCells) {
          const { start, rows } = r.updateCells, tab = f.tabs.get(start.sheetId)!;
          rows.forEach((x: any, i: number) => { tab.rows[start.rowIndex + i] = x.values.map(cell); });
        } else {
          const tab = f.tabs.get(r.appendCells.sheetId)!;
          while (tab.rows.length && tab.rows.at(-1)!.every((c) => c === null)) tab.rows.pop();
          tab.rows.push(...r.appendCells.rows.map((x: any) => x.values.map(cell)));
        }
      }
      return ok({ spreadsheetId: id });
    }
    return ok({
      valueRanges: u.searchParams.getAll("ranges").map((r) => {
        const tab = [...f.tabs.values()].find((t) => r.startsWith(t.title + "!"))!;
        const values = tab.rows.slice(1).map((x) => { const y = x.map((c) => c ?? ""); while (y.length && y.at(-1) === "") y.pop(); return y; });
        while (values.length && !values.at(-1)!.length) values.pop();
        return values.length ? { range: r, values } : { range: r };
      }),
    });
  }
  api(account: string) {
    return async (url: string, init: { method?: string; body?: unknown } = {}) => {
      const { ApiError } = await import("../src/sync/sheets.ts");
      const { status, data } = this.handle(url, init.method ?? "GET", init.body ? JSON.parse(JSON.stringify(init.body)) : undefined, account);
      if (status !== 200) throw new ApiError(status, data.error.message);
      return data;
    };
  }
}
const cell = (c: any): Cell => { const v = c?.userEnteredValue; return v ? (v.numberValue ?? v.stringValue ?? null) : null; };
