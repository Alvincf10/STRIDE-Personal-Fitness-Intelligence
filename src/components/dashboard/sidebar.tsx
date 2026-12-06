"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import { apiSend, invalidateApi } from "@/lib/client/api";
import { prefetchRouteApis } from "@/lib/client/nav-prefetch";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/shared/ui";
import { MobileNav } from "@/components/dashboard/mobile-nav";

const NAV = [
  { href: "/home", label: "Beranda" },
  { href: "/activities", label: "Aktivitas Saya" },
  { href: "/performance", label: "Performa" },
  { href: "/recovery", label: "Pemulihan" },
  { href: "/coach", label: "Coach" },
  { href: "/ai-coach", label: "AI Coach" },
  { href: "/weekly-review", label: "Ulasan Mingguan" },
  { href: "/goals-races", label: "Target & Race" },
  { href: "/journey", label: "Perjalanan Saya" },
  { href: "/data-quality", label: "Kualitas Data" },
  { href: "/settings", label: "Pengaturan & Garmin" },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await apiSend("/api/auth/logout", "POST");
    invalidateApi();
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur-sm md:flex md:flex-col">
        <div className="px-5 py-6">
          <Link href="/home" className="block" aria-label="Beranda STRIDE">
            <BrandLogo />
          </Link>
          <p className="mt-2 text-xs text-[var(--muted)]">
            Inteligensi kebugaran
          </p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 pb-4" aria-label="Utama">
          {NAV.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onMouseEnter={() => prefetchRouteApis(item.href)}
                onFocus={() => prefetchRouteApis(item.href)}
                className={cn(
                  "pressable rounded-[var(--radius-control)] px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-[var(--accent)] text-[#07140F]"
                    : "text-[var(--muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-3">
          <Button variant="ghost" className="w-full" onClick={logout}>
            Keluar
          </Button>
        </div>
      </aside>

      <MobileNav />
    </>
  );
}
