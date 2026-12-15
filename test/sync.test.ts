import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Store } from "../src/store/store.ts";
import { Engine } from "../src/sync/engine.ts";
import { fromCell, parseTracker, toCell } from "../src/sync/sheets.ts";
import type { Owner } from "../src/model/types.ts";
import { FakeGoogle } from "./fakeGoogle.ts";

let n = 0, g: FakeGoogle;
async function device(me: Owner, account: string = me, privateIds: string[] = []) {
  const store = await Store.open(`db${n++}`);
  await store.start(me, privateIds);
  await store.setMeta({ connected: true });
  let online = true;
  const engine = new Engine(store, g.api(account), () => online);
  return { store, engine, sync: () => engine.sync(), token: (v: boolean) => { online = v; } };
}
/** Gregor creates and shares, Hana picks the file once. */
async function household(hanaPrivate: string[] = []) {
  const gregor = await device("gregor"); await gregor.sync();
  g.pick(gregor.store.meta.sharedId!, "hana");
  const hana = await device("hana", "hana", hanaPrivate); await hana.sync(); await gregor.sync();
  return { gregor, hana };
}
const D = "2026-12-15";
const text = (rows: unknown) => JSON.stringify(rows);
beforeEach(() => { g = new FakeGoogle(); vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-15T08:00:00Z") }); });
const tick = (ms = 1000) => vi.setSystemTime(Date.now() + ms);

describe("offline queue", () => {
  it("keeps every change while the token is expired and sends them on reconnect", async () => {
    const a = await device("gregor"); a.token(false);
    await a.store.setValue(D, "gregor.weight", "kg", 82.7);
    await a.store.setValue(D, "gregor.water", "amount", 4);
    await a.sync();
    expect(a.engine.status.phase).toBe("expired");
    expect(a.store.pending).toBe(2);
    expect(g.calls).toHaveLength(0);
    a.token(true); await a.sync();
    expect(a.engine.status.phase).toBe("idle");
    expect(a.store.pending).toBe(0);
    expect(g.rows("shared", "gregor")).toEqual(expect.arrayContaining([[D, "gregor.weight", "kg", 82.7, "gregor", "2026-12-15T08:00:00.000Z"]]));
  });
  it("survives a restart before it was ever synced", async () => {
    const name = `db${n++}`, a = await Store.open(name);
    await a.start("gregor"); await a.setValue(D, "gregor.weight", "kg", 82.7);
    const b = await Store.open(name);
    expect(b.value(D, "gregor.weight", "kg")).toBe(82.7);
    expect(b.pending).toBe(1);
  });
  it("keeps changes marked when a write fails, then repairs itself", async () => {
    const a = await device("gregor"); await a.sync();
    await a.store.setValue(D, "gregor.weight", "kg", 82.7);
    g.fail = (u) => (u.includes("batchUpdate") ? 500 : undefined);
    await a.sync();
    expect(a.engine.status.phase).toBe("error"); expect(a.store.pending).toBe(1);
    g.fail = null; await a.sync();
    expect(a.store.pending).toBe(0); expect(g.rows("shared", "gregor")).toHaveLength(1);
  });
  it("does not lose an edit made while a sync is running", async () => {
    const a = await device("gregor"); await a.sync();
    await a.store.setValue(D, "gregor.weight", "kg", 82.7); tick();
    const running = a.sync();
    await a.store.setValue(D, "gregor.weight", "kg", 82.4);
    await running;
    expect(a.store.value(D, "gregor.weight", "kg")).toBe(82.4);
    await a.sync(); await a.sync();
    expect(a.store.pending).toBe(0);
    expect(g.rows("shared", "gregor").map((r) => r[3])).toEqual([82.4]);
  });
});

describe("conflicts", () => {
  it("takes the latest change per value, whichever device syncs first", async () => {
    for (const order of [[0, 1], [1, 0]]) {
      g = new FakeGoogle();
      const d = [await device("gregor"), await device("gregor")];
      await d[0].sync(); await d[1].sync();
      await d[0].store.setValue(D, "gregor.weight", "kg", 80); tick();
      await d[1].store.setValue(D, "gregor.weight", "kg", 81);
      await d[0].store.setValue(D, "gregor.water", "amount", 3);
      for (const i of [...order, ...order]) await d[i].sync();
      for (const x of d) { expect(x.store.value(D, "gregor.weight", "kg")).toBe(81); expect(x.store.value(D, "gregor.water", "amount")).toBe(3); }
      expect(g.rows("shared", "gregor")).toHaveLength(2);
    }
  });
  it("carries a cleared value to the other device", async () => {
    const a = await device("gregor"), b = await device("gregor");
    await a.store.setValue(D, "gregor.bridge", "played", 1); await a.sync(); await b.sync();
    expect(b.store.value(D, "gregor.bridge", "played")).toBe(1);
    tick(); await b.store.setValue(D, "gregor.bridge", "played", null); await b.sync(); await a.sync();
    expect(a.store.value(D, "gregor.bridge", "played")).toBe(null);
  });
  it("a slow clock still overrides the value it replaced", async () => {
    const a = await device("gregor"), b = await device("gregor");
    await a.store.setValue(D, "gregor.weight", "kg", 80); await a.sync(); await b.sync();
    vi.setSystemTime(Date.now() - 3600_000);
    await b.store.setValue(D, "gregor.weight", "kg", 79); await b.sync(); await a.sync();
    expect(a.store.value(D, "gregor.weight", "kg")).toBe(79);
  });
  it("blanks duplicate rows and picks up a value corrected by hand in the sheet", async () => {
    const a = await device("gregor");
    await a.store.setValue(D, "gregor.weight", "kg", 80); await a.sync();
    const tab = g.files.find((f) => f.props.role === "shared")!.tabs.get(1)!;
    tab.rows.push([...tab.rows[1]]); tab.rows[1][3] = 79.5; tab.rows[2][3] = 79.5;
    await a.sync();
    expect(a.store.value(D, "gregor.weight", "kg")).toBe(79.5);
    expect(g.rows("shared", "gregor")).toHaveLength(1);
  });
  it("a second sync with nothing new writes nothing", async () => {
    const { gregor, hana } = await household(["hana.sex"]);
    await gregor.store.setValue(D, "gregor.eating", "first", 725); await gregor.sync(); await hana.sync();
    g.calls = []; await gregor.sync(); await hana.sync();
    expect(g.calls.filter((c) => c.startsWith("POST"))).toEqual([]);
  });
  it("a new device with the starting set does not undo settings made elsewhere", async () => {
    const a = await device("gregor"); const w = a.store.trackers.find((t) => t.id === "gregor.weight")!;
    await a.store.saveTrackers([{ ...w, target: { op: "max", value: 80 } }]); await a.sync();
    const b = await device("gregor"); await b.sync();
    expect(b.store.trackers.find((t) => t.id === "gregor.weight")!.target).toEqual({ op: "max", value: 80 });
  });
});

describe("privacy", () => {
  it("never writes a private tracker to the shared sheet", async () => {
    const { gregor, hana } = await household(["hana.sex", "hana.weight"]);
    await hana.store.setValue(D, "hana.sex", "yes", 1); await hana.store.setValue(D, "hana.weight", "kg", 61); await hana.store.setValue(D, "hana.water", "amount", 5);
    await hana.sync(); await gregor.sync();
    const shared = text([g.rows("shared", "gregor", 1), g.rows("shared", "gregor", 2)]);
    expect(shared).not.toContain("hana.sex"); expect(shared).not.toContain("hana.weight");
    expect(g.rows("private", "hana")).toHaveLength(2);
    expect(gregor.store.value(D, "hana.water", "amount")).toBe(5);
    expect(gregor.store.trackers.some((t) => t.id === "hana.sex")).toBe(false);
  });
  it("moves rows out of the shared sheet, and off the other person's phone, when a tracker goes private", async () => {
    const { gregor, hana } = await household();
    await hana.store.setValue(D, "hana.weight", "kg", 61); await hana.sync(); await gregor.sync();
    expect(gregor.store.value(D, "hana.weight", "kg")).toBe(61);
    const w = hana.store.trackers.find((t) => t.id === "hana.weight")!;
    tick(); await hana.store.saveTrackers([{ ...w, visibility: "private" }]); await hana.sync();
    expect(text(g.rows("shared", "gregor"))).not.toContain("hana.weight");
    expect(g.rows("shared", "gregor", 2).find((r) => r[0] === "hana.weight")).toEqual(["hana.weight", null, "hana", "private", null, null, null, null, null, null, expect.any(String)]);
    expect(g.rows("private", "hana")).toHaveLength(1);
    await gregor.sync();
    expect(gregor.store.trackers.some((t) => t.id === "hana.weight")).toBe(false);
    expect(gregor.store.value(D, "hana.weight", "kg")).toBe(null);
    // and back again
    tick(); await hana.store.saveTrackers([{ ...hana.store.trackers.find((t) => t.id === "hana.weight")!, visibility: "shared" }]); await hana.sync(); await gregor.sync();
    expect(gregor.store.value(D, "hana.weight", "kg")).toBe(61);
    expect(g.rows("private", "hana")).toHaveLength(0);
  });
  it("her second device follows the switch and keeps the tracker complete", async () => {
    const { hana } = await household(); const second = await device("hana"); await second.sync();
    const w = hana.store.trackers.find((t) => t.id === "hana.weight")!;
    tick(); await hana.store.saveTrackers([{ ...w, visibility: "private" }]); await hana.sync();
    await second.store.setValue(D, "hana.weight", "kg", 60.5); await second.sync();
    const t = second.store.trackers.find((x) => x.id === "hana.weight")!;
    expect(t.visibility).toBe("private"); expect(t.fields).toHaveLength(1);
    expect(text(g.rows("shared", "gregor"))).not.toContain("60.5");
    expect(text(g.rows("private", "hana"))).toContain("60.5");
  });
  it("loses nothing if the app dies between writing the private copy and blanking the shared one", async () => {
    const { hana } = await household();
    await hana.store.setValue(D, "hana.weight", "kg", 61); await hana.sync();
    const w = hana.store.trackers.find((t) => t.id === "hana.weight")!, sharedId = hana.store.meta.sharedId!;
    tick(); await hana.store.saveTrackers([{ ...w, visibility: "private" }]);
    g.fail = (u, m) => (m === "POST" && u.includes(sharedId) ? 503 : undefined); await hana.sync();
    expect(g.rows("private", "hana")).toHaveLength(1);
    g.fail = null; await hana.sync();
    expect(text(g.rows("shared", "gregor"))).not.toContain("61,");
    expect(g.rows("private", "hana")).toHaveLength(1);
  });
  it("writes nothing at all if one of the two sheets cannot be read", async () => {
    const { hana } = await household();
    await hana.store.setValue(D, "hana.weight", "kg", 61);
    g.fail = (u, m) => (m === "GET" && u.includes(hana.store.meta.privateId!) ? 500 : undefined); g.calls = []; await hana.sync();
    expect(g.calls.filter((c) => c.startsWith("POST"))).toEqual([]);
  });
});

describe("setup", () => {
  it("Hana works on her own before she has the shared sheet, then catches up", async () => {
    const gregor = await device("gregor"); await gregor.store.setValue(D, "gregor.water", "amount", 4); await gregor.sync();
    const hana = await device("hana", "hana", ["hana.sex"]);
    await hana.store.setValue(D, "hana.water", "amount", 2); await hana.store.setValue(D, "hana.sex", "yes", 0); await hana.sync();
    expect(hana.store.meta.sharedId).toBeUndefined(); expect(hana.store.pending).toBe(1);
    g.pick(gregor.store.meta.sharedId!, "hana"); await hana.sync(); await gregor.sync();
    expect(hana.store.pending).toBe(0);
    expect(hana.store.value(D, "gregor.water", "amount")).toBe(4); expect(gregor.store.value(D, "hana.water", "amount")).toBe(2);
    expect(g.files).toHaveLength(3);
  });
  it("refuses the other person's Google account", async () => {
    const gregor = await device("gregor"); await gregor.sync();
    const wrong = await device("hana", "gregor"); await wrong.sync();
    expect(wrong.engine.status).toMatchObject({ phase: "error", error: "wrong-account" }); expect(g.files).toHaveLength(2);
  });
});

describe("cells", () => {
  it("reads back what it writes, and what Google makes of hand edits", () => {
    for (const [v, t] of [[725, "time"], [0, "time"], [1, "yesno"], [0, "yesno"], [82.7, "number"], [0, "duration"], [null, "time"]] as const) expect(fromCell(toCell(v, t), t)).toBe(v);
    expect(toCell(725, "time")).toBe("12:05");
    expect(fromCell(0.5034722, "time")).toBe(725); expect(fromCell("82,7", "number")).toBe(82.7); expect(fromCell("n/a", "number")).toBeUndefined();
  });
  it("skips damaged tracker rows", () => { expect(parseTracker(["x", "X", "gregor", "shared", 1, "no", "blue", "", "{broken", "", "2026-01-01T00:00:00Z"])).toBeNull(); });
});
