import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  Brain,
  CalendarDays,
  Flag,
  HeartPulse,
  Home,
  Map,
  Settings,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { ChromeMessages } from "@/lib/i18n";

export type NavKey =
  | "home"
  | "activities"
  | "performance"
  | "recovery"
  | "coach"
  | "aiCoach"
  | "weeklyReview"
  | "goals"
  | "journey"
  | "dataQuality"
  | "settings";

export type NavItem = {
  key: NavKey;
  href: string;
  icon: LucideIcon;
};

/** Full desktop sidebar order — preserves current routes. */
export const DESKTOP_NAV: NavItem[] = [
  { key: "home", href: "/home", icon: Home },
  { key: "activities", href: "/activities", icon: Activity },
  { key: "performance", href: "/performance", icon: BarChart3 },
  { key: "recovery", href: "/recovery", icon: HeartPulse },
  { key: "coach", href: "/coach", icon: Sparkles },
  { key: "aiCoach", href: "/ai-coach", icon: Brain },
  { key: "weeklyReview", href: "/weekly-review", icon: CalendarDays },
  { key: "goals", href: "/goals-races", icon: Flag },
  { key: "journey", href: "/journey", icon: Trophy },
  { key: "dataQuality", href: "/data-quality", icon: Map },
  { key: "settings", href: "/settings", icon: Settings },
];

/** Mobile primary bottom tabs (4 + More). */
export const MOBILE_PRIMARY: NavItem[] = [
  { key: "home", href: "/home", icon: Home },
  { key: "activities", href: "/activities", icon: Activity },
  { key: "performance", href: "/performance", icon: BarChart3 },
  { key: "coach", href: "/coach", icon: Sparkles },
];

/** Destinations inside the More sheet. */
export const MOBILE_MORE: NavItem[] = [
  { key: "recovery", href: "/recovery", icon: HeartPulse },
  { key: "aiCoach", href: "/ai-coach", icon: Brain },
  { key: "weeklyReview", href: "/weekly-review", icon: CalendarDays },
  { key: "goals", href: "/goals-races", icon: Flag },
  { key: "journey", href: "/journey", icon: Trophy },
  { key: "dataQuality", href: "/data-quality", icon: Map },
  { key: "settings", href: "/settings", icon: Settings },
];

export function navLabel(t: ChromeMessages, key: NavKey): string {
  return t.nav[key];
}

export function navShortLabel(
  t: ChromeMessages,
  key: "home" | "activities" | "performance" | "coach" | "more"
): string {
  return t.navShort[key];
}

export function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
