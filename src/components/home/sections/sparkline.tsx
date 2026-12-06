/** Tiny SVG sparkline from real numeric series — no invented points. */
export function Sparkline({
  values,
  className = "h-8 w-full",
}: {
  values: number[];
  className?: string;
}) {
  const usable = values.filter((v) => Number.isFinite(v));
  if (usable.length < 2) {
    return <div className={className} aria-hidden />;
  }
  const min = Math.min(...usable);
  const max = Math.max(...usable);
  const span = max - min || 1;
  const w = 100;
  const h = 28;
  const points = usable
    .map((v, i) => {
      const x = (i / (usable.length - 1)) * w;
      const y = h - ((v - min) / span) * (h - 4) - 2;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={className}
      preserveAspectRatio="none"
      aria-hidden
    >
      <polyline
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
