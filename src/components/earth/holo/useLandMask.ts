import { useEffect, useState } from "react";

import type { LandMask } from "@/lib/land-sampling";

const MASK_URL = "/textures/land_mask_1024.png";

// Decodes the small land mask once into a byte array; the image itself is released afterwards.
export function useLandMask(): LandMask | null {
  const [mask, setMask] = useState<LandMask | null>(null);
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    const handleLoad = (): void => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (ctx === null || cancelled) {
        return;
      }
      ctx.drawImage(img, 0, 0);
      const rgba = ctx.getImageData(0, 0, img.width, img.height).data;
      const data = new Uint8Array(img.width * img.height);
      for (let i = 0; i < data.length; i++) {
        data[i] = rgba[i * 4] ?? 0;
      }
      setMask({ width: img.width, height: img.height, data });
    };
    img.addEventListener("load", handleLoad);
    img.src = MASK_URL;
    return () => {
      cancelled = true;
      img.removeEventListener("load", handleLoad);
    };
  }, []);
  return mask;
}
