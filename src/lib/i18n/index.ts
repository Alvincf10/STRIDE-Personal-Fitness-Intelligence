export {
  activitiesMessages,
  fillActivitiesTemplate,
  getActivitiesMessages,
  type ActivitiesMessages,
} from "./activities";
export { chromeMessages, getChromeMessages, type ChromeMessages } from "./messages";
export {
  fillTemplate,
  getHomeMessages,
  homeMessages,
  type HomeMessages,
} from "./home";
export {
  coachMessages,
  getCoachMessages,
  type CoachMessages,
} from "./coach";
export {
  getGoalsMessages,
  goalsMessages,
  type GoalsMessages,
} from "./goals";
export {
  aiCoachMessages,
  getAICoachMessages,
  type AICoachMessages,
} from "./ai-coach";
export {
  getPerformanceMessages,
  performanceMessages,
  type PerformanceMessages,
} from "./performance";
export {
  getRecoveryMessages,
  recoveryMessages,
  type RecoveryMessages,
} from "./recovery";
export { LocaleProvider, useLocale } from "./locale-context";
export {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_STORAGE_KEY,
  type Locale,
} from "./types";
