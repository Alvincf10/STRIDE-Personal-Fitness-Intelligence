"use client";

import { useEffect, useState } from "react";

/**
 * Subscribe to a CSS media query. Returns `null` until mounted so SSR/CSR
 * can avoid exclusive chrome flashes.
 */
export function useMediaQuery(query: string): boolean | null {
  const [matches, setMatches] = useState<boolean | null>(null);

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}

/** Sidebar chrome (compact or full) — tablet portrait and up. */
export const TABLET_UP_MQ = "(min-width: 768px)";

/** Full labeled sidebar — desktop / tablet landscape+. */
export const DESKTOP_MQ = "(min-width: 1024px)";

/** @deprecated Prefer TABLET_UP_MQ for shell mounting. */
export const SIDEBAR_MQ = TABLET_UP_MQ;
