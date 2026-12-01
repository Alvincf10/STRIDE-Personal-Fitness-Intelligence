/**
 * Banister EWMA needs enough days with zone-weighted load before
 * acute / chronic / form are treated as sufficient (FR-021).
 */
export const MIN_DAYS_WITH_LOAD_FOR_ATL = 7;
export const MIN_DAYS_WITH_LOAD_FOR_CTL = 28;
export const MIN_DAYS_WITH_LOAD_FOR_FORM = 28;

export type LoadHistorySufficiency = "sufficient" | "insufficient";

export type ImpulseHistorySufficiency = {
  daysWithLoad: number;
  acute: LoadHistorySufficiency;
  chronic: LoadHistorySufficiency;
  form: LoadHistorySufficiency;
  minDaysForAtl: number;
  minDaysForCtl: number;
  minDaysForForm: number;
  explanation: string;
};

export function assessImpulseHistory(
  daysWithLoad: number
): ImpulseHistorySufficiency {
  const acute: LoadHistorySufficiency =
    daysWithLoad >= MIN_DAYS_WITH_LOAD_FOR_ATL ? "sufficient" : "insufficient";
  const chronic: LoadHistorySufficiency =
    daysWithLoad >= MIN_DAYS_WITH_LOAD_FOR_CTL ? "sufficient" : "insufficient";
  const form: LoadHistorySufficiency =
    daysWithLoad >= MIN_DAYS_WITH_LOAD_FOR_FORM ? "sufficient" : "insufficient";

  let explanation: string;
  if (form === "sufficient") {
    explanation = `Form uses ${daysWithLoad} days with STRIDE Estimated Load (≥${MIN_DAYS_WITH_LOAD_FOR_FORM} required).`;
  } else if (acute === "sufficient") {
    explanation = `Acute load has ${daysWithLoad} load-days (≥${MIN_DAYS_WITH_LOAD_FOR_ATL}), but chronic/form need ≥${MIN_DAYS_WITH_LOAD_FOR_CTL}.`;
  } else {
    explanation = `Need ≥${MIN_DAYS_WITH_LOAD_FOR_ATL} days with zone-weighted load before ATL/CTL/form are sufficient (have ${daysWithLoad}).`;
  }

  return {
    daysWithLoad,
    acute,
    chronic,
    form,
    minDaysForAtl: MIN_DAYS_WITH_LOAD_FOR_ATL,
    minDaysForCtl: MIN_DAYS_WITH_LOAD_FOR_CTL,
    minDaysForForm: MIN_DAYS_WITH_LOAD_FOR_FORM,
    explanation,
  };
}
