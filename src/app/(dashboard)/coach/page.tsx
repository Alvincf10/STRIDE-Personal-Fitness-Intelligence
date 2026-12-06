"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
} from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import { formatDistance } from "@/lib/utils/units";

type DailySuggestion = {
  ruleId: string;
  ruleVersion: string;
  priority?: number;
  safety?: boolean;
  workoutType: string;
  title: string;
  description: string;
  suggestedDistanceKm?: { min: number; max: number };
  suggestedDurationMinutes?: { min: number; max: number };
  suggestedZone?: string;
  severity: string;
  dataSufficiency: string;
  confidence: string;
  evidence: Array<{ metric: string; value: number | string; unit?: string }>;
  supportingInsights?: Array<{
    ruleId: string;
    title: string;
    description: string;
    severity: string;
  }>;
  generatedAt: string;
};

type CalendarDay = {
  date: string;
  completed: Array<{
    id: string;
    name?: string;
    distanceMeters?: number;
    durationSeconds?: number;
  }>;
  planned: { workoutType: string; title: string; source: string };
  evaluation: string;
  evaluationNote: string;
};

type CalendarResponse = {
  suggestion: DailySuggestion;
  secondaryInsights: Array<{
    _id: string;
    ruleId: string;
    title: string;
    description: string;
    severity: string;
  }>;
  calendar: CalendarDay[];
  evaluationSummary: {
    matched: number;
    restKept: number;
    missed: number;
    unplanned: number;
    adherencePct: number | null;
    calculationVersion: string;
  };
};

type TrainingDecisionView = {
  recommendation: string;
  status: string;
  summary: string;
  ruleVersion: string;
  calculationVersion: string;
  allowedAlternatives: string[];
  blockedOptions: string[];
  reasons: Array<{ code: string; message: string; severity: string }>;
  conflicts: Array<{ code: string; message: string }>;
  dataSufficiency: { status: string; missingInputs: string[] };
};

type DecisionHistoryItem = {
  id: string;
  decisionDate: string;
  recommendation: string;
  status: string;
  summary: string;
  title?: string;
  reasons: Array<{ code: string; message: string; severity: string }>;
  ruleVersion: string;
  generatedAt: string;
  invalidatedAt: string | null;
  isLatest: boolean;
  userOutcome?: {
    status?: string;
    notedAt?: string;
    note?: string;
  } | null;
};

const EVIDENCE_LABELS: Record<string, string> = {
  recoveryStatus: "Status pemulihan",
  currentWeekKm: "Minggu ini",
  previousWeekKm: "Minggu lalu",
  daysSinceLastRun: "Hari sejak lari terakhir",
  ranToday: "Sudah berlari hari ini",
  weeklyDistanceBaselineKm: "Baseline mingguan Anda",
  currentKm: "Minggu ini",
  previousKm: "Minggu lalu",
  changePercent: "Perubahan dari minggu ke minggu",
  formScore: "Kondisi (CTL−ATL)",
  zone2Percent14d: "Proporsi Zona 2 (14 hari)",
};

const SKIP_EVIDENCE = new Set(["currentKm", "previousKm"]); // duplicates of week totals

const RECOMMENDATION_LABELS: Record<string, string> = {
  REST: "Istirahat",
  RECOVERY: "Pemulihan",
  EASY_RUN: "Lari ringan",
  LONG_RUN: "Lari jarak jauh",
  TEMPO: "Tempo",
  INTERVAL: "Interval",
  CROSS_TRAIN: "Latihan silang",
  NO_RECOMMENDATION: "Tidak ada rekomendasi",
};

