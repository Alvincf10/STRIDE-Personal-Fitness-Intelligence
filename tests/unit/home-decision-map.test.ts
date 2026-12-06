import { describe, expect, it } from "vitest";
import {
  formatDistanceRangeKm,
  formatDurationRange,
  formatPaceRange,
  primaryDecisionReason,
  recommendationToWorkoutType,
  summarizeStep,
} from "@/components/home/decision-map";

describe("home decision-map", () => {
  it("maps recommendations to workout types without inventing", () => {
    expect(recommendationToWorkoutType("EASY_RUN")).toBe("easy");
    expect(recommendationToWorkoutType("TEMPO")).toBe("tempo");
    expect(recommendationToWorkoutType("REST")).toBeNull();
    expect(recommendationToWorkoutType("NO_RECOMMENDATION")).toBeNull();
  });

  it("prefers BLOCKING then WARNING reasons", () => {
    const primary = primaryDecisionReason([
      { code: "a", message: "info", severity: "INFO" },
      { code: "b", message: "warn", severity: "WARNING" },
      { code: "c", message: "block", severity: "BLOCKING" },
    ]);
    expect(primary?.message).toBe("block");
  });

  it("formats ranges and marks missing as unavailable", () => {
    expect(formatDurationRange(null, "Unavailable")).toBe("Unavailable");
    expect(formatDurationRange({ min: 40, max: 50 }, "Unavailable")).toBe(
      "40–50 min"
    );
    expect(formatDistanceRangeKm({ min: 5, max: 5 }, "Unavailable")).toBe(
      "5.0 km"
    );
    expect(formatPaceRange(300, 330, "Unavailable")).toBe("5:00–5:30 /km");
  });

  it("summarizes workout steps when present", () => {
    const steps = [
      { type: "warmup", name: "Easy jog", durationSeconds: 600 },
      { type: "run", name: "Zone 2", distanceMeters: 5000 },
      { type: "cooldown", durationSeconds: 300 },
    ];
    expect(summarizeStep(steps, "warmup", "Unavailable")).toContain("Easy jog");
    expect(summarizeStep(steps, "main", "Unavailable")).toContain("Zone 2");
    expect(summarizeStep([], "cooldown", "Unavailable")).toBe("Unavailable");
  });
});
