import { describe, expect, it } from "vitest";
import { startingTrackers } from "../src/model/defaults.ts";
import { addDays, range, weekStart } from "../src/model/dates.ts";
import { buildMetrics, goal, pairs, pearson, periods, primaryOf, summary } from "../src/model/metrics.ts";
import { delta, short } from "../src/model/format.ts";
import { demoData } from "../src/demo.ts";

const T = startingTrackers("gregor"), D = "2026-12-15";
const make = (rows: [string, string, string, number | null][]) => buildMetrics(T, rows.map(([date, t, field, value]) => ({ date, tracker: `gregor.${t}`, field, value })));
const get = (ms: ReturnType<typeof make>, k: string) => ms.find((m) => m.key === `gregor.${k}`)!;

describe("derived values", () => {
  it("eating window and overnight fast", () => {
    const ms = make([["2026-12-14", "eating", "first", 720], ["2026-12-14", "eating", "last", 1210], [D, "eating", "first", 725]]);
    expect(get(ms, "eating/window").values.get("2026-12-14")).toBe(490);
    expect(get(ms, "eating/fast").values.get(D)).toBe(955);      // 20:10 to 12:05 = 15 h 55
    expect(get(ms, "eating/window").values.has(D)).toBe(false);
  });
  it("a last meal after midnight counts for the evening before", () => {
    const ms = make([["2026-12-14", "eating", "first", 720], ["2026-12-14", "eating", "last", 30], [D, "eating", "first", 720]]);
    expect(get(ms, "eating/window").values.get("2026-12-14")).toBe(750);
    expect(get(ms, "eating/fast").values.get(D)).toBe(690);
  });
  it("adds online and groceries", () => { expect(get(make([[D, "spending", "online", 12.5], [D, "spending", "groceries", 30]]), "spending/total").values.get(D)).toBe(42.5); });
});
describe("summaries", () => {
  it("compares the last 7 days with the 7 before, ending yesterday until today is logged", () => {
    const rows = range(addDays(D, -1), 14).map((d, i) => [d, "workout", "minutes", i < 7 ? 10 : 20] as [string, string, string, number]);
    expect(summary(get(make(rows), "workout/minutes"), D)).toMatchObject({ value: 140, delta: 70, days: 7 });
    expect(summary(get(make([...rows, [D, "workout", "minutes", 50]]), "workout/minutes"), D).value).toBe(170);
  });
  it("averages only logged days, and shows the latest weight", () => {
    const s = summary(get(make([[D, "weight", "kg", 82], [addDays(D, -3), "weight", "kg", 84]]), "weight/kg"), D);
    expect(s).toMatchObject({ value: 83, shown: 82, delta: null, days: 2 });
  });
  it("cleared values do not count", () => expect(summary(get(make([[D, "weight", "kg", null]]), "weight/kg"), D).value).toBeNull());
  it("weekly table", () => {
    const m = get(make([["2026-12-14", "weight", "kg", 82], [D, "weight", "kg", 84], ["2026-12-13", "weight", "kg", 80]]), "weight/kg");
    const p = periods(m, range(D, 7), "week");
    expect(p[0]).toMatchObject({ start: weekStart(D), mean: 83, min: 82, max: 84, days: 2 }); expect(p[1].days).toBe(1);
  });
});
describe("goals", () => {
  it("fills by progress", () => {
    expect(goal({ op: "max", value: 80, start: 85 }, 82.5)).toEqual({ met: false, level: 0.5 });
    expect(goal({ op: "min", value: 150 }, 75)).toEqual({ met: false, level: 0.5 });
    expect(goal({ op: "max", value: 200 }, 250)).toEqual({ met: false, level: 1 });
    expect(goal({ op: "max", value: 80, start: 85 }, 79)).toEqual({ met: true, level: 1 });
    expect(goal(undefined, 5)).toBeNull();
  });
});
describe("correlation", () => {
  const ms = make(range(D, 30).flatMap((d, i) => [[d, "workout", "minutes", (i * 7) % 11], [addDays(d, 1), "sleep", "score", 50 + 2 * ((i * 7) % 11)]] as [string, string, string, number][]));
  it("one-day lag pairs yesterday's first with today's second", () => {
    const a = get(ms, "workout/minutes"), b = get(ms, "sleep/score"), p = pairs(a, b, range(D, 30), 1);
    expect(p).toHaveLength(29); expect(pearson(p)).toBeCloseTo(1); expect(Math.abs(pearson(pairs(a, b, range(D, 30), 0))!)).toBeLessThan(0.9);
  });
  it("matches a known value and refuses a constant series", () => {
    const p = [[1, 2], [2, 1], [3, 4], [4, 3]].map(([a, b]) => ({ date: D, a, b }));
    expect(pearson(p)).toBeCloseTo(0.6); expect(pearson(p.map((x) => ({ ...x, a: 0.1 })))).toBeNull();
  });
});
it("formats", () => {
  const ms = make([]), w = get(ms, "weight/kg");
  expect(short(w, 82.66)).toBe("82.7"); expect(delta(w, -0.4)).toBe("−0.4 kg"); expect(delta(w, 0.04)).toBe("No change");
  expect(short(get(ms, "eating/fast"), 955)).toBe("15 h 55"); expect(short(get(ms, "spending/total"), 42.5)).toBe("€42.50"); expect(short(get(ms, "eating/first"), 725)).toBe("12:05");
});
it("demo data covers a year for both people", () => {
  const { trackers, entries } = demoData(D), ms = buildMetrics(trackers, entries);
  for (const t of trackers) expect(primaryOf(ms, t).values.size, t.id).toBeGreaterThan(150);
});