const TRAINING_COPY: Record<string, string> = {
  "Rest or very easy spin": "Istirahat atau lakukan kayuhan sangat ringan",
  "Keep it easy today": "Berlatih ringan hari ini",
  "Recovery indicators need attention relative to your personal baselines. Prefer rest or an easy Zone 2 session.":
    "Indikator pemulihan perlu diperhatikan dibandingkan baseline pribadi Anda. Utamakan istirahat atau sesi Zona 2 yang ringan.",
  "Load says ease off": "Beban menunjukkan Anda perlu mengurangi intensitas",
  "STRIDE form (chronic − acute) is quite negative. Keep today easy or rest so fatigue can settle.":
    "Kondisi STRIDE (kronis − akut) cukup negatif. Berlatih ringan atau istirahat hari ini agar kelelahan mereda.",
  "You already trained today": "Anda sudah berlatih hari ini",
  "A run is already logged for today. Focus on fueling and sleep unless your plan explicitly stacks sessions.":
    "Aktivitas lari sudah tercatat hari ini. Fokus pada asupan energi dan tidur, kecuali rencana Anda secara khusus menjadwalkan sesi beruntun.",
  "Easy volume day": "Hari volume ringan",
  "Weekly volume rose past the review threshold versus last week. Keep intensity controlled.":
    "Volume mingguan meningkat melampaui ambang tinjauan dibandingkan minggu lalu. Jaga intensitas tetap terkendali.",
  "Rebuild Zone 2 share": "Bangun kembali proporsi Zona 2",
  "Recent zone summaries show limited Zone 2 time. Prioritize conversational aerobic work today.":
    "Ringkasan zona terbaru menunjukkan waktu Zona 2 yang terbatas. Utamakan latihan aerobik dengan intensitas percakapan hari ini.",
  "Ease back in": "Mulai kembali secara bertahap",
  "A few days since the last run. An easy aerobic session rebuilds consistency without stacking load.":
    "Sudah beberapa hari sejak lari terakhir. Sesi aerobik ringan membangun kembali konsistensi tanpa menumpuk beban.",
  "Long run window": "Waktu untuk lari jarak jauh",
  "Weekend slot favors aerobic endurance. Keep most of the run conversational.":
    "Akhir pekan cocok untuk melatih daya tahan aerobik. Pertahankan sebagian besar lari pada intensitas percakapan.",
  "Optional tempo stimulus": "Stimulus tempo opsional",
  "Recovery and STRIDE form look stable enough for a short tempo block. Optional, not required.":
    "Pemulihan dan kondisi STRIDE tampak cukup stabil untuk blok tempo singkat. Sesi ini opsional, bukan wajib.",
  "Steady easy run": "Lari ringan stabil",
  "Default aerobic day. Stay mostly in Zone 2 and leave room for the week ahead.":
    "Hari aerobik standar. Berlatih terutama di Zona 2 dan sisakan kapasitas untuk minggu ini.",
  "No recommendation": "Tidak ada rekomendasi",
  "Fix data quality blockers before STRIDE can recommend a session.":
    "Atasi kendala kualitas data sebelum STRIDE dapat merekomendasikan sesi.",
};

function localizeTrainingCopy(value: string) {
  return TRAINING_COPY[value] ?? value;
}

function recommendationLabel(value: string) {
  return RECOMMENDATION_LABELS[value] ?? workoutLabel(value);
}

function formatEvidenceValue(
  metric: string,
  value: number | string,
  unit?: string
) {
  if (metric === "ranToday") {
    return value === "yes" ? "Ya" : "Tidak";
  }
  if (metric === "recoveryStatus") {
    return String(value).replaceAll("_", " ");
  }
  if (metric === "changePercent" && typeof value === "number") {
    if (!Number.isFinite(value) || Math.abs(value) > 500) {
      return "tidak tersedia (minggu lalu terlalu kecil untuk dibandingkan)";
    }
    return `${value > 0 ? "+" : ""}${value.toFixed(0)}%`;
  }
  if (typeof value === "number" && unit === "km") {
    return `${value.toFixed(1)} km`;
  }
  if (typeof value === "number" && unit === "days") {
    return `${value} hari`;
  }
  return `${value}${unit ? ` ${unit}` : ""}`;
}

