"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  PageHeader,
  Panel,
  Select,
} from "@/components/shared/ui";
import { ReconciliationPanel } from "@/components/workouts/reconciliation-panel";
import { WorkoutPreviewPanel } from "@/components/workouts/workout-preview-panel";
import { apiGet, apiSend } from "@/lib/client/api";
import { formatDistance, formatDuration } from "@/lib/utils/units";

type GoalType = "1k" | "5k" | "10k" | "half_marathon" | "marathon" | "custom";

type PlanWorkout = {
  date: string;
  weekday: number;
  type: string;
  title: string;
  distanceKm?: number;
  zone?: string;
};

type PlanWeek = {
  index: number;
  phase: string;
  weekStart: string;
  weekEnd: string;
  targetVolumeKm: number;
  longRunKm: number;
  isCutback: boolean;
  workouts: PlanWorkout[];
};

type RacePlan = {
  available: boolean;
  reason?: string;
  raceDate?: string;
  daysToRace: number | null;
  weeksToRace: number | null;
  currentWeeklyKm: number;
  longestRecentKm: number;
  peakWeeklyKm: number;
  peakLongRunKm: number;
  dataBasis: {
    sampleRuns: number;
    windowDays: number;
    dataSufficiency: string;
  };
  weeks: PlanWeek[];
  notes: string[];
  appliedAdjustment?: {
    id: string;
    summary: string;
    approvedAt: string | null;
    changesApplied: number;
  } | null;
};

type GoalProgress = {
  goal: {
    _id: string;
    type: string;
    title: string;
    status: string;
    targetDistanceMeters?: number;
    targetTimeSeconds?: number;
    targetDate?: string;
  };
  progress: {
    estimateSeconds?: number;
    estimateRangeSeconds?: { low: number; high: number } | null;
    method?: string;
    confidence: string;
    note: string;
    bestDistanceMeters?: number;
    factors?: Array<{
      id: string;
      label: string;
      status: string;
      value: string;
    }>;
    evidence?: {
      comparableRuns: number;
      coverageRatio: number;
      volume28dKm: number;
      runDays28: number;
    };
    plan?: RacePlan | null;
  };
};

const PRESET_METERS: Record<Exclude<GoalType, "custom">, number> = {
  "1k": 1000,
  "5k": 5000,
  "10k": 10000,
  half_marathon: 21097.5,
  marathon: 42195,
};

const TYPE_LABELS: Record<GoalType, string> = {
  "1k": "1K",
  "5k": "5K",
  "10k": "10K",
  half_marathon: "Setengah maraton",
  marathon: "Maraton",
  custom: "Kustom",
};

const UI_LABELS: Record<string, string> = {
  active: "aktif",
  paused: "dijeda",
  completed: "selesai",
  cancelled: "dibatalkan",
  sufficient: "cukup",
  limited: "terbatas",
  insufficient: "belum cukup",
  high: "tinggi",
  medium: "sedang",
  low: "rendah",
  ok: "baik",
  weak: "lemah",
  race: "lomba",
  taper: "pengurangan",
  base: "dasar",
  build: "peningkatan",
  peak: "puncak",
  long_run: "lari panjang",
  interval: "interval",
  tempo: "tempo",
  easy: "ringan",
  recovery: "pemulihan",
  rest: "istirahat",
};

function uiLabel(value: string) {
  return UI_LABELS[value] ?? value.replaceAll("_", " ");
}

const PHASE_TONE: Record<string, "neutral" | "accent" | "warning"> = {
  race: "accent",
  taper: "warning",
};

const WORKOUT_TONE: Record<
  string,
  "neutral" | "accent" | "warning" | "easy" | "moderate" | "intense"
> = {
  race: "accent",
  long_run: "moderate",
  interval: "intense",
  tempo: "warning",
  easy: "easy",
  recovery: "neutral",
  rest: "neutral",
};

