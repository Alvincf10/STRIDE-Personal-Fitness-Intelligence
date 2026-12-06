/**
 * Single primary next action for mobile Home (FR-MOB-003).
 * Uses existing API payloads only — no metric recalculation.
 */

export type NextActionInput = {
  decisionStatus?: string | null;
  featuresBlocked?: number;
  dqNextAction?: string | null;
  lastSuccessfulSyncAt?: string | null;
  latestActivityId?: string | null;
  latestActivityName?: string | null;
};

export type NextAction = {
  href: string;
  label: string;
  detail: string;
};

export function resolveHomeNextAction(input: NextActionInput): NextAction {
  const blocked = (input.featuresBlocked ?? 0) > 0;
  const insufficient = input.decisionStatus === "INSUFFICIENT_DATA";

  if (!input.lastSuccessfulSyncAt) {
    return {
      href: "/settings",
      label: "Sinkronkan Garmin",
      detail:
        "Hubungkan dan sinkronkan agar Beranda dapat menampilkan rekomendasi yang sesuai.",
    };
  }

  if (insufficient || blocked) {
    return {
      href: "/data-quality",
      label: "Buka Kualitas Data",
      detail:
        input.dqNextAction?.trim() ||
        "Atasi kendala sebelum menggunakan keputusan hari ini.",
    };
  }

  if (input.latestActivityId) {
    return {
      href: `/activities/${input.latestActivityId}`,
      label: "Tinjau lari terbaru",
      detail:
        input.latestActivityName?.trim() || "Buka aktivitas terbaru Anda.",
    };
  }

  return {
    href: "/performance",
    label: "Buka Performa",
    detail: "Lihat detail form, beban, dan zona saat Anda siap.",
  };
}
