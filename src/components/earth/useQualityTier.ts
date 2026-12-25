import { useEffect, useState } from "react";

import { LANDSCAPE_PHONE_MAX_HEIGHT, PORTRAIT_BREAKPOINT } from "@/lib/earth-config";

export type QualityTier = {
  maxDpr: number;
  antialias: boolean;
  segments: number;
  stars: number;
  // Fibonacci samples before the land filter (~29% become land dots).
  landTotal: number;
  oceanTotal: number;
  particles: number;
  reducedMotion: boolean;
};

const DESKTOP: QualityTier = {
  maxDpr: 1.75,
  antialias: true,
  segments: 96,
  stars: 2500,
  landTotal: 36_000,
  oceanTotal: 9000,
  particles: 120,
  reducedMotion: false,
};
const MOBILE: QualityTier = {
  maxDpr: 1,
  antialias: false,
  segments: 48,
  stars: 650,
  landTotal: 8000,
  oceanTotal: 2000,
  particles: 24,
  reducedMotion: false,
};

function detectQualityTier(): QualityTier {
  if (typeof window === "undefined") {
    return DESKTOP;
  }
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const landscapePhone =
    window.innerHeight <= LANDSCAPE_PHONE_MAX_HEIGHT && window.innerWidth > window.innerHeight;
  const small = window.innerWidth < PORTRAIT_BREAKPOINT || landscapePhone;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { ...(coarse || small ? MOBILE : DESKTOP), reducedMotion };
}

function sameTier(a: QualityTier, b: QualityTier): boolean {
  return (
    a.maxDpr === b.maxDpr &&
    a.antialias === b.antialias &&
    a.segments === b.segments &&
    a.reducedMotion === b.reducedMotion
  );
}

// Picks rendering quality synchronously on client mount and updates on orientation/resize changes.
export function useQualityTier(): QualityTier {
  const [tier, setTier] = useState<QualityTier>(detectQualityTier);
  useEffect(() => {
    const sync = (): void => {
      const next = detectQualityTier();
      setTier((prev) => (sameTier(prev, next) ? prev : next));
    };
    sync();
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
    };
  }, []);
  return tier;
}
