import { describe, expect, it } from "vitest";
import { normalizeWeeklyPeriod } from "@/modules/ai/weekly-review";

describe("normalizeWeeklyPeriod", () => {
  it("defaults to a 7-day inclusive UTC period ending today", () => {
    const period = normalizeWeeklyPeriod({
      now: new Date("2026-11-29T10:00:00.000Z"),
    });
    expect(period.start.toISOString()).toBe("2026-11-23T00:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-11-29T23:59:59.999Z");
  });

  it("clamps custom periods to 14 days", () => {
    const period = normalizeWeeklyPeriod({
      start: "2026-10-01",
      end: "2026-11-29",
    });
    const days =
      (period.end.getTime() - period.start.getTime()) / 86400000;
    expect(days).toBeLessThanOrEqual(14);
    expect(period.end.toISOString()).toBe("2026-11-29T23:59:59.999Z");
  });

  it("rejects a start after the end", () => {
    expect(() =>
      normalizeWeeklyPeriod({ start: "2026-11-30", end: "2026-11-01" })
    ).toThrow(/start must be before/);
  });

  it("rejects invalid dates", () => {
    expect(() => normalizeWeeklyPeriod({ start: "not-a-date" })).toThrow(
      /Invalid period start/
    );
  });
});
