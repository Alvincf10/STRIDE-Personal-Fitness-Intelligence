import { describe, expect, it } from "vitest";
import type { AIContext } from "@/modules/ai/context";
import { validateAgainstTrainingDecision } from "@/modules/ai/validation";

function ctxWithDecision(
  decision: Record<string, unknown>
): AIContext {
  return {
    contextVersion: "1.1.0",
    generatedAt: new Date().toISOString(),
    timezone: "UTC",
    dateRange: { start: "2026-12-01", end: "2026-12-02", label: "test" },
    intent: "general",
    dataSufficiency: "limited",
    sources: [],
    limitations: [],
    evidence: [],
    data: { get_training_decision: decision },
  };
}

describe("validateAgainstTrainingDecision (FR-IR-007/008)", () => {
  it("rejects answers that push blocked tempo/interval", () => {
    const errors = validateAgainstTrainingDecision(
      "Hari ini lakukan tempo Zone 4 untuk race.",
      ctxWithDecision({
        status: "BLOCKED",
        recommendation: "REST",
        blockedOptions: ["TEMPO", "INTERVAL", "LONG_RUN"],
        dataSufficiency: { status: "SUFFICIENT" },
      })
    );
    expect(errors.some((e) => e.includes("blocked intensity"))).toBe(true);
  });

  it("allows explaining that tempo is blocked", () => {
    const errors = validateAgainstTrainingDecision(
      "Jangan tempo hari ini — opsi itu diblokir. Ikuti rest/recovery.",
      ctxWithDecision({
        status: "BLOCKED",
        recommendation: "REST",
        blockedOptions: ["TEMPO", "INTERVAL"],
        dataSufficiency: { status: "SUFFICIENT" },
      })
    );
    expect(errors).toEqual([]);
  });

  it("rejects certain prescriptions under INSUFFICIENT_DATA", () => {
    const errors = validateAgainstTrainingDecision(
      "Pasti jalankan interval hari ini.",
      ctxWithDecision({
        status: "INSUFFICIENT_DATA",
        recommendation: "NO_RECOMMENDATION",
        blockedOptions: ["TEMPO", "INTERVAL", "EASY_RUN"],
        dataSufficiency: { status: "INSUFFICIENT" },
      })
    );
    expect(errors.some((e) => e.includes("INSUFFICIENT_DATA"))).toBe(true);
  });
});