function toDateInput(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

function planDayLabel(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function planDateLabel(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

type EditState = {
  title: string;
  type: GoalType;
  customKm: string;
  date: string;
  status: string;
};

function initialEdit(goal: GoalProgress["goal"]): EditState {
  return {
    title: goal.title,
    type: goal.type as GoalType,
    customKm:
      goal.type === "custom" && goal.targetDistanceMeters
        ? String(goal.targetDistanceMeters / 1000)
        : "",
    date: toDateInput(goal.targetDate),
    status: goal.status,
  };
}

export default function GoalsRacesPage() {
  const [items, setItems] = useState<GoalProgress[]>([]);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<GoalType>("5k");
  const [customKm, setCustomKm] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat target");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function distanceFor(t: GoalType, km: string): number | undefined {
    if (t === "custom") {
      const value = Number(km);
      return Number.isFinite(value) && value > 0 ? value * 1000 : undefined;
    }
    return PRESET_METERS[t];
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const meters = distanceFor(type, customKm);
    if (type === "custom" && meters == null) {
      setError("Target kustom memerlukan jarak dalam km.");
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
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat membuat target");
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
      setError("Target kustom memerlukan jarak dalam km.");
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
      setError(err instanceof Error ? err.message : "Tidak dapat menyimpan target");
    } finally {
      setBusyId(null);
    }
  }

  async function updateDate(goalId: string, value: string) {
    try {
      await apiSend(`/api/v1/goals/${goalId}`, "PATCH", {
        targetDate: value ? new Date(`${value}T00:00:00Z`).toISOString() : null,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat memperbarui tanggal");
    }
  }

  async function remove(goal: GoalProgress["goal"]) {
    if (!window.confirm(`Hapus target "${goal.title}"?`)) return;
    setBusyId(goal._id);
    try {
      await apiSend(`/api/v1/goals/${goal._id}`, "DELETE");
      if (editingId === goal._id) {
        setEditingId(null);
        setEdit(null);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat menghapus target");
    } finally {
      setBusyId(null);
    }
  }

  const createPreviewMeters = distanceFor(type, customKm);

  return (
    <div>
      <PageHeader
        eyebrow="Target & Lomba"
        title="Tetapkan target berdasarkan data"
        description="Tetapkan target jarak dan tanggal lomba. STRIDE menyusun rencana periodisasi menuju hari lomba berdasarkan volume latihan terbaru, serta hanya menampilkan prediksi jika data mencukupi."
      />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}

      <Panel className="mb-4">
        <h2 className="text-lg font-bold">Target baru</h2>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={onCreate}
        >
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nama target"
            required
          />
          <Select
            value={type}
            onChange={(e) => setType(e.target.value as GoalType)}
          >
            {(Object.keys(TYPE_LABELS) as GoalType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
          {type === "custom" ? (
            <Input
              type="number"
              min="0.1"
              step="0.1"
              inputMode="decimal"
              value={customKm}
              onChange={(e) => setCustomKm(e.target.value)}
              placeholder="Target km"
              required
            />
          ) : (
            <Input
              value={formatDistance(distanceFor(type, ""), "km")}
              readOnly
              aria-label="Jarak target"
            />
          )}
          <Button type="submit">Buat target</Button>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-xs text-[var(--muted)]">
              Tanggal lomba
            </label>
            <Input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              aria-label="Tanggal lomba"
            />
          </div>
        </form>
        <p className="mt-2 text-xs text-[var(--muted)]">
          {createPreviewMeters
            ? `Jarak target ${formatDistance(createPreviewMeters, "km")}. `
            : "Masukkan jarak target dalam km. "}
          Tambahkan tanggal lomba untuk membuat jadwal latihan menuju target tersebut.
        </p>
      </Panel>

      {!loading && items.length === 0 ? (
        <EmptyState
          title="Belum ada target"
          body="Buat target 5K atau 10K untuk memantau progres berdasarkan lari aktual Anda."
        />
      ) : (
        <div className="space-y-3">
          {items.map(({ goal, progress }) => {
            const isEditing = editingId === goal._id && edit != null;
            return (
              <Panel key={goal._id} hero>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">
                    {TYPE_LABELS[goal.type as GoalType] ?? uiLabel(goal.type)}
                  </Badge>
                  <Badge>{uiLabel(goal.status)}</Badge>
                  <Badge tone="warning">{uiLabel(progress.confidence)}</Badge>
                  <div className="ml-auto flex gap-2">
                    {isEditing ? null : (
                      <Button
                        variant="ghost"
                        onClick={() => startEdit(goal)}
                        disabled={busyId === goal._id}
                      >
                        Ubah
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      onClick={() => void remove(goal)}
                      disabled={busyId === goal._id}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>

                {isEditing && edit ? (
                  <div className="mt-4 rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/60 p-3">
                    <p className="section-label">Ubah target</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Input
                        value={edit.title}
                        onChange={(e) =>
                          setEdit({ ...edit, title: e.target.value })
                        }
                        placeholder="Nama target"
                      />
                      <Select
                        value={edit.type}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            type: e.target.value as GoalType,
                          })
                        }
                      >
                        {(Object.keys(TYPE_LABELS) as GoalType[]).map((t) => (
                          <option key={t} value={t}>
                            {TYPE_LABELS[t]}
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
                          placeholder="Target km"
                        />
                      ) : (
                        <Input
                          value={formatDistance(
                            distanceFor(edit.type, ""),
                            "km"
                          )}
                          readOnly
                          aria-label="Jarak target"
                        />
                      )}
                      <Select
                        value={edit.status}
                        onChange={(e) =>
                          setEdit({ ...edit, status: e.target.value })
                        }
                      >
                        <option value="active">aktif</option>
                        <option value="paused">dijeda</option>
                        <option value="completed">selesai</option>
                        <option value="cancelled">dibatalkan</option>
                      </Select>
                      <div className="sm:col-span-2">
                        <Input
                          type="date"
                          value={edit.date}
                          onChange={(e) =>
                            setEdit({ ...edit, date: e.target.value })
                          }
                          aria-label="Tanggal lomba"
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          onClick={() => void saveEdit(goal._id)}
                          disabled={busyId === goal._id}
                        >
                          {busyId === goal._id ? "Menyimpan…" : "Simpan"}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setEditingId(null);
                            setEdit(null);
                          }}
                        >
                          Batal
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <h2 className="mt-3 text-xl font-extrabold">
                      {goal.title}
                    </h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      Target {formatDistance(goal.targetDistanceMeters, "km")}
                      {goal.targetTimeSeconds
                        ? ` · ${formatDuration(goal.targetTimeSeconds)}`
                        : ""}
                    </p>

                    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <label
                        className="text-xs text-[var(--muted)]"
                        htmlFor={`date-${goal._id}`}
                      >
                        Tanggal lomba
                      </label>
                      <Input
                        id={`date-${goal._id}`}
                        type="date"
                        className="sm:max-w-48"
                        defaultValue={toDateInput(goal.targetDate)}
                        onChange={(e) =>
                          void updateDate(goal._id, e.target.value)
                        }
                      />
                      {progress.plan?.daysToRace != null ? (
                        <Badge tone="accent">
                          {progress.plan.daysToRace} hari lagi
                        </Badge>
                      ) : null}
                    </div>

                    <div className="mt-4 rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/60 p-3 text-sm">
                      <p className="section-label">Estimasi</p>
                      <p className="metric-figure mt-2 text-2xl font-bold">
                        {progress.estimateRangeSeconds
                          ? `${formatDuration(progress.estimateRangeSeconds.low)} – ${formatDuration(progress.estimateRangeSeconds.high)}`
                          : "Belum ditampilkan"}
                      </p>
                      <p className="mt-2 text-[var(--muted)]">
                        {progress.note}
                      </p>
                      {progress.method ? (
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          Metode: {progress.method}
                        </p>
                      ) : null}
                      {progress.bestDistanceMeters != null ? (
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          Lari acuan:{" "}
                          {formatDistance(progress.bestDistanceMeters, "km")}
                        </p>
                      ) : null}
                      {progress.factors?.length ? (
                        <ul className="mt-3 space-y-1 text-xs">
                          {progress.factors.map((f) => (
                            <li key={f.id} className="flex justify-between gap-2">
                              <span>
                                {f.label}{" "}
                                <Badge
                                  tone={
                                    f.status === "ok"
                                      ? "accent"
                                      : f.status === "weak"
                                        ? "warning"
                                        : "neutral"
                                  }
                                >
                                  {uiLabel(f.status)}
                                </Badge>
                              </span>
                              <span className="metric-figure text-[var(--muted)]">
                                {f.value}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>

                    {progress.plan ? (
                      <div className="mt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-lg font-bold">Rencana latihan</h3>
                          {progress.plan.available ? (
                            <div className="flex flex-wrap gap-2">
                              <Badge tone="accent">
                                Puncak {progress.plan.peakWeeklyKm} km/minggu
                              </Badge>
                              <Badge>
                                Terjauh {progress.plan.peakLongRunKm} km
                              </Badge>
                              <Badge
                                tone={
                                  progress.plan.dataBasis.dataSufficiency ===
                                  "sufficient"
                                    ? "accent"
                                    : "warning"
                                }
                              >
                                Data{" "}
                                {uiLabel(
                                  progress.plan.dataBasis.dataSufficiency
                                )}
                              </Badge>
                              {progress.plan.appliedAdjustment ? (
                                <Badge tone="accent">
                                  Penyesuaian disetujui AI
                                </Badge>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        {!progress.plan.available ? (
                          <p className="mt-2 text-sm text-[var(--muted)]">
                            {progress.plan.reason ??
                              "Tambahkan tanggal lomba mendatang untuk membuat rencana."}
                          </p>
                        ) : (
                          <>
                            <p className="mt-1 text-sm text-[var(--muted)]">
                              {progress.plan.weeksToRace} minggu · dari{" "}
                              {progress.plan.currentWeeklyKm.toFixed(1)} km/minggu
                              {" "}· volume terbaru · lari terjauh terbaru{" "}
                              {progress.plan.longestRecentKm.toFixed(1)} km.
                            </p>
                            <p className="mt-1 text-sm text-[var(--text)]">
                              Jarak lari panjang meningkat dari{" "}
                              {progress.plan.longestRecentKm.toFixed(1)} km →{" "}
                              {progress.plan.peakLongRunKm} km
                              {goal.targetDistanceMeters
                                ? ` (lomba ${
                                    Math.round(
                                      (goal.targetDistanceMeters / 1000) * 10
                                    ) / 10
                                  } km)`
                                : ""}
                              .
                            </p>

                            <div className="mt-4 space-y-2">
                              {progress.plan.weeks.map((week) => (
                                <div
                                  key={week.weekStart}
                                  className="rounded-[1rem] border border-[var(--border)] bg-[var(--surface-raised)]/30 p-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-sm font-semibold">
                                        Minggu {week.index + 1}
                                      </span>
                                      <Badge
                                        tone={
                                          PHASE_TONE[week.phase] ?? "neutral"
                                        }
                                      >
                                        {uiLabel(week.phase)}
                                      </Badge>
                                      {week.isCutback ? (
                                        <Badge tone="warning">pengurangan</Badge>
                                      ) : null}
                                    </div>
                                    <span className="metric-figure text-xs text-[var(--muted)]">
                                      {planDateLabel(week.weekStart)} →{" "}
                                      {planDateLabel(week.weekEnd)} ·{" "}
                                      {week.targetVolumeKm} km · lari panjang{" "}
                                      {week.longRunKm} km
                                    </span>
                                  </div>
                                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                                    {week.workouts.map((wo) => {
                                      const selectable = wo.type !== "rest";
                                      const active =
                                        selectedWorkout?.goalId === goal._id &&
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
                                                    goalId: goal._id,
                                                    date: wo.date,
                                                    type: wo.type,
                                                  }
                                            )
                                          }
                                          className={`rounded-[0.75rem] border px-2 py-2 text-left transition ${
                                            active
                                              ? "border-[var(--accent)] bg-[var(--accent)]/10"
                                              : "border-[var(--border)]/70"
                                          } ${selectable ? "hover:border-[var(--accent)]/50" : "opacity-70"}`}
                                        >
                                          <p className="text-xs font-semibold leading-tight">
                                            {planDayLabel(wo.date)}
                                          </p>
                                          <div className="mt-1">
                                            <Badge
                                              tone={
                                                WORKOUT_TONE[wo.type] ??
                                                "neutral"
                                              }
                                            >
                                              {uiLabel(wo.type)}
                                            </Badge>
                                          </div>
                                          <p className="mt-1 text-[0.7rem] text-[var(--muted)]">
                                            {wo.distanceKm != null
                                              ? `${wo.distanceKm} km`
                                              : "—"}
                                          </p>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>

                            {selectedWorkout?.goalId === goal._id ? (
                              <WorkoutPreviewPanel
                                goalId={goal._id}
                                sessionDate={selectedWorkout.date}
                                workoutType={selectedWorkout.type}
                                onClose={() => setSelectedWorkout(null)}
                              />
                            ) : null}

                            {progress.plan.notes.length ? (
                              <ul className="mt-3 space-y-1 text-xs text-[var(--muted)]">
                                {progress.plan.notes.map((note) => (
                                  <li key={note}>• {note}</li>
                                ))}
                              </ul>
                            ) : null}
                          </>
                        )}
                      </div>
                    ) : null}
                  </>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      <div className="mt-6">
        <ReconciliationPanel />
      </div>
    </div>
  );
}
