"use client";

import { useEffect, useId } from "react";
import { cn } from "@/lib/utils/cn";

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  closeLabel?: string;
  className?: string;
};

/**
 * Mobile bottom sheet primitive — reusable across pages.
 * Escape closes; body scroll locks while open.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  description,
  children,
  closeLabel = "Close",
  className,
}: BottomSheetProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 md:hidden" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-black/55"
        aria-label={closeLabel}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto border border-[var(--border)] bg-[var(--surface)] px-4 pt-3 shadow-[var(--shadow-sheet)]",
          "rounded-t-[var(--radius-sheet)] pb-[max(1rem,var(--safe-bottom))]",
          className
        )}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[var(--border)]" />
        <h2 id={titleId} className="type-title tracking-tight">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>
        ) : null}
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
