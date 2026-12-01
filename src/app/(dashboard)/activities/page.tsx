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
          setError(err instanceof Error ? err.message : "Failed to load runs");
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
        eyebrow="My Activities"
        title="Every step, saved"
        description="Distance, pace, time, and heart rate from your Garmin activities. Easy / moderate / intense labels use average HR when available."
        actions={
          <Link href="/activities/compare">
            <Button variant="ghost">Compare runs</Button>
          </Link>
        }
      />
      {loading && items.length === 0 ? (
        <LoadingState label="Loading your runs…" />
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
          title="No runs stored"
          body="After Garmin sync succeeds, your activities land here as cards."
        />
      ) : null}
    </div>
  );
}
