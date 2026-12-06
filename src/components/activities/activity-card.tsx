"use client";

import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import {
  extractActivityLocation,
  type ActivityListItem,
} from "@/components/activities/types";
import { Badge, IntensityBadge, Panel } from "@/components/shared/ui";
import { useLocale } from "@/lib/i18n";
import {
  formatDistance,
  formatDuration,
  formatPace,
} from "@/lib/utils/units";

/**
 * Activity list card — 2×2 metric grid (Distance / Pace / Duration / Avg HR)
 * so tablet widths never squeeze values into unreadable columns.
 */
export function ActivityCard({ activity }: { activity: ActivityListItem }) {
  const { locale, activities: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";
  const location = extractActivityLocation(activity.rawPayload ?? null);
  const started = new Date(activity.startedAt);
  const elevation =
    activity.elevationGainMeters != null
      ? `${Math.round(activity.elevationGainMeters)} ${t.meters}`
      : null;

  return (
    <Link href={`/activities/${activity._id}`} className="block min-w-0">
      <Panel className="pressable h-full hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-[var(--text)]">
              {activity.activityName || t.typeRunning}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {started.toLocaleString(dateLocale, {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            <p className="mt-1 flex items-center gap-1 text-xs text-[var(--muted)]">
              <MapPin className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
              <span className="truncate">
                {location ?? t.locationUnavailable}
                {elevation ? ` · ↑${elevation}` : ""}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <IntensityBadge
              averageHeartRateBpm={activity.averageHeartRateBpm}
            />
            <ChevronRight
              className="h-4 w-4 text-[var(--accent)]"
              aria-hidden
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
          <Metric
            label={t.distance}
            value={formatDistance(activity.distanceMeters, "km")}
          />
          <Metric
            label={t.pace}
            value={formatPace(activity.averagePaceSecPerKm, "min/km")}
          />
          <Metric
            label={t.duration}
            value={formatDuration(activity.durationSeconds)}
          />
          <Metric
            label={t.avgHr}
            value={
              activity.averageHeartRateBpm != null
                ? `${Math.round(activity.averageHeartRateBpm)} ${t.bpm}`
                : t.unavailable
            }
          />
        </div>

        <div className="mt-4">
          <Badge tone="accent">{t.openDetail}</Badge>
        </div>
      </Panel>
    </Link>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="section-label whitespace-nowrap">{label}</p>
      <p className="metric-figure mt-1 whitespace-nowrap text-lg font-bold tracking-tight">
        {value}
      </p>
    </div>
  );
}
