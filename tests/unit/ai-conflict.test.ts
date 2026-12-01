import { describe, expect, it } from "vitest";
import {
  detectCoachConflict,
  type CoachAuthorityView,
} from "@/modules/ai/conflict";

const restCoach: CoachAuthorityView = {
  ruleId: "COACH-REC-001",
  ruleVersion: "2.0.0",
  priority: 100,
  safety: true,
  workoutType: "rest",
  title: "Rest or very easy spin",
  description: "Recovery needs attention.",
  confidence: "medium",
  dataSufficiency: "sufficient",
};

describe("detectCoachConflict", () => {
  it("flags AI intensity that conflicts with a safety rest recommendation", () => {
    const result = detectCoachConflict({
      coach: restCoach,
      aiAnswer: "Today is a great day for tempo intervals and threshold work.",
      language: "en",
    });
    expect(result?.hasConflict).toBe(true);
    expect(result?.severity).toBe("warning");
  });

  it("does not flag when AI aligns with Coach rest guidance", () => {
    const result = detectCoachConflict({
      coach: restCoach,
      aiAnswer: "Follow the Deterministic Coach: rest or an easy Zone 2 spin.",
      language: "en",
    });
    expect(result?.hasConflict).toBe(false);
  });
});
