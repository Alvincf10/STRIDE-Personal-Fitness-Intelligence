const DAY_MS = 86400000;

export type PlanWorkoutType =
  | "easy"
  | "recovery"
  | "tempo"
  | "interval"
  | "long_run"
  | "rest"
  | "race";

export type PlanPhase = "base" | "build" | "peak" | "taper" | "race";

export type PlanWorkout = {
  date: string;
  weekday: number;
  type: PlanWorkoutType;
  title: string;
  distanceKm?: number;
  zone?: string;
};

export type PlanWeek = {
  index: number;
  phase: PlanPhase;
  weekStart: string;
  weekEnd: string;
  targetVolumeKm: number;
  longRunKm: number;
  isCutback: boolean;
  workouts: PlanWorkout[];
};

export type RacePlan = {
  available: boolean;
  reason?: string;
  title?: string;
  raceDate?: string;
  targetDistanceMeters?: number;
  daysToRace: number | null;
  weeksToRace: number | null;
  currentWeeklyKm: number;
  longestRecentKm: number;
  peakWeeklyKm: number;
  peakLongRunKm: number;
  dataBasis: {
    sampleRuns: number;
    windowDays: number;
    dataSufficiency: "sufficient" | "thin" | "insufficient";
  };
  weeks: PlanWeek[];
  notes: string[];
  generatedAt: string;
};

export type BuildRacePlanInput = {
  type: string;
  title: string;
  targetDistanceMeters?: number;
  raceDate: string | Date;
  today?: Date;
  currentWeeklyKm: number;
  longestRecentKm: number;
  sampleRuns: number;
  windowDays?: number;
};

type Profile = {
  peakLongKm: number;
  minStartKm: number;
  maxPeakKm: number;
  growth: number;
  taperWeeks: number;
};

