import type { CanonicalReadinessStatus } from "@/modules/data-quality/status";

/**
 * Actionable next steps for blocked/partial features (FR-068).
 * Observational only — never coaching advice (FR-070).
 */
export function actionForReadiness(input: {
  featureId: string;
  status: CanonicalReadinessStatus | string;
  missingMetrics: string[];
}): string | null {
  if (input.status === "ready") return null;

  if (input.status === "stale") {
    return "Sinkronkan ulang aktivitas dan kesehatan agar STRIDE memakai data Garmin yang segar.";
  }

  if (input.status === "unavailable" || input.status === "not_synced") {
    if (input.featureId.startsWith("daily") || input.featureId === "recovery" || input.featureId === "energy_timeline" || input.featureId === "daily_movement") {
      return "Jalankan sync kesehatan dari Pengaturan, lalu buka lagi Kualitas Data.";
    }
    return "Jalankan sync aktivitas dari Pengaturan (dan enrich/parse FIT jika sampel masih kurang).";
  }

  if (input.missingMetrics.some((m) => m.includes("hr_samples"))) {
    return "Enrich lari terbaru atau parse file FIT tersimpan agar sampel HR/pace tersedia.";
  }
  if (input.missingMetrics.some((m) => m.includes("hr_zone"))) {
    return "Sinkronkan lari yang punya ringkasan Garmin hrTimeInZone_*.";
  }
  if (input.missingMetrics.some((m) => m.startsWith("daily."))) {
    return "Sinkronkan data kesehatan; beberapa field wellness bisa tetap kosong di jalur Garmin Personal API ini.";
  }
  if (input.status === "partial" || input.status === "limited" || input.status === "insufficient") {
    return "Terus sync; cakupan masih tipis sampai lebih banyak hari/lari valid masuk ke STRIDE.";
  }
  if (input.status === "invalid") {
    return "Periksa error sync terbaru di halaman ini, lalu coba sync lagi.";
  }
  return "Tinjau metrik yang hilang di bawah, lalu sync data Garmin yang sesuai.";
}
