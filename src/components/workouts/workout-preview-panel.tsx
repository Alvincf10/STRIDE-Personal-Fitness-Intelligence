"use client";

import { useEffect, useState } from "react";
import { Badge, Button, LoadingState, Panel } from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import { formatDuration } from "@/lib/utils/units";

type StepTarget = {
  type: string;
  min: number | null;
  max: number | null;
  zone: number | null;
  unit: string | null;
  priority: string;
};

type WorkoutStep = {
  type: string;
  durationType: string;
  durationValue: number | null;
  target: StepTarget | null;
  instruction: string | null;
  repeatCount?: number | null;
  steps?: WorkoutStep[];
};

type Preview = {
  type: string;
  name: string;
  steps: WorkoutStep[];
  plannedDistanceMeters: number | null;
  plannedDurationSeconds: number | null;
  prescription: {
    pace: {
      available: boolean;
      minSecPerKm: number | null;
      maxSecPerKm: number | null;
      confidence: string;
      reasoningCode: string;
    };
    heartRate: {
      available: boolean;
      zone: number | null;
      zoneLabel: string | null;
      minBpm: number | null;
      maxBpm: number | null;
    };
    decisionGate: {
      allowed: boolean;
      blockedReason: string | null;
    };
    dataSufficiency: string;
    limitations: string[];
  };
  validation: Array<{ code: string; message: string }>;
};

