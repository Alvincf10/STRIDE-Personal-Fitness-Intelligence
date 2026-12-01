import { describe, expect, it } from "vitest";
import { PROVENANCE_SNAPSHOT_VERSION } from "@/modules/provenance/types";
import { CALCULATION_VERSIONS } from "@/modules/calculation-engine/versions";

describe("provenance contracts", () => {
  it("pins snapshot and calculation version catalogs", () => {
    expect(PROVENANCE_SNAPSHOT_VERSION).toBe("1.0.0");
    expect(CALCULATION_VERSIONS.form).toBeTruthy();
    expect(CALCULATION_VERSIONS.estimated_load).toBeTruthy();
    expect(CALCULATION_VERSIONS.race_prediction).toBeTruthy();
  });
});
