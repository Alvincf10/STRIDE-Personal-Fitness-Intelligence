import { describe, expect, it } from "vitest";
import { resolveHomeNextAction } from "@/components/home/next-action";

describe("resolveHomeNextAction (FR-MOB-003)", () => {
  it("prioritizes Sync Garmin when never synced", () => {
    const action = resolveHomeNextAction({
      decisionStatus: "INSUFFICIENT_DATA",
      featuresBlocked: 2,
      lastSuccessfulSyncAt: null,
    });
    expect(action.href).toBe("/settings");
    expect(action.kind).toBe("sync_garmin");
  });

  it("routes insufficient/blocked data to Data Quality", () => {
    const action = resolveHomeNextAction({
      decisionStatus: "INSUFFICIENT_DATA",
      featuresBlocked: 1,
      dqNextAction: "Sinkron ulang metrik kesehatan",
      lastSuccessfulSyncAt: "2026-12-01T10:00:00.000Z",
      latestActivityId: "act1",
    });
    expect(action.href).toBe("/data-quality");
    expect(action.kind).toBe("data_quality");
    expect(action.detailOverride).toContain("Sinkron");
  });

  it("prefers latest run review when decision is ready", () => {
    const action = resolveHomeNextAction({
      decisionStatus: "READY",
      featuresBlocked: 0,
      lastSuccessfulSyncAt: "2026-12-01T10:00:00.000Z",
      latestActivityId: "act42",
      latestActivityName: "Morning easy",
    });
    expect(action.href).toBe("/activities/act42");
    expect(action.kind).toBe("review_latest");
  });

  it("falls back to Performance when no recent run", () => {
    const action = resolveHomeNextAction({
      decisionStatus: "READY",
      featuresBlocked: 0,
      lastSuccessfulSyncAt: "2026-12-01T10:00:00.000Z",
    });
    expect(action.href).toBe("/performance");
    expect(action.kind).toBe("performance");
  });
});
