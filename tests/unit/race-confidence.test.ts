import { describe, expect, it } from "vitest";
import {
  coverageFactorStatus,
  rangePadForConfidence,
  resolveRaceConfidence,
  RACE_CONFIDENCE_CRITERIA,
} from "@/modules/race-goals/confidence";

describe("race confidence criteria", () => {
  it("grades coverage thresholds", () => {
    expect(coverageFactorStatus(0.95, true)).toBe("ok");
    expect(coverageFactorStatus(0.6, true)).toBe("weak");
    expect(coverageFactorStatus(0.2, true)).toBe("missing");
    expect(coverageFactorStatus(1, false)).toBe("missing");
  });

  it("resolves confidence from factor counts", () => {
    expect(
      resolveRaceConfidence({
        evidenceEnough: false,
        okCount: 5,
        missingCount: 0,
        coverage: 1,
      })
    ).toBe("insufficient");

    expect(
      resolveRaceConfidence({
        evidenceEnough: true,
        okCount: 4,
        missingCount: 1,
        coverage: 0.95,
      })
    ).toBe("high");

    expect(
      resolveRaceConfidence({
        evidenceEnough: true,
        okCount: 2,
        missingCount: 2,
        coverage: 0.6,
      })
    ).toBe("low");
  });

  it("widens range pad under fatigue", () => {
    const base = rangePadForConfidence("high", 0, 3);
    const fatigued = rangePadForConfidence("high", -15, 10);
    expect(fatigued).toBeGreaterThan(base);
    expect(base).toBe(RACE_CONFIDENCE_CRITERIA.rangePad.high);
  });
});
