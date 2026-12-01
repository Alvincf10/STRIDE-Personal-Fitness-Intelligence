import { describe, expect, it } from "vitest";
import {
  createDerivedCache,
  isDerivedEntryFresh,
  metricsForScope,
  SCOPE_METRICS,
  type DerivedCacheRecord,
  type DerivedCacheStore,
} from "@/modules/calculation-engine/derived-cache";
import { CALCULATION_ENGINE_VERSION } from "@/modules/calculation-engine/versions";

function memoryStore(seed: DerivedCacheRecord[] = []): DerivedCacheStore & {
  rows: DerivedCacheRecord[];
} {
  const rows = [...seed];
  return {
    rows,
    async findOne(metricId, periodKey) {
      return (
        rows.find(
          (r) => r.metricId === metricId && r.periodKey === periodKey
        ) ?? null
      );
    },
    async upsert(input) {
      const idx = rows.findIndex(
        (r) =>
          r.metricId === input.metricId && r.periodKey === input.periodKey
      );
      const next: DerivedCacheRecord = {
        metricId: input.metricId,
        periodKey: input.periodKey,
        calculationVersion: input.calculationVersion,
        engineVersion: input.engineVersion,
        value: input.value,
        unit: input.unit,
        dataSufficiency: input.dataSufficiency,
        evidenceIds: input.evidenceIds,
        calculatedAt: input.calculatedAt,
        invalidatedAt: null,
      };
      if (idx >= 0) rows[idx] = next;
      else rows.push(next);
    },
    async markInvalidated(metricIds) {
      let count = 0;
      for (const row of rows) {
        if (
          metricIds === "all" ||
          metricIds.includes(row.metricId as (typeof metricIds)[number])
        ) {
          if (row.invalidatedAt == null) count += 1;
          row.invalidatedAt = new Date();
        }
      }
      return count;
    },
  };
}

describe("derived-cache scope map", () => {
  it("maps sync scopes to metric families", () => {
    expect(metricsForScope("all")).toBe("all");
    expect(metricsForScope("fit")).toEqual(SCOPE_METRICS.fit);
    expect(SCOPE_METRICS.activities).toContain("estimated_load");
    expect(SCOPE_METRICS.health).toContain("recovery");
    expect(SCOPE_METRICS.hr_zones).toContain("hr_zones");
  });
});

describe("isDerivedEntryFresh", () => {
  it("rejects invalidated or version-mismatched rows", () => {
    expect(
      isDerivedEntryFresh(
        {
          calculationVersion: "1.0.0",
          engineVersion: CALCULATION_ENGINE_VERSION,
          invalidatedAt: null,
        },
        "1.0.0"
      )
    ).toBe(true);
    expect(
      isDerivedEntryFresh(
        {
          calculationVersion: "1.0.0",
          engineVersion: CALCULATION_ENGINE_VERSION,
          invalidatedAt: new Date().toISOString(),
        },
        "1.0.0"
      )
    ).toBe(false);
    expect(
      isDerivedEntryFresh(
        {
          calculationVersion: "1.0.0",
          engineVersion: CALCULATION_ENGINE_VERSION,
          invalidatedAt: null,
        },
        "2.0.0"
      )
    ).toBe(false);
  });
});

describe("createDerivedCache", () => {
  it("serves cache hits and recomputes after invalidate or version bump", async () => {
    const store = memoryStore();
    const cache = createDerivedCache(store);
    let computes = 0;

    const first = await cache.getOrComputeDerived({
      metricId: "estimated_load",
      periodKey: "load:42d",
      version: "1.0.0",
      compute: async () => {
        computes += 1;
        return { value: { load: 10 }, dataSufficiency: "sufficient" };
      },
    });
    expect(first.fromCache).toBe(false);
    expect(computes).toBe(1);

    const hit = await cache.getOrComputeDerived({
      metricId: "estimated_load",
      periodKey: "load:42d",
      version: "1.0.0",
      compute: async () => {
        computes += 1;
        return { value: { load: 99 }, dataSufficiency: "sufficient" };
      },
    });
    expect(hit.fromCache).toBe(true);
    expect(hit.value).toEqual({ load: 10 });
    expect(computes).toBe(1);

    const invalidated = await cache.invalidateDerivedMetrics("activities");
    expect(invalidated).toBeGreaterThanOrEqual(1);

    const afterInvalidate = await cache.getOrComputeDerived({
      metricId: "estimated_load",
      periodKey: "load:42d",
      version: "1.0.0",
      compute: async () => {
        computes += 1;
        return { value: { load: 20 }, dataSufficiency: "sufficient" };
      },
    });
    expect(afterInvalidate.fromCache).toBe(false);
    expect(afterInvalidate.value).toEqual({ load: 20 });
    expect(computes).toBe(2);

    const afterVersion = await cache.getOrComputeDerived({
      metricId: "estimated_load",
      periodKey: "load:42d",
      version: "1.1.0",
      compute: async () => {
        computes += 1;
        return { value: { load: 30 }, dataSufficiency: "sufficient" };
      },
    });
    expect(afterVersion.fromCache).toBe(false);
    expect(afterVersion.calculationVersion).toBe("1.1.0");
    expect(computes).toBe(3);
  });
});
