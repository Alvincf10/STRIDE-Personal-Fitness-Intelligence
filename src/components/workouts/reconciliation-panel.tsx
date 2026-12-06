"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, LoadingState, Panel } from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";

type ReconciliationRow = {
  _id: string;
  sessionDate: string;
  plannedType: string;
  plannedTitle?: string;
  status: string;
  confidence: number;
  matchingMethod?: string;
  activityId?: string | null;
  evaluation?: {
    status?: string;
    insight?: string | null;
    reasons?: string[];
  };
  plannedVsActual?: {
    distance?: { planned?: number | null; actual?: number | null };
    pace?: { planned?: number | null; actual?: number | null };
  };
  candidateActivityIds?: string[];
};

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    completed: "selesai",
    missed: "terlewat",
    rejected: "ditolak",
    matched: "cocok",
    needs_review: "perlu ditinjau",
  };
  return labels[status] ?? status.replaceAll("_", " ");
}

export function ReconciliationPanel() {
  const [rows, setRows] = useState<ReconciliationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanNote, setScanNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<ReconciliationRow[]>(
        "/api/v1/reconciliation?limit=40",
        { cache: "no-store" }
      );
      setRows(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runHistorical() {
    setBusy("scan");
    setScanNote(null);
    try {
      const result = await apiSend<{
        scannedSessions: number;
        completed: number;
        needsReview: number;
        missed: number;
      }>("/api/v1/reconciliation/historical", "POST", {});
      setScanNote(
        `Memindai ${result.scannedSessions} sesi · ${result.completed} selesai · ${result.needsReview} perlu ditinjau · ${result.missed} terlewat`
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pemindaian gagal");
    } finally {
      setBusy(null);
    }
  }

  async function confirm(id: string, activityId?: string | null) {
    setBusy(id);
    try {
      await apiSend(`/api/v1/reconciliation/${id}/confirm`, "POST", {
        activityId: activityId ?? undefined,
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Konfirmasi gagal");
    } finally {
      setBusy(null);
    }
  }

  async function reject(id: string) {
    setBusy(id);
    try {
      await apiSend(`/api/v1/reconciliation/${id}/reject`, "POST", {});
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Penolakan gagal");
    } finally {
      setBusy(null);
    }
  }

  const review = rows.filter((r) => r.status === "needs_review");
  const recent = rows.filter((r) => r.status !== "needs_review").slice(0, 12);

  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="section-label">Rekonsiliasi aktivitas</p>
          <h2 className="mt-1 text-xl font-bold">Rencana vs lari Garmin</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Mencocokkan aktivitas tersinkronisasi dengan sesi terencana tanpa mengubah
            data Garmin.
          </p>
        </div>
        <Button onClick={() => void runHistorical()} disabled={busy === "scan"}>
          {busy === "scan" ? "Memindai…" : "Pindai riwayat"}
        </Button>
      </div>

      {scanNote ? (
        <p className="mt-3 text-sm text-[var(--muted)]">{scanNote}</p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>
      ) : null}
      {loading ? <LoadingState label="Memuat rekonsiliasi…" /> : null}

      {!loading && review.length === 0 && recent.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--muted)]">
          Belum ada catatan rekonsiliasi. Simpan latihan atau pindai riwayat.
        </p>
      ) : null}

      {review.length ? (
        <div className="mt-4 space-y-3">
          <h3 className="text-sm font-bold">Perlu ditinjau</h3>
          {review.map((row) => (
            <div
              key={row._id}
              className="rounded-[1rem] border border-[var(--warning)]/40 bg-[var(--surface)]/60 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="warning">perlu ditinjau</Badge>
                <span className="text-sm font-semibold">
                  {row.sessionDate} · {row.plannedType.replaceAll("_", " ")}
                </span>
                <span className="metric-figure text-xs text-[var(--muted)]">
                  keyakinan {(row.confidence * 100).toFixed(0)}%
                </span>
              </div>
              {row.evaluation?.insight ? (
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {row.evaluation.insight}
                </p>
              ) : (
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Kecocokan ambigu atau lemah — konfirmasi hanya jika lari ini menyelesaikan
                  sesi tersebut.
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  disabled={busy === row._id || !row.activityId}
                  onClick={() => void confirm(row._id, row.activityId)}
                >
                  Konfirmasi kecocokan
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy === row._id}
                  onClick={() => void reject(row._id)}
                >
                  Tolak
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {recent.length ? (
        <div className="mt-6 space-y-2">
          <h3 className="text-sm font-bold">Terbaru</h3>
          {recent.map((row) => (
            <div
              key={row._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[0.75rem] border border-[var(--border)]/70 px-3 py-2 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  tone={
                    row.status === "completed"
                      ? "accent"
                      : row.status === "missed"
                        ? "warning"
                        : "neutral"
                  }
                >
                  {statusLabel(row.status)}
                </Badge>
                <span>
                  {row.sessionDate} · {row.plannedType.replaceAll("_", " ")}
                </span>
              </div>
              <span className="text-xs text-[var(--muted)]">
                {row.evaluation?.status
                  ? statusLabel(row.evaluation.status)
                  : row.matchingMethod
                    ? statusLabel(row.matchingMethod)
                    : null}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </Panel>
  );
}
