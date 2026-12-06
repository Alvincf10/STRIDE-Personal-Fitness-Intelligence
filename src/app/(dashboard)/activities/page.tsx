"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RunCard } from "@/components/running/run-card";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/shared/ui";
import { apiGet, peekApiCache } from "@/lib/client/api";

type Activity = {
  _id: string;
  activityName?: string;
  startedAt: string;
  distanceMeters?: number;
  durationSeconds?: number;
  averagePaceSecPerKm?: number;
  averageHeartRateBpm?: number;
};

const ACTIVITIES_PATH = "/api/v1/activities?type=running&limit=50";

export default function RunningPage() {
  const cached = peekApiCache<{ items: Activity[] }>(ACTIVITIES_PATH);
  const [items, setItems] = useState<Activity[]>(() => cached?.items ?? []);
  const [loading, setLoading] = useState(() => cached === undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const hadCache = peekApiCache(ACTIVITIES_PATH) !== undefined;
        const data = await apiGet<{ items: Activity[] }>(
          ACTIVITIES_PATH,
          hadCache ? { cache: "reload" } : undefined
        );
        if (!cancelled) setItems(data.items);
      } catch (err) {
        if (!cancelled && peekApiCache(ACTIVITIES_PATH) === undefined) {
          setError(err instanceof Error ? err.message : "Gagal memuat aktivitas lari");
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

  return (
    <div>
      <PageHeader
        eyebrow="Aktivitas Saya"
        title="Setiap langkah, tersimpan"
        description="Jarak, pace, waktu, dan detak jantung dari aktivitas Garmin Anda. Label ringan / sedang / intens menggunakan HR rata-rata jika tersedia."
        actions={
          <Link href="/activities/compare">
            <Button variant="ghost">Bandingkan lari</Button>
          </Link>
        }
      />
      {loading && items.length === 0 ? (
        <LoadingState label="Memuat aktivitas lari Anda…" />
      ) : null}
      {error && items.length === 0 ? <ErrorState message={error} /> : null}
      {items.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((a) => (
            <RunCard
              key={a._id}
              id={a._id}
              name={a.activityName}
              startedAt={a.startedAt}
              distanceMeters={a.distanceMeters}
              durationSeconds={a.durationSeconds}
              averagePaceSecPerKm={a.averagePaceSecPerKm}
              averageHeartRateBpm={a.averageHeartRateBpm}
            />
          ))}
        </div>
      ) : !loading && !error ? (
        <EmptyState
          title="Belum ada aktivitas lari"
          body="Setelah sinkronisasi Garmin berhasil, aktivitas Anda akan tampil di sini sebagai kartu."
        />
      ) : null}
    </div>
  );
}
