"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { apiSend, invalidateApi } from "@/lib/client/api";
import { prefetchRouteApis } from "@/lib/client/nav-prefetch";
import { useLocale } from "@/lib/i18n";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/shared/ui";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { LanguageToggle } from "@/components/shared/language-toggle";
import {
  MOBILE_MORE,
  MOBILE_PRIMARY,
  isNavActive,
  navLabel,
  navShortLabel,
} from "@/components/dashboard/nav-config";

type MobileNavProps = {
  /** When false, hide from AT / pointer (desktop exclusive chrome). */
  active?: boolean;
};

export function MobileNav({ active = true }: MobileNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLocale();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MOBILE_MORE.some((item) => isNavActive(pathname, item.href));

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  async function logout() {
    await apiSend("/api/auth/logout", "POST");
    invalidateApi();
    setMoreOpen(false);
    router.replace("/login");
    router.refresh();
  }

  if (!active) {
    return null;
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md md:hidden">
        <div
          className="flex items-center justify-between gap-3 px-4 pb-3"
          style={{ paddingTop: "max(0.75rem, var(--safe-top))" }}
        >
          <Link
            href="/home"
            aria-label={t.homeAria}
            className="touch-target inline-flex items-center"
          >
            <BrandLogo variant="mark" className="h-9 w-9" />
          </Link>
          <p className="text-sm font-semibold tracking-tight text-[var(--text)]">
            STRIDE
          </p>
          <Link
            href="/settings"
            className="pressable touch-target inline-flex items-center justify-center rounded-[var(--radius-control)] border border-[var(--border)] px-2.5 text-[11px] font-semibold text-[var(--muted)]"
            aria-label={t.settingsAria}
          >
            {t.settingsShort}
          </Link>
        </div>
      </header>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "max(0.5rem, var(--safe-bottom))" }}
        aria-label={t.navAria}
      >
        <div className="grid grid-cols-5 gap-1 px-2 pt-2">
          {MOBILE_PRIMARY.map((item) => {
            const itemActive = isNavActive(pathname, item.href);
            const Icon = item.icon;
            const shortKey =
              item.key === "home" ||
              item.key === "activities" ||
              item.key === "performance" ||
              item.key === "coach"
                ? item.key
                : "home";
            return (
              <Link
                key={item.href}
                href={item.href}
                onTouchStart={() => prefetchRouteApis(item.href)}
                onMouseEnter={() => prefetchRouteApis(item.href)}
                aria-current={itemActive ? "page" : undefined}
                aria-label={navLabel(t, item.key)}
                className={cn(
                  "pressable flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-control)] px-1 text-[11px] font-semibold leading-tight",
                  itemActive ? "nav-active" : "nav-idle"
                )}
              >
                <Icon
                  className="h-4 w-4"
                  aria-hidden
                  strokeWidth={itemActive ? 2.5 : 2}
                />
                <span>{navShortLabel(t, shortKey)}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label={t.moreAria}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={cn(
              "pressable flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-control)] px-1 text-[11px] font-semibold leading-tight",
              moreActive || moreOpen ? "nav-active" : "nav-idle"
            )}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden strokeWidth={2.2} />
            <span>{navShortLabel(t, "more")}</span>
          </button>
        </div>
      </nav>

      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={t.moreTitle}
        description={t.moreDescription}
        closeLabel={t.closeMenu}
      >
        <ul className="space-y-2">
          {MOBILE_MORE.map((item) => {
            const itemActive = isNavActive(pathname, item.href);
            const Icon = item.icon;
            const label = navLabel(t, item.key);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onTouchStart={() => prefetchRouteApis(item.href)}
                  onMouseEnter={() => prefetchRouteApis(item.href)}
                  aria-current={itemActive ? "page" : undefined}
                  className={cn(
                    "pressable flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] px-4 text-sm font-semibold",
                    itemActive
                      ? "nav-active"
                      : "bg-[var(--surface-raised)] text-[var(--text)]"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  <span>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 space-y-2">
          <LanguageToggle className="w-full justify-center" />
          <Button variant="ghost" className="w-full" onClick={logout}>
            {t.logout}
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
