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
  segments: 64,
  stars: 2500,
  landTotal: 200_000,
  oceanTotal: 9000,
  particles: 1500,
  reducedMotion: false,
};
const MOBILE: QualityTier = {
  maxDpr: 1.25,
  antialias: false,
  segments: 48,
  stars: 900,
  landTotal: 76_000,
  oceanTotal: 4000,
  particles: 400,
  reducedMotion: false,
};

// Picks rendering quality from screen size and pointer type; phones get a lighter tier.
export function useQualityTier(): QualityTier {
  const [tier, setTier] = useState<QualityTier>(DESKTOP);
  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const small = window.innerWidth < PORTRAIT_BREAKPOINT;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTier({ ...(coarse || small ? MOBILE : DESKTOP), reducedMotion });
  }, []);
  return tier;
}
