"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Filter, RefreshCw } from "lucide-react";
import { ActivityCard } from "@/components/activities/activity-card";
import {
  periodRange,
  type ActivitiesListResponse,
  type ActivitiesSummary,
  type ActivityListItem,
  type ActivitySort,
  type SummaryPeriod,
  type SyncStatus,
} from "@/components/activities/types";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Panel,
  Select,
} from "@/components/shared/ui";
import { apiGet, apiSend, peekApiCache } from "@/lib/client/api";
import {
  fillActivitiesTemplate,
  useLocale,
} from "@/lib/i18n";
import {
  formatDistance,
  formatDuration,
  formatPace,
} from "@/lib/utils/units";

const LIMIT = 20;

function applyClientFilters(
  items: ActivityListItem[],
  opts: {
    search: string;
    distanceMinKm: string;
    distanceMaxKm: string;
    sort: ActivitySort;
  }
) {
  let next = [...items];
  const q = opts.search.trim().toLowerCase();
  if (q) {
    next = next.filter((a) =>
      (a.activityName ?? "").toLowerCase().includes(q)
    );
  }
  const minM = opts.distanceMinKm
    ? Number(opts.distanceMinKm) * 1000
    : null;
  const maxM = opts.distanceMaxKm
    ? Number(opts.distanceMaxKm) * 1000
    : null;
  if (minM != null && Number.isFinite(minM)) {
    next = next.filter(
      (a) => typeof a.distanceMeters === "number" && a.distanceMeters >= minM
    );
  }
  if (maxM != null && Number.isFinite(maxM)) {
    next = next.filter(
      (a) => typeof a.distanceMeters === "number" && a.distanceMeters <= maxM
    );
  }
  next.sort((a, b) => {
    switch (opts.sort) {
      case "date_asc":
        return (
          new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
        );
      case "distance_desc":
        return (b.distanceMeters ?? 0) - (a.distanceMeters ?? 0);
      case "distance_asc":
        return (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0);
      case "pace_asc": {
        const ap = a.averagePaceSecPerKm ?? Number.POSITIVE_INFINITY;
        const bp = b.averagePaceSecPerKm ?? Number.POSITIVE_INFINITY;
        return ap - bp;
      }
      case "date_desc":
      default:
        return (
          new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
        );
    }
  });
  return next;
}

