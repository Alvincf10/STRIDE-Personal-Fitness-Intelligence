import { describe, expect, it } from "vitest";
import {
  extractActivityLocation,
  periodRange,
} from "@/components/activities/types";
import { summarizeSamples } from "@/components/activities/charts/sample-series-chart";

describe("activities helpers", () => {
  it("extracts location only when present", () => {
    expect(extractActivityLocation(null)).toBeNull();
    expect(extractActivityLocation({})).toBeNull();
    expect(extractActivityLocation({ locationName: "  Bekasi  " })).toBe(
      "Bekasi"
    );
    expect(extractActivityLocation({ location: "Jakarta" })).toBe("Jakarta");
  });

  it("builds period ranges with required from/to", () => {
    const r30 = periodRange("30");
    expect(r30.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r30.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(periodRange("all").from).toBe("2000-01-01");
  });

  it("summarizes samples without inventing values", () => {
    expect(summarizeSamples(undefined)).toBeNull();
    expect(summarizeSamples([])).toBeNull();
    const s = summarizeSamples([
      {
        timestamp: "2026-01-01T00:00:00.000Z",
        heartRateBpm: 140,
        paceSecPerKm: 360,
        altitudeMeters: 10,
      },
      {
        timestamp: "2026-01-01T00:01:00.000Z",
        heartRateBpm: 150,
        paceSecPerKm: 340,
        altitudeMeters: 12,
      },
    ]);
    expect(s?.count).toBe(2);
    expect(s?.hrAvg).toBe(145);
    expect(s?.paceBest).toBe(340);
    expect(s?.hasElev).toBe(true);
  });
});
