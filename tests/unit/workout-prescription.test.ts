import { describe, expect, it } from "vitest";
import { prescribeHeartRate } from "@/modules/workout-prescription/hr";
import {
  buildPaceAnchors,
  isEligiblePaceSample,
  median,
  prescribePace,
  trimOutliers,
} from "@/modules/workout-prescription/pace";
import {
  mapPrescriptionToRecommendation,
  parseWorkoutType,
} from "@/modules/workout-prescription/policy";
import type { EligiblePaceSample } from "@/modules/workout-prescription/types";

function sample(
  id: string,
  paceSecPerKm: number,
  distanceMeters = 5000
): EligiblePaceSample {
  return {
    id,
    startedAt: "2026-11-01T06:00:00.000Z",
    distanceMeters,
    paceSecPerKm,
  };
}

describe("parseWorkoutType", () => {
  it("normalizes aliases", () => {
    expect(parseWorkoutType("Easy Run")).toBe("easy");
    expect(parseWorkoutType("intervals")).toBe("interval");
    expect(parseWorkoutType("race")).toBe("race_pace");
    expect(parseWorkoutType("nope")).toBeNull();
  });
});

describe("mapPrescriptionToRecommendation", () => {
  it("maps to Training Decision recommendations", () => {
    expect(mapPrescriptionToRecommendation("tempo")).toBe("TEMPO");
    expect(mapPrescriptionToRecommendation("long_run")).toBe("LONG_RUN");
  });
});

describe("eligible pace samples", () => {
  it("rejects short or absurd paces", () => {
    expect(
      isEligiblePaceSample({
        activityType: "running",
        distanceMeters: 2000,
        paceSecPerKm: 360,
      })
    ).toBe(false);
    expect(
      isEligiblePaceSample({
        activityType: "running",
        distanceMeters: 5000,
        paceSecPerKm: 60,
      })
    ).toBe(false);
    expect(
      isEligiblePaceSample({
        activityType: "running",
        distanceMeters: 5000,
        paceSecPerKm: 360,
      })
    ).toBe(true);
  });
});

describe("pace anchors + prescription", () => {
  it("does not invent pace without evidence", () => {
    const evidence = buildPaceAnchors([]);
    const result = prescribePace("easy", evidence);
    expect(result.available).toBe(false);
    expect(result.minSecPerKm).toBeNull();
    expect(result.reasoningCode).toBe("insufficient_evidence");
  });

  it("builds easy pace from multiple samples (not a single outlier)", () => {
    const samples = [
      sample("1", 400),
      sample("2", 390),
      sample("3", 410),
      sample("4", 250), // quality / outlier-fast
      sample("5", 395),
    ];
    const evidence = buildPaceAnchors(samples);
    expect(evidence.easyPaceSecPerKm).not.toBeNull();
    expect(evidence.easyPaceSecPerKm!).toBeGreaterThan(350);

    const easy = prescribePace("easy", evidence);
    expect(easy.available).toBe(true);
    expect(easy.minSecPerKm).toBeLessThanOrEqual(easy.maxSecPerKm!);
    expect(easy.unit).toBe("sec_per_km");
  });

  it("uses zone2 paces when enough samples exist", () => {
    const evidence = buildPaceAnchors([sample("1", 380)], {
      zone2Paces: [400, 405, 410, 395],
    });
    expect(evidence.easyPaceSecPerKm).toBe(median([400, 405, 410, 395]));
    expect(evidence.sourceCodes).toContain("zone2_pace_median");
  });

  it("prescribes faster interval band than easy when quality exists", () => {
    const samples = [
      sample("1", 420),
      sample("2", 410),
      sample("3", 400),
      sample("4", 330),
      sample("5", 340),
      sample("6", 350),
    ];
    const evidence = buildPaceAnchors(samples);
    const easy = prescribePace("easy", evidence);
    const interval = prescribePace("interval", evidence);
    expect(easy.available && interval.available).toBe(true);
    expect(interval.maxSecPerKm!).toBeLessThan(easy.minSecPerKm!);
  });
});

describe("trimOutliers", () => {
  it("keeps small sets intact", () => {
    expect(trimOutliers([1, 2, 3])).toEqual([1, 2, 3]);
  });
});

describe("HR prescription", () => {
  const zones = [
    { zone: 1, minBpm: 90, maxBpm: 113, label: "Zone 1" },
    { zone: 2, minBpm: 114, maxBpm: 132, label: "Zone 2" },
    { zone: 3, minBpm: 133, maxBpm: 151, label: "Zone 3" },
    { zone: 4, minBpm: 152, maxBpm: 170, label: "Zone 4" },
    { zone: 5, minBpm: 171, maxBpm: 200, label: "Zone 5" },
  ];

  it("uses personal zone BPM — never invents numbers", () => {
    const hr = prescribeHeartRate("easy", zones);
    expect(hr.available).toBe(true);
    expect(hr.zone).toBe(2);
    expect(hr.minBpm).toBe(114);
    expect(hr.maxBpm).toBe(132);
  });

  it("marks HR unavailable when zones missing", () => {
    const hr = prescribeHeartRate("tempo", []);
    expect(hr.available).toBe(false);
    expect(hr.minBpm).toBeNull();
    expect(hr.reasoningCode).toBe("hr_zones_missing");
  });

  it("rejects invalid overlapping zones", () => {
    const hr = prescribeHeartRate("easy", [
      { zone: 1, minBpm: 90, maxBpm: 120, label: "Z1" },
      { zone: 2, minBpm: 110, maxBpm: 140, label: "Z2" },
    ]);
    expect(hr.available).toBe(false);
    expect(hr.reasoningCode).toBe("hr_zones_invalid");
  });

  it("uses Z1–Z2 span for recovery", () => {
    const hr = prescribeHeartRate("recovery", zones);
    expect(hr.available).toBe(true);
    expect(hr.minBpm).toBe(90);
    expect(hr.maxBpm).toBe(132);
  });
});
