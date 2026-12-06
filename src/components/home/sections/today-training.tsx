"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, PersonStanding } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { Badge, Panel } from "@/components/shared/ui";
import {
  formatDistanceRangeKm,
  formatDurationRange,
  formatHrRange,
  formatPaceRange,
  primaryDecisionReason,
} from "@/components/home/decision-map";
import type {
  HomePrescription,
  HomeTrainingDecision,
} from "@/components/home/types";

function statusLabel(
  status: string,
  t: ReturnType<typeof useLocale>["home"]
) {
  switch (status) {
    case "READY":
      return t.statusReady;
    case "MODIFIED":
      return t.statusModified;
    case "BLOCKED":
      return t.statusBlocked;
    case "INSUFFICIENT_DATA":
      return t.statusInsufficient;
    default:
      return status;
  }
}

function severityLabel(
  severity: string,
  t: ReturnType<typeof useLocale>["home"]
) {
  if (severity === "BLOCKING") return t.severityBlocking;
  if (severity === "WARNING") return t.severityWarning;
  return t.severityInfo;
}

function workoutTypeLabel(recommendation: string) {
  return recommendation.replace(/_/g, " ");
}

function conciseReason(
  decision: HomeTrainingDecision | null,
  fallback: string
) {
  const primary = primaryDecisionReason(decision?.reasons);
  if (!primary) return fallback;
  const msg = primary.message.trim();
  if (msg.length <= 140) return msg;
  return `${msg.slice(0, 137)}…`;
}

function TargetCard({
  label,
  value,
  available,
}: {
  label: string;
  value: string;
  available: boolean;
}) {
  return (
    <div className="rounded-[1.1rem] border border-[var(--border)] bg-[var(--ink)]/55 p-4">
      <p className="section-label">{label}</p>
      <p
        className={`metric-figure mt-2 text-xl font-extrabold tracking-tight sm:text-2xl ${
          available ? "text-[var(--text)]" : "text-[var(--muted)]"
        }`}
      >
        {value}
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface-raised)]">
        <div
          className={`h-full rounded-full transition-all ${
            available ? "bg-[var(--accent)]" : "bg-[var(--border)]"
          }`}
          style={{ width: available ? "72%" : "0%", marginLeft: available ? "14%" : 0 }}
          aria-hidden
        />
      </div>
    </div>
  );
}

function SummaryChip({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 flex-1 rounded-[var(--radius-control)] border border-[var(--border)]/80 bg-[var(--surface)]/40 px-2.5 py-2 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
        {label}
      </p>
      <p className="metric-figure mt-1 truncate text-sm font-bold text-[var(--text)]">
        {value}
      </p>
    </div>
  );
}

