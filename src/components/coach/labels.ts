const TRAINING_COPY: Record<string, string> = {
  "Rest or very easy spin": "Istirahat atau lakukan kayuhan sangat ringan",
  "Keep it easy today": "Berlatih ringan hari ini",
  "Recovery indicators need attention relative to your personal baselines. Prefer rest or an easy Zone 2 session.":
    "Indikator pemulihan perlu diperhatikan dibandingkan baseline pribadi Anda. Utamakan istirahat atau sesi Zona 2 yang ringan.",
  "Load says ease off": "Beban menunjukkan Anda perlu mengurangi intensitas",
  "STRIDE form (chronic − acute) is quite negative. Keep today easy or rest so fatigue can settle.":
    "Kondisi STRIDE (kronis − akut) cukup negatif. Berlatih ringan atau istirahat hari ini agar kelelahan mereda.",
  "You already trained today": "Anda sudah berlatih hari ini",
  "A run is already logged for today. Focus on fueling and sleep unless your plan explicitly stacks sessions.":
    "Aktivitas lari sudah tercatat hari ini. Fokus pada asupan energi dan tidur, kecuali rencana Anda secara khusus menjadwalkan sesi beruntun.",
  "Easy volume day": "Hari volume ringan",
  "Weekly volume rose past the review threshold versus last week. Keep intensity controlled.":
    "Volume mingguan meningkat melampaui ambang tinjauan dibandingkan minggu lalu. Jaga intensitas tetap terkendali.",
  "Rebuild Zone 2 share": "Bangun kembali proporsi Zona 2",
  "Recent zone summaries show limited Zone 2 time. Prioritize conversational aerobic work today.":
    "Ringkasan zona terbaru menunjukkan waktu Zona 2 yang terbatas. Utamakan latihan aerobik dengan intensitas percakapan hari ini.",
  "Ease back in": "Mulai kembali secara bertahap",
  "A few days since the last run. An easy aerobic session rebuilds consistency without stacking load.":
    "Sudah beberapa hari sejak lari terakhir. Sesi aerobik ringan membangun kembali konsistensi tanpa menumpuk beban.",
  "Long run window": "Waktu untuk lari jarak jauh",
  "Weekend slot favors aerobic endurance. Keep most of the run conversational.":
    "Akhir pekan cocok untuk melatih daya tahan aerobik. Pertahankan sebagian besar lari pada intensitas percakapan.",
  "Optional tempo stimulus": "Stimulus tempo opsional",
  "Recovery and STRIDE form look stable enough for a short tempo block. Optional, not required.":
    "Pemulihan dan kondisi STRIDE tampak cukup stabil untuk blok tempo singkat. Sesi ini opsional, bukan wajib.",
  "Steady easy run": "Lari ringan stabil",
  "Default aerobic day. Stay mostly in Zone 2 and leave room for the week ahead.":
    "Hari aerobik standar. Berlatih terutama di Zona 2 dan sisakan kapasitas untuk minggu ini.",
  "No recommendation": "Tidak ada rekomendasi",
  "Fix data quality blockers before STRIDE can recommend a session.":
    "Atasi kendala kualitas data sebelum STRIDE dapat merekomendasikan sesi.",
};

const RECOMMENDATION_LABELS: Record<string, { id: string; en: string }> = {
  REST: { id: "Istirahat", en: "Rest" },
  RECOVERY: { id: "Pemulihan", en: "Recovery" },
  EASY_RUN: { id: "Lari ringan", en: "Easy run" },
  LONG_RUN: { id: "Lari jarak jauh", en: "Long run" },
  TEMPO: { id: "Tempo", en: "Tempo" },
  INTERVAL: { id: "Interval", en: "Interval" },
  CROSS_TRAIN: { id: "Latihan silang", en: "Cross-train" },
  NO_RECOMMENDATION: { id: "Tidak ada rekomendasi", en: "No recommendation" },
};

export function localizeTrainingCopy(value: string, locale: "id" | "en") {
  if (locale === "en") return value;
  return TRAINING_COPY[value] ?? value;
}

