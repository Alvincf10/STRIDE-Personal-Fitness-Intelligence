"use client";

export type MetricCarouselItem = {
  id: string;
  label: string;
  value: string;
  unit?: string;
  detail: string;
  available: boolean;
};

export function MetricCarousel({ items }: { items: MetricCarouselItem[] }) {
  const visible = items.filter(
    (item) => item.available || item.value === "Tidak tersedia"
  );
  if (!visible.length) {
    return (
      <p className="text-sm text-[var(--muted)]">
        Metrik utama akan muncul setelah sinkronisasi memuat data yang dapat
        digunakan.
      </p>
    );
  }

  return (
    <div
      className="metric-carousel -mx-4 flex gap-3 overflow-x-auto px-4 pb-1"
      role="list"
      aria-label="Metrik utama"
    >
      {visible.map((item) => (
        <article
          key={item.id}
          role="listitem"
          className="card-surface flex w-[11.5rem] shrink-0 flex-col justify-between p-4"
        >
          <p className="section-label">{item.label}</p>
          <p
            className={`metric-figure mt-3 text-3xl font-extrabold ${
              item.available ? "text-[var(--text)]" : "text-[var(--muted)]"
            }`}
          >
            {item.value}
            {item.available && item.unit ? (
              <span className="ml-1 text-sm font-semibold text-[var(--muted)]">
                {item.unit}
              </span>
            ) : null}
          </p>
          <p className="mt-2 text-xs leading-snug text-[var(--muted)]">
            {item.detail}
          </p>
        </article>
      ))}
    </div>
  );
}
