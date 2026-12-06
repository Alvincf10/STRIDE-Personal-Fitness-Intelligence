"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
} from "@/components/shared/ui";
import { WorkoutPreviewPanel } from "@/components/workouts/workout-preview-panel";
import {
  confidenceLabel,
  dataSufficiencyLabel,
  daysUntil,
  distanceFor,
  findFocusWeek,
  formatRaceClock,
  initialEdit,
  phaseLabel,
  pickPrimaryGoal,
  planDateLabel,
  raceDateLabel,
  statusLabel,
  typeLabel,
  weekdayShort,
  workoutLabel,
} from "@/components/goals/helpers";
import type {
  EditState,
  GoalProgress,
  GoalType,
} from "@/components/goals/types";
import { apiGet, apiSend } from "@/lib/client/api";
import { useLocale } from "@/lib/i18n";
import { formatDistance } from "@/lib/utils/units";
import { cn } from "@/lib/utils/cn";

const GOAL_TYPES: GoalType[] = [
  "1k",
  "5k",
  "10k",
  "half_marathon",
  "marathon",
  "custom",
];

export function GoalsDashboard() {
  const { locale, goals: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";

  const [items, setItems] = useState<GoalProgress[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<GoalType>("5k");
  const [customKm, setCustomKm] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedWeek, setExpandedWeek] = useState<string | null>(null);
  const [selectedWorkout, setSelectedWorkout] = useState<{
    goalId: string;
    date: string;
    type: string;
  } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await apiGet<GoalProgress[]>("/api/v1/goals/progress");
      setItems(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const primary = useMemo(() => pickPrimaryGoal(items), [items]);
  const others = useMemo(
    () => items.filter((item) => item.goal._id !== primary?.goal._id),
    [items, primary]
  );

  const focusWeek = useMemo(() => {
    const weeks = primary?.progress.plan?.weeks ?? [];
    return findFocusWeek(weeks);
  }, [primary]);

  const peakVolume = useMemo(() => {
    const weeks = primary?.progress.plan?.weeks ?? [];
    return Math.max(1, ...weeks.map((week) => week.targetVolumeKm), 1);
  }, [primary]);

  useEffect(() => {
    if (focusWeek) setExpandedWeek(focusWeek.weekStart);
  }, [focusWeek]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const meters = distanceFor(type, customKm);
    if (type === "custom" && meters == null) {
      setError(t.customNeedsKm);
      return;
    }
    try {
      await apiSend("/api/v1/goals", "POST", {
        type,
        title,
        targetDistanceMeters: meters,
        targetDate: targetDate || undefined,
      });
      setTitle("");
      setCustomKm("");
      setTargetDate("");
      setCreateOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.createError);
    }
  }

  function startEdit(goal: GoalProgress["goal"]) {
    setEditingId(goal._id);
    setEdit(initialEdit(goal));
  }

  async function saveEdit(goalId: string) {
    if (!edit) return;
    setError(null);
    const meters = distanceFor(edit.type, edit.customKm);
    if (edit.type === "custom" && meters == null) {
      setError(t.customNeedsKm);
      return;
    }
    setBusyId(goalId);
    try {
      await apiSend(`/api/v1/goals/${goalId}`, "PATCH", {
        title: edit.title,
        type: edit.type,
        status: edit.status,
        targetDistanceMeters: meters,
        targetDate: edit.date
          ? new Date(`${edit.date}T00:00:00Z`).toISOString()
          : null,
      });
      setEditingId(null);
      setEdit(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.saveError);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(goal: GoalProgress["goal"]) {
    if (!window.confirm(`${t.deleteConfirm} "${goal.title}"?`)) return;
    setBusyId(goal._id);
    try {
      await apiSend(`/api/v1/goals/${goal._id}`, "DELETE");
      if (editingId === goal._id) {
        setEditingId(null);
        setEdit(null);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.deleteError);
    } finally {
      setBusyId(null);
    }
  }

  const createPreviewMeters = distanceFor(type, customKm);
  const days =
    primary?.progress.plan?.daysToRace ?? daysUntil(primary?.goal.targetDate);
  const inTaper =
    focusWeek?.phase === "taper" ||
    (days != null && days >= 0 && days <= 14 && (focusWeek?.phase === "race" || days <= 10));

  return (
    <div>
      <p className="section-label">{t.eyebrow}</p>
      <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl">
          <h1 className="text-[length:var(--text-display)] font-extrabold tracking-[-0.035em] leading-[1.1]">
            {t.pageTitle}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
            {t.pageDescription}
          </p>
        </div>
        <Button
          className="hidden shrink-0 sm:inline-flex"
          onClick={() => setCreateOpen(true)}
        >
          {t.addGoal}
        </Button>
      </div>

      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}

      {!loading && items.length === 0 ? (
        <div className="mt-8">
          <EmptyState title={t.emptyTitle} body={t.emptyBody} />
          <div className="mt-4">
            <Button onClick={() => setCreateOpen(true)}>{t.addGoal}</Button>
          </div>
        </div>
      ) : null}

      {!loading && primary ? (
        <>
          {/* PRIMARY — Race horizon */}
          <section
            className="mt-8 grid gap-6 border-b border-[var(--border)] pb-7 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10"
            aria-label={primary.goal.title}
          >
            <div>
              <p className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                {t.daysToRace}
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span
                  className="metric-figure text-[clamp(3.25rem,8vw,5.25rem)] font-extrabold leading-none tracking-[-0.06em] text-[var(--accent)]"
                  style={{
                    textShadow:
                      "0 0 40px color-mix(in srgb, var(--accent) 28%, transparent)",
                  }}
                >
                  {days != null ? Math.max(days, 0) : "—"}
                </span>
                <span className="text-lg font-semibold text-[var(--muted)]">
                  {t.daysUnit}
                </span>
              </div>
              <h2 className="mt-3 text-[clamp(1.4rem,3vw,2rem)] font-extrabold tracking-[-0.03em] leading-tight">
                {primary.goal.title}
              </h2>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--muted)]">
                <span>
                  <span className="font-semibold text-[var(--text)]">
                    {formatDistance(primary.goal.targetDistanceMeters, "km")}
                  </span>
                  {" · "}
                  {typeLabel(primary.goal.type, locale)}
                </span>
                {raceDateLabel(primary.goal.targetDate, dateLocale) ? (
                  <span>
                    {raceDateLabel(primary.goal.targetDate, dateLocale)}
                  </span>
                ) : null}
                <span>{statusLabel(primary.goal.status, t)}</span>
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex min-h-7 items-center rounded-full border border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] px-2.5 text-[0.72rem] font-semibold text-[var(--accent)]">
                  {confidenceLabel(primary.progress.confidence, t)}
                </span>
                {primary.progress.bestDistanceMeters != null ? (
                  <span className="inline-flex min-h-7 items-center rounded-full border border-[var(--border)] px-2.5 text-[0.72rem] font-semibold text-[var(--muted)]">
                    {t.referenceRun}{" "}
                    {formatDistance(primary.progress.bestDistanceMeters, "km")}
                  </span>
                ) : null}
                {inTaper ? (
                  <span className="inline-flex min-h-7 items-center rounded-full border border-[color-mix(in_srgb,var(--warning)_45%,var(--border))] px-2.5 text-[0.72rem] font-semibold text-[var(--warning)]">
                    {t.taperWindow}
                  </span>
                ) : null}
              </div>
            </div>

            <aside className="flex flex-col justify-center border-t border-[var(--border)] pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <p className="text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
                {t.estimateLabel}
              </p>
              <p className="metric-figure mt-2 text-[clamp(1.7rem,3.2vw,2.45rem)] font-extrabold tracking-[-0.04em] leading-tight">
                {primary.progress.estimateRangeSeconds
                  ? `${formatRaceClock(primary.progress.estimateRangeSeconds.low)} – ${formatRaceClock(primary.progress.estimateRangeSeconds.high)}`
                  : t.estimateUnavailable}
              </p>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--muted)]">
                {primary.progress.note || t.estimateNote}
              </p>
              {primary.progress.method ? (
                <p className="mt-3 font-mono text-[0.7rem] text-[color-mix(in_srgb,var(--muted)_75%,transparent)]">
                  {primary.progress.method}
                </p>
              ) : null}
            </aside>
          </section>

          {/* Mobile create CTA — below horizon */}
          <div className="mt-5 sm:hidden">
            <Button className="w-full" onClick={() => setCreateOpen(true)}>
              {t.addGoal}
            </Button>
          </div>

          {/* SECONDARY — factors strip */}
          {primary.progress.factors?.length ? (
            <section
              className="mt-6 overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)]"
              aria-label={t.factorsLabel}
            >
              <div className="grid grid-cols-2 lg:grid-cols-4">
                {primary.progress.factors.slice(0, 4).map((factor, index) => (
                  <div
                    key={factor.id}
                    className={cn(
                      "bg-[color-mix(in_srgb,var(--surface-raised)_55%,transparent)] px-4 py-3.5",
                      index % 2 === 0 ? "border-r border-[var(--border)]" : null,
                      index < 2 ? "border-b border-[var(--border)] lg:border-b-0" : null,
                      index === 1 ? "lg:border-r" : null,
                      index === 2 ? "lg:border-r" : null
                    )}
                  >
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                      {factor.label}
                    </p>
                    <p className="metric-figure mt-1 text-[1.05rem] font-bold tracking-[-0.02em]">
                      {factor.value}
                    </p>
                    <p
                      className={cn(
                        "mt-1 text-[0.72rem] font-semibold",
                        factor.status === "weak"
                          ? "text-[var(--warning)]"
                          : "text-[var(--soft-green)]"
                      )}
                    >
                      {factor.status === "ok"
                        ? t.ok
                        : factor.status === "weak"
                          ? t.weak
                          : factor.status}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* PLAN */}
          <section className="mt-8" aria-label={t.planTitle}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-extrabold tracking-[-0.02em]">
                  {t.planTitle}
                </h2>
                <p className="mt-1 text-sm text-[var(--muted)]">{t.planHint}</p>
              </div>
              {primary.progress.plan?.available ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--muted)]">
                  <span>
                    {t.peakWeekly}{" "}
                    <b className="metric-figure font-semibold text-[var(--text)]">
                      {primary.progress.plan.peakWeeklyKm}
                    </b>{" "}
                    {t.volumePerWeek}
                  </span>
                  <span>
                    {t.peakLong}{" "}
                    <b className="metric-figure font-semibold text-[var(--text)]">
                      {primary.progress.plan.peakLongRunKm} km
                    </b>
                  </span>
                  <span>
                    <b className="font-semibold text-[var(--text)]">
                      {dataSufficiencyLabel(
                        primary.progress.plan.dataBasis.dataSufficiency,
                        t
                      )}
                    </b>
                  </span>
                </div>
              ) : null}
            </div>

            {!primary.progress.plan?.available ? (
              <p className="mt-4 text-sm text-[var(--muted)]">
                {primary.progress.plan?.reason ?? t.noPlan}
              </p>
            ) : (
              <>
                {focusWeek ? (
                  <article className="mt-5 rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--accent)_22%,var(--border))] bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent)_8%,var(--surface-raised)),var(--surface-raised))] p-4">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[color-mix(in_srgb,var(--accent)_40%,var(--border))] px-2.5 py-1 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-[var(--accent)]">
                        {phaseLabel(focusWeek.phase, t)}
                      </span>
                      <span className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                        {t.weekLabel} {focusWeek.index + 1}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold">{t.thisWeek}</h3>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {planDateLabel(focusWeek.weekStart, dateLocale)} –{" "}
                        {planDateLabel(focusWeek.weekEnd, dateLocale)} ·{" "}
                        {focusWeek.targetVolumeKm} km · {t.longRunShort}{" "}
                        {focusWeek.longRunKm} km
                        {focusWeek.isCutback ? ` · ${t.cutback}` : ""}
                      </p>
                      <div className="mt-3 flex gap-2 overflow-x-auto pb-1 md:grid md:grid-cols-7 md:overflow-visible [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {focusWeek.workouts.map((wo) => {
                          const selectable = wo.type !== "rest";
                          const active =
                            selectedWorkout?.goalId === primary.goal._id &&
                            selectedWorkout.date === wo.date;
                          return (
                            <button
                              key={wo.date}
                              type="button"
                              disabled={!selectable}
                              onClick={() =>
                                setSelectedWorkout(
                                  active
                                    ? null
                                    : {
                                        goalId: primary.goal._id,
                                        date: wo.date,
                                        type: wo.type,
                                      }
                                )
                              }
                              className={cn(
                                "min-h-[5.1rem] min-w-[4.5rem] flex-none rounded-[0.75rem] border px-2 py-2 text-left transition md:min-w-0",
                                active
                                  ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]"
                                  : "border-[var(--border)] bg-[color-mix(in_srgb,var(--ink)_45%,transparent)]",
                                selectable
                                  ? "hover:border-[color-mix(in_srgb,var(--accent)_45%,var(--border))]"
                                  : "cursor-default opacity-55"
                              )}
                            >
                              <p className="text-[0.68rem] font-semibold text-[var(--muted)]">
                                {weekdayShort(wo.date, dateLocale)}
                              </p>
                              <p className="mt-1 text-[0.78rem] font-bold leading-tight">
                                {workoutLabel(wo.type, t, locale)}
                              </p>
                              <p className="mt-1 text-[0.72rem] text-[var(--muted)]">
                                {wo.distanceKm != null
                                  ? `${wo.distanceKm} km`
                                  : "—"}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                ) : null}

                {selectedWorkout?.goalId === primary.goal._id ? (
                  <div className="mt-4">
                    <WorkoutPreviewPanel
                      goalId={primary.goal._id}
                      sessionDate={selectedWorkout.date}
                      workoutType={selectedWorkout.type}
                      onClose={() => setSelectedWorkout(null)}
                    />
                  </div>
                ) : null}

                <div className="mt-4 border-t border-[var(--border)]">
                  {primary.progress.plan.weeks.map((week) => {
                    const isFocus = week.weekStart === focusWeek?.weekStart;
                    const open = expandedWeek === week.weekStart;
                    const width = Math.min(
                      100,
                      Math.round((week.targetVolumeKm / peakVolume) * 100)
                    );
                    return (
                      <div
                        key={week.weekStart}
                        className="border-b border-[var(--border)]"
                      >
                        <button
                          type="button"
                          className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-3 text-left sm:grid-cols-[5.5rem_7rem_1fr_auto] sm:gap-4"
                          onClick={() =>
                            setExpandedWeek(open ? null : week.weekStart)
                          }
                        >
                          <span
                            className={cn(
                              "text-sm font-bold transition-colors",
                              isFocus ? "text-[var(--accent)]" : "text-[var(--text)]"
                            )}
                          >
                            {t.weekLabel} {week.index + 1}
                          </span>
                          <span
                            className={cn(
                              "text-[0.72rem] font-bold uppercase tracking-[0.06em]",
                              week.phase === "peak"
                                ? "text-[var(--accent)]"
                                : week.phase === "taper" || week.phase === "race"
                                  ? "text-[var(--warning)]"
                                  : "text-[var(--soft-green)]"
                            )}
                          >
                            {phaseLabel(week.phase, t)}
                            {week.isCutback ? ` · ${t.cutback}` : ""}
                          </span>
                          <div
                            className="col-span-2 hidden h-1.5 max-w-xs overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--border)_80%,transparent)] sm:col-span-1 sm:block"
                            aria-hidden
                          >
                            <span
                              className="block h-full rounded-full bg-[linear-gradient(90deg,var(--soft-green),var(--accent))]"
                              style={{ width: `${width}%` }}
                            />
                          </div>
                          <div className="text-right text-xs text-[var(--muted)]">
                            <span className="metric-figure block text-sm font-semibold text-[var(--text)]">
                              {week.targetVolumeKm} km
                            </span>
                            {t.longRunShort} {week.longRunKm} km
                            {isFocus ? ` · ${t.nowLabel}` : ""}
                          </div>
                        </button>

                        {open && !isFocus ? (
                          <div className="flex gap-2 overflow-x-auto pb-3 md:grid md:grid-cols-7 md:overflow-visible">
                            {week.workouts.map((wo) => {
                              const selectable = wo.type !== "rest";
                              const active =
                                selectedWorkout?.goalId === primary.goal._id &&
                                selectedWorkout.date === wo.date;
                              return (
                                <button
                                  key={wo.date}
                                  type="button"
                                  disabled={!selectable}
                                  onClick={() =>
                                    setSelectedWorkout(
                                      active
                                        ? null
                                        : {
                                            goalId: primary.goal._id,
                                            date: wo.date,
                                            type: wo.type,
                                          }
                                    )
                                  }
                                  className={cn(
                                    "min-h-[4.5rem] min-w-[4.25rem] flex-none rounded-[0.75rem] border px-2 py-2 text-left md:min-w-0",
                                    active
                                      ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]"
                                      : "border-[var(--border)]/70",
                                    !selectable && "opacity-55"
                                  )}
                                >
                                  <p className="text-[0.68rem] font-semibold text-[var(--muted)]">
                                    {weekdayShort(wo.date, dateLocale)}
                                  </p>
                                  <p className="mt-1 text-[0.75rem] font-bold">
                                    {workoutLabel(wo.type, t, locale)}
                                  </p>
                                  <p className="mt-1 text-[0.7rem] text-[var(--muted)]">
                                    {wo.distanceKm != null
                                      ? `${wo.distanceKm} km`
                                      : "—"}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {primary.progress.plan.notes.length ? (
                  <ul className="mt-3 space-y-1 text-xs text-[var(--muted)]">
                    {primary.progress.plan.notes.map((note) => (
                      <li key={note}>• {note}</li>
                    ))}
                  </ul>
                ) : null}
              </>
            )}
          </section>

          {/* Edit panel */}
          {editingId === primary.goal._id && edit ? (
            <div className="mt-6 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]/60 p-4">
              <p className="section-label">{t.edit}</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  value={edit.title}
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                  placeholder={t.namePlaceholder}
                />
                <Select
                  value={edit.type}
                  onChange={(e) =>
                    setEdit({ ...edit, type: e.target.value as GoalType })
                  }
                  aria-label={t.goalType}
                >
                  {GOAL_TYPES.map((goalType) => (
                    <option key={goalType} value={goalType}>
                      {typeLabel(goalType, locale)}
                    </option>
                  ))}
                </Select>
                {edit.type === "custom" ? (
                  <Input
                    type="number"
                    min="0.1"
                    step="0.1"
                    inputMode="decimal"
                    value={edit.customKm}
                    onChange={(e) =>
                      setEdit({ ...edit, customKm: e.target.value })
                    }
                    placeholder={t.targetKm}
                  />
                ) : (
                  <Input
                    value={formatDistance(distanceFor(edit.type, ""), "km")}
                    readOnly
                    aria-label={t.targetDistance}
                  />
                )}
                <Select
                  value={edit.status}
                  onChange={(e) =>
                    setEdit({ ...edit, status: e.target.value })
                  }
                  aria-label={t.status}
                >
                  <option value="active">{t.statusActive}</option>
                  <option value="paused">{t.statusPaused}</option>
                  <option value="completed">{t.statusCompleted}</option>
                  <option value="cancelled">{t.statusCancelled}</option>
                </Select>
                <Input
                  type="date"
                  value={edit.date}
                  onChange={(e) => setEdit({ ...edit, date: e.target.value })}
                  aria-label={t.raceDate}
                  className="sm:col-span-2"
                />
                <div className="flex gap-2">
                  <Button
                    onClick={() => void saveEdit(primary.goal._id)}
                    disabled={busyId === primary.goal._id}
                  >
                    {busyId === primary.goal._id ? t.saving : t.save}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setEditingId(null);
                      setEdit(null);
                    }}
                  >
                    {t.cancel}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          <div className="mt-8 flex flex-col gap-3 border-t border-[var(--border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-md text-sm text-[var(--muted)]">
              {t.secondaryHint}{" "}
              <Link
                href="/coach"
                className="font-semibold text-[var(--accent)] underline-offset-2 hover:underline"
              >
                {t.openCoach}
              </Link>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                onClick={() => startEdit(primary.goal)}
                disabled={busyId === primary.goal._id}
              >
                {t.edit}
              </Button>
              <Button
                variant="danger"
                onClick={() => void remove(primary.goal)}
                disabled={busyId === primary.goal._id}
              >
                {t.delete}
              </Button>
            </div>
          </div>

          {others.length ? (
            <section className="mt-8" aria-label={t.otherGoals}>
              <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-[var(--muted)]">
                {t.otherGoals}
              </h2>
              <ul className="mt-3 divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {others.map(({ goal, progress }) => (
                  <li
                    key={goal._id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-bold">{goal.title}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {formatDistance(goal.targetDistanceMeters, "km")} ·{" "}
                        {statusLabel(goal.status, t)}
                        {daysUntil(goal.targetDate) != null
                          ? ` · ${daysUntil(goal.targetDate)} ${t.daysUnit}`
                          : ""}
                        {" · "}
                        {confidenceLabel(progress.confidence, t)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        onClick={() => startEdit(goal)}
                        disabled={busyId === goal._id}
                      >
                        {t.edit}
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => void remove(goal)}
                        disabled={busyId === goal._id}
                      >
                        {t.delete}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>

              {editingId &&
              edit &&
              others.some((item) => item.goal._id === editingId) ? (
                <div className="mt-4 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]/60 p-4">
                  <p className="section-label">{t.edit}</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Input
                      value={edit.title}
                      onChange={(e) =>
                        setEdit({ ...edit, title: e.target.value })
                      }
                      placeholder={t.namePlaceholder}
                    />
                    <Select
                      value={edit.type}
                      onChange={(e) =>
                        setEdit({ ...edit, type: e.target.value as GoalType })
                      }
                    >
                      {GOAL_TYPES.map((goalType) => (
                        <option key={goalType} value={goalType}>
                          {typeLabel(goalType, locale)}
                        </option>
                      ))}
                    </Select>
                    {edit.type === "custom" ? (
                      <Input
                        type="number"
                        min="0.1"
                        step="0.1"
                        inputMode="decimal"
                        value={edit.customKm}
                        onChange={(e) =>
                          setEdit({ ...edit, customKm: e.target.value })
                        }
                        placeholder={t.targetKm}
                      />
                    ) : (
                      <Input
                        value={formatDistance(distanceFor(edit.type, ""), "km")}
                        readOnly
                      />
                    )}
                    <Select
                      value={edit.status}
                      onChange={(e) =>
                        setEdit({ ...edit, status: e.target.value })
                      }
                    >
                      <option value="active">{t.statusActive}</option>
                      <option value="paused">{t.statusPaused}</option>
                      <option value="completed">{t.statusCompleted}</option>
                      <option value="cancelled">{t.statusCancelled}</option>
                    </Select>
                    <Input
                      type="date"
                      value={edit.date}
                      onChange={(e) =>
                        setEdit({ ...edit, date: e.target.value })
                      }
                      className="sm:col-span-2"
                    />
                    <div className="flex gap-2">
                      <Button
                        onClick={() => void saveEdit(editingId)}
                        disabled={busyId === editingId}
                      >
                        {busyId === editingId ? t.saving : t.save}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setEditingId(null);
                          setEdit(null);
                        }}
                      >
                        {t.cancel}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}

      {/* Create sheet / modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 p-4 sm:items-center"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setCreateOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="goals-create-title"
            className="w-full max-w-lg rounded-[1.25rem] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sheet)]"
          >
            <h3
              id="goals-create-title"
              className="text-lg font-extrabold tracking-tight"
            >
              {t.createTitle}
            </h3>
            <form className="mt-4 grid gap-3" onSubmit={onCreate}>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                  {t.namePlaceholder}
                </label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.namePlaceholder}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                  {t.goalType}
                </label>
                <Select
                  value={type}
                  onChange={(e) => setType(e.target.value as GoalType)}
                >
                  {GOAL_TYPES.map((goalType) => (
                    <option key={goalType} value={goalType}>
                      {typeLabel(goalType, locale)}
                    </option>
                  ))}
                </Select>
              </div>
              {type === "custom" ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                    {t.targetKm}
                  </label>
                  <Input
                    type="number"
                    min="0.1"
                    step="0.1"
                    inputMode="decimal"
                    value={customKm}
                    onChange={(e) => setCustomKm(e.target.value)}
                    placeholder={t.targetKm}
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                    {t.targetDistance}
                  </label>
                  <Input
                    value={formatDistance(distanceFor(type, ""), "km")}
                    readOnly
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                  {t.raceDate}
                </label>
                <Input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>
              <p className="text-xs text-[var(--muted)]">
                {createPreviewMeters
                  ? `${t.targetDistance} ${formatDistance(createPreviewMeters, "km")}. `
                  : ""}
                {t.createHelp}
              </p>
              <div className="mt-1 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setCreateOpen(false)}
                >
                  {t.cancel}
                </Button>
                <Button type="submit">{t.createSubmit}</Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
