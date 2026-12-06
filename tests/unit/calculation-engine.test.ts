import { describe, expect, it } from "vitest";
import {
  CALCULATION_VERSIONS,
  getCalculationCatalogEntry,
  getCalculationEngineVersion,
  getCalculationVersion,
  listCalculationMetrics,
} from "@/modules/calculation-engine";

describe("calculation engine registry", () => {
  it("lists every canonical metric with a pinned version", () => {
    const metrics = listCalculationMetrics();
    const ids = metrics.map((m) => m.metricId).sort();
    expect(ids).toEqual(
      [
        "acute_load",
        "aerobic_efficiency",
        "chronic_load",
        "decoupling",
        "estimated_load",
        "form",
        "hr_zones",
        "pace_prescription",
        "race_prediction",
        "recovery",
        "running_dna",
      ].sort()
    );
    for (const metric of metrics) {
      expect(metric.calculationVersion).toBe(
        CALCULATION_VERSIONS[metric.metricId]
      );
      expect(metric.method.length).toBeGreaterThan(0);
    }
  });

  it("exposes engine + per-metric versions", () => {
    expect(getCalculationEngineVersion()).toBe("1.0.0");
    expect(getCalculationVersion("form")).toBe("1.0.0");
    expect(getCalculationCatalogEntry("estimated_load")?.label).toContain(
      "STRIDE Estimated Load"
    );
  });
});
