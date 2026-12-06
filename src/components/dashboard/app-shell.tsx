"use client";

import { TABLET_UP_MQ, useMediaQuery } from "@/lib/hooks/use-media-query";
import { Sidebar } from "@/components/dashboard/sidebar";
import { MobileNav } from "@/components/dashboard/mobile-nav";

/**
 * Responsive application shell.
 *
 * Breakpoints:
 * - <768px: mobile header + bottom nav
 * - 768–1023px: compact icon sidebar (tablet portrait)
 * - ≥1024px: full labeled sidebar
 *
 * After hydration, mounts exclusive chrome so hidden nav is not in the AT tree.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const isTabletUp = useMediaQuery(TABLET_UP_MQ);
  const unresolved = isTabletUp === null;
  const showSidebar = unresolved || isTabletUp === true;
  const showMobile = unresolved || isTabletUp === false;

  return (
    <div className="flex min-h-[100dvh] flex-col md:flex-row">
      {showSidebar ? (
        <Sidebar active={unresolved || isTabletUp === true} />
      ) : null}
      {showMobile ? (
        <MobileNav active={unresolved || isTabletUp === false} />
      ) : null}
      <main className="app-main app-main-pad-mobile mx-auto w-full min-w-0 flex-1 overflow-x-hidden px-4 pt-4 sm:px-5 md:px-5 md:pb-10 md:pt-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
