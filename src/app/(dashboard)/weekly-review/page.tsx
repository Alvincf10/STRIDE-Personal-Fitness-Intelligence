"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  PageHeader,
  Panel,
} from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";

type EvidenceSnapshot = {
  id: string;
  label: string;
  value: number | string | null;
  unit?: string;
  source: string;
  detail?: string;
};

type WeeklyReviewContent = {
  summary: string;
  performanceAnalysis: string;
  trainingLoadAnalysis: string;
  recoveryAnalysis: string;
  strengths: string[];
  improvementAreas: string[];
  nextWeekFocus: string[];
  evidenceIds: string[];
  limitations: string[];
};

type Report = {
  id: string;
  reportType: string;
  periodStart: string;
  periodEnd: string;
  content: WeeklyReviewContent;
  evidenceIds: string[];
  evidence: EvidenceSnapshot[];
  contextVersion: string;
  promptVersion: string;
  model: string;
  provider: string;
  language: string;
  status: string;
  validationErrors: string[];
  calculationEngineVersion?: string | null;
  provenance?: {
    calculationEngineVersion: string;
    dataCoverage?: {
      featuresReady: number;
      featuresPartial: number;
      featuresBlocked: number;
    };
  } | null;
  createdAt: string | null;
};

type GenerateResponse = {
  report: Report;
  cached: boolean;
  fallback: boolean;
  validationErrors: string[];
};

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatValue(evidence: EvidenceSnapshot) {
  if (evidence.value == null) return "—";
  const value =
    typeof evidence.value === "number"
      ? evidence.value.toLocaleString("id-ID", { maximumFractionDigits: 2 })
      : evidence.value;
  return `${value}${evidence.unit ? ` ${evidence.unit}` : ""}`;
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    ready: "siap",
    fallback: "cadangan",
    failed: "gagal",
    pending: "menunggu",
  };
  return labels[status] ?? status.replaceAll("_", " ");
}

function Section({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-3">
      <p className="section-label">{title}</p>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text)]">
        {body}
      </p>
    </div>
  );
}

