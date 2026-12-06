"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  ErrorState,
  Input,
  LoadingState,
  PageHeader,
  Panel,
  Select,
} from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import { AISettingsPanel } from "@/components/settings/ai-settings-panel";
import { HrZonesEditor } from "@/components/settings/hr-zones-editor";

type Settings = {
  timezone: string;
  distanceUnit: "km" | "mi";
  paceUnit: "min/km" | "min/mi";
  weeklyDistanceGoalKm?: number;
};

type GarminStatus = {
  status: string;
  lastSuccessfulSyncAt: string | null;
};

type SyncStatus = {
  lastSuccessfulSyncAt: string | null;
  last: {
    status: string;
    sanitizedErrorMessage?: string | null;
  } | null;
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [garmin, setGarmin] = useState<GarminStatus | null>(null);
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const [s, g, sy] = await Promise.all([
      apiGet<Settings>("/api/v1/settings"),
      apiGet<GarminStatus>("/api/v1/garmin/status"),
      apiGet<SyncStatus>("/api/v1/sync/status"),
    ]);
    setSettings(s);
    setGarmin(g);
    setSync(sy);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        await refresh();
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat pengaturan");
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

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    setMessage(null);
    try {
      const updated = await apiSend<Settings>("/api/v1/settings", "PATCH", {
        timezone: settings.timezone,
        distanceUnit: settings.distanceUnit,
        paceUnit: settings.paceUnit,
        weeklyDistanceGoalKm: settings.weeklyDistanceGoalKm ?? null,
      });
      setSettings(updated);
      setMessage("Preferensi berhasil disimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    }
  }

  async function connectGarmin(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await apiSend("/api/v1/garmin/connect", "POST", { apiKey });
      setApiKey("");
      await refresh();
      setMessage("Kredensial Garmin disimpan secara terenkripsi. Selanjutnya, uji koneksi.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghubungkan");
    }
  }

  async function testConnection() {
    setMessage(null);
    setError(null);
    try {
      await apiSend("/api/v1/garmin/test", "POST");
      setMessage("Koneksi berfungsi dengan baik.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pengujian gagal");
      await refresh();
    }
  }

  async function disconnect() {
    await apiSend("/api/v1/garmin/disconnect", "DELETE");
    await refresh();
    setMessage("Garmin terputus. Kredensial tersimpan telah dihapus.");
  }

  async function syncNow() {
    setMessage(null);
    setError(null);
    try {
      await apiSend("/api/v1/sync/activities", "POST");
      setMessage(
        "Sinkronisasi aktivitas masuk antrean (semua jenis aktivitas Garmin untuk multiolahraga)."
      );
      setTimeout(() => {
        void refresh();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sinkronisasi gagal");
    }
  }

  async function syncHealth() {
    setMessage(null);
    setError(null);
    try {
      await apiSend("/api/v1/sync/health", "POST");
      setMessage("Sinkronisasi kesehatan masuk antrean (Body Battery, stres, tidur, langkah).");
      setTimeout(() => {
        void refresh();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sinkronisasi kesehatan gagal");
    }
  }

  async function parseStoredFits() {
    setMessage(null);
    setError(null);
    try {
      const result = await apiSend<{
        attempted: number;
        parsed: number;
        failed: number;
      }>("/api/v1/fit/parse", "POST", { all: true, limit: 50 });
      setMessage(
        `Penguraian FIT: ${result.parsed}/${result.attempted} berhasil${
          result.failed ? ` · ${result.failed} gagal` : ""
        }.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Penguraian FIT gagal");
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Profil & Pengaturan"
        title="Sesuaikan dengan kebutuhan Anda"
        description="Koneksi Garmin, HR zones, zona waktu, satuan, dan kontrol sinkronisasi."
      />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}
      {message ? (
        <p className="mb-4 text-sm font-medium text-[var(--accent)]" role="status">
          {message}
        </p>
      ) : null}

      {settings ? (
        <div className="space-y-4">
          <Panel>
            <h2 className="text-lg font-bold">Kualitas Data</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Kebaruan sinkronisasi, cakupan metrik, dan analisis yang siap digunakan.
            </p>
            <Link
              href="/data-quality"
              className="mt-3 inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-[var(--border)] px-4 text-sm font-semibold text-[var(--accent)]"
            >
              Buka Pusat Kualitas Data
            </Link>
          </Panel>

          <AISettingsPanel />

          <Panel hero>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">Koneksi Garmin</h2>
              <Badge
                tone={
                  garmin?.status === "connected"
                    ? "accent"
                    : garmin?.status === "error" || garmin?.status === "expired"
                      ? "danger"
                      : "neutral"
                }
              >
                {garmin?.status === "connected"
                  ? "terhubung"
                  : garmin?.status === "error"
                    ? "galat"
                    : garmin?.status === "expired"
                      ? "kedaluwarsa"
                      : garmin?.status ?? "tidak diketahui"}
              </Badge>
            </div>
            <p className="text-sm text-[var(--muted)]">
              Sinkronisasi terakhir yang berhasil:{" "}
              {sync?.lastSuccessfulSyncAt
                ? new Date(sync.lastSuccessfulSyncAt).toLocaleString("id-ID")
                : "Belum pernah"}
            </p>
            {sync?.last?.status === "failed" ? (
              <p className="mt-2 text-sm text-[var(--danger)]">
                {sync.last.sanitizedErrorMessage}
              </p>
            ) : null}

            <form className="mt-4 space-y-3" onSubmit={connectGarmin}>
              <label className="block space-y-1 text-sm">
                <span className="text-[var(--muted)]">Kunci API pribadi</span>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Disimpan terenkripsi"
                  required
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit">Simpan kredensial</Button>
                <Button type="button" variant="ghost" onClick={testConnection}>
                  Uji koneksi
                </Button>
                <Button type="button" variant="ghost" onClick={syncNow}>
                  Sinkronkan aktivitas
                </Button>
                <Button type="button" variant="ghost" onClick={syncHealth}>
                  Sinkronkan kesehatan
                </Button>
                <Button type="button" variant="ghost" onClick={parseStoredFits}>
                  Uraikan FIT tersimpan
                </Button>
                <Button type="button" variant="danger" onClick={disconnect}>
                  Putuskan koneksi
                </Button>
              </div>
            </form>
          </Panel>

          <Panel>
            <h2 className="mb-3 text-lg font-bold">Preferensi</h2>
            <form className="space-y-3" onSubmit={saveSettings}>
              <label className="block space-y-1 text-sm">
                <span className="text-[var(--muted)]">Zona waktu</span>
                <Input
                  value={settings.timezone}
                  onChange={(e) =>
                    setSettings({ ...settings, timezone: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="text-[var(--muted)]">Satuan jarak</span>
                <Select
                  value={settings.distanceUnit}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      distanceUnit: e.target.value as "km" | "mi",
                    })
                  }
                >
                  <option value="km">km</option>
                  <option value="mi">mi</option>
                </Select>
              </label>
              <label className="block space-y-1 text-sm">
                <span className="text-[var(--muted)]">Satuan pace</span>
                <Select
                  value={settings.paceUnit}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      paceUnit: e.target.value as "min/km" | "min/mi",
                    })
                  }
                >
                  <option value="min/km">min/km</option>
                  <option value="min/mi">min/mi</option>
                </Select>
              </label>
              <label className="block space-y-1 text-sm">
                <span className="text-[var(--muted)]">
                  Target jarak mingguan (km, opsional)
                </span>
                <Input
                  type="number"
                  min={1}
                  step="0.1"
                  value={settings.weeklyDistanceGoalKm ?? ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      weeklyDistanceGoalKm: e.target.value
                        ? Number(e.target.value)
                        : undefined,
                    })
                  }
                />
              </label>
              <Button type="submit">Simpan preferensi</Button>
            </form>
          </Panel>

          <HrZonesEditor />
        </div>
      ) : null}
    </div>
  );
}
