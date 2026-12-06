"use client";

import { cn } from "@/lib/utils/cn";
import { useLocale, type Locale } from "@/lib/i18n";

export function LanguageToggle({ className }: { className?: string }) {
  const { locale, setLocale, t } = useLocale();

  function select(next: Locale) {
    setLocale(next);
  }

  return (
    <div
      className={cn(
        "inline-flex min-h-[var(--touch-min)] items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-1",
        className
      )}
      role="group"
      aria-label={t.language}
    >
      {(["id", "en"] as const).map((code) => {
        const active = locale === code;
        const label = code === "id" ? t.languageId : t.languageEn;
        return (
          <button
            key={code}
            type="button"
            onClick={() => select(code)}
            aria-pressed={active}
            className={cn(
              "pressable min-h-9 min-w-9 rounded-[calc(var(--radius-control)-2px)] px-2 text-xs font-semibold transition sm:min-w-11 sm:px-2.5",
              active
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            )}
          >
            {code === "id" ? "ID" : "EN"}
            <span className="sr-only">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
