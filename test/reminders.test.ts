import { describe, expect, it } from "vitest";
import { todo } from "../src/model/todo.ts";
import { startingTrackers } from "../src/model/defaults.ts";
import { reminderText } from "../src/reminders.ts";
// @ts-expect-error plain JavaScript run by the workflow
import { devices, due } from "../scripts/remind.mjs";

describe("reminders", () => {
  it("is due in the phone's own hour, across summer time", () => {
    const d = { morning: 8, evening: 21, tz: "Europe/Ljubljana" };
    expect(due(d, new Date("2026-12-16T07:07:00Z"))).toBe("morning");
    expect(due(d, new Date("2026-07-16T06:07:00Z"))).toBe("morning");
    expect(due(d, new Date("2026-12-16T20:30:00Z"))).toBe("evening");
    expect(due(d, new Date("2026-12-16T12:00:00Z"))).toBe(null);
  });
  it("reads phones from secrets and flags bad ones", () => {
    const list = devices({ VAPID_PRIVATE_KEY: "x", REMIND_GREGOR: JSON.stringify({ sub: { endpoint: "https://e" }, morning: 7, evening: 22, tz: "UTC" }), REMIND_HANA: "oops", GITHUB_TOKEN: "y" });
    expect(list.map((d: { name: string; bad?: boolean }) => [d.name, !!d.bad])).toEqual([["REMIND_GREGOR", false], ["REMIND_HANA", true]]);
  });
  it("says what is still to log", () => {
    const ts = startingTrackers("gregor"), items = todo(ts, () => null, (n) => n);
    const m = reminderText("morning", items), e = reminderText("evening", items);
    expect(m.body).toMatch(/^Still to log: /);
    expect(items.filter((i) => i.g === "morning").every((i) => m.body.includes(i.label))).toBe(true);
    expect(e.body.length).toBeGreaterThan(0);
    expect(reminderText("evening", []).body).toBe("Everything for today is logged.");
    expect(reminderText("morning").body).toBe("Time to log your morning.");
  });
});
