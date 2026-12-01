import { apiGet, peekApiCache, type ApiGetOptions } from "@/lib/client/api";

export type ParallelLoadSpec = {
  path: string;
  apply: (value: unknown) => void;
  options?: ApiGetOptions;
};

type LoadParallelOptions = {
  isCancelled?: () => boolean;
  onError?: (err: Error) => void;
};

/**
 * Apply cache hits immediately, then fetch each path on its own.
 * Revalidates cached entries in the background (`reload`).
 * Does not fail-fast — one error does not cancel siblings.
 */
export async function loadParallel(
  specs: ParallelLoadSpec[],
  opts?: LoadParallelOptions
): Promise<void> {
  await Promise.all(
    specs.map(async (spec) => {
      const cached = peekApiCache(spec.path);
      if (cached !== undefined && !opts?.isCancelled?.()) {
        spec.apply(cached);
      }

      try {
        const value = await apiGet(
          spec.path,
          cached !== undefined
            ? { ...spec.options, cache: "reload" }
            : spec.options
        );
        if (!opts?.isCancelled?.()) spec.apply(value);
      } catch (err) {
        if (opts?.isCancelled?.()) return;
        if (cached !== undefined) return;
        opts?.onError?.(
          err instanceof Error ? err : new Error("Request failed")
        );
      }
    })
  );
}
