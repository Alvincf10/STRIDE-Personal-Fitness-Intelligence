import type { GoalsMessages } from "@/lib/i18n/goals";
import type {
  EditState,
  GoalProgress,
  GoalType,
  PlanWeek,
} from "@/components/goals/types";
import { PRESET_METERS } from "@/components/goals/types";

export function toDateInput(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function distanceFor(
  type: GoalType,
  km: string
): number | undefined {
  if (type === "custom") {
    const value = Number(km);
    return Number.isFinite(value) && value > 0 ? value * 1000 : undefined;
  }
  return PRESET_METERS[type];
}

export function initialEdit(goal: GoalProgress["goal"]): EditState {
  return {
    title: goal.title,
    type: goal.type as GoalType,
    customKm:
      goal.type === "custom" && goal.targetDistanceMeters
        ? String(goal.targetDistanceMeters / 1000)
        : "",
    date: toDateInput(goal.targetDate),
    status: goal.status,
  };
}

export function formatRaceClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.round(seconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  const target = new Date(`${toDateInput(iso)}T00:00:00Z`);
  const today = new Date(`${todayIso()}T00:00:00Z`);
  const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  return Number.isFinite(diff) ? diff : null;
}

/** Prefer active goal with nearest upcoming race date. */
export function pickPrimaryGoal(items: GoalProgress[]): GoalProgress | null {
  if (!items.length) return null;
  const ranked = [...items].sort((a, b) => {
    const aActive = a.goal.status === "active" ? 0 : 1;
    const bActive = b.goal.status === "active" ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    const aDays = daysUntil(a.goal.targetDate) ?? Number.POSITIVE_INFINITY;
    const bDays = daysUntil(b.goal.targetDate) ?? Number.POSITIVE_INFINITY;
    return aDays - bDays;
  });
  return ranked[0] ?? null;
}

export function findFocusWeek(weeks: PlanWeek[]): PlanWeek | null {
  if (!weeks.length) return null;
  const today = todayIso();
  const containing = weeks.find(
    (week) => week.weekStart <= today && today <= week.weekEnd
  );
  if (containing) return containing;
  const upcoming = weeks.find((week) => week.weekStart > today);
  return upcoming ?? weeks[weeks.length - 1] ?? null;
}

export function weekdayShort(date: string, locale: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, {
    weekday: "short",
    timeZone: "UTC",
  });
}

export function planDateLabel(date: string, locale: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function raceDateLabel(iso: string | undefined, locale: string) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function typeLabel(type: string, locale: string): string {
  const mapId: Record<string, string> = {
    "1k": "1K",
    "5k": "5K",
    "10k": "10K",
    half_marathon: "Setengah maraton",
    marathon: "Maraton",
    custom: "Kustom",
  };
  const mapEn: Record<string, string> = {
    "1k": "1K",
    "5k": "5K",
    "10k": "10K",
    half_marathon: "Half marathon",
    marathon: "Marathon",
    custom: "Custom",
  };
  return (locale === "en" ? mapEn : mapId)[type] ?? type.replaceAll("_", " ");
}

export function phaseLabel(phase: string, t: GoalsMessages): string {
  const map: Record<string, string> = {
    base: t.phaseBase,
    build: t.phaseBuild,
    peak: t.phasePeak,
    taper: t.phaseTaper,
    race: t.phaseRace,
  };
  return map[phase] ?? phase.replaceAll("_", " ");
}

export function statusLabel(status: string, t: GoalsMessages): string {
  const map: Record<string, string> = {
    active: t.statusActive,
    paused: t.statusPaused,
    completed: t.statusCompleted,
    cancelled: t.statusCancelled,
  };
  return map[status] ?? status;
}

export function confidenceLabel(confidence: string, t: GoalsMessages): string {
  if (confidence === "high") return t.confidenceHigh;
  if (confidence === "medium") return t.confidenceMedium;
  if (confidence === "low") return t.confidenceLow;
  return confidence;
}

export function workoutLabel(type: string, t: GoalsMessages, locale: string) {
  const id: Record<string, string> = {
    rest: t.rest,
    easy: "ringan",
    recovery: "pemulihan",
    long_run: "lari panjang",
    tempo: "tempo",
    interval: "interval",
    race: t.phaseRace,
  };
  const en: Record<string, string> = {
    rest: t.rest,
    easy: "easy",
    recovery: "recovery",
    long_run: "long",
    tempo: "tempo",
    interval: "interval",
    race: t.phaseRace,
  };
  return (locale === "en" ? en : id)[type] ?? type.replaceAll("_", " ");
}

export function dataSufficiencyLabel(
  value: string,
  t: GoalsMessages
): string {
  if (value === "sufficient") return t.dataOk;
  if (value === "limited") return t.dataLimited;
  return t.dataInsufficient;
}
