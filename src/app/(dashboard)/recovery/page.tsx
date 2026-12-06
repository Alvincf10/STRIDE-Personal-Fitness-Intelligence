"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  PageHeader,
  Panel,
} from "@/components/shared/ui";
import { apiSend, peekApiCache } from "@/lib/client/api";
import { loadParallel } from "@/lib/client/load-parallel";
import { formatDuration } from "@/lib/utils/units";

type RecoveryOverview = {
  status: string;
  label: string;
  disclaimer: string;
  latestDate?: string;
  factors: Array<{
    metric: string;
    status: string;
    value?: number | string;
    note: string;
  }>;
  recent: Array<{
    date: string;
    restingHeartRateBpm?: number;
    hrvMs?: number;
    sleepDurationSeconds?: number;
    sleepScore?: number;
    bodyBattery?: number;
    stressLevel?: number;
  }>;
};

type EnergyTimeline = {
  available: boolean;
  status: string;
  date: string;
  timezone: string;
  explanation: string;
  availableDates: string[];
  daily: {
    bodyBattery: number | null;
    bodyBatteryCharged: number | null;
    bodyBatteryDrained: number | null;
    stressLevel: number | null;
    steps: number | null;
  } | null;
  coverage: {
    bodyBatteryPoints: number;
    stressDaily: boolean;
    activityCount: number;
  } | null;
  tracks: {
    bodyBattery: Array<{ t: string; v: number | null; missing: boolean }>;
    stressDaily: { level: number; maxLevel: number | null; note: string } | null;
    sleep: { start: string; end: string; durationSeconds: number | null } | null;
    activities: Array<{
      id: string;
      name?: string;
      type: string;
      start: string;
      durationSeconds: number | null;
    }>;
  } | null;
};

type Movement = {
  available: boolean;
  status: string;
  explanation: string;
  summary: {
    daysWithSteps: number;
    averageSteps: number | null;
    goalHitDays: number;
    totalFloors: number;
    totalIntensityMinutes: number;
  };
  daily: Array<{
    date: string;
    steps: number | null;
    stepsGoal: number | null;
    floorsAscended: number | null;
    goalMet: boolean | null;
  }>;
};

const RECOVERY_OVERVIEW = "/api/v1/recovery/overview";

