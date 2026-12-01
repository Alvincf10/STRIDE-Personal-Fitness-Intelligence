import { describe, expect, it } from "vitest";
import { legacyStatusFrom } from "@/modules/data-quality/readiness";
import { toCanonicalReadinessStatus } from "@/modules/data-quality/status";

describe("feature readiness thresholds", () => {
  it("marks hr_zones unavailable without samples", () => {
    const legacy = legacyStatusFrom(
      ["activities.running"],
      ["activities.hr_samples"],
      0,
      1
    );
    expect(legacy).toBe("not_synced");
    expect(toCanonicalReadinessStatus(legacy)).toBe("unavailable");
  });

  it("marks recovery partial when only some signals exist", () => {
    const legacy = legacyStatusFrom(
      ["daily.rhr"],
      ["daily.rhr", "daily.hrv", "daily.sleep"],
      3,
      7
    );
    expect(legacy).toBe("limited");
    expect(toCanonicalReadinessStatus(legacy)).toBe("partial");
  });

  it("marks coach ready with one run", () => {
    const legacy = legacyStatusFrom(
      ["activities.running"],
      ["activities.running"],
      4,
      1
    );
    expect(legacy).toBe("ready");
    expect(toCanonicalReadinessStatus(legacy)).toBe("ready");
  });
});
