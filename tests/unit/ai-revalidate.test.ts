import { describe, expect, it } from "vitest";
import { revalidateProposalAgainstConstraints } from "@/modules/ai/adaptive";

describe("revalidateProposalAgainstConstraints", () => {
  it("passes when current constraints still allow the proposal", () => {
    const result = revalidateProposalAgainstConstraints({
      snapshot: {
        plannedWeeklyKm: 30,
        proposedWeeklyKm: 28,
        proposedWorkouts: [
          { type: "easy", proposedType: "easy", proposedDistanceKm: 10 },
          { type: "easy", proposedType: "easy", proposedDistanceKm: 8 },
          { type: "long_run", proposedType: "long_run", proposedDistanceKm: 10 },
        ],
        constraints: {
          recoveryStatus: "ok",
          formScore: 0,
          missedSessions: 0,
        },
      },
      currentConstraints: {
        recoveryStatus: "ok",
        formScore: -2,
        missedSessions: 0,
      },
    });
    expect(result.ok).toBe(true);
  });

  it("fails when recovery requires easier sessions but proposal keeps intensity", () => {
    const result = revalidateProposalAgainstConstraints({
      snapshot: {
        plannedWeeklyKm: 30,
        proposedWeeklyKm: 28,
        proposedWorkouts: [
          { type: "tempo", proposedType: "tempo", proposedDistanceKm: 8 },
          { type: "easy", proposedType: "easy", proposedDistanceKm: 10 },
          { type: "long_run", proposedType: "long_run", proposedDistanceKm: 10 },
        ],
        constraints: {
          recoveryStatus: "ok",
          formScore: 0,
          missedSessions: 0,
        },
      },
      currentConstraints: {
        recoveryStatus: "easier_session",
        formScore: -15,
        missedSessions: 1,
      },
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/recovery|form|intensity/i);
  });
});
