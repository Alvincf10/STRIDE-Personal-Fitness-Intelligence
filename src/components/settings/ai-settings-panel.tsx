"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Input,
  LoadingState,
  Panel,
} from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";

type Usage = {
  date: string;
  requestCount: number;
  failedCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  dailyTokenLimit: number | null;
  remainingTokens: number | null;
  limitReached: boolean;
};

type AISettings = {
  provider: "deepseek";
  enabled: boolean;
  model: string;
  baseUrl: string | null;
  language: "id" | "en";
  dailyTokenLimit: number | null;
  hasApiKey: boolean;
  apiKeySource: "stored" | "env" | "none";
  maskedApiKey: string | null;
  lastTestedAt: string | null;
  lastTestStatus: "success" | "failed" | null;
  lastTestError: string | null;
  updatedAt: string;
  usage: Usage;
};

export function AISettingsPanel() {
  const [settings, setSettings] = useState<AISettings | null>(null);
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [dailyTokenLimit, setDailyTokenLimit] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function apply(next: AISettings) {
    setSettings(next);
    setModel(next.model);
    setBaseUrl(next.baseUrl ?? "");
    setDailyTokenLimit(
      next.dailyTokenLimit != null ? String(next.dailyTokenLimit) : ""
    );
    setEnabled(next.enabled);
  }

  async function refresh() {
    const next = await apiGet<AISettings>("/api/v1/ai/settings");
    apply(next);
    return next;
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await apiGet<AISettings>("/api/v1/ai/settings");
        if (!cancelled) apply(next);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat pengaturan AI");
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

  async function persistSettings(options?: { requireApiKey?: boolean }) {
    const trimmedKey = apiKey.trim();
    if (options?.requireApiKey && !trimmedKey && !settings?.hasApiKey) {
      throw new Error(
        "Tempelkan kunci API Command Code terlebih dahulu, lalu simpan atau uji koneksi."
      );
    }
    const next = await apiSend<AISettings>("/api/v1/ai/settings", "PUT", {
      enabled,
      model,
      baseUrl: baseUrl.trim() ? baseUrl.trim() : null,
      language: "id",
      dailyTokenLimit: dailyTokenLimit ? Number(dailyTokenLimit) : null,
      ...(trimmedKey ? { apiKey: trimmedKey } : {}),
    });
    apply(next);
    if (trimmedKey) setApiKey("");
    return next;
  }

  async function save() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const hadKeyInForm = Boolean(apiKey.trim());
      await persistSettings();
      setMessage(
        hadKeyInForm
          ? "Pengaturan AI disimpan. Uji koneksi untuk memverifikasi kunci baru."
          : "Pengaturan AI disimpan."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat menyimpan pengaturan AI");
    } finally {
      setBusy(false);
    }
  }

  async function testConnection() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      // Persist form values first so a typed-but-unsaved key is actually tested.
      await persistSettings({ requireApiKey: true });
      const result = await apiSend<{
        ok: boolean;
        model: string;
        latencyMs: number;
        message: string;
      }>("/api/v1/ai/test", "POST");
      setMessage(`Koneksi berhasil. (${result.model}, ${result.latencyMs} ms)`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pengujian koneksi gagal");
      await refresh().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!window.confirm("Hapus kunci API DeepSeek tersimpan dan nonaktifkan AI?")) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      apply(await apiSend<AISettings>("/api/v1/ai/disconnect", "POST"));
      setMessage("Kredensial AI dihapus dan AI dinonaktifkan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat memutuskan koneksi AI");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState />;

  const usage = settings?.usage;
  const usedShare =
    usage?.dailyTokenLimit && usage.dailyTokenLimit > 0
      ? Math.min(100, Math.round((usage.totalTokens / usage.dailyTokenLimit) * 100))
      : null;

  return (
    <Panel hero>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">AI (DeepSeek)</h2>
        <Badge tone={settings?.enabled ? "accent" : "neutral"}>
          {settings?.enabled ? "aktif" : "nonaktif"}
        </Badge>
        <Badge>
          {settings?.hasApiKey
            ? `kunci: ${
                settings.apiKeySource === "stored" ? "tersimpan" : "env"
              }`
            : "tidak ada kunci API"}
        </Badge>
        {settings?.lastTestStatus ? (
          <Badge tone={settings.lastTestStatus === "success" ? "accent" : "danger"}>
            pengujian terakhir:{" "}
            {settings.lastTestStatus === "success" ? "berhasil" : "gagal"}
          </Badge>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Dirutekan melalui API Penyedia Command Code dengan model DeepSeek. Kunci
        dienkripsi di sisi server dan tidak pernah dikirim ke peramban. Fitur AI
        tetap berfungsi secara terbatas saat penyedia tidak tersedia.
      </p>

      {error ? (
        <p className="mt-3 rounded-[0.75rem] border border-[var(--danger)]/40 px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-3 text-xs font-medium text-[var(--accent)]" role="status">
          {message}
        </p>
      ) : null}
      {settings?.lastTestError && settings.lastTestError !== error ? (
        <p className="mt-2 text-xs text-[var(--danger)]">
          {settings.lastTestError}
        </p>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span className="text-[var(--muted)]">Penyedia</span>
          <Input value="Command Code → DeepSeek" readOnly aria-label="Penyedia" />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-[var(--muted)]">Model</span>
          <Input
            value={model}
            onChange={(event) => setModel(event.target.value)}
            placeholder="deepseek/deepseek-v4-flash"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-[var(--muted)]">URL dasar</span>
          <Input
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://api.commandcode.ai/provider/v1"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-[var(--muted)]">Bahasa respons</span>
          <Input value="Bahasa Indonesia" readOnly aria-label="Bahasa respons" />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-[var(--muted)]">Batas token harian (opsional)</span>
          <Input
            type="number"
            min={1}
            step="1000"
            value={dailyTokenLimit}
            onChange={(event) => setDailyTokenLimit(event.target.value)}
            placeholder="Tanpa batas"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-[var(--muted)]">
            Kunci API {settings?.hasApiKey ? "(kosongkan untuk mempertahankan kunci tersimpan)" : ""}
          </span>
          <Input
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={
              settings?.hasApiKey
                ? "•••••••••••••••• (tersimpan — tempel untuk mengganti)"
                : "Tempel kunci API Command Code (CMD_API_KEY)"
            }
            autoComplete="new-password"
          />
        </label>
      </div>

      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          className="h-4 w-4 accent-[var(--accent)]"
        />
        <span>Aktifkan AI Coach, ulasan mingguan, dan usulan adaptif</span>
      </label>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => void save()} disabled={busy}>
          {busy ? "Memproses…" : "Simpan pengaturan AI"}
        </Button>
        <Button variant="ghost" onClick={() => void testConnection()} disabled={busy}>
          Uji koneksi
        </Button>
        <Button variant="danger" onClick={() => void disconnect()} disabled={busy}>
          Putuskan koneksi
        </Button>
      </div>

      {usage ? (
        <div className="mt-5 rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-3">
          <p className="section-label">Penggunaan hari ini ({usage.date})</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-4">
            <div>
              <p className="metric-figure text-lg font-bold">
                {usage.totalTokens.toLocaleString("id-ID")}
              </p>
              <p className="text-[0.65rem] text-[var(--muted)]">token</p>
            </div>
            <div>
              <p className="metric-figure text-lg font-bold">{usage.requestCount}</p>
              <p className="text-[0.65rem] text-[var(--muted)]">permintaan</p>
            </div>
            <div>
              <p className="metric-figure text-lg font-bold">{usage.failedCount}</p>
              <p className="text-[0.65rem] text-[var(--muted)]">gagal</p>
            </div>
            <div>
              <p className="metric-figure text-lg font-bold">
                {usage.dailyTokenLimit == null
                  ? "∞"
                  : usage.remainingTokens?.toLocaleString("id-ID")}
              </p>
              <p className="text-[0.65rem] text-[var(--muted)]">token tersisa</p>
            </div>
          </div>
          {usedShare != null ? (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--border)]">
              <div
                className={`h-full ${
                  usedShare >= 90 ? "bg-[var(--danger)]" : "bg-[var(--accent)]"
                }`}
                style={{ width: `${usedShare}%` }}
              />
            </div>
          ) : null}
          {usage.limitReached ? (
            <p className="mt-2 text-xs text-[var(--danger)]">
              Batas token harian tercapai. AI beralih ke ringkasan deterministik.
            </p>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
