import type { AIContext } from "@/modules/ai/context";
import type { AILanguage } from "@/modules/ai/types";
import type {
  ChatResponseContent,
  WeeklyReviewContent,
} from "@/modules/ai/validation";

function pick(language: AILanguage, id: string, en: string) {
  return language === "en" ? en : id;
}

function km(value: number | null | undefined) {
  return typeof value === "number" ? `${value.toFixed(1)} km` : "—";
}

function pace(value: number | null | undefined) {
  if (typeof value !== "number" || value <= 0) return "—";
  const rounded = Math.round(value);
  const minutes = Math.floor(rounded / 60);
  const seconds = String(rounded % 60).padStart(2, "0");
  return `${minutes}:${seconds}/km`;
}

function percent(value: number | null | undefined) {
  return typeof value === "number" ? `${value}%` : "—";
}

function signed(value: number | null | undefined, suffix = "%") {
  if (typeof value !== "number") return "—";
  return `${value > 0 ? "+" : ""}${value}${suffix}`;
}

type WeeklyPerformanceData = {
  current: {
    runCount: number;
    distanceKm: number;
    durationSeconds: number;
    avgPaceSecPerKm: number | null;
    avgHeartRateBpm: number | null;
    runDays: number;
    longestKm: number;
  };
  previous: {
    runCount: number;
    distanceKm: number;
    avgPaceSecPerKm: number | null;
  };
  change: { distancePct: number | null; pacePct: number | null };
  wellness: {
    avgBodyBattery: number | null;
    avgStress: number | null;
    avgSleepHours: number | null;
  };
  zones: { available: boolean; zone2Percent: number | null };
};

type LoadData = {
  available: boolean;
  formScore: number | null;
  load7d: number;
  load28d: number;
  acuteLoad: number | null;
  chronicLoad: number | null;
  explanation: string;
};

type RecoveryData = {
  status: string;
  label: string;
  latestDate: string | null;
  factors: Array<{
    metric: string;
    status: string;
    value?: number | string;
    note: string;
  }>;
};

type RaceData = {
  goals: Array<{
    title: string;
    estimateRangeSeconds: { low: number; high: number } | null;
    confidence: string;
    note: string;
    daysToRace: number | null;
  }>;
};

type PlanData = {
  plans: Array<{
    title: string;
    available: boolean;
    daysToRace: number | null;
    nextWorkouts: Array<{
      date: string;
      type: string;
      title: string;
      distanceKm?: number;
      zone?: string;
    }>;
    currentWeeklyKm: number;
    peakWeeklyKm: number;
  }>;
};

function toolData<T>(context: AIContext, key: string): T | undefined {
  return context.data[key] as T | undefined;
}

function preferredEvidenceIds(context: AIContext): string[] {
  const preferredPrefixes = [
    "period.current.",
    "period.change.",
    "zones.zone2Percent",
    "load.form",
    "load.stride7d",
    "recovery.status",
    "goal.",
    "plan.",
  ];
  const preferred = context.evidence
    .filter((item) =>
      preferredPrefixes.some((prefix) => item.id.startsWith(prefix))
    )
    .map((item) => item.id);
  const fallback = context.evidence.map((item) => item.id);
  return [...new Set([...preferred, ...fallback])].slice(0, 10);
}

function recoveryLine(recovery: RecoveryData | undefined, language: AILanguage) {
  if (!recovery) {
    return pick(
      language,
      "Data recovery belum tersedia.",
      "Recovery data is not available."
    );
  }
  const attention = recovery.factors.filter(
    (factor) => factor.status === "attention"
  );
  const base = pick(
    language,
    `Status recovery: ${recovery.status.replaceAll("_", " ")}.`,
    `Recovery status: ${recovery.status.replaceAll("_", " ")}.`
  );
  if (!attention.length) {
    return `${base} ${pick(language, "Tidak ada sinyal yang perlu perhatian khusus dibanding baseline pribadi.", "No signal needs special attention versus your personal baseline.")}`;
  }
  return `${base} ${pick(language, "Perlu perhatian:", "Needs attention:")} ${attention
    .map((factor) => factor.note)
    .slice(0, 3)
    .join(" ")}`;
}