export default function RecoveryPage() {
  const [data, setData] = useState<RecoveryOverview | null>(
    () => peekApiCache<RecoveryOverview>(RECOVERY_OVERVIEW) ?? null
  );
  const [timeline, setTimeline] = useState<EnergyTimeline | null>(
    () =>
      peekApiCache<EnergyTimeline>("/api/v1/recovery/energy-timeline") ?? null
  );
  const [movement, setMovement] = useState<Movement | null>(
    () =>
      peekApiCache<Movement>("/api/v1/movement/overview?days=28") ?? null
  );
  const [date, setDate] = useState<string | undefined>(
    () =>
      peekApiCache<EnergyTimeline>("/api/v1/recovery/energy-timeline")?.date
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(
    () => peekApiCache<RecoveryOverview>(RECOVERY_OVERVIEW) === undefined
  );
  const [syncing, setSyncing] = useState(false);

  async function load(selectedDate?: string) {
    const switchingDate = Boolean(selectedDate);
    if (switchingDate || peekApiCache(RECOVERY_OVERVIEW) === undefined) {
      setLoading(true);
    }
    setError(null);
    const q = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : "";
    const timelinePath = `/api/v1/recovery/energy-timeline${q}`;

    await loadParallel(
      [
        {
          path: RECOVERY_OVERVIEW,
          apply: (overview) => {
            setData(overview as RecoveryOverview);
            setLoading(false);
          },
        },
        {
          path: timelinePath,
          apply: (energy) => {
            const typed = energy as EnergyTimeline;
            setTimeline(typed);
            setDate(typed.date);
          },
        },
        {
          path: "/api/v1/movement/overview?days=28",
          apply: (move) => setMovement(move as Movement),
        },
      ],
      {
        onError: (err) => {
          if (peekApiCache(RECOVERY_OVERVIEW) === undefined) {
            setError(err.message);
          }
        },
      }
    );
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function syncHealth() {
    setSyncing(true);
    try {
      await apiSend("/api/v1/sync/health", "POST");
      setTimeout(() => {
        void load(date);
        setSyncing(false);
      }, 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sinkronisasi kesehatan gagal");
      setSyncing(false);
    }
  }

  const bb = timeline?.tracks?.bodyBattery ?? [];
  const bbMax = Math.max(
    1,
    ...bb.filter((p) => typeof p.v === "number").map((p) => p.v as number)
  );

  return (
    <div>
      <PageHeader
        eyebrow="Pemulihan"
        title="Perhatikan sinyal-sinyal kecil"
        description="Tidur, HRV, HR istirahat, stres, linimasa Body Battery, dan pergerakan harian saat datanya tersedia dari Garmin. Hanya untuk informasi."
        actions={
          <button
            className="pressable min-h-11 rounded-[var(--radius-control)] bg-[var(--accent)] px-4 text-sm font-semibold text-[#07140F]"
            onClick={syncHealth}
            disabled={syncing}
          >
            {syncing ? "Menyinkronkan…" : "Sinkronkan data kesehatan"}
          </button>
        }
      />
      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} /> : null}
      {data ? (
        <div className="space-y-4">
          <Panel hero>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  data.status === "ok"
                    ? "accent"
                    : data.status === "insufficient_data"
                      ? "neutral"
                      : "warning"
                }
              >
                {data.status}
              </Badge>
              {data.latestDate ? <Badge>{data.latestDate}</Badge> : null}
            </div>
            <h2 className="mt-3 text-2xl font-extrabold">{data.label}</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">{data.disclaimer}</p>
          </Panel>

          <div className="grid gap-3 md:grid-cols-2">
            {data.factors.map((f) => (
              <Panel key={f.metric}>
                <div className="flex items-center justify-between gap-2">
                  <p className="section-label">{f.metric}</p>
                  <Badge
                    tone={
                      f.status === "ok"
                        ? "accent"
                        : f.status === "attention"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {f.status}
                  </Badge>
                </div>
                <p className="metric-figure mt-3 text-2xl font-bold">
                  {f.value == null
                    ? "tidak tersedia"
                    : f.metric === "sleep"
                      ? formatDuration(Number(f.value))
                      : String(f.value)}
                </p>
                <p className="mt-2 text-sm text-[var(--muted)]">{f.note}</p>
              </Panel>
            ))}
          </div>

          {timeline ? (
            <Panel hero>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">Linimasa energi & stres</h2>
                <Badge tone="accent">{timeline.status}</Badge>
                <Badge>{timeline.timezone}</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {timeline.explanation}
              </p>
              {timeline.availableDates?.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {timeline.availableDates.slice(0, 10).map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`rounded-[var(--radius-control)] border px-3 py-1.5 text-xs ${
                        d === timeline.date
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[#07140F]"
                          : "border-[var(--border)] text-[var(--muted)]"
                      }`}
                      onClick={() => void load(d)}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              ) : null}
              {!timeline.available ? (
                <div className="mt-3">
                  <EmptyState
                    title="Linimasa tidak tersedia"
                    body="Sinkronkan data kesehatan untuk mengambil rangkaian Body Battery dan stres."
                  />
                </div>
              ) : (
                <>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <MetricCard
                      label="Body Battery"
                      value={
                        timeline.daily?.bodyBattery != null
                          ? String(timeline.daily.bodyBattery)
                          : "—"
                      }
                    />
                    <MetricCard
                      label="Terisi / terkuras"
                      value={`${timeline.daily?.bodyBatteryCharged ?? "—"} / ${timeline.daily?.bodyBatteryDrained ?? "—"}`}
                    />
                    <MetricCard
                      label="Stres (harian)"
                      value={
                        timeline.daily?.stressLevel != null
                          ? String(timeline.daily.stressLevel)
                          : "—"
                      }
                    />
                    <MetricCard
                      label="Titik BB"
                      value={String(timeline.coverage?.bodyBatteryPoints ?? 0)}
                    />
                  </div>
                  <div className="mt-4 flex h-24 items-end gap-0.5">
                    {bb.length === 0 ? (
                      <p className="text-sm text-[var(--muted)]">
                        Tidak ada titik Body Battery intrahari untuk {timeline.date}.
                      </p>
                    ) : (
                      bb.map((p, i) => {
                        if (p.missing || p.v == null) {
                          return (
                            <div
                              key={`${p.t}-${i}`}
                              className="flex-1 rounded-sm bg-[var(--border)]/40"
                              style={{ height: "12%" }}
                              title={`jeda @ ${new Date(p.t).toLocaleTimeString("id-ID")}`}
                            />
                          );
                        }
                        const h = Math.max(8, (p.v / bbMax) * 100);
                        return (
                          <div
                            key={`${p.t}-${i}`}
                            className="flex-1 rounded-sm bg-[var(--accent)]/85"
                            style={{ height: `${h}%` }}
                            title={`${p.v} @ ${new Date(p.t).toLocaleTimeString("id-ID")}`}
                          />
                        );
                      })
                    )}
                  </div>
                  {timeline.tracks?.activities?.length ? (
                    <ul className="mt-4 space-y-1 text-xs text-[var(--muted)]">
                      {timeline.tracks.activities.map((a) => (
                        <li key={a.id}>
                          {new Date(a.start).toLocaleTimeString("id-ID")} · {a.type} ·{" "}
                          {a.name ?? "Aktivitas"}
                          {a.durationSeconds != null
                            ? ` · ${formatDuration(a.durationSeconds)}`
                            : ""}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {timeline.tracks?.sleep ? (
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      Tidur {new Date(timeline.tracks.sleep.start).toLocaleString("id-ID")} →{" "}
                      {new Date(timeline.tracks.sleep.end).toLocaleString("id-ID")}
                    </p>
                  ) : null}
                </>
              )}
            </Panel>
          ) : null}

          {movement ? (
            <Panel>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">Pergerakan harian</h2>
                <Badge tone="accent">{movement.status}</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {movement.explanation}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  label="Langkah rata-rata"
                  value={
                    movement.summary.averageSteps != null
                      ? String(movement.summary.averageSteps)
                      : "—"
                  }
                />
                <MetricCard
                  label="Hari mencapai target"
                  value={String(movement.summary.goalHitDays)}
                />
                <MetricCard
                  label="Lantai"
                  value={String(movement.summary.totalFloors)}
                />
                <MetricCard
                  label="Menit intensitas"
                  value={String(movement.summary.totalIntensityMinutes)}
                />
              </div>
              <ul className="mt-4 max-h-56 space-y-2 overflow-y-auto">
                {[...movement.daily].reverse().slice(0, 14).map((d) => (
                  <li
                    key={d.date}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-2 text-xs"
                  >
                    <span>{d.date}</span>
                    <span className="metric-figure font-semibold">
                      {d.steps ?? "—"} langkah
                      {d.stepsGoal != null ? ` / ${d.stepsGoal}` : ""}
                      {d.floorsAscended != null
                        ? ` · ${d.floorsAscended} lantai`
                        : ""}
                      {d.goalMet === true ? " · target tercapai" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel>
            <h2 className="text-lg font-bold">Hari-hari terakhir</h2>
            {!data.recent.length ? (
              <div className="mt-3">
                <EmptyState
                  title="Belum ada data kesehatan harian"
                  body="Jalankan Sinkronkan data kesehatan setelah koneksi Garmin aktif."
                />
              </div>
            ) : (
              <ul className="mt-4 space-y-2 text-sm">
                {data.recent.map((d) => (
                  <li
                    key={d.date}
                    className="flex flex-wrap justify-between gap-2 border-b border-[var(--border)] py-2"
                  >
                    <span className="font-semibold">{d.date}</span>
                    <span className="metric-figure text-[var(--muted)]">
                      RHR {d.restingHeartRateBpm ?? "tidak tersedia"} · HRV{" "}
                      {d.hrvMs ?? "tidak tersedia"} · BB {d.bodyBattery ?? "tidak tersedia"} · Stres{" "}
                      {d.stressLevel ?? "tidak tersedia"} · Tidur{" "}
                      {d.sleepDurationSeconds != null
                        ? formatDuration(d.sleepDurationSeconds)
                        : "tidak tersedia"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
