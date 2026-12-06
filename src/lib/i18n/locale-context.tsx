"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  getActivitiesMessages,
  type ActivitiesMessages,
} from "./activities";
import {
  getAICoachMessages,
  type AICoachMessages,
} from "./ai-coach";
import { getCoachMessages, type CoachMessages } from "./coach";
import { getGoalsMessages, type GoalsMessages } from "./goals";
import { getHomeMessages, type HomeMessages } from "./home";
import { getChromeMessages, type ChromeMessages } from "./messages";
import {
  getPerformanceMessages,
  type PerformanceMessages,
} from "./performance";
import {
  getRecoveryMessages,
  type RecoveryMessages,
} from "./recovery";
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  LOCALES,
  type Locale,
} from "./types";

type LocaleContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: ChromeMessages;
  home: HomeMessages;
  activities: ActivitiesMessages;
  performance: PerformanceMessages;
  recovery: RecoveryMessages;
  coach: CoachMessages;
  goals: GoalsMessages;
  aiCoach: AICoachMessages;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function isLocale(value: string | null | undefined): value is Locale {
  return LOCALES.includes(value as Locale);
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (isLocale(stored)) setLocaleState(stored);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: getChromeMessages(locale),
      home: getHomeMessages(locale),
      activities: getActivitiesMessages(locale),
      performance: getPerformanceMessages(locale),
      recovery: getRecoveryMessages(locale),
      coach: getCoachMessages(locale),
      goals: getGoalsMessages(locale),
      aiCoach: getAICoachMessages(locale),
    }),
    [locale, setLocale]
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return ctx;
}