export function recommendationLabel(value: string, locale: "id" | "en") {
  const hit = RECOMMENDATION_LABELS[value];
  if (hit) return hit[locale];
  return workoutLabel(value, locale);
}

export function workoutLabel(type: string, locale: "id" | "en") {
  const labels: Record<string, { id: string; en: string }> = {
    rest: { id: "istirahat", en: "rest" },
    recovery: { id: "pemulihan", en: "recovery" },
    easy: { id: "lari ringan", en: "easy run" },
    easy_run: { id: "lari ringan", en: "easy run" },
    long_run: { id: "lari jarak jauh", en: "long run" },
    tempo: { id: "tempo", en: "tempo" },
    interval: { id: "interval", en: "interval" },
    intervals: { id: "interval", en: "interval" },
    cross_train: { id: "latihan silang", en: "cross-train" },
  };
  const hit = labels[type.toLowerCase()];
  return hit ? hit[locale] : type.replaceAll("_", " ");
}

export function evalLabel(evaluation: string, locale: "id" | "en") {
  const map: Record<string, { id: string; en: string }> = {
    matched: { id: "Sesuai rencana", en: "Matched" },
    missed: { id: "Terlewat", en: "Missed" },
    rest_kept: { id: "Tetap istirahat", en: "Rest kept" },
    unplanned: { id: "Lari tambahan", en: "Unplanned" },
  };
  return map[evaluation]?.[locale] ?? evaluation.replaceAll("_", " ");
}

export function outcomeLabel(status: string | undefined, locale: "id" | "en") {
  const map: Record<string, { id: string; en: string }> = {
    followed: { id: "Diikuti", en: "Followed" },
    modified: { id: "Diubah", en: "Modified" },
    skipped: { id: "Dilewati", en: "Skipped" },
    not_applicable: { id: "Tidak berlaku", en: "N/A" },
  };
  if (!status) return null;
  return map[status]?.[locale] ?? null;
}

export const EVIDENCE_LABELS: Record<string, { id: string; en: string }> = {
  recoveryStatus: { id: "Status pemulihan", en: "Recovery status" },
  currentWeekKm: { id: "Minggu ini", en: "This week" },
  previousWeekKm: { id: "Minggu lalu", en: "Last week" },
  daysSinceLastRun: { id: "Hari sejak lari terakhir", en: "Days since last run" },
  ranToday: { id: "Sudah berlari hari ini", en: "Ran today" },
  weeklyDistanceBaselineKm: {
    id: "Baseline mingguan Anda",
    en: "Your weekly baseline",
  },
  changePercent: {
    id: "Perubahan dari minggu ke minggu",
    en: "Week-over-week change",
  },
  formScore: { id: "Kondisi (CTL−ATL)", en: "Form (CTL−ATL)" },
  zone2Percent14d: {
    id: "Proporsi Zona 2 (14 hari)",
    en: "Zone 2 share (14d)",
  },
};

export function formatEvidenceValue(
  metric: string,
  value: number | string,
  unit: string | undefined,
  locale: "id" | "en"
) {
  if (metric === "ranToday") {
    return value === "yes"
      ? locale === "id"
        ? "Ya"
        : "Yes"
      : locale === "id"
        ? "Tidak"
        : "No";
  }
  if (metric === "recoveryStatus") {
    return String(value).replaceAll("_", " ");
  }
  if (metric === "changePercent" && typeof value === "number") {
    if (!Number.isFinite(value) || Math.abs(value) > 500) {
      return locale === "id"
        ? "tidak tersedia (minggu lalu terlalu kecil)"
        : "unavailable (prior week too small)";
    }
    return `${value > 0 ? "+" : ""}${value.toFixed(0)}%`;
  }
  if (typeof value === "number" && unit === "km") {
    return `${value.toFixed(1)} km`;
  }
  if (typeof value === "number" && unit === "days") {
    return locale === "id" ? `${value} hari` : `${value} days`;
  }
  return `${value}${unit ? ` ${unit}` : ""}`;
}

export function formatPaceRange(
  min: number | null | undefined,
  max: number | null | undefined
) {
  if (min == null || max == null) return null;
  const fmt = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  };
  return `${fmt(min)} – ${fmt(max)} /km`;
}