export function buildDeterministicWeeklyReview(
  context: AIContext,
  language: AILanguage
): WeeklyReviewContent {
  const performance = toolData<WeeklyPerformanceData>(
    context,
    "get_weekly_performance"
  );
  const load = toolData<LoadData>(context, "get_training_load");
  const recovery = toolData<RecoveryData>(context, "get_recovery_status");
  const current = performance?.current;
  const change = performance?.change;
  const zone2 = performance?.zones?.zone2Percent ?? null;

  const summary = !current || current.runCount === 0
    ? pick(
        language,
        "Tidak ada lari tercatat pada periode ini. Review progres tidak bisa dibuat dari nol data.",
        "No runs were recorded in this period. A progress review cannot be produced from no data."
      )
    : pick(
        language,
        `${current.runCount} lari · ${km(current.distanceKm)} · ${Math.round(current.durationSeconds / 60)} menit. Volume ${signed(change?.distancePct)} dibanding 7 hari sebelumnya.`,
        `${current.runCount} runs · ${km(current.distanceKm)} · ${Math.round(current.durationSeconds / 60)} minutes. Volume ${signed(change?.distancePct)} versus the previous 7 days.`
      );

  const performanceAnalysis = (() => {
    if (!current || current.runCount === 0) {
      return pick(
        language,
        "Tidak ada data pace atau HR periode ini, jadi tren performa tidak dapat dinilai.",
        "No pace or HR data in this period, so performance trends cannot be assessed."
      );
    }
    const paceDelta = change?.pacePct;
    const direction =
      paceDelta == null
        ? pick(language, "tanpa pembanding pace yang cukup", "without enough pace comparison")
        : paceDelta > 1
          ? pick(
              language,
              `pace rata-rata ${Math.abs(paceDelta)}% lebih lambat`,
              `average pace was ${Math.abs(paceDelta)}% slower`
            )
          : paceDelta < -1
            ? pick(
                language,
                `pace rata-rata ${Math.abs(paceDelta)}% lebih cepat`,
                `average pace was ${Math.abs(paceDelta)}% faster`
              )
            : pick(language, "pace relatif stabil", "pace was relatively stable");
    const zoneLine =
      zone2 == null
        ? pick(
            language,
            "Distribusi zona tidak tersedia.",
            "Zone distribution is unavailable."
          )
        : pick(
            language,
            `Zone 2 mencakup ${percent(zone2)} dari waktu terklasifikasi.`,
            `Zone 2 covered ${percent(zone2)} of classified time.`
          );
    return pick(
      language,
      `Pace rata-rata ${pace(current.avgPaceSecPerKm)}; ${direction}. ${zoneLine} Penyebab pasti tidak bisa ditentukan dari data saja.`,
      `Average pace ${pace(current.avgPaceSecPerKm)}; ${direction}. ${zoneLine} A definitive cause cannot be determined from data alone.`
    );
  })();

  const trainingLoadAnalysis = (() => {
    if (!load?.available) {
      return pick(
        language,
        "STRIDE Estimated Load belum tersedia karena ringkasan zona Garmin tidak ada. Volume latihan tetap tercatat, tetapi beban berbasis HR tidak bisa dihitung.",
        "STRIDE Estimated Load is unavailable because Garmin zone summaries are missing. Training volume is recorded, but HR-based load cannot be calculated."
      );
    }
    const form = load.formScore;
    const formText =
      form == null
        ? pick(language, "Form belum tersedia.", "Form is unavailable.")
        : form < -12
          ? pick(language, "Form cukup negatif (beban akut tinggi).", "Form is quite negative (acute load is high).")
          : form < -5
            ? pick(language, "Form sedikit negatif.", "Form is slightly negative.")
            : pick(language, "Form netral atau positif.", "Form is neutral or positive.");
    return pick(
      language,
      `Beban 7 hari ${load.load7d} dan 28 hari ${load.load28d}. ${formText}`,
      `7-day load ${load.load7d} and 28-day load ${load.load28d}. ${formText}`
    );
  })();

  const strengths: string[] = [];
  if (current && current.runDays >= 3) {
    strengths.push(
      pick(
        language,
        `Konsistensi: ${current.runDays} hari lari dalam periode ini.`,
        `Consistency: ${current.runDays} run days in this period.`
      )
    );
  }
  if (zone2 != null && zone2 >= 35) {
    strengths.push(
      pick(
        language,
        `Basis aerobik: Zone 2 ${percent(zone2)} dari waktu terklasifikasi.`,
        `Aerobic base: Zone 2 at ${percent(zone2)} of classified time.`
      )
    );
  }
  if (
    change?.distancePct != null &&
    change.distancePct > 0 &&
    change.distancePct <= 20
  ) {
    strengths.push(
      pick(
        language,
        `Progresi volume terkendali (${signed(change.distancePct)}).`,
        `Controlled volume progression (${signed(change.distancePct)}).`
      )
    );
  }
  if (!strengths.length) {
    strengths.push(
      pick(
        language,
        context.evidence.length
          ? "Data dasar sudah tercatat untuk perbandingan berikutnya."
          : "Belum ada data yang cukup untuk menyebut kekuatan.",
        context.evidence.length
          ? "Baseline data is captured for the next comparison."
          : "Not enough data to claim a strength yet."
      )
    );
  }

  const improvementAreas: string[] = [];
  if (zone2 != null && zone2 < 35) {
    improvementAreas.push(
      pick(
        language,
        "Tambahkan porsi lari mudah di Zone 2 untuk membangun basis aerobik.",
        "Add more easy Zone 2 running to build the aerobic base."
      )
    );
  }
  if (load?.formScore != null && load.formScore < -12) {
    improvementAreas.push(
      pick(
        language,
        "Kurangi beban akut dan prioritaskan pemulihan sebelum sesi intensitas.",
        "Reduce acute load and prioritize recovery before intensity sessions."
      )
    );
  }
  if (
    recovery?.status === "attention" ||
    recovery?.status === "easier_session"
  ) {
    improvementAreas.push(
      pick(
        language,
        "Beri ruang untuk tidur dan pemulihan; recovery perlu perhatian.",
        "Make room for sleep and recovery; recovery needs attention."
      )
    );
  }
  if (current && current.runCount < 3) {
    improvementAreas.push(
      pick(
        language,
        "Tambah frekuensi lari agar tren mingguan lebih dapat dipercaya.",
        "Add run frequency so weekly trends are more reliable."
      )
    );
  }
  if (!improvementAreas.length) {
    improvementAreas.push(
      pick(
        language,
        "Jaga progresi volume mingguan tetap bertahap (di bawah 10%).",
        "Keep weekly volume progression gradual (below 10%)."
      )
    );
  }

  const nextWeekFocus: string[] = [];
  nextWeekFocus.push(
    zone2 != null && zone2 < 35
      ? pick(
          language,
          "Prioritaskan 2 sesi easy Zone 2.",
          "Prioritize 2 easy Zone 2 sessions."
        )
      : pick(
          language,
          "Pertahankan proporsi besar latihan mudah.",
          "Keep most running easy."
        )
  );
  nextWeekFocus.push(
    load?.formScore != null && load.formScore < -12
      ? pick(
          language,
          "Turunkan volume atau intensitas sampai form membaik.",
          "Reduce volume or intensity until form improves."
        )
      : pick(
          language,
          "Naikkan volume maksimal 10% dari minggu ini.",
          "Increase volume by at most 10% from this week."
        )
  );
  nextWeekFocus.push(
    pick(
      language,
      "Evaluasi ulang setelah 7 hari dengan data yang sama.",
      "Re-evaluate after 7 days with the same data."
    )
  );

  const limitations = [...context.limitations];
  if (context.dataSufficiency !== "sufficient") {
    limitations.push(
      pick(
        language,
        `Kecukupan data: ${context.dataSufficiency}. Klaim progres dijaga konservatif.`,
        `Data sufficiency: ${context.dataSufficiency}. Progress claims are kept conservative.`
      )
    );
  }

  return {
    summary,
    performanceAnalysis,
    trainingLoadAnalysis,
    recoveryAnalysis: recoveryLine(recovery, language),
    strengths,
    improvementAreas,
    nextWeekFocus,
    evidenceIds: preferredEvidenceIds(context),
    limitations: [...new Set(limitations)].slice(0, 8),
  };
}