function formatPace(sec: number | null) {
  if (sec == null) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}/km`;
}

function formatStepDuration(step: WorkoutStep) {
  if (step.durationType === "time" && step.durationValue != null) {
    return formatDuration(step.durationValue);
  }
  if (step.durationType === "distance" && step.durationValue != null) {
    return `${(step.durationValue / 1000).toFixed(1)} km`;
  }
  if (step.type === "repeat") return `×${step.repeatCount ?? 1}`;
  return "—";
}

function formatTarget(target: StepTarget | null) {
  if (!target) return "Bebas";
  if (target.type === "pace") {
    return `${formatPace(target.min)}–${formatPace(target.max)}`;
  }
  if (target.type === "hr_range") {
    return `${target.min}–${target.max} bpm`;
  }
  if (target.type === "hr_zone") {
    return `Zona ${target.zone}`;
  }
  return "Bebas";
}

function uiLabel(value: string) {
  const labels: Record<string, string> = {
    sufficient: "cukup",
    limited: "terbatas",
    insufficient: "belum cukup",
    warmup: "pemanasan",
    cooldown: "pendinginan",
    repeat: "pengulangan",
    run: "lari",
    recovery: "pemulihan",
    rest: "istirahat",
  };
  return labels[value] ?? value.replaceAll("_", " ");
}

function StepList({ steps, depth = 0 }: { steps: WorkoutStep[]; depth?: number }) {
  return (
    <ul className={depth ? "mt-2 space-y-1 border-l border-[var(--border)] pl-3" : "space-y-2"}>
      {steps.map((step, index) => (
        <li key={`${step.type}-${index}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold capitalize">
              {step.instruction ?? uiLabel(step.type)}
            </span>
            <span className="metric-figure text-xs text-[var(--muted)]">
              {formatStepDuration(step)} · {formatTarget(step.target)}
            </span>
          </div>
          {step.type === "repeat" && step.steps?.length ? (
            <StepList steps={step.steps} depth={depth + 1} />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function WorkoutPreviewPanel(props: {
  workoutType: string;
  sessionDate: string;
  goalId?: string;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPreview(null);
    setError(null);
    setSavedId(null);
    setSyncNote(null);
    void (async () => {
      try {
        const data = await apiGet<Preview>(
          `/api/v1/workouts?preview=1&type=${encodeURIComponent(props.workoutType)}&date=${encodeURIComponent(props.sessionDate)}`,
          { cache: "no-store" }
        );
        if (!cancelled) setPreview(data);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Gagal memuat latihan");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.workoutType, props.sessionDate]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const created = await apiSend<{ _id: string }>("/api/v1/workouts", "POST", {
        type: props.workoutType,
        sessionDate: props.sessionDate,
        fitnessGoalId: props.goalId,
      });
      setSavedId(created._id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan");
    } finally {
      setBusy(false);
    }
  }

  async function syncGarmin() {
    if (!savedId) return;
    setBusy(true);
    try {
      const result = await apiSend<{ message?: string; blocked?: boolean }>(
        `/api/v1/workouts/${savedId}/sync`,
        "POST",
        {}
      );
      setSyncNote(
        result.message ??
          "Pengiriman latihan ke Garmin diblokir pada Personal API."
      );
    } catch (e) {
      setSyncNote(e instanceof Error ? e.message : "Sinkronisasi gagal");
    } finally {
      setBusy(false);
    }
  }

  async function exportWorkout() {
    if (!savedId) return;
    setBusy(true);
    setExportNote(null);
    try {
      const payload = await apiGet<unknown>(
        `/api/v1/workouts/${savedId}/export`,
        { cache: "no-store" }
      );
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stride-workout-${savedId}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setExportNote(
        "JSON stride.workout.v1 berhasil diekspor — penulisan Personal API tetap diblokir."
      );
    } catch (e) {
      setExportNote(e instanceof Error ? e.message : "Ekspor gagal");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="mt-4 border-[var(--accent)]/40">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="section-label">Latihan terstruktur</p>
          <h3 className="mt-1 text-lg font-bold">
            {preview?.name ?? `${props.workoutType} · ${props.sessionDate}`}
          </h3>
        </div>
        <Button variant="ghost" onClick={props.onClose}>
          Tutup
        </Button>
      </div>

      {error ? (
        <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>
      ) : null}
      {!preview && !error ? <LoadingState label="Menyusun latihan…" /> : null}

      {preview ? (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge
              tone={
                preview.prescription.decisionGate.allowed ? "accent" : "warning"
              }
            >
              {preview.prescription.decisionGate.allowed
                ? "Keputusan disetujui"
                : "Keputusan diblokir"}
            </Badge>
            <Badge>Data {uiLabel(preview.prescription.dataSufficiency)}</Badge>
            {preview.prescription.pace.available ? (
              <Badge tone="accent">
                Pace {formatPace(preview.prescription.pace.minSecPerKm)}–
                {formatPace(preview.prescription.pace.maxSecPerKm)}
              </Badge>
            ) : (
              <Badge tone="warning">Pace tidak tersedia</Badge>
            )}
            {preview.prescription.heartRate.available ? (
              <Badge>
                HR{" "}
                {preview.prescription.heartRate.zoneLabel ??
                  `Z${preview.prescription.heartRate.zone}`}{" "}
                {preview.prescription.heartRate.minBpm != null
                  ? `(${preview.prescription.heartRate.minBpm}–${preview.prescription.heartRate.maxBpm})`
                  : ""}
              </Badge>
            ) : (
              <Badge tone="warning">HR tidak tersedia</Badge>
            )}
          </div>

          {preview.prescription.decisionGate.blockedReason ? (
            <p className="mt-2 text-sm text-[var(--warning)]">
              {preview.prescription.decisionGate.blockedReason}
            </p>
          ) : null}

          <div className="mt-4">
            <StepList steps={preview.steps} />
          </div>

          {preview.prescription.limitations.length ? (
            <ul className="mt-3 space-y-1 text-xs text-[var(--muted)]">
              {preview.prescription.limitations.map((line) => (
                <li key={line}>• {line}</li>
              ))}
            </ul>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => void save()} disabled={busy || !!savedId}>
              {savedId ? "Tersimpan" : busy ? "Menyimpan…" : "Simpan latihan"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => void syncGarmin()}
              disabled={busy || !savedId}
            >
              Sinkronkan ke Garmin
            </Button>
            <Button
              variant="ghost"
              onClick={() => void exportWorkout()}
              disabled={busy || !savedId}
            >
              Ekspor JSON
            </Button>
          </div>
          {syncNote ? (
            <p className="mt-2 text-xs text-[var(--muted)]">{syncNote}</p>
          ) : null}
          {exportNote ? (
            <p className="mt-2 text-xs text-[var(--muted)]">{exportNote}</p>
          ) : null}
          {!syncNote && !exportNote ? (
            <p className="mt-2 text-xs text-[var(--muted)]">
              Pengiriman ke Garmin diblokir pada Personal API. Ekspor JSON untuk impor
              manual; penyimpanan tetap menyimpan latihan terstruktur di STRIDE.
            </p>
          ) : null}
        </>
      ) : null}
    </Panel>
  );
}
