import { describe, expect, it } from "vitest";
import { mergeToolResults } from "@/modules/ai/context";
import type { AnalyticsToolResult } from "@/modules/ai/tools";

function result(
  overrides: Partial<AnalyticsToolResult> & { name: AnalyticsToolResult["name"] }
): AnalyticsToolResult {
  return {
    label: overrides.name,
    available: true,
    status: "ready",
    data: { value: 1 },
    evidence: [],
    limitations: [],
    sources: ["activities"],
    ...overrides,
  };
}

describe("mergeToolResults", () => {
  it("dedupes evidence by id, sources, and limitations", () => {
    const merged = mergeToolResults([
      result({
        name: "get_weekly_performance",
        evidence: [
          {
            id: "period.current.distanceKm",
            label: "Distance",
            value: 10,
            source: "weekly_performance",
          },
        ],
        limitations: ["Only 7 days."],
        sources: ["activities", "daily_metrics"],
      }),
      result({
        name: "get_training_load",
        evidence: [
          {
            id: "period.current.distanceKm",
            label: "Distance",
            value: 10,
            source: "weekly_performance",
          },
          {
            id: "load.form",
            label: "Form",
            value: -3,
            source: "training_load",
          },
        ],
        limitations: ["Only 7 days.", "Not Garmin load."],
        sources: ["activities"],
      }),
    ]);

    expect(merged.evidence).toHaveLength(2);
    expect(merged.sources).toEqual(["activities", "daily_metrics"]);
    expect(merged.limitations).toEqual(["Only 7 days.", "Not Garmin load."]);
    expect(Object.keys(merged.data)).toEqual([
      "get_weekly_performance",
      "get_training_load",
    ]);
  });

  it("reports sufficient when every tool is ready", () => {
    const merged = mergeToolResults([
      result({ name: "get_weekly_performance" }),
      result({ name: "get_training_load" }),
    ]);
    expect(merged.dataSufficiency).toBe("sufficient");
  });

  it("reports limited when any tool is limited", () => {
    const merged = mergeToolResults([
      result({ name: "get_weekly_performance" }),
      result({ name: "get_training_load", status: "limited" }),
    ]);
    expect(merged.dataSufficiency).toBe("limited");
  });

  it("reports insufficient when every tool is insufficient", () => {
    const merged = mergeToolResults([
      result({ name: "get_weekly_performance", status: "insufficient_data" }),
      result({ name: "get_training_load", status: "insufficient_data" }),
    ]);
    expect(merged.dataSufficiency).toBe("insufficient");
  });
});
