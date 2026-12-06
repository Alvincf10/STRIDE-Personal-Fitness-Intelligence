"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronDown, RefreshCw } from "lucide-react";
import {
  EVIDENCE_LABELS,
  evalLabel,
  formatEvidenceValue,
  formatPaceRange,
  localizeTrainingCopy,
  outcomeLabel,
  recommendationLabel,
  workoutLabel,
} from "@/components/coach/labels";
import type {
  CalendarResponse,
  DecisionHistoryItem,
  PrescriptionToday,
  TrainingDecisionView,
} from "@/components/coach/types";
import { ReconciliationPanel } from "@/components/workouts/reconciliation-panel";
import { WorkoutPreviewPanel } from "@/components/workouts/workout-preview-panel";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  Panel,
} from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import { useLocale } from "@/lib/i18n";
import { formatDistance } from "@/lib/utils/units";

const SKIP_EVIDENCE = new Set(["currentKm", "previousKm"]);

function mapToPreviewType(raw: string): string {
  const key = raw.toLowerCase().replaceAll("-", "_");
  const map: Record<string, string> = {
    rest: "recovery",
    recovery: "recovery",
    easy: "easy",
    easy_run: "easy",
    long_run: "long_run",
    tempo: "tempo",
    interval: "interval",
    intervals: "interval",
    race_pace: "race_pace",
    cross_train: "easy",
    no_recommendation: "easy",
  };
  return map[key] ?? "easy";
}

