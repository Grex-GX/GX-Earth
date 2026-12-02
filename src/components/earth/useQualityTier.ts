import { useEffect, useState } from "react";

import { PORTRAIT_BREAKPOINT } from "@/lib/earth-config";

export type QualityTier = {
  maxDpr: number;
  antialias: boolean;
  segments: number;
  stars: number;
};

const DESKTOP: QualityTier = { maxDpr: 2, antialias: true, segments: 96, stars: 4000 };
const MOBILE: QualityTier = { maxDpr: 1.5, antialias: false, segments: 64, stars: 1500 };

// Picks rendering quality from screen size and pointer type; phones get a lighter tier.
export function useQualityTier(): QualityTier {
  const [tier, setTier] = useState<QualityTier>(DESKTOP);
  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const small = window.innerWidth < PORTRAIT_BREAKPOINT;
    setTier(coarse || small ? MOBILE : DESKTOP);
  }, []);
  return tier;
}
