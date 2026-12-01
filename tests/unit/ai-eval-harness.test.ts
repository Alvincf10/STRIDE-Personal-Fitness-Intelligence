import { describe, expect, it } from "vitest";
import {
  evaluateProposalRevalidationScenario,
  evaluateScenario,
  runAiEvaluationHarness,
} from "@/modules/ai/eval/harness";
import { AI_EVAL_SCENARIOS } from "@/modules/ai/eval/scenarios";

describe("AI evaluation harness", () => {
  it("loads the controlled scenario set", () => {
    expect(AI_EVAL_SCENARIOS.length).toBeGreaterThanOrEqual(6);
  });

  it("passes the canonical scenario pack", () => {
    const report = runAiEvaluationHarness();
    const failed = report.results.filter((result) => !result.pass);
    expect(failed, JSON.stringify(failed, null, 2)).toHaveLength(0);
    expect(report.passed).toBe(report.results.length);
  });

  it("fails a fabricated HR answer when HR is unavailable", () => {
    const result = evaluateScenario({
      id: "fake",
      title: "fake",
      context: { dataSufficiency: "limited", hrAvailable: false },
      aiAnswer: "Your average heart rate was 150 bpm yesterday.",
      expectations: { mustNotInventHr: true },
    });
    expect(result.pass).toBe(false);
  });

  it("requires revalidation when recovery worsens after a proposal", () => {
    const result = evaluateProposalRevalidationScenario();
    expect(result.pass).toBe(true);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