function startOfUtcDay(date: Date): Date {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function diffDays(a: Date, b: Date): number {
  return Math.round(
    (startOfUtcDay(a).getTime() - startOfUtcDay(b).getTime()) / DAY_MS
  );
}

function roundHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function resolveDistanceMeters(
  type: string,
  targetDistanceMeters?: number
): number | null {
  if (typeof targetDistanceMeters === "number" && targetDistanceMeters > 0) {
    return targetDistanceMeters;
  }
  const presets: Record<string, number> = {
    "1k": 1000,
    "5k": 5000,
    "10k": 10000,
    half_marathon: 21097.5,
    marathon: 42195,
  };
  return presets[type] ?? null;
}

function resolveProfile(distanceKm: number): Profile {
  if (distanceKm <= 1.5) {
    return {
      peakLongKm: 3,
      minStartKm: 8,
      maxPeakKm: 28,
      growth: 1.35,
      taperWeeks: 1,
    };
  }
  if (distanceKm <= 6) {
    return {
      peakLongKm: 8,
      minStartKm: 10,
      maxPeakKm: 45,
      growth: 1.6,
      taperWeeks: 1,
    };
  }
  if (distanceKm <= 11) {
    return {
      peakLongKm: 13,
      minStartKm: 12,
      maxPeakKm: 60,
      growth: 1.75,
      taperWeeks: 1,
    };
  }
  if (distanceKm <= 22) {
    return {
      peakLongKm: 18,
      minStartKm: 15,
      maxPeakKm: 75,
      growth: 2.0,
      taperWeeks: 2,
    };
  }
  return {
    peakLongKm: 30,
    minStartKm: 20,
    maxPeakKm: 100,
    growth: 2.2,
    taperWeeks: 2,
  };
}

function dataSufficiencyOf(sampleRuns: number): RacePlan["dataBasis"]["dataSufficiency"] {
  if (sampleRuns >= 8) return "sufficient";
  if (sampleRuns >= 3) return "thin";
  return "insufficient";
}

function qualityWorkout(
  phase: PlanPhase,
  weeklyVolumeKm: number
): { type: PlanWorkoutType; title: string; zone: string; distanceKm: number } {
  if (phase === "taper" || phase === "race" || phase === "base") {
    return {
      type: "tempo",
      title: "Tempo",
      zone: phase === "base" ? "Zone 3" : "Zone 3–4",
      distanceKm: roundHalf(weeklyVolumeKm * (phase === "base" ? 0.16 : 0.12)),
    };
  }
  return {
    type: "interval",
    title: "Intervals",
    zone: "Zone 4–5",
    distanceKm: roundHalf(weeklyVolumeKm * 0.16),
  };
}

/** Peak long before race: race distance for ≤15k; ~90% HM; ~70–75% marathon. */
function targetPeakLongKm(distanceKm: number, profilePeakLongKm: number): number {
  const raceBased =
    distanceKm <= 15
      ? distanceKm
      : distanceKm <= 22
        ? distanceKm * 0.9
        : distanceKm * 0.72;
  return roundHalf(Math.min(profilePeakLongKm, raceBased));
}

function buildWeekWorkouts(
  weekStart: Date,
  weekEnd: Date,
  raceDate: Date,
  volumeKm: number,
  longRunKm: number,
  phase: PlanPhase
): PlanWorkout[] {
  const workouts: PlanWorkout[] = [];
  const raceDayDiff = (date: Date) => diffDays(raceDate, date);
  const remainingAfterLong = Math.max(0, volumeKm - longRunKm);

  for (
    let cursor = new Date(weekStart);
    cursor <= weekEnd;
    cursor = addDays(cursor, 1)
  ) {
    const date = startOfUtcDay(cursor);
    const weekday = date.getUTCDay();
    const key = dayKey(date);
    const untilRace = raceDayDiff(date);

    if (key === dayKey(raceDate)) {
      workouts.push({
        date: key,
        weekday,
        type: "race",
        title: "Race day",
        distanceKm: roundHalf(volumeKm * 0), // replaced below by caller
        zone: "Race effort",
      });
      continue;
    }

    if (untilRace === 1) {
      workouts.push({
        date: key,
        weekday,
        type: "easy",
        title: "Shakeout",
        distanceKm: 3,
        zone: "Zone 2",
      });
      continue;
    }

    if (untilRace === 2) {
      workouts.push({
        date: key,
        weekday,
        type: "rest",
        title: "Rest before race",
      });
      continue;
    }

    if (weekday === 1 || weekday === 5) {
      workouts.push({ date: key, weekday, type: "rest", title: "Rest" });
      continue;
    }

    if (weekday === 2) {
      const q = qualityWorkout(phase, volumeKm);
      workouts.push({
        date: key,
        weekday,
        type: q.type,
        title: q.title,
        distanceKm: Math.min(q.distanceKm, roundHalf(remainingAfterLong * 0.35)),
        zone: q.zone,
      });
      continue;
    }

    if (weekday === 4) {
      workouts.push({
        date: key,
        weekday,
        type: "recovery",
        title: "Recovery jog",
        distanceKm: roundHalf(Math.max(2, remainingAfterLong * 0.18)),
        zone: "Zone 2",
      });
      continue;
    }

    if (weekday === 0) {
      workouts.push({
        date: key,
        weekday,
        type: "long_run",
        title: "Long run",
        distanceKm: longRunKm,
        zone: "Zone 2",
      });
      continue;
    }

    workouts.push({
      date: key,
      weekday,
      type: "easy",
      title: "Easy aerobic",
      distanceKm: roundHalf(Math.max(2, remainingAfterLong * 0.28)),
      zone: "Zone 2",
    });
  }

  return workouts;
}

export function buildRacePlan(input: BuildRacePlanInput): RacePlan {
  const today = startOfUtcDay(input.today ?? new Date());
  const raceDateRaw =
    input.raceDate instanceof Date ? input.raceDate : new Date(input.raceDate);
  const raceDate = startOfUtcDay(raceDateRaw);
  const distanceMeters = resolveDistanceMeters(
    input.type,
    input.targetDistanceMeters
  );
  const daysToRace = diffDays(raceDate, today);
  const windowDays = input.windowDays ?? 28;
  const dataSufficiency = dataSufficiencyOf(input.sampleRuns);

  const base: RacePlan = {
    available: false,
    title: input.title,
    raceDate: dayKey(raceDate),
    targetDistanceMeters: distanceMeters ?? undefined,
    daysToRace: Number.isFinite(daysToRace) ? daysToRace : null,
    weeksToRace:
      Number.isFinite(daysToRace) && daysToRace >= 0
        ? Math.floor(daysToRace / 7) + 1
        : null,
    currentWeeklyKm: Number(input.currentWeeklyKm.toFixed(2)),
    longestRecentKm: Number(input.longestRecentKm.toFixed(2)),
    peakWeeklyKm: 0,
    peakLongRunKm: 0,
    dataBasis: {
      sampleRuns: input.sampleRuns,
      windowDays,
      dataSufficiency,
    },
    weeks: [],
    notes: [],
    generatedAt: new Date().toISOString(),
  };

  if (distanceMeters == null) {
    return {
      ...base,
      reason: "Set a target distance (km) to build a plan.",
    };
  }
  if (!Number.isFinite(daysToRace)) {
    return { ...base, reason: "Invalid race date." };
  }
  if (daysToRace < 0) {
    return { ...base, reason: "Race date is in the past." };
  }

  const distanceKm = distanceMeters / 1000;
  const profile = resolveProfile(distanceKm);
  const peakLongTarget = targetPeakLongKm(distanceKm, profile.peakLongKm);

  const totalWeeks = clamp(
    Math.floor(daysToRace / 7) + 1,
    1,
    24
  );
  const nonRaceWeeks = totalWeeks - 1;
  const taperWeeks = Math.min(profile.taperWeeks, nonRaceWeeks);
  const buildWeeks = Math.max(0, nonRaceWeeks - taperWeeks);

  // Long runs ramp from recent longest toward race-appropriate peak.
  const startLong = clamp(
    Math.max(
      input.longestRecentKm > 0 ? input.longestRecentKm : peakLongTarget * 0.4,
      3
    ),
    3,
    peakLongTarget
  );

  // Weekly volume must be able to host the long run (≤ ~40% of the week).
  const startWeekly = clamp(
    Math.max(
      input.currentWeeklyKm,
      profile.minStartKm,
      startLong / 0.38
    ),
    profile.minStartKm,
    profile.maxPeakKm
  );
  const peakWeekly = clamp(
    Math.max(startWeekly * profile.growth, peakLongTarget / 0.38),
    profile.minStartKm,
    profile.maxPeakKm
  );

  const weeks: PlanWeek[] = [];
  let peakSeen = 0;
  let peakLongSeen = 0;
  let previousLong = startLong;

  for (let w = 0; w < totalWeeks; w++) {
    const weekStart = addDays(today, w * 7);
    const rawEnd = addDays(weekStart, 6);
    const weekEnd = rawEnd > raceDate ? raceDate : rawEnd;

    let phase: PlanPhase;
    let volumeKm: number;
    let longRunKm: number;
    let isCutback = false;

    if (w === totalWeeks - 1) {
      phase = "race";
      volumeKm = peakWeekly * 0.5;
      longRunKm = 0; // race day replaces the long
    } else if (w < buildWeeks) {
      const p = buildWeeks === 1 ? 1 : w / (buildWeeks - 1);
      volumeKm = startWeekly + (peakWeekly - startWeekly) * p;
      const rawLong = startLong + (peakLongTarget - startLong) * p;
      // Cap week-to-week long growth (~10%) so jumps stay safe.
      longRunKm = roundHalf(
        Math.min(peakLongTarget, rawLong, previousLong * 1.1)
      );
      if ((w + 1) % 4 === 0 && w !== buildWeeks - 1) {
        volumeKm *= 0.8;
        longRunKm = roundHalf(longRunKm * 0.85);
        isCutback = true;
      }
      phase = p < 0.4 ? "base" : p < 0.8 ? "build" : "peak";
    } else {
      const t = w - buildWeeks;
      volumeKm = peakWeekly * Math.max(0.4, 0.7 - 0.15 * t);
      longRunKm = roundHalf(
        peakLongTarget * Math.max(0.45, 0.75 - 0.15 * t)
      );
      phase = "taper";
    }

    // Raise the week to fit the long run, then keep long ≤ 45% share.
    if (phase !== "race" && longRunKm > 0) {
      volumeKm = Math.max(volumeKm, longRunKm / 0.38);
      longRunKm = roundHalf(
        Math.min(longRunKm, volumeKm * 0.45, peakLongTarget)
      );
    }
    if (phase !== "race" && longRunKm < 3 && volumeKm >= 8) {
      longRunKm = 3;
    }

    const workouts = buildWeekWorkouts(
      weekStart,
      weekEnd,
      raceDate,
      roundHalf(volumeKm),
      longRunKm,
      phase
    ).map((wo) =>
      wo.type === "race"
        ? {
            ...wo,
            distanceKm: roundHalf(distanceKm),
            title: `Race day · ${roundHalf(distanceKm)} km`,
          }
        : wo
    );

    const scheduledLong = workouts.reduce(
      (max, wo) =>
        wo.type === "long_run" ? Math.max(max, wo.distanceKm ?? 0) : max,
      0
    );
    longRunKm = roundHalf(scheduledLong);

    if (phase !== "race" && !isCutback && longRunKm > 0) {
      previousLong = longRunKm;
    }

    peakSeen = Math.max(peakSeen, volumeKm);
    peakLongSeen = Math.max(peakLongSeen, longRunKm);

    weeks.push({
      index: w,
      phase,
      weekStart: dayKey(weekStart),
      weekEnd: dayKey(weekEnd),
      targetVolumeKm: roundHalf(volumeKm),
      longRunKm,
      isCutback,
      workouts,
    });
  }

  const notes: string[] = [
    "Weekly volume and long runs progress toward race distance, with ~+10% long-run growth and a cutback every 4th build week.",
    `Plan scales from your recent running: ~${base.currentWeeklyKm.toFixed(
      1
    )} km/week over the last ${windowDays} days, longest recent run ${base.longestRecentKm.toFixed(
      1
    )} km → peak long ${roundHalf(peakLongSeen)} km.`,
    "Guidance only — not medical advice. Adjust to how you feel and any coach or clinician input.",
  ];
  if (dataSufficiency === "insufficient") {
    notes.push(
      "Thin running history: the plan uses conservative minimum volumes. Log more runs to tighten it to your real fitness."
    );
  }
  if (buildWeeks < 4 && peakLongTarget > startLong + 2) {
    notes.push(
      "Short runway to race day: long runs may not fully reach race distance before taper."
    );
  }

  return {
    ...base,
    available: true,
    peakWeeklyKm: roundHalf(peakSeen),
    peakLongRunKm: roundHalf(peakLongSeen),
    weeks,
    notes,
  };
}