function evalLabel(evaluation: string) {
  switch (evaluation) {
    case "matched":
      return "Sesuai rencana";
    case "missed":
      return "Terlewat";
    case "rest_kept":
      return "Tetap istirahat";
    case "unplanned":
      return "Lari tambahan";
    default:
      return evaluation.replaceAll("_", " ");
  }
}

function workoutLabel(type: string) {
  const labels: Record<string, string> = {
    rest: "istirahat",
    recovery: "pemulihan",
    easy: "lari ringan",
    easy_run: "lari ringan",
    long_run: "lari jarak jauh",
    tempo: "tempo",
    interval: "interval",
    intervals: "interval",
    cross_train: "latihan silang",
  };
  return labels[type.toLowerCase()] ?? type.replaceAll("_", " ");
}

function outcomeLabel(status?: string) {
  switch (status) {
    case "followed":
      return "Diikuti";
    case "modified":
      return "Diubah";
    case "skipped":
      return "Dilewati";
    case "not_applicable":
      return "Tidak berlaku";
    default:
      return null;
  }
}

export default function CoachPage() {
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [decision, setDecision] = useState<TrainingDecisionView | null>(null);
  const [history, setHistory] = useState<DecisionHistoryItem[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [outcomeSaving, setOutcomeSaving] = useState(false);
  const [selectedOutcome, setSelectedOutcome] = useState<
    "followed" | "modified" | "skipped" | "not_applicable" | null
  >(null);
  const [outcomeFeedback, setOutcomeFeedback] = useState<{
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  async function loadHistory(): Promise<boolean> {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const rows = await apiGet<DecisionHistoryItem[]>(
        "/api/v1/training-decision/history?limit=20"
      );
      setHistory(rows);
      return true;
    } catch (err) {
      setHistory(null);
      setHistoryError(
        err instanceof Error ? err.message : "Gagal memuat riwayat keputusan"
      );
      return false;
    } finally {
      setHistoryLoading(false);
    }
  }

  async function saveOutcome(
    status: "followed" | "modified" | "skipped" | "not_applicable"
  ) {
    if (outcomeSaving) return;
    setSelectedOutcome(status);
    setOutcomeFeedback(null);
    setOutcomeSaving(true);
    try {
      await apiSend("/api/v1/training-decision/outcome", "POST", { status });
      const historyOk = await loadHistory();
      if (historyOk) {
        setOutcomeFeedback({
          tone: "success",
          message: "Masukan tersimpan.",
        });
      } else {
        setOutcomeFeedback({
          tone: "info",
          message:
            "Masukan tersimpan, tetapi riwayat keputusan belum diperbarui. Coba Muat ulang riwayat.",
        });
      }
    } catch (err) {
      setOutcomeFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Masukan tidak dapat disimpan. Coba lagi.",
      });
    } finally {
      setOutcomeSaving(false);
    }
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [calendar, trainingDecision] = await Promise.all([
        apiGet<CalendarResponse>("/api/v1/coach/calendar?days=14"),
        apiGet<TrainingDecisionView>("/api/v1/training-decision/today"),
      ]);
      setData(calendar);
      setDecision(trainingDecision);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat Coach");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    void loadHistory();
  }, []);

  async function refreshRules() {
    setBusy(true);
    try {
      await apiSend("/api/v1/recommendations/evaluate", "POST");
      await apiSend("/api/v1/training-decision/recalculate", "POST", {});
      await Promise.all([load(), loadHistory()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluasi gagal");
    } finally {
      setBusy(false);
    }
  }

  const suggestion = data?.suggestion;
  const evidenceRows =
    suggestion?.evidence.filter((e) => !SKIP_EVIDENCE.has(e.metric)) ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Coach"
        title="Keputusan latihan hari ini"
        description="Satu rekomendasi utama berdasarkan pemulihan, beban, rencana, dan kualitas data. Bukan saran medis."
        actions={
          <Button onClick={refreshRules} disabled={busy}>
            {busy ? "Memperbarui…" : "Perbarui"}
          </Button>
        }
      />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}

      {suggestion ? (
        <div className="space-y-5">
          <Panel hero>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">
                {decision
                  ? recommendationLabel(decision.recommendation)
                  :
                  workoutLabel(suggestion.workoutType)}
              </Badge>
              {decision ? (
                <Badge
                  tone={
                    decision.status === "READY"
                      ? "accent"
                      : decision.status === "INSUFFICIENT_DATA"
                        ? "danger"
                        : "warning"
                  }
                >
                  {decision.status === "READY"
                    ? "SIAP"
                    : decision.status === "INSUFFICIENT_DATA"
                      ? "DATA TIDAK CUKUP"
                      : decision.status === "BLOCKED"
                        ? "DIBLOKIR"
                        : "DIUBAH"}
                </Badge>
              ) : null}
              <Badge
                tone={
                  suggestion.dataSufficiency === "sufficient"
                    ? "accent"
                    : "warning"
                }
              >
                {suggestion.dataSufficiency === "sufficient"
                  ? "Data cukup"
                  : "Data terbatas"}
              </Badge>
              <Badge>
                {suggestion.confidence === "high"
                  ? "Keyakinan tinggi"
                  : suggestion.confidence === "medium"
                    ? "Keyakinan sedang"
                    : "Keyakinan rendah"}
              </Badge>
              <Badge>Aturan {suggestion.ruleId}</Badge>
              {decision ? (
                <Badge>keputusan v{decision.ruleVersion}</Badge>
              ) : null}
              {suggestion.safety ? <Badge tone="warning">keselamatan</Badge> : null}
            </div>

            <h2 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {localizeTrainingCopy(suggestion.title)}
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-[var(--muted)]">
              {localizeTrainingCopy(suggestion.description)}
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-[1.1rem] border border-[var(--border)] bg-[var(--ink)]/35 px-4 py-4">
                <p className="section-label">Jarak</p>
                <p className="metric-figure mt-2 text-2xl font-extrabold text-[var(--accent)]">
                  {suggestion.suggestedDistanceKm
                    ? `${suggestion.suggestedDistanceKm.min}–${suggestion.suggestedDistanceKm.max} km`
                    : "—"}
                </p>
              </div>
              <div className="rounded-[1.1rem] border border-[var(--border)] bg-[var(--ink)]/35 px-4 py-4">
                <p className="section-label">Durasi</p>
                <p className="metric-figure mt-2 text-2xl font-extrabold">
                  {suggestion.suggestedDurationMinutes
                    ? `${suggestion.suggestedDurationMinutes.min}–${suggestion.suggestedDurationMinutes.max} min`
                    : "—"}
                </p>
              </div>
              <div className="rounded-[1.1rem] border border-[var(--border)] bg-[var(--ink)]/35 px-4 py-4">
                <p className="section-label">Intensitas</p>
                <p className="metric-figure mt-2 text-2xl font-extrabold">
                  {suggestion.suggestedZone ?? "—"}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <p className="section-label">Alasan saran ini</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {evidenceRows.map((e, idx) => (
                  <li
                    key={`${e.metric}-${idx}`}
                    className="flex items-baseline justify-between gap-3 rounded-[1rem] border border-[var(--border)]/80 px-4 py-3"
                  >
                    <span className="text-sm text-[var(--muted)]">
                      {EVIDENCE_LABELS[e.metric] ?? e.metric}
                    </span>
                    <span className="metric-figure text-sm font-semibold">
                      {formatEvidenceValue(e.metric, e.value, e.unit)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-[var(--muted)]">
                Aturan {suggestion.ruleId}
                {suggestion.priority != null
                  ? ` · prioritas ${suggestion.priority}`
                  : ""}
                {suggestion.safety ? " · keselamatan" : ""}
                {decision
                  ? ` · kalkulasi ${decision.calculationVersion}`
                  : ""}
              </p>
              {decision?.conflicts?.length ? (
                <ul className="mt-3 space-y-1 text-sm text-[var(--muted)]">
                  {decision.conflicts.map((c) => (
                    <li key={c.code}>Konflik: {c.message}</li>
                  ))}
                </ul>
              ) : null}
              {decision?.allowedAlternatives?.length ? (
                <p className="mt-3 text-xs text-[var(--muted)]">
                  Alternatif yang diizinkan:{" "}
                  {decision.allowedAlternatives.map(recommendationLabel).join(", ")}
                </p>
              ) : null}
              {decision?.blockedOptions?.length ? (
                <p className="mt-1 text-xs text-[var(--warning)]">
                  Diblokir: {decision.blockedOptions.map(recommendationLabel).join(", ")}
                </p>
              ) : null}
              {decision?.status === "INSUFFICIENT_DATA" ? (
                <div className="mt-4">
                  <EmptyState
                    title="Keputusan diblokir oleh kualitas data"
                    body="STRIDE tidak akan menganggap sesi valid tanpa dasar. Atasi kendala di Kualitas Data, lalu perbarui."
                  />
                  <Link
                    href="/data-quality"
                    className="mt-3 inline-block text-sm text-[var(--accent)] underline-offset-2 hover:underline"
                  >
                    Buka Kualitas Data
                  </Link>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <p className="w-full text-xs text-[var(--muted)]">
                    Bagaimana latihan hari ini? (masukan opsional — tidak mengubah aturan)
                  </p>
                  {(
                    [
                      ["followed", "Diikuti"],
                      ["modified", "Diubah"],
                      ["skipped", "Dilewati"],
                      ["not_applicable", "Tidak berlaku"],
                    ] as const
                  ).map(([status, label]) => (
                    <Button
                      key={status}
                      variant={
                        selectedOutcome === status ? "primary" : "ghost"
                      }
                      disabled={outcomeSaving || busy}
                      aria-pressed={selectedOutcome === status}
                      onClick={() => {
                        void saveOutcome(status);
                      }}
                    >
                      {outcomeSaving && selectedOutcome === status
                        ? "Menyimpan…"
                        : label}
                    </Button>
                  ))}
                  {outcomeFeedback ? (
                    <p
                      className={`w-full text-sm ${
                        outcomeFeedback.tone === "success"
                          ? "font-medium text-[var(--accent)]"
                          : outcomeFeedback.tone === "error"
                            ? "text-[var(--danger)]"
                            : "text-[var(--muted)]"
                      }`}
                      role="status"
                    >
                      {outcomeFeedback.message}
                      {outcomeFeedback.tone === "error" && selectedOutcome ? (
                        <>
                          {" "}
                          <button
                            type="button"
                            className="font-semibold text-[var(--accent)] underline-offset-2 hover:underline"
                            disabled={outcomeSaving}
                            onClick={() => {
                              void saveOutcome(selectedOutcome);
                            }}
                          >
                            Coba lagi
                          </button>
                        </>
                      ) : null}
                      {outcomeFeedback.tone === "info" ? (
                        <>
                          {" "}
                          <button
                            type="button"
                            className="font-semibold text-[var(--accent)] underline-offset-2 hover:underline"
                            disabled={historyLoading}
                            onClick={() => {
                              void loadHistory().then((ok) => {
                                if (ok) {
                                  setOutcomeFeedback({
                                    tone: "success",
                                    message: "Masukan tersimpan.",
                                  });
                                }
                              });
                            }}
                          >
                            Muat ulang riwayat
                          </button>
                        </>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          </Panel>

          <Panel>
            <h2 className="text-lg font-bold">Minggu ini</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Rencana harian dibandingkan dengan lari yang benar-benar dilakukan.
            </p>
            {data?.evaluationSummary ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-[1rem] border border-[var(--border)] px-4 py-3">
                  <p className="section-label">Kepatuhan</p>
                  <p className="metric-figure mt-1 text-2xl font-extrabold text-[var(--accent)]">
                    {data.evaluationSummary.adherencePct == null
                      ? "—"
                      : `${data.evaluationSummary.adherencePct}%`}
                  </p>
                </div>
                <div className="rounded-[1rem] border border-[var(--border)] px-4 py-3">
                  <p className="section-label">Sesuai rencana</p>
                  <p className="metric-figure mt-1 text-2xl font-extrabold">
                    {data.evaluationSummary.matched}
                  </p>
                </div>
                <div className="rounded-[1rem] border border-[var(--border)] px-4 py-3">
                  <p className="section-label">Terlewat</p>
                  <p className="metric-figure mt-1 text-2xl font-extrabold">
                    {data.evaluationSummary.missed}
                  </p>
                </div>
                <div className="rounded-[1rem] border border-[var(--border)] px-4 py-3">
                  <p className="section-label">Tetap istirahat</p>
                  <p className="metric-figure mt-1 text-2xl font-extrabold">
                    {data.evaluationSummary.restKept}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
              {data?.calendar.map((day) => (
                <div
                  key={day.date}
                  className="rounded-[1.1rem] border border-[var(--border)] bg-[var(--surface-raised)]/35 p-3"
                  title={day.evaluationNote}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-sm font-semibold">{day.date.slice(5)}</p>
                    <Badge
                      tone={
                        day.evaluation === "missed"
                          ? "warning"
                          : day.evaluation === "matched" ||
                              day.evaluation === "rest_kept"
                            ? "accent"
                            : "neutral"
                      }
                    >
                      {evalLabel(day.evaluation)}
                    </Badge>
                  </div>
                  <p className="mt-3 text-xs text-[var(--muted)]">
                    Rencana · {workoutLabel(day.planned.workoutType)}
                  </p>
                  {day.completed.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--muted)]">Tidak ada lari</p>
                  ) : (
                    day.completed.map((c) => (
                      <Link
                        key={c.id}
                        href={`/activities/${c.id}`}
                        className="mt-2 block text-sm font-medium text-[var(--text)] hover:text-[var(--accent)]"
                      >
                        {c.name || "Lari"} ·{" "}
                        {formatDistance(c.distanceMeters, "km")}
                      </Link>
                    ))
                  )}
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <h2 className="text-lg font-bold">Catatan lain</h2>
            {!data?.secondaryInsights.length ? (
              <div className="mt-3">
                <EmptyState
                  title="Belum ada catatan lain"
                  body="Catatan tambahan akan muncul setelah riwayat mingguan lebih lengkap."
                />
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.secondaryInsights.map((item) => (
                  <li
                    key={item._id}
                    className="rounded-[1.1rem] border border-[var(--border)] px-4 py-4"
                  >
                    <Badge>{item.severity}</Badge>
                    <p className="mt-2 font-bold">{localizeTrainingCopy(item.title)}</p>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      {localizeTrainingCopy(item.description)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Riwayat keputusan</h2>
              <p className="text-xs text-[var(--muted)]">
                Arsip hanya-baca · tidak mengubah keputusan hari ini
              </p>
            </div>
            {historyLoading ? (
              <LoadingState label="Memuat riwayat keputusan…" />
            ) : null}
            {historyError ? <ErrorState message={historyError} /> : null}
            {!historyLoading && !historyError && history?.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="Belum ada keputusan"
                  body="Perbarui Coach setelah sinkronisasi agar STRIDE dapat mengarsipkan keputusan hari ini."
                />
              </div>
            ) : null}
            {!historyLoading && !historyError && history && history.length > 0 ? (
              <ul className="mt-4 space-y-3">
                {history.map((item) => {
                  const open = expandedHistoryId === item.id;
                  const outcome = outcomeLabel(item.userOutcome?.status);
                  return (
                    <li
                      key={item.id}
                      className="rounded-[1.1rem] border border-[var(--border)] px-4 py-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">
                            {item.decisionDate}
                            {item.isLatest ? " · saat ini" : ""}
                          </p>
                          <p className="mt-1 font-bold">
                            {localizeTrainingCopy(item.title ?? item.summary)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Badge
                            tone={
                              item.status === "READY"
                                ? "accent"
                                : item.status === "INSUFFICIENT_DATA"
                                  ? "danger"
                                  : "warning"
                            }
                          >
                            {recommendationLabel(item.recommendation)} ·{" "}
                            {item.status === "READY"
                              ? "SIAP"
                              : item.status === "INSUFFICIENT_DATA"
                                ? "DATA TIDAK CUKUP"
                                : item.status === "BLOCKED"
                                  ? "DIBLOKIR"
                                  : "DIUBAH"}
                          </Badge>
                          {outcome ? <Badge>{outcome}</Badge> : null}
                        </div>
                      </div>
                      {item.reasons[0] ? (
                        <p className="mt-2 text-sm text-[var(--muted)]">
                          {item.reasons[0].message}
                        </p>
                      ) : null}
                      <button
                        type="button"
                        className="pressable mt-3 text-sm font-semibold text-[var(--accent)]"
                        onClick={() =>
                          setExpandedHistoryId(open ? null : item.id)
                        }
                      >
                        {open ? "Sembunyikan detail" : "Tampilkan detail"}
                      </button>
                      {open ? (
                        <div className="mt-3 space-y-2 text-sm text-[var(--muted)]">
                          <p>{localizeTrainingCopy(item.summary)}</p>
                          <p className="text-xs">
                            Aturan {item.ruleVersion} · dibuat{" "}
                            {new Date(item.generatedAt).toLocaleString("id-ID")}
                            {item.invalidatedAt
                              ? ` · diarsipkan ${new Date(item.invalidatedAt).toLocaleString("id-ID")}`
                              : null}
                          </p>
                          {item.reasons.length > 1 ? (
                            <ul className="list-disc space-y-1 pl-5">
                              {item.reasons.slice(1).map((r) => (
                                <li key={`${item.id}-${r.code}`}>
                                  {r.message}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {item.userOutcome?.note ? (
                            <p>Catatan: {item.userOutcome.note}</p>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Panel>
        </div>
      ) : null}

      {!suggestion && !loading && !error ? (
        <Panel>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Riwayat keputusan</h2>
          </div>
          {historyLoading ? (
            <LoadingState label="Memuat riwayat keputusan…" />
          ) : null}
          {historyError ? <ErrorState message={historyError} /> : null}
          {!historyLoading && !historyError && history?.length === 0 ? (
            <EmptyState
              title="Belum ada keputusan"
              body="Perbarui Coach setelah sinkronisasi agar STRIDE dapat mengarsipkan keputusan hari ini."
            />
          ) : null}
          {!historyLoading && !historyError && history && history.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {history.map((item) => (
                <li
                  key={item.id}
                  className="rounded-[1.1rem] border border-[var(--border)] px-4 py-4"
                >
                  <p className="text-sm font-semibold">{item.decisionDate}</p>
                  <p className="mt-1 font-bold">
                    {localizeTrainingCopy(item.title ?? item.summary)}
                  </p>
                  <div className="mt-2">
                    <Badge>
                      {item.status === "READY"
                        ? "SIAP"
                        : item.status === "INSUFFICIENT_DATA"
                          ? "DATA TIDAK CUKUP"
                          : item.status === "BLOCKED"
                            ? "DIBLOKIR"
                            : "DIUBAH"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}
