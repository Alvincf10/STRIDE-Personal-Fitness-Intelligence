"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { apiSend, invalidateApi } from "@/lib/client/api";
import { prefetchRouteApis } from "@/lib/client/nav-prefetch";
import { useLocale } from "@/lib/i18n";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button, IconButton } from "@/components/shared/ui";
import { LanguageToggle } from "@/components/shared/language-toggle";
import {
  DESKTOP_NAV,
  isNavActive,
  navLabel,
} from "@/components/dashboard/nav-config";

type SidebarProps = {
  /** When false, hide from AT / pointer (mobile exclusive chrome). */
  active?: boolean;
};

/**
 * Tablet (768–1023): compact icon rail.
 * Desktop (≥1024): full labeled sidebar.
 */
export function Sidebar({ active = true }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLocale();

  async function logout() {
    await apiSend("/api/auth/logout", "POST");
    invalidateApi();
    router.replace("/login");
    router.refresh();
  }

  return (
    <aside
      className={cn(
        "sidebar-rail shrink-0 border-r border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur-sm",
        active ? "hidden md:flex md:flex-col" : "hidden"
      )}
      aria-hidden={active ? undefined : true}
      inert={!active ? true : undefined}
    >
      <div className="flex flex-col items-center px-2 py-4 lg:items-stretch lg:px-5 lg:py-6">
        <Link
          href="/home"
          className="inline-flex min-h-[var(--touch-min)] items-center justify-center lg:block lg:min-h-0"
          aria-label={t.homeAria}
        >
          <BrandLogo variant="mark" className="h-9 w-9 lg:hidden" />
          <BrandLogo className="hidden lg:block" />
        </Link>
        <p className="mt-2 hidden text-xs text-[var(--muted)] lg:block">
          {t.brandTagline}
        </p>
      </div>

      <nav
        className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 pb-4 lg:px-3"
        aria-label={t.navAria}
      >
        {DESKTOP_NAV.map((item) => {
          const activeItem = isNavActive(pathname, item.href);
          const Icon = item.icon;
          const label = navLabel(t, item.key);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={label}
              aria-label={label}
              onMouseEnter={() => prefetchRouteApis(item.href)}
              onFocus={() => prefetchRouteApis(item.href)}
              aria-current={activeItem ? "page" : undefined}
              className={cn(
                "pressable flex min-h-[var(--touch-min)] items-center justify-center gap-2.5 rounded-[var(--radius-control)] px-2 py-2 text-sm font-medium transition lg:justify-start lg:px-3",
                activeItem ? "nav-active" : "nav-idle"
              )}
            >
              <Icon
                className="h-5 w-5 shrink-0 opacity-90 lg:h-4 lg:w-4"
                aria-hidden
                strokeWidth={activeItem ? 2.4 : 2}
              />
              <span className="hidden truncate lg:inline">{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-col items-center gap-2 border-t border-[var(--border)] p-2 lg:items-stretch lg:space-y-2 lg:p-3 lg:gap-0">
        <LanguageToggle
          className={cn(
            "w-full justify-center",
            "max-lg:flex-col max-lg:min-h-0 max-lg:gap-1 max-lg:p-1"
          )}
        />
        <Button
          variant="ghost"
          className="hidden w-full lg:inline-flex"
          onClick={logout}
        >
          {t.logout}
        </Button>
        <IconButton
          label={t.logout}
          className="lg:hidden"
          onClick={logout}
        >
          <LogOut className="h-4 w-4" aria-hidden />
        </IconButton>
      </div>
    </aside>
  );
}