function Bullets({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-3">
      <p className="section-label">{title}</p>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-[var(--text)]">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export default function WeeklyReviewPage() {
  const now = new Date();
  const [start, setStart] = useState(isoDay(new Date(now.getTime() - 6 * 86400000)));
  const [end, setEnd] = useState(isoDay(now));
  const [reports, setReports] = useState<Report[]>([]);
  const [selected, setSelected] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const result = await apiGet<{ reports: Report[]; latest: Report | null }>(
          "/api/v1/ai/reports/weekly"
        );
        if (cancelled) return;
        setReports(result.reports);
        setSelected(result.latest);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat laporan");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function generate(force: boolean) {
    setGenerating(true);
    setError(null);
    setNotice(null);
    setValidationErrors([]);
    try {
      const result = await apiSend<GenerateResponse>(
        "/api/v1/ai/reports/weekly/generate",
        "POST",
        { start, end, force }
      );
      setSelected(result.report);
      setReports((prev) => {
        const rest = prev.filter((report) => report.id !== result.report.id);
        return [result.report, ...rest].sort((a, b) =>
          b.periodEnd.localeCompare(a.periodEnd)
        );
      });
      setValidationErrors(result.validationErrors);
      if (result.cached) {
        setNotice("Ulasan tersimpan untuk periode ini telah dimuat.");
      } else if (result.fallback) {
        setNotice(
          "AI tidak tersedia atau responsnya gagal divalidasi. Ringkasan deterministik STRIDE ditampilkan."
        );
      } else {
        setNotice("Ulasan mingguan berhasil dibuat.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat membuat ulasan");
    } finally {
      setGenerating(false);
    }
  }

  const content = selected?.content;

  return (
    <div>
      <PageHeader
        eyebrow="Ulasan Mingguan"
        title="Minggu Anda, dijelaskan"
        description="AI menafsirkan metrik STRIDE Anda untuk periode 7 hari yang dipilih. Setiap angka berasal dari analitik; data yang tidak tersedia tetap disebutkan."
        actions={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={() => void generate(false)} disabled={generating}>
              {generating ? "Membuat…" : "Buat ulasan"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => void generate(true)}
              disabled={generating}
            >
              Buat ulang
            </Button>
          </div>
        }
      />

      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}
      {notice ? (
        <p className="mb-4 text-sm font-medium text-[var(--accent)]" role="status">
          {notice}
        </p>
      ) : null}
      {validationErrors.length ? (
        <div className="mb-4 rounded-[1rem] border border-[var(--warning)]/40 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--warning)]">
            Catatan validasi
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[var(--muted)]">
            {validationErrors.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <Panel className="mb-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="block space-y-1 text-sm">
            <span className="text-[var(--muted)]">Awal periode</span>
            <Input
              type="date"
              value={start}
              onChange={(event) => setStart(event.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-[var(--muted)]">Akhir periode</span>
            <Input
              type="date"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
            />
          </label>
          <p className="text-xs text-[var(--muted)] sm:pb-2">
            Maksimal 14 hari per ulasan. Dibandingkan dengan 7 hari sebelumnya.
          </p>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <Panel className="h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Ulasan tersimpan</h2>
            <Badge>{reports.length}</Badge>
          </div>
          {reports.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--muted)]">
              Belum ada ulasan tersimpan.
            </p>
          ) : (
            <ul className="mt-3 space-y-1">
              {reports.map((report) => (
                <li key={report.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(report);
                      setValidationErrors(report.validationErrors);
                      setNotice(null);
                    }}
                    className={`w-full rounded-[0.75rem] px-2.5 py-2 text-left text-xs font-medium transition ${
                      selected?.id === report.id
                        ? "bg-[var(--accent)] text-[#07140F]"
                        : "text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                    }`}
                  >
                    <span className="block">
                      {report.periodStart.slice(0, 10)} →{" "}
                      {report.periodEnd.slice(0, 10)}
                    </span>
                    <span className="mt-1 block text-[0.65rem] opacity-80">
                      {statusLabel(report.status)}
                      {report.createdAt
                        ? ` · ${new Date(report.createdAt).toLocaleDateString("id-ID")}`
                        : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-3">
          {!selected || !content ? (
            <EmptyState
              title="Belum ada ulasan dipilih"
              body="Pilih periode dan buat ulasan mingguan. AI bersifat opsional; jika gagal, Anda tetap mendapatkan ringkasan deterministik."
            />
          ) : (
            <>
              <Panel hero>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={selected.status === "ready" ? "accent" : "warning"}>
                    {statusLabel(selected.status)}
                  </Badge>
                  <Badge>
                    {selected.periodStart.slice(0, 10)} →{" "}
                    {selected.periodEnd.slice(0, 10)}
                  </Badge>
                  <Badge>{selected.model}</Badge>
                  <Badge>instruksi v{selected.promptVersion}</Badge>
                  <Badge>konteks v{selected.contextVersion}</Badge>
                  {selected.calculationEngineVersion ||
                  selected.provenance?.calculationEngineVersion ? (
                    <Badge>
                      kalkulasi v
                      {selected.calculationEngineVersion ??
                        selected.provenance?.calculationEngineVersion}
                    </Badge>
                  ) : null}
                </div>
                {selected.provenance?.dataCoverage ? (
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    Asal data dibekukan saat pembuatan · fitur siap{" "}
                    {selected.provenance.dataCoverage.featuresReady} · sebagian{" "}
                    {selected.provenance.dataCoverage.featuresPartial} · terhambat{" "}
                    {selected.provenance.dataCoverage.featuresBlocked}
                  </p>
                ) : null}
                <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
                  {content.summary}
                </h2>
                {selected.status === "fallback" ? (
                  <p className="mt-2 text-xs text-[var(--warning)]">
                    Ringkasan deterministik dari analitik STRIDE — bukan interpretasi
                    AI.
                  </p>
                ) : null}
              </Panel>

              <Section title="Progres performa" body={content.performanceAnalysis} />
              <Section title="Beban latihan" body={content.trainingLoadAnalysis} />
              <Section title="Pemulihan" body={content.recoveryAnalysis} />

              <div className="grid gap-3 md:grid-cols-2">
                <Bullets title="Kekuatan" items={content.strengths} />
                <Bullets title="Area yang perlu ditingkatkan" items={content.improvementAreas} />
              </div>

              <Bullets title="Fokus minggu depan" items={content.nextWeekFocus} />

              {content.limitations.length ? (
                <div className="rounded-[1rem] border border-[var(--warning)]/40 px-4 py-3">
                  <p className="section-label text-[var(--warning)]">Keterbatasan</p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--muted)]">
                    {content.limitations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {selected.evidence.length ? (
                <details className="card-surface p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-[var(--accent)]">
                    Referensi data ({selected.evidence.length})
                  </summary>
                  <ul className="mt-3 space-y-1">
                    {selected.evidence.map((evidence) => (
                      <li
                        key={evidence.id}
                        className="flex flex-wrap justify-between gap-2 rounded-[0.6rem] border border-[var(--border)]/70 px-3 py-1.5 text-xs"
                      >
                        <span className="text-[var(--muted)]">
                          {evidence.label} · {evidence.source}
                        </span>
                        <span className="metric-figure font-semibold">
                          {formatValue(evidence)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