export function CoachDashboard() {
  const { locale, coach: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";

  const [data, setData] = useState<CalendarResponse | null>(null);
  const [decision, setDecision] = useState<TrainingDecisionView | null>(null);
  const [prescription, setPrescription] = useState<PrescriptionToday | null>(
    null
  );
  const [history, setHistory] = useState<DecisionHistoryItem[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(
    null
  );
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [workoutOpen, setWorkoutOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [outcomeSaving, setOutcomeSaving] = useState(false);
  const [selectedOutcome, setSelectedOutcome] = useState<
    "followed" | "modified" | "skipped" | "not_applicable" | null
  >(null);
  const [outcomeFeedback, setOutcomeFeedback] = useState<string | null>(null);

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
      setHistoryError(err instanceof Error ? err.message : t.loadError);
      return false;
    } finally {
      setHistoryLoading(false);
    }
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [calendar, trainingDecision, rx] = await Promise.all([
        apiGet<CalendarResponse>("/api/v1/coach/calendar?days=14"),
        apiGet<TrainingDecisionView>("/api/v1/training-decision/today"),
        apiGet<PrescriptionToday>(
          "/api/v1/workouts/prescription?type=today"
        ).catch(() => null),
      ]);
      setData(calendar);
      setDecision(trainingDecision);
      setPrescription(rx);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadError);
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
      setError(err instanceof Error ? err.message : t.loadError);
    } finally {
      setBusy(false);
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
      await loadHistory();
      setOutcomeFeedback(t.outcomeSaved);
    } catch (err) {
      setOutcomeFeedback(err instanceof Error ? err.message : t.loadError);
    } finally {
      setOutcomeSaving(false);
    }
  }

  const suggestion = data?.suggestion;
  const evidenceRows = useMemo(
    () =>
      suggestion?.evidence.filter((e) => !SKIP_EVIDENCE.has(e.metric)) ?? [],
    [suggestion]
  );

  const title = localizeTrainingCopy(
    decision?.title ?? suggestion?.title ?? "",
    locale
  );
  const description = localizeTrainingCopy(
    decision?.description ?? suggestion?.description ?? "",
    locale
  );

  const distance =
    decision?.suggestedDistanceKm ??
    prescription?.suggestedDistanceKm ??
    suggestion?.suggestedDistanceKm;
  const duration =
    decision?.suggestedDurationMinutes ??
    prescription?.suggestedDurationMinutes ??
    suggestion?.suggestedDurationMinutes;
  const zone =
    decision?.suggestedZone ??
    prescription?.heartRate.zoneLabel ??
    (prescription?.heartRate.zone != null
      ? `Z${prescription.heartRate.zone}`
      : suggestion?.suggestedZone);

  const paceLabel = formatPaceRange(
    prescription?.pace.minSecPerKm,
    prescription?.pace.maxSecPerKm
  );
  const hrLabel =
    prescription?.heartRate.available &&
    prescription.heartRate.minBpm != null &&
    prescription.heartRate.maxBpm != null
      ? `${prescription.heartRate.minBpm} – ${prescription.heartRate.maxBpm} bpm`
      : null;

  const recoveryReason = decision?.reasons?.find(
    (r) =>
      /recovery|RECOVERY|baseline/i.test(r.code) ||
      /recovery|pemulihan|baseline/i.test(r.message)
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const plannedCount =
    data?.calendar.filter((d) => d.planned.workoutType !== "rest").length ?? 0;
  const completedCount =
    data?.calendar.filter((d) => d.completed.length > 0).length ?? 0;

  if (loading && !data) return <LoadingState label={t.loading} />;
  if (error && !data) return <ErrorState message={error} />;

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="type-display text-[var(--text)]">{t.pageTitle}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            {t.pageDescription}
          </p>
        </div>
        <Button onClick={refreshRules} disabled={busy} className="gap-2">
          <RefreshCw
            className={`h-4 w-4 ${busy ? "animate-spin" : ""}`}
            aria-hidden
          />
          {busy ? t.refreshing : t.refresh}
        </Button>
      </header>

      {/* Garmin capability honesty */}
      <Panel className="border-[var(--warning)]/35">
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warning)]"
            aria-hidden
          />
          <div>
            <p className="section-label">{t.garminIntegration}</p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {t.garminWriteBlocked}
            </p>
            <div className="mt-2">
              <Badge tone="warning">{t.garminWriteCapability}</Badge>
            </div>
          </div>
        </div>
      </Panel>

      {suggestion || decision ? (
        <Panel hero>
          <p className="section-label">{t.todayTraining}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone="accent">
              {decision
                ? recommendationLabel(decision.recommendation, locale)
                : workoutLabel(suggestion!.workoutType, locale)}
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
                  ? t.statusReady
                  : decision.status === "INSUFFICIENT_DATA"
                    ? t.statusInsufficient
                    : decision.status === "BLOCKED"
                      ? t.statusBlocked
                      : t.statusModified}
              </Badge>
            ) : null}
            {suggestion ? (
              <>
                <Badge
                  tone={
                    suggestion.dataSufficiency === "sufficient"
                      ? "accent"
                      : "warning"
                  }
                >
                  {suggestion.dataSufficiency === "sufficient"
                    ? t.dataSufficient
                    : t.dataLimited}
                </Badge>
                <Badge>
                  {suggestion.confidence === "high"
                    ? t.confidenceHigh
                    : suggestion.confidence === "medium"
                      ? t.confidenceMedium
                      : t.confidenceLow}
                </Badge>
                {suggestion.safety ? (
                  <Badge tone="warning">{t.safety}</Badge>
                ) : null}
              </>
            ) : null}
          </div>

          <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {title || t.unavailable}
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--muted)]">
            {description}
          </p>

          {recoveryReason ? (
            <p className="mt-3 text-sm text-[var(--warning)]">
              {t.recoveryContext}: {recoveryReason.message}
            </p>
          ) : null}

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <MetricCard
              label={t.distance}
              value={
                distance
                  ? `${distance.min}–${distance.max} km`
                  : t.unavailable
              }
            />
            <MetricCard
              label={t.duration}
              value={
                duration
                  ? `${duration.min}–${duration.max} min`
                  : t.unavailable
              }
            />
            <MetricCard label={t.intensity} value={zone ?? t.unavailable} />
            <MetricCard
              label={t.targetPace}
              value={paceLabel ?? t.unavailable}
              size="lg"
            />
            <MetricCard
              label={t.targetHr}
              value={hrLabel ?? t.unavailable}
              size="lg"
            />
          </div>

          {prescription?.decisionGate.blockedReason ? (
            <p className="mt-3 text-sm text-[var(--warning)]">
              {prescription.decisionGate.blockedReason}
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              onClick={() => setWorkoutOpen((v) => !v)}
              disabled={decision?.status === "INSUFFICIENT_DATA"}
            >
              {workoutOpen ? t.hideWorkoutDetail : t.viewWorkoutDetail}
            </Button>
            <button
              type="button"
              className="pressable inline-flex min-h-[var(--touch-min)] items-center gap-2 text-sm font-semibold text-[var(--accent)]"
              onClick={() => setEvidenceOpen((v) => !v)}
              aria-expanded={evidenceOpen}
            >
              {evidenceOpen ? t.hideEvidence : t.whyThis}
              <ChevronDown
                className={`h-4 w-4 transition ${evidenceOpen ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
          </div>

          {evidenceOpen ? (
            <div className="mt-4 space-y-3">
              <ul className="grid gap-2 sm:grid-cols-2">
                {evidenceRows.map((e, idx) => (
                  <li
                    key={`${e.metric}-${idx}`}
                    className="flex items-baseline justify-between gap-3 rounded-[1rem] border border-[var(--border)]/80 px-4 py-3"
                  >
                    <span className="text-sm text-[var(--muted)]">
                      {EVIDENCE_LABELS[e.metric]?.[locale] ?? e.metric}
                    </span>
                    <span className="metric-figure text-sm font-semibold">
                      {formatEvidenceValue(e.metric, e.value, e.unit, locale)}
                    </span>
                  </li>
                ))}
              </ul>
              {decision?.reasons?.length ? (
                <ul className="space-y-1 text-sm text-[var(--muted)]">
                  {decision.reasons.map((r) => (
                    <li key={r.code}>
                      <Badge
                        tone={
                          r.severity === "BLOCKING" || r.severity === "blocking"
                            ? "danger"
                            : r.severity === "WARNING" ||
                                r.severity === "warning"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {r.severity}
                      </Badge>{" "}
                      {r.message}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="text-xs text-[var(--muted)]">
                {suggestion ? `rule ${suggestion.ruleId}` : null}
                {decision
                  ? ` · calc ${decision.calculationVersion} · v${decision.ruleVersion}`
                  : null}
              </p>
              {decision?.blockedOptions?.length ? (
                <p className="text-xs text-[var(--warning)]">
                  {t.blockedOptions}:{" "}
                  {decision.blockedOptions
                    .map((o) => recommendationLabel(o, locale))
                    .join(", ")}
                </p>
              ) : null}
              {decision?.allowedAlternatives?.length ? (
                <p className="text-xs text-[var(--muted)]">
                  {t.allowedAlternatives}:{" "}
                  {decision.allowedAlternatives
                    .map((o) => recommendationLabel(o, locale))
                    .join(", ")}
                </p>
              ) : null}
            </div>
          ) : null}

          {workoutOpen ? (
            <WorkoutPreviewPanel
              workoutType={mapToPreviewType(
                decision?.recommendation ?? suggestion?.workoutType ?? "easy"
              )}
              sessionDate={todayIso}
              onClose={() => setWorkoutOpen(false)}
            />
          ) : null}

          {decision?.status === "INSUFFICIENT_DATA" ? (
            <div className="mt-4">
              <EmptyState
                title={t.statusInsufficient}
                body={t.dataQualityBlock}
              />
              <Link
                href="/data-quality"
                className="mt-3 inline-block text-sm font-semibold text-[var(--accent)]"
              >
                {t.openDataQuality}
              </Link>
            </div>
          ) : (
            <div className="mt-5 flex flex-wrap gap-2">
              <p className="w-full text-xs text-[var(--muted)]">
                {t.outcomePrompt}
              </p>
              {(
                [
                  ["followed", t.outcomeFollowed],
                  ["modified", t.outcomeModified],
                  ["skipped", t.outcomeSkipped],
                  ["not_applicable", t.outcomeNa],
                ] as const
              ).map(([status, label]) => (
                <Button
                  key={status}
                  variant={selectedOutcome === status ? "primary" : "ghost"}
                  disabled={outcomeSaving || busy}
                  onClick={() => void saveOutcome(status)}
                >
                  {outcomeSaving && selectedOutcome === status
                    ? "…"
                    : label}
                </Button>
              ))}
              {outcomeFeedback ? (
                <p className="w-full text-sm text-[var(--muted)]" role="status">
                  {outcomeFeedback}
                </p>
              ) : null}
            </div>
          )}
        </Panel>
      ) : !loading ? (
        <EmptyState title={t.historyEmpty} body={t.pageDescription} />
      ) : null}

      {/* Weekly overview */}
      {data?.evaluationSummary ? (
        <section>
          <h2 className="mb-1 text-lg font-bold">{t.weeklyOverview}</h2>
          <p className="mb-3 text-sm text-[var(--muted)]">{t.weeklyHint}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            <MetricCard
              label={t.adherence}
              value={
                data.evaluationSummary.adherencePct == null
                  ? t.unavailable
                  : `${data.evaluationSummary.adherencePct}%`
              }
              size="lg"
            />
            <MetricCard
              label={t.matched}
              value={String(data.evaluationSummary.matched)}
            />
            <MetricCard
              label={t.missed}
              value={String(data.evaluationSummary.missed)}
            />
            <MetricCard
              label={t.restKept}
              value={String(data.evaluationSummary.restKept)}
            />
            <MetricCard
              label={t.plannedSessions}
              value={String(plannedCount)}
            />
            <MetricCard
              label={t.completedSessions}
              value={String(completedCount)}
            />
          </div>
        </section>
      ) : null}

      {/* Calendar */}
      {data?.calendar?.length ? (
        <Panel>
          <h2 className="text-lg font-bold">{t.calendar}</h2>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
            {data.calendar.map((day) => (
              <div
                key={day.date}
                className="rounded-[1.1rem] border border-[var(--border)] bg-[var(--surface-raised)]/35 p-3"
                title={day.evaluationNote}
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="text-sm font-semibold">
                    {new Date(day.date + "T12:00:00").toLocaleDateString(
                      dateLocale,
                      { weekday: "short", day: "numeric", month: "short" }
                    )}
                  </p>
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
                    {evalLabel(day.evaluation, locale)}
                  </Badge>
                </div>
                <p className="mt-3 text-xs text-[var(--muted)]">
                  {t.planned} ·{" "}
                  {workoutLabel(day.planned.workoutType, locale)}
                </p>
                {day.completed.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--muted)]">{t.noRun}</p>
                ) : (
                  day.completed.map((c) => (
                    <Link
                      key={c.id}
                      href={`/activities/${c.id}`}
                      className="mt-2 block text-sm font-medium text-[var(--text)] hover:text-[var(--accent)]"
                    >
                      {c.name || "Run"} ·{" "}
                      {formatDistance(c.distanceMeters, "km")}
                    </Link>
                  ))
                )}
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {/* Reconciliation — existing engine/UI */}
      <section>
        <h2 className="mb-1 text-lg font-bold">{t.reconciliation}</h2>
        <p className="mb-3 text-sm text-[var(--muted)]">
          {t.reconciliationHint}
        </p>
        <ReconciliationPanel />
      </section>

      {/* Secondary insights */}
      <Panel>
        <h2 className="text-lg font-bold">{t.secondaryNotes}</h2>
        {!data?.secondaryInsights?.length ? (
          <div className="mt-3">
            <EmptyState title={t.secondaryEmpty} body={t.secondaryEmpty} />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {data.secondaryInsights.map((item) => (
              <li
                key={item._id}
                className="rounded-[1.1rem] border border-[var(--border)] px-4 py-4"
              >
                <Badge>{item.severity}</Badge>
                <p className="mt-2 font-bold">
                  {localizeTrainingCopy(item.title, locale)}
                </p>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {localizeTrainingCopy(item.description, locale)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* History */}
      <Panel>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{t.decisionHistory}</h2>
          <p className="text-xs text-[var(--muted)]">{t.historyReadonly}</p>
        </div>
        {historyLoading ? <LoadingState /> : null}
        {historyError ? <ErrorState message={historyError} /> : null}
        {!historyLoading && !historyError && history?.length === 0 ? (
          <EmptyState title={t.historyEmpty} body={t.historyEmpty} />
        ) : null}
        {!historyLoading && history && history.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {history.map((item) => {
              const open = expandedHistoryId === item.id;
              const outcome = outcomeLabel(item.userOutcome?.status, locale);
              return (
                <li
                  key={item.id}
                  className="rounded-[1.1rem] border border-[var(--border)] px-4 py-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {item.decisionDate}
                        {item.isLatest
                          ? locale === "id"
                            ? " · saat ini"
                            : " · current"
                          : ""}
                      </p>
                      <p className="mt-1 font-bold">
                        {localizeTrainingCopy(
                          item.title ?? item.summary,
                          locale
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone="accent">
                        {recommendationLabel(item.recommendation, locale)}
                      </Badge>
                      {outcome ? <Badge>{outcome}</Badge> : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pressable mt-3 text-sm font-semibold text-[var(--accent)]"
                    onClick={() =>
                      setExpandedHistoryId(open ? null : item.id)
                    }
                  >
                    {open ? t.hideDetail : t.showDetail}
                  </button>
                  {open ? (
                    <div className="mt-3 space-y-2 text-sm text-[var(--muted)]">
                      <p>{localizeTrainingCopy(item.summary, locale)}</p>
                      <p className="text-xs">
                        {item.ruleVersion} ·{" "}
                        {new Date(item.generatedAt).toLocaleString(dateLocale)}
                      </p>
                      {item.reasons.map((r) => (
                        <p key={`${item.id}-${r.code}`}>{r.message}</p>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </Panel>
    </div>
  );
}
