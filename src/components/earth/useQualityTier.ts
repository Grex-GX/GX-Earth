import { useEffect, useState } from "react";

import { PORTRAIT_BREAKPOINT } from "@/lib/earth-config";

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
  const small = window.innerWidth < PORTRAIT_BREAKPOINT;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { ...(coarse || small ? MOBILE : DESKTOP), reducedMotion };
}

// Picks rendering quality synchronously on client mount to avoid rebuilding geometries on phones.
export function useQualityTier(): QualityTier {
  const [tier, setTier] = useState<QualityTier>(detectQualityTier);
  useEffect(() => {
    setTier(detectQualityTier());
  }, []);
  return tier;
}
