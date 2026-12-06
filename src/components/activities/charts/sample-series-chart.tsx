"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ActivitySample } from "@/components/activities/types";
import { formatPace } from "@/lib/utils/units";

function downsample<T>(items: T[], maxPoints: number): T[] {
  if (items.length <= maxPoints) return items;
  const step = Math.ceil(items.length / maxPoints);
  const out: T[] = [];
  for (let i = 0; i < items.length; i += step) out.push(items[i]);
  const last = items[items.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

function paceLabel(sec: number | null | undefined) {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return "—";
  return formatPace(sec, "min/km").replace(" min/km", "");
}

type ChartPoint = {
  i: number;
  label: string;
  pace?: number | null;
  hr?: number | null;
  elev?: number | null;
};

function toPoints(samples: ActivitySample[], maxPoints = 120): ChartPoint[] {
  return downsample(samples, maxPoints).map((s, i) => ({
    i,
    label: new Date(s.timestamp).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }),
    pace:
      typeof s.paceSecPerKm === "number" && Number.isFinite(s.paceSecPerKm)
        ? s.paceSecPerKm
        : null,
    hr:
      typeof s.heartRateBpm === "number" && Number.isFinite(s.heartRateBpm)
        ? s.heartRateBpm
        : null,
    elev:
      typeof s.altitudeMeters === "number" && Number.isFinite(s.altitudeMeters)
        ? s.altitudeMeters
        : null,
  }));
}

const tooltipStyle = {
  background: "#15261E",
  border: "1px solid #243C31",
  borderRadius: 12,
  fontSize: 12,
};

export function PaceSeriesChart({
  samples,
  heightClass = "h-48 sm:h-56",
}: {
  samples: ActivitySample[];
  heightClass?: string;
}) {
  const data = toPoints(samples).filter((p) => p.pace != null);
  if (!data.length) return null;

  return (
    <div className={`${heightClass} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid stroke="#243C31" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            stroke="#8FA89A"
            fontSize={11}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            stroke="#8FA89A"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            reversed
            tickFormatter={(v) => paceLabel(Number(v))}
            width={48}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value) => [paceLabel(Number(value)), "Pace"]}
          />
          <Line
            type="monotone"
            dataKey="pace"
            stroke="#B8FF3C"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HrSeriesChart({
  samples,
  heightClass = "h-48 sm:h-56",
}: {
  samples: ActivitySample[];
  heightClass?: string;
}) {
  const data = toPoints(samples).filter((p) => p.hr != null);
  if (!data.length) return null;

  return (
    <div className={`${heightClass} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="hrFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B8FF3C" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#B8FF3C" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#243C31" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            stroke="#8FA89A"
            fontSize={11}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            stroke="#8FA89A"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value) => [`${Math.round(Number(value))} bpm`, "HR"]}
          />
          <Area
            type="monotone"
            dataKey="hr"
            stroke="#B8FF3C"
            strokeWidth={2}
            fill="url(#hrFill)"
            connectNulls={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ElevationSeriesChart({
  samples,
  heightClass = "h-44 sm:h-52",
}: {
  samples: ActivitySample[];
  heightClass?: string;
}) {
  const data = toPoints(samples).filter((p) => p.elev != null);
  if (!data.length) return null;

  return (
    <div className={`${heightClass} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="elevFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3D8F6A" stopOpacity={0.55} />
              <stop offset="100%" stopColor="#3D8F6A" stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#243C31" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            stroke="#8FA89A"
            fontSize={11}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            stroke="#8FA89A"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(v) => `${Math.round(Number(v))}`}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value) => [`${Math.round(Number(value))} m`, "Elev"]}
          />
          <Area
            type="monotone"
            dataKey="elev"
            stroke="#3D8F6A"
            strokeWidth={2}
            fill="url(#elevFill)"
            connectNulls={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Presentation-only sample aggregates — not authoritative Activity averages. */
export function summarizeSamples(samples: ActivitySample[] | undefined) {
  if (!samples?.length) return null;
  const hrs = samples
    .map((s) => s.heartRateBpm)
    .filter((v): v is number => typeof v === "number");
  const paces = samples
    .map((s) => s.paceSecPerKm)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const elevs = samples
    .map((s) => s.altitudeMeters)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return {
    count: samples.length,
    hrMin: hrs.length ? Math.min(...hrs) : null,
    hrMax: hrs.length ? Math.max(...hrs) : null,
    hrAvg: hrs.length
      ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length)
      : null,
    paceBest: paces.length ? Math.min(...paces) : null,
    paceMedian: paces.length
      ? [...paces].sort((a, b) => a - b)[Math.floor(paces.length / 2)]
      : null,
    elevMin: elevs.length ? Math.min(...elevs) : null,
    elevMax: elevs.length ? Math.max(...elevs) : null,
    hasPace: paces.length > 0,
    hasHr: hrs.length > 0,
    hasElev: elevs.length > 0,
  };
}