export function ActivitiesDashboard() {
  const { locale, activities: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";

  const [period, setPeriod] = useState<SummaryPeriod>("30");
  const [from, setFrom] = useState(() => periodRange("30").from);
  const [to, setTo] = useState(() => periodRange("30").to);
  const [type, setType] = useState("running");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [distanceMinKm, setDistanceMinKm] = useState("");
  const [distanceMaxKm, setDistanceMaxKm] = useState("");
  const [sort, setSort] = useState<ActivitySort>("date_desc");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const listPath = useMemo(() => {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("page", String(page));
    params.set("limit", String(LIMIT));
    return `/api/v1/activities?${params.toString()}`;
  }, [type, from, to, page]);

  const summaryPath = useMemo(() => {
    const range = periodRange(period);
    const params = new URLSearchParams({
      from: range.from,
      to: range.to,
      type: type || "running",
    });
    return `/api/v1/activities/summary?${params.toString()}`;
  }, [period, type]);

  const cachedList = peekApiCache<ActivitiesListResponse>(listPath);
  const cachedSummary = peekApiCache<ActivitiesSummary>(summaryPath);
  const cachedSync = peekApiCache<SyncStatus>("/api/v1/sync/status");

  const [items, setItems] = useState<ActivityListItem[]>(
    () => cachedList?.items ?? []
  );
  const [pagination, setPagination] = useState(
    () =>
      cachedList?.pagination ?? {
        page: 1,
        limit: LIMIT,
        total: 0,
        totalPages: 1,
      }
  );
  const [summary, setSummary] = useState<ActivitiesSummary | null>(
    () => cachedSummary ?? null
  );
  const [sync, setSync] = useState<SyncStatus | null>(() => cachedSync ?? null);
  const [loading, setLoading] = useState(() => cachedList === undefined);
  const [summaryLoading, setSummaryLoading] = useState(
    () => cachedSummary === undefined
  );
  const [error, setError] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const hadCache = peekApiCache(listPath) !== undefined;
      const data = await apiGet<ActivitiesListResponse>(
        listPath,
        hadCache ? { cache: "reload" } : undefined
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      if (peekApiCache(listPath) === undefined) {
        setError(err instanceof Error ? err.message : t.loadError);
      }
    } finally {
      setLoading(false);
    }
  }, [listPath, t.loadError]);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const data = await apiGet<ActivitiesSummary>(summaryPath);
      setSummary(data);
    } catch {
      /* keep prior summary */
    } finally {
      setSummaryLoading(false);
    }
  }, [summaryPath]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const status = await apiGet<SyncStatus>("/api/v1/sync/status");
        if (!cancelled) setSync(status);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(
    () =>
      applyClientFilters(items, {
        search,
        distanceMinKm,
        distanceMaxKm,
        sort,
      }),
    [items, search, distanceMinKm, distanceMaxKm, sort]
  );

  function onPeriodChange(next: SummaryPeriod) {
    setPeriod(next);
    const range = periodRange(next);
    setFrom(range.from);
    setTo(range.to);
    setPage(1);
  }

  async function triggerSync() {
    setSyncBusy(true);
    setSyncNote(null);
    try {
      await apiSend("/api/v1/sync/activities", "POST");
      setSyncNote(t.syncQueued);
      const status = await apiGet<SyncStatus>("/api/v1/sync/status");
      setSync(status);
    } catch (err) {
      setSyncNote(err instanceof Error ? err.message : t.loadError);
    } finally {
      setSyncBusy(false);
    }
  }

  const syncLabel = sync?.lastSuccessfulSyncAt
    ? new Date(sync.lastSuccessfulSyncAt).toLocaleString(dateLocale, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : t.neverSynced;

  const filterControls = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-sm">
        <span className="section-label">{t.dateFrom}</span>
        <Input
          type="date"
          className="mt-2"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <label className="text-sm">
        <span className="section-label">{t.dateTo}</span>
        <Input
          type="date"
          className="mt-2"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <label className="text-sm">
        <span className="section-label">{t.activityType}</span>
        <Select
          className="mt-2"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
        >
          <option value="running">{t.typeRunning}</option>
          <option value="">{t.typeAll}</option>
        </Select>
      </label>
      <label className="text-sm">
        <span className="section-label">{t.search}</span>
        <Input
          className="mt-2"
          value={search}
          placeholder={t.searchPlaceholder}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <label className="text-sm">
        <span className="section-label">{t.distanceMin}</span>
        <Input
          className="mt-2"
          type="number"
          min={0}
          step="0.1"
          value={distanceMinKm}
          onChange={(e) => setDistanceMinKm(e.target.value)}
        />
      </label>
      <label className="text-sm">
        <span className="section-label">{t.distanceMax}</span>
        <Input
          className="mt-2"
          type="number"
          min={0}
          step="0.1"
          value={distanceMaxKm}
          onChange={(e) => setDistanceMaxKm(e.target.value)}
        />
      </label>
      <label className="text-sm sm:col-span-2 lg:col-span-3">
        <span className="section-label">{t.sortBy}</span>
        <Select
          className="mt-2"
          value={sort}
          onChange={(e) => setSort(e.target.value as ActivitySort)}
        >
          <option value="date_desc">{t.sortDateDesc}</option>
          <option value="date_asc">{t.sortDateAsc}</option>
          <option value="distance_desc">{t.sortDistanceDesc}</option>
          <option value="distance_asc">{t.sortDistanceAsc}</option>
          <option value="pace_asc">{t.sortPaceAsc}</option>
        </Select>
      </label>
      <p className="text-xs text-[var(--muted)] sm:col-span-2 lg:col-span-3">
        {t.clientFilterNote}
      </p>
    </div>
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="type-display text-[var(--text)]">{t.pageTitle}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            {t.pageDescription}
          </p>
          <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-raised)]/50 px-3 py-1.5 text-xs text-[var(--muted)]">
            <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              {t.syncLatest} {syncLabel}
            </span>
          </div>
          {syncNote ? (
            <p className="mt-2 text-xs text-[var(--muted)]">{syncNote}</p>
          ) : null}
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button
            variant="ghost"
            onClick={triggerSync}
            disabled={syncBusy}
            className="gap-2"
          >
            <RefreshCw
              className={`h-4 w-4 ${syncBusy ? "animate-spin" : ""}`}
              aria-hidden
            />
            {syncBusy ? t.syncing : t.syncNow}
          </Button>
          <Link href="/activities/compare" className="contents">
            <Button variant="ghost">{t.compare}</Button>
          </Link>
          <Button
            variant="ghost"
            className="gap-2 md:hidden"
            onClick={() => setFiltersOpen(true)}
          >
            <Filter className="h-4 w-4" aria-hidden />
            {t.openFilters}
          </Button>
        </div>
      </header>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-label mr-1">{t.periodLabel}</p>
          {(
            [
              ["7", t.period7],
              ["30", t.period30],
              ["90", t.period90],
              ["365", t.period365],
              ["all", t.periodAll],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => onPeriodChange(value)}
              className={`pressable rounded-full border px-3 py-1.5 text-xs font-semibold ${
                period === value
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "border-[var(--border)] text-[var(--muted)] hover:border-[var(--accent)]/40 hover:text-[var(--text)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {summaryLoading && !summary ? (
          <LoadingState label={t.loadingSummary} />
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
            <SummaryCard
              label={t.totalActivities}
              value={
                summary ? String(summary.activityCount) : t.unavailable
              }
            />
            <SummaryCard
              label={t.totalDistance}
              value={
                summary
                  ? formatDistance(summary.totalDistanceMeters, "km")
                  : t.unavailable
              }
            />
            <SummaryCard
              label={t.totalDuration}
              value={
                summary
                  ? formatDuration(summary.totalDurationSeconds)
                  : t.unavailable
              }
            />
            <SummaryCard
              label={t.averagePace}
              value={
                summary
                  ? formatPace(summary.averagePaceSecPerKm, "min/km")
                  : t.unavailable
              }
            />
          </div>
        )}
      </section>

      <Panel className="hidden md:block">
        <h2 className="text-sm font-bold text-[var(--text)]">{t.filters}</h2>
        <div className="mt-4">{filterControls}</div>
      </Panel>

      <BottomSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t.filters}
        closeLabel={t.closeFilters}
      >
        {filterControls}
        <Button className="mt-4 w-full" onClick={() => setFiltersOpen(false)}>
          {t.applyFilters}
        </Button>
      </BottomSheet>

      {loading && items.length === 0 ? (
        <LoadingState label={t.loadingList} />
      ) : null}
      {error && items.length === 0 ? <ErrorState message={error} /> : null}

      {!loading && !error && visible.length === 0 ? (
        <EmptyState title={t.emptyTitle} body={t.emptyBody} />
      ) : null}

      {visible.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {/*
            ≤1279px (incl. 768 & 1024 with sidebar): one column so 2×2 metrics stay readable.
            ≥1280px: two card columns, each with a 2×2 metric grid.
          */}
          {visible.map((a) => (
            <ActivityCard key={a._id} activity={a} />
          ))}
        </div>
      ) : null}

      {pagination.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--muted)]">
            {fillActivitiesTemplate(t.pageOf, {
              page: pagination.page,
              total: pagination.totalPages,
            })}
          </p>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t.previousPage}
            </Button>
            <Button
              variant="ghost"
              disabled={page >= pagination.totalPages}
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
            >
              {t.nextPage}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Panel className="min-w-0 p-3 sm:p-4">
      <p className="section-label">{label}</p>
      <p className="metric-figure mt-2 truncate text-2xl font-extrabold text-[var(--accent)] sm:text-3xl">
        {value}
      </p>
    </Panel>
  );
}
