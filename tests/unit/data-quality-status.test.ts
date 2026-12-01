import { describe, expect, it } from "vitest";
import {
  isBlockedStatus,
  syncIsStale,
  toCanonicalReadinessStatus,
} from "@/modules/data-quality/status";
import { legacyStatusFrom } from "@/modules/data-quality/readiness";
import { FEATURE_REQUIREMENTS } from "@/modules/data-quality/registry";

describe("canonical readiness status mapping", () => {
  it("maps legacy statuses to PRD vocabulary", () => {
    expect(toCanonicalReadinessStatus("ready")).toBe("ready");
    expect(toCanonicalReadinessStatus("limited")).toBe("partial");
    expect(toCanonicalReadinessStatus("insufficient_data")).toBe(
      "insufficient"
    );
    expect(toCanonicalReadinessStatus("not_synced")).toBe("unavailable");
    expect(toCanonicalReadinessStatus("not_supported")).toBe("unavailable");
    expect(toCanonicalReadinessStatus("error")).toBe("invalid");
  });

  it("marks ready/limited as stale when sync is aged", () => {
    expect(toCanonicalReadinessStatus("ready", { stale: true })).toBe("stale");
    expect(toCanonicalReadinessStatus("limited", { stale: true })).toBe(
      "stale"
    );
    expect(
      toCanonicalReadinessStatus("insufficient_data", { stale: true })
    ).toBe("insufficient");
  });

  it("detects sync age past the stale window", () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    expect(
      syncIsStale("2026-11-30T10:00:00.000Z", now, 48)
    ).toBe(false);
    expect(
      syncIsStale("2026-11-27T11:00:00.000Z", now, 48)
    ).toBe(true);
    expect(syncIsStale(null, now)).toBe(false);
  });

  it("treats insufficient / unavailable / invalid as blocked", () => {
    expect(isBlockedStatus("insufficient")).toBe(true);
    expect(isBlockedStatus("unavailable")).toBe(true);
    expect(isBlockedStatus("invalid")).toBe(true);
    expect(isBlockedStatus("partial")).toBe(false);
    expect(isBlockedStatus("stale")).toBe(false);
  });
});

describe("feature requirement registry", () => {
  it("includes race prediction and AI coach", () => {
    const ids = FEATURE_REQUIREMENTS.map((f) => f.featureId);
    expect(ids).toContain("race_prediction");
    expect(ids).toContain("ai_coach");
    expect(ids).toContain("training_load");
  });

  it("computes legacy readiness thresholds", () => {
    expect(
      legacyStatusFrom(["activities.running"], ["activities.hr_samples"], 0, 1)
    ).toBe("not_synced");
    expect(
      legacyStatusFrom(
        ["daily.rhr"],
        ["daily.rhr", "daily.hrv", "daily.sleep"],
        3,
        7
      )
    ).toBe("limited");
    expect(
      legacyStatusFrom(["activities.running"], ["activities.running"], 4, 1)
    ).toBe("ready");
  });
});
