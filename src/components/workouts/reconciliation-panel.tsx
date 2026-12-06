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
      setError(e instanceof Error ? e.message : "Failed to load");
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
        `Scanned ${result.scannedSessions} sessions · ${result.completed} completed · ${result.needsReview} need review · ${result.missed} missed`
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scan failed");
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
      setError(e instanceof Error ? e.message : "Confirm failed");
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
      setError(e instanceof Error ? e.message : "Reject failed");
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
          <p className="section-label">Activity reconciliation</p>
          <h2 className="mt-1 text-xl font-bold">Plan vs Garmin runs</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Matches synced activities to planned sessions without changing Garmin
            data.
          </p>
        </div>
        <Button onClick={() => void runHistorical()} disabled={busy === "scan"}>
          {busy === "scan" ? "Scanning…" : "Scan history"}
        </Button>
      </div>

      {scanNote ? (
        <p className="mt-3 text-sm text-[var(--muted)]">{scanNote}</p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>
      ) : null}
      {loading ? <LoadingState label="Loading reconciliation…" /> : null}

      {!loading && review.length === 0 && recent.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--muted)]">
          No reconciliation records yet. Save workouts or run a history scan.
        </p>
      ) : null}

      {review.length ? (
        <div className="mt-4 space-y-3">
          <h3 className="text-sm font-bold">Needs review</h3>
          {review.map((row) => (
            <div
              key={row._id}
              className="rounded-[1rem] border border-[var(--warning)]/40 bg-[var(--surface)]/60 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="warning">needs review</Badge>
                <span className="text-sm font-semibold">
                  {row.sessionDate} · {row.plannedType.replaceAll("_", " ")}
                </span>
                <span className="metric-figure text-xs text-[var(--muted)]">
                  confidence {(row.confidence * 100).toFixed(0)}%
                </span>
              </div>
              {row.evaluation?.insight ? (
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {row.evaluation.insight}
                </p>
              ) : (
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Ambiguous or weak match — confirm only if this run completes the
                  session.
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  disabled={busy === row._id || !row.activityId}
                  onClick={() => void confirm(row._id, row.activityId)}
                >
                  Confirm match
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy === row._id}
                  onClick={() => void reject(row._id)}
                >
                  Reject
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {recent.length ? (
        <div className="mt-6 space-y-2">
          <h3 className="text-sm font-bold">Recent</h3>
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
                  {row.status}
                </Badge>
                <span>
                  {row.sessionDate} · {row.plannedType.replaceAll("_", " ")}
                </span>
              </div>
              <span className="text-xs text-[var(--muted)]">
                {row.evaluation?.status?.replaceAll("_", " ") ??
                  row.matchingMethod}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </Panel>
  );
}
