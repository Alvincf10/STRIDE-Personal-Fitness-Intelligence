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

const tooltipStyle = {
  background: "#15261E",
  border: "1px solid #243C31",
  borderRadius: 12,
  fontSize: 12,
};

type Point = { label: string; value: number | null };

function usable(data: Point[]) {
  return data.filter((d) => d.value != null && Number.isFinite(d.value));
}

export function MetricLineChart({
  data,
  heightClass = "h-48 sm:h-56",
  unit = "",
  area = false,
  valueFormatter,
}: {
  data: Point[];
  heightClass?: string;
  unit?: string;
  area?: boolean;
  valueFormatter?: (n: number) => string;
}) {
  const rows = usable(data).map((d) => ({
    label: d.label,
    value: d.value as number,
  }));
  if (rows.length < 2) return null;

  const fmt = (n: number) =>
    valueFormatter ? valueFormatter(n) : unit ? `${n}${unit}` : String(n);

  return (
    <div className={`${heightClass} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        {area ? (
          <AreaChart data={rows}>
            <defs>
              <linearGradient id="metricFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B8FF3C" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#B8FF3C" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#243C31" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" stroke="#8FA89A" fontSize={11} tickLine={false} minTickGap={24} />
            <YAxis stroke="#8FA89A" fontSize={11} tickLine={false} axisLine={false} width={44} />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(v) => [fmt(Number(v)), ""]}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#B8FF3C"
              strokeWidth={2}
              fill="url(#metricFill)"
            />
          </AreaChart>
        ) : (
          <LineChart data={rows}>
            <CartesianGrid stroke="#243C31" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" stroke="#8FA89A" fontSize={11} tickLine={false} minTickGap={24} />
            <YAxis stroke="#8FA89A" fontSize={11} tickLine={false} axisLine={false} width={44} />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(v) => [fmt(Number(v)), ""]}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#B8FF3C"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export function DualLoadChart({
  data,
  heightClass = "h-52 sm:h-60",
  atlLabel = "ATL",
  ctlLabel = "CTL",
}: {
  data: Array<{ label: string; atl: number; ctl: number }>;
  heightClass?: string;
  atlLabel?: string;
  ctlLabel?: string;
}) {
  if (data.length < 2) return null;
  return (
    <div className={`${heightClass} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid stroke="#243C31" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" stroke="#8FA89A" fontSize={11} tickLine={false} minTickGap={28} />
          <YAxis stroke="#8FA89A" fontSize={11} tickLine={false} axisLine={false} width={40} />
          <Tooltip contentStyle={tooltipStyle} />
          <Line type="monotone" dataKey="atl" name={atlLabel} stroke="#F0A020" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="ctl" name={ctlLabel} stroke="#B8FF3C" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