export function buildDeterministicChatFallback(
  context: AIContext,
  question: string,
  language: AILanguage
): ChatResponseContent {
  const performance = toolData<WeeklyPerformanceData>(
    context,
    "get_weekly_performance"
  );
  const load = toolData<LoadData>(context, "get_training_load");
  const recovery = toolData<RecoveryData>(context, "get_recovery_status");
  const race = toolData<RaceData>(context, "get_race_prediction");
  const plan = toolData<PlanData>(context, "get_training_plan");
  const current = performance?.current;

  const parts: string[] = [];
  switch (context.intent) {
    case "recovery":
      parts.push(recoveryLine(recovery, language));
      break;
    case "race_readiness": {
      const goal = race?.goals?.[0];
      if (goal) {
        parts.push(
          goal.estimateRangeSeconds
            ? pick(
                language,
                `Estimasi untuk ${goal.title}: ${goal.estimateRangeSeconds.low}s–${goal.estimateRangeSeconds.high}s dengan keyakinan ${goal.confidence}. ${goal.note}`,
                `Estimate for ${goal.title}: ${goal.estimateRangeSeconds.low}s–${goal.estimateRangeSeconds.high}s with ${goal.confidence} confidence. ${goal.note}`
              )
            : pick(
                language,
                `Belum ada estimasi yang cukup kuat untuk ${goal.title}. ${goal.note}`,
                `No sufficiently strong estimate for ${goal.title} yet. ${goal.note}`
              )
        );
      } else {
        parts.push(
          pick(
            language,
            "Belum ada goal lomba aktif dengan target jarak, jadi kesiapan lomba tidak bisa dinilai.",
            "There is no active race goal with a target distance, so race readiness cannot be assessed."
          )
        );
      }
      break;
    }
    case "training_plan": {
      const firstPlan = plan?.plans?.[0];
      if (firstPlan?.nextWorkouts?.length) {
        parts.push(
          pick(
            language,
            `Fokus 7 hari ke depan untuk ${firstPlan.title}: ${firstPlan.nextWorkouts
              .slice(0, 4)
              .map(
                (workout) =>
                  `${workout.date} ${workout.type.replaceAll("_", " ")}${workout.distanceKm ? ` ${workout.distanceKm} km` : ""}`
              )
              .join("; ")}.`,
            `Next 7 days for ${firstPlan.title}: ${firstPlan.nextWorkouts
              .slice(0, 4)
              .map(
                (workout) =>
                  `${workout.date} ${workout.type.replaceAll("_", " ")}${workout.distanceKm ? ` ${workout.distanceKm} km` : ""}`
              )
              .join("; ")}.`
          )
        );
      } else {
        parts.push(
          pick(
            language,
            "Belum ada rencana latihan aktif. Tambahkan race date pada goal untuk membuat jadwal.",
            "No active training plan. Add a race date to a goal to build a schedule."
          )
        );
      }
      break;
    }
    default: {
      if (current && current.runCount > 0) {
        parts.push(
          pick(
            language,
            `Periode ini: ${current.runCount} lari, ${km(current.distanceKm)}, pace rata-rata ${pace(current.avgPaceSecPerKm)}, volume ${signed(performance?.change?.distancePct)} vs 7 hari sebelumnya.`,
            `This period: ${current.runCount} runs, ${km(current.distanceKm)}, average pace ${pace(current.avgPaceSecPerKm)}, volume ${signed(performance?.change?.distancePct)} vs the previous 7 days.`
          )
        );
      } else {
        parts.push(
          pick(
            language,
            "Belum ada data lari yang cukup pada periode ini.",
            "Not enough running data in this period."
          )
        );
      }
      break;
    }
  }

  if (load?.available && context.intent !== "recovery") {
    parts.push(
      pick(
        language,
        `STRIDE load 7 hari ${load.load7d}; form ${load.formScore ?? "—"} (CTL−ATL).`,
        `STRIDE 7-day load ${load.load7d}; form ${load.formScore ?? "—"} (CTL−ATL).`
      )
    );
  }

  const limitations = [...context.limitations].slice(0, 4);
  return {
    answer:
      parts.join(" ") +
      " " +
      pick(
        language,
        "Jawaban ini disusun deterministik dari data STRIDE, bukan diagnosis medis.",
        "This answer is assembled deterministically from STRIDE data, not a medical diagnosis."
      ),
    evidenceIds: preferredEvidenceIds(context),
    limitations,
    uncertainty: pick(
      language,
      `Pertanyaan: "${question}". AI tidak tersedia atau respons tidak valid, jadi jawaban ini memakai ringkasan deterministik.`,
      `Question: "${question}". AI was unavailable or its response was invalid, so this answer uses a deterministic summary.`
    ),
  };
}
