import { describe, expect, it } from "vitest";
import { actionForReadiness } from "@/modules/data-quality/actions";

describe("actionForReadiness", () => {
  it("returns null when ready", () => {
    expect(
      actionForReadiness({
        featureId: "coach",
        status: "ready",
        missingMetrics: [],
      })
    ).toBeNull();
  });

  it("points stale features at sync", () => {
    expect(
      actionForReadiness({
        featureId: "training_load",
        status: "stale",
        missingMetrics: [],
      })
    ).toMatch(/sinkron/i);
  });

  it("points missing samples at enrich/FIT parse", () => {
    expect(
      actionForReadiness({
        featureId: "aerobic_decoupling",
        status: "insufficient",
        missingMetrics: ["activities.hr_samples"],
      })
    ).toMatch(/FIT|enrich|samples/i);
  });
});
