export type ApiSuccess<T> = {
  success: true;
  data: T;
  meta: { timestamp: string };
};

export type ApiFailure = {
  success: false;
  error: { code: string; message: string };
};

export type ApiGetOptions = {
  /** Cache TTL. Default 45s. */
  ttlMs?: number;
  /**
   * - `default` — return fresh cache hit; otherwise fetch (deduped)
   * - `reload` — always fetch, then refresh cache
   * - `no-store` — always fetch, never cache
   */
  cache?: "default" | "reload" | "no-store";
};

type CacheEntry = {
  data: unknown;
  expiresAt: number;
};

const DEFAULT_TTL_MS = 45_000;
const memoryCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

function readCache<T>(path: string): T | undefined {
  const hit = memoryCache.get(path);
  if (!hit) return undefined;
  if (hit.expiresAt <= Date.now()) {
    memoryCache.delete(path);
    return undefined;
  }
  return hit.data as T;
}

function writeCache(path: string, data: unknown, ttlMs: number) {
  memoryCache.set(path, { data, expiresAt: Date.now() + ttlMs });
}

async function parseApiJson<T>(
  res: Response
): Promise<ApiSuccess<T> | ApiFailure> {
  const text = await res.text();
  if (!text) {
    throw new Error(
      res.ok
        ? "Empty response from server."
        : `Request failed (${res.status}).`
    );
  }
  try {
    return JSON.parse(text) as ApiSuccess<T> | ApiFailure;
  } catch {
    throw new Error(
      res.ok
        ? "Invalid JSON response from server."
        : `Request failed (${res.status}).`
    );
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  const json = await parseApiJson<T>(res);
  if (!res.ok || !json.success) {
    const message =
      !json.success ? json.error.message : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return json.data;
}

/** Sync peek of a still-fresh cache entry (no network). */
export function peekApiCache<T>(path: string): T | undefined {
  return readCache<T>(path);
}

/** Drop cached GETs. Pass a path or prefix; omit to clear all. */
export function invalidateApi(pathOrPrefix?: string) {
  if (!pathOrPrefix) {
    memoryCache.clear();
    return;
  }
  for (const key of [...memoryCache.keys()]) {
    if (key === pathOrPrefix || key.startsWith(pathOrPrefix)) {
      memoryCache.delete(key);
    }
  }
}

/**
 * Warm the GET cache in the background (hover / intent).
 * Failures are ignored — this is best-effort only.
 */
export function prefetchApi(paths: readonly string[]) {
  for (const path of paths) {
    void apiGet(path).catch(() => undefined);
  }
}

export async function apiGet<T>(
  path: string,
  options?: ApiGetOptions
): Promise<T> {
  const mode = options?.cache ?? "default";
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;

  if (mode === "default") {
    const cached = readCache<T>(path);
    if (cached !== undefined) return cached;
  }

  const existing = inflight.get(path);
  if (existing) return existing as Promise<T>;

  const request = fetchJson<T>(path)
    .then((data) => {
      if (mode !== "no-store") writeCache(path, data, ttlMs);
      return data;
    })
    .finally(() => {
      inflight.delete(path);
    });

  inflight.set(path, request);
  return request;
}

export async function apiSend<T>(
  path: string,
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body?: unknown
): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await parseApiJson<T>(res);
  if (!res.ok || !json.success) {
    const message =
      !json.success ? json.error.message : `Request failed (${res.status})`;
    throw new Error(message);
  }
  // Mutations often change dashboard aggregates — drop GET cache.
  invalidateApi("/api/v1/");
  return json.data;
}