export function HomeTodayTraining({
  decision,
  decisionError,
  prescription,
}: {
  decision: HomeTrainingDecision | null;
  decisionError: string | null;
  prescription: HomePrescription | null;
}) {
  const { home: t } = useLocale();
  const detailsId = useId();
  const [open, setOpen] = useState(false);
  const missing = !decision && Boolean(decisionError);
  const insufficient = decision?.status === "INSUFFICIENT_DATA";
  const duration =
    decision?.suggestedDurationMinutes ??
    prescription?.suggestedDurationMinutes ??
    null;
  const distance =
    decision?.suggestedDistanceKm ?? prescription?.suggestedDistanceKm ?? null;
  const zone =
    decision?.suggestedZone ??
    prescription?.heartRate.zoneLabel ??
    (prescription?.heartRate.zone != null
      ? `Z${prescription.heartRate.zone}`
      : null);

  const paceAvailable = Boolean(
    prescription?.pace.available &&
      prescription.pace.minSecPerKm != null &&
      prescription.pace.maxSecPerKm != null
  );
  const hrAvailable = Boolean(
    prescription?.heartRate.available &&
      prescription.heartRate.minBpm != null &&
      prescription.heartRate.maxBpm != null
  );

  const ctaHref = insufficient || missing ? "/data-quality" : "/coach";
  const ctaLabel =
    insufficient || missing ? t.fixDataQuality : t.viewWorkoutDetail;

  const headline = missing
    ? t.decisionUnavailable
    : insufficient
      ? t.noRecommendation
      : decision?.title ?? decision?.summary ?? t.loadingDecision;

  const supportCopy = missing
    ? decisionError ?? t.decisionUnavailableBody
    : insufficient
      ? decision?.description ?? t.insufficientBody
      : conciseReason(decision, decision?.description ?? "");

  return (
    <Panel hero className="min-w-0 overflow-hidden p-0">
      <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        {/* Recommendation column */}
        <div className="flex flex-col justify-between gap-5 p-4 sm:p-5 lg:p-6">
          <div>
            <p className="section-label">{t.todayTraining}</p>
            <h2 className="mt-2 text-[1.65rem] font-extrabold leading-tight tracking-tight sm:text-3xl lg:text-[2rem]">
              {headline}
            </h2>

            {decision && !missing ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge tone="warning">{decision.recommendation}</Badge>
                <Badge
                  tone={
                    decision.status === "READY"
                      ? "accent"
                      : decision.status === "INSUFFICIENT_DATA"
                        ? "danger"
                        : "warning"
                  }
                >
                  {statusLabel(decision.status, t)}
                </Badge>
              </div>
            ) : null}

            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--muted)]">
              {supportCopy}
            </p>
          </div>

          <Link
            href={ctaHref}
            className="pressable inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-[var(--radius-control)] bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-ink)] sm:w-auto"
          >
            {ctaLabel}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        {/* Targets column */}
        <div className="border-t border-[var(--border)] bg-[var(--surface)]/35 p-4 sm:p-5 lg:border-l lg:border-t-0 lg:p-6">
          {decision && !insufficient && !missing ? (
            <>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--accent)]">
                  <PersonStanding className="h-4 w-4" aria-hidden />
                </span>
                <p className="text-sm font-bold tracking-wide text-[var(--text)]">
                  {workoutTypeLabel(decision.recommendation)}
                </p>
              </div>

              <div className="mt-4 flex gap-2">
                <SummaryChip
                  label={t.duration}
                  value={formatDurationRange(duration, t.unavailable).replace(
                    "min",
                    t.minutes
                  )}
                />
                <SummaryChip
                  label={t.distance}
                  value={formatDistanceRangeKm(distance, t.unavailable)}
                />
                <SummaryChip
                  label={t.intensity}
                  value={zone ?? t.unavailable}
                />
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <TargetCard
                  label={t.targetPace}
                  available={paceAvailable}
                  value={formatPaceRange(
                    prescription?.pace.minSecPerKm ?? null,
                    prescription?.pace.maxSecPerKm ?? null,
                    t.unavailable
                  )}
                />
                <TargetCard
                  label={t.targetHr}
                  available={hrAvailable}
                  value={formatHrRange(
                    prescription?.heartRate.minBpm ?? null,
                    prescription?.heartRate.maxBpm ?? null,
                    t.unavailable,
                    t.bpm
                  )}
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--muted)]">{t.unavailable}</p>
          )}
        </div>
      </div>

      {/* Evidence accordion — separate from recommendation */}
      {decision && (decision.reasons.length > 0 || decision.evidence?.length) ? (
        <div className="border-t border-[var(--border)]">
          <button
            type="button"
            className="pressable flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-[var(--muted)] hover:text-[var(--text)] sm:px-5 lg:px-6"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((v) => !v)}
          >
            <span>{open ? t.hideEvidence : t.decisionEvidence}</span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition ${open ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {open ? (
            <div
              id={detailsId}
              className="space-y-3 px-4 pb-5 text-sm sm:px-5 lg:px-6"
            >
              <ul className="space-y-2 text-[var(--muted)]">
                {decision.reasons.map((r) => (
                  <li key={r.code}>
                    <span className="font-semibold text-[var(--text)]">
                      {severityLabel(r.severity, t)}
                    </span>
                    {": "}
                    {r.message}
                  </li>
                ))}
              </ul>
              {decision.evidence?.length ? (
                <ul className="space-y-1 text-xs text-[var(--muted)]">
                  {decision.evidence.map((e, idx) => (
                    <li key={`${e.metricKey}-${idx}`}>
                      {e.source} · {e.metricKey}
                      {e.value != null
                        ? `: ${String(e.value)}${e.unit ? ` ${e.unit}` : ""}`
                        : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {decision.conflicts?.length ? (
                <ul className="space-y-1 text-xs text-[var(--warning)]">
                  {decision.conflicts.map((c) => (
                    <li key={c.code}>{c.message}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
