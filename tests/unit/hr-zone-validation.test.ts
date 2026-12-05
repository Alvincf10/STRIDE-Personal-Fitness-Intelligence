import { describe, expect, it } from "vitest";
import { validateZones } from "@/modules/settings/hr-zone-validation";

const ok = [
  { zone: 1, minBpm: 90, maxBpm: 113, label: "Z1" },
  { zone: 2, minBpm: 114, maxBpm: 132, label: "Z2" },
  { zone: 3, minBpm: 133, maxBpm: 151, label: "Z3" },
];

describe("validateZones", () => {
  it("accepts ordered non-overlapping zones", () => {
    expect(validateZones(ok)).toBeNull();
  });

  it("rejects empty list", () => {
    expect(validateZones([])).toMatch(/at least one/i);
  });

  it("rejects min >= max", () => {
    expect(
      validateZones([{ zone: 1, minBpm: 120, maxBpm: 120, label: "Z1" }])
    ).toMatch(/ordered/i);
  });

  it("rejects overlapping ranges", () => {
    expect(
      validateZones([
        { zone: 1, minBpm: 90, maxBpm: 120, label: "Z1" },
        { zone: 2, minBpm: 120, maxBpm: 140, label: "Z2" },
      ])
    ).toMatch(/non-overlapping/i);
  });

  it("rejects blank labels", () => {
    expect(
      validateZones([{ zone: 1, minBpm: 90, maxBpm: 110, label: "  " }])
    ).toMatch(/label/i);
  });
});
