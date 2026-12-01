import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiGet,
  invalidateApi,
  peekApiCache,
  prefetchApi,
} from "@/lib/client/api";

describe("client api cache", () => {
  beforeEach(() => {
    invalidateApi();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const path = String(input);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { path, n: 1 },
            meta: { timestamp: new Date().toISOString() },
          }),
        };
      })
    );
  });

  afterEach(() => {
    invalidateApi();
    vi.unstubAllGlobals();
  });

  it("caches GET responses and serves them without refetch", async () => {
    const first = await apiGet<{ path: string }>("/api/v1/analytics/weekly");
    const second = await apiGet<{ path: string }>("/api/v1/analytics/weekly");
    expect(first).toEqual(second);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(peekApiCache("/api/v1/analytics/weekly")).toEqual(first);
  });

  it("dedupes in-flight requests to the same path", async () => {
    const [a, b] = await Promise.all([
      apiGet("/api/v1/analytics/monthly"),
      apiGet("/api/v1/analytics/monthly"),
    ]);
    expect(a).toEqual(b);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reload bypasses the cache then refreshes it", async () => {
    await apiGet("/api/v1/baseline");
    await apiGet("/api/v1/baseline", { cache: "reload" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("prefetch warms the cache", async () => {
    prefetchApi(["/api/v1/coach/today"]);
    await vi.waitFor(() => {
      expect(peekApiCache("/api/v1/coach/today")).toBeTruthy();
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
