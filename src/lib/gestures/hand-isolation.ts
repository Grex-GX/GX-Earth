import { projectLandmarkToCanvas } from "./hand-skeleton";
import type { CanvasPoint, ProjectionFit, SkeletonHand } from "./hand-skeleton";

export type FingerCapsule = {
  from: CanvasPoint;
  to: CanvasPoint;
  width: number;
};

export type HandMaskSpec = {
  palmPolygon: ReadonlyArray<CanvasPoint>;
  capsules: ReadonlyArray<FingerCapsule>;
  palmScalePx: number;
  featherPx: number;
};

export type HandIsolator = {
  drawIsolatedHands: (
    targetCtx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dpr: number,
    video: HTMLVideoElement | null,
    hands: ReadonlyArray<SkeletonHand>,
    fit?: ProjectionFit,
  ) => boolean;
  dispose: () => void;
};

const PALM_HULL_INDICES: ReadonlyArray<number> = [0, 1, 2, 5, 9, 13, 17];

const FINGER_CHAINS: ReadonlyArray<{
  segments: ReadonlyArray<readonly [number, number]>;
  baseRatio: number;
  tipRatio: number;
}> = [
  {
    segments: [
      [1, 2],
      [2, 3],
      [3, 4],
    ],
    baseRatio: 0.28,
    tipRatio: 0.2,
  },
  {
    segments: [
      [5, 6],
      [6, 7],
      [7, 8],
    ],
    baseRatio: 0.24,
    tipRatio: 0.16,
  },
  {
    segments: [
      [9, 10],
      [10, 11],
      [11, 12],
    ],
    baseRatio: 0.24,
    tipRatio: 0.16,
  },
  {
    segments: [
      [13, 14],
      [14, 15],
      [15, 16],
    ],
    baseRatio: 0.23,
    tipRatio: 0.155,
  },
  {
    segments: [
      [17, 18],
      [18, 19],
      [19, 20],
    ],
    baseRatio: 0.21,
    tipRatio: 0.145,
  },
];

// Builds a tight anatomical silhouette mask (palm hull + tapered finger capsules) strictly
// from the 21 tracked landmarks so face and room background can never leak into the frame.
export function buildHandMaskSpec(points: ReadonlyArray<CanvasPoint>): HandMaskSpec | null {
  if (points.length < 21) {
    return null;
  }
  const wrist = points[0];
  const middleMcp = points[9];
  if (wrist === undefined || middleMcp === undefined) {
    return null;
  }

  const palmScalePx = Math.max(12, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));
  const palmPolygon: Array<CanvasPoint> = [];
  for (const idx of PALM_HULL_INDICES) {
    const pt = points[idx];
    if (pt !== undefined) {
      palmPolygon.push(pt);
    }
  }

  const capsules: Array<FingerCapsule> = [];
  for (const chain of FINGER_CHAINS) {
    const segCount = chain.segments.length;
    chain.segments.forEach(([aIdx, bIdx], step) => {
      const from = points[aIdx];
      const to = points[bIdx];
      if (from !== undefined && to !== undefined) {
        const t = segCount > 1 ? step / (segCount - 1) : 0;
        const ratio = chain.baseRatio + (chain.tipRatio - chain.baseRatio) * t;
        capsules.push({
          from,
          to,
          width: Math.max(4, palmScalePx * ratio),
        });
      }
    });
  }

  return {
    palmPolygon,
    capsules,
    palmScalePx,
    featherPx: Math.min(7, Math.max(2.5, palmScalePx * 0.085)),
  };
}

function drawMaskGeometry(ctx: CanvasRenderingContext2D, spec: HandMaskSpec): void {
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(255, 255, 255, 0.9)";
  ctx.shadowBlur = spec.featherPx;

  if (spec.palmPolygon.length >= 3) {
    const first = spec.palmPolygon[0];
    if (first !== undefined) {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < spec.palmPolygon.length; i += 1) {
        const pt = spec.palmPolygon[i];
        if (pt !== undefined) {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = Math.max(4, spec.palmScalePx * 0.16);
      ctx.stroke();
    }
  }

  for (const capsule of spec.capsules) {
    ctx.lineWidth = capsule.width;
    ctx.beginPath();
    ctx.moveTo(capsule.from.x, capsule.from.y);
    ctx.lineTo(capsule.to.x, capsule.to.y);
    ctx.stroke();
  }
  ctx.restore();
}

function computeVideoRect(
  videoWidth: number,
  videoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  fit: ProjectionFit,
): { x: number; y: number; width: number; height: number } {
  const scaleX = canvasWidth / videoWidth;
  const scaleY = canvasHeight / videoHeight;
  const scale = fit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
  const renderedWidth = videoWidth * scale;
  const renderedHeight = videoHeight * scale;
  return {
    x: (canvasWidth - renderedWidth) / 2,
    y: (canvasHeight - renderedHeight) / 2,
    width: renderedWidth,
    height: renderedHeight,
  };
}

// Lightweight zero-extra-ML hand isolator: composites the mirrored webcam frame strictly
// inside the 21-landmark anatomical hand silhouette(s), hiding face and room background.
export function createHandIsolator(): HandIsolator {
  let offscreen: HTMLCanvasElement | null = null;

  return {
    drawIsolatedHands(
      targetCtx,
      width,
      height,
      dpr,
      video,
      hands,
      fit = "contain",
    ): boolean {
      if (
        video === null ||
        video.readyState < 2 ||
        video.videoWidth <= 0 ||
        video.videoHeight <= 0 ||
        hands.length === 0 ||
        width <= 0 ||
        height <= 0
      ) {
        return false;
      }

      if (offscreen === null) {
        offscreen = document.createElement("canvas");
      }
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (offscreen.width !== targetW || offscreen.height !== targetH) {
        offscreen.width = targetW;
        offscreen.height = targetH;
      }

      const maskCtx = offscreen.getContext("2d");
      if (maskCtx === null) {
        return false;
      }

      maskCtx.save();
      maskCtx.setTransform(1, 0, 0, 1, 0, 0);
      maskCtx.clearRect(0, 0, targetW, targetH);
      maskCtx.scale(dpr, dpr);

      let drewAny = false;
      for (const hand of hands) {
        if (hand.landmarks.length < 21) {
          continue;
        }
        const points = hand.landmarks.map((landmark) =>
          projectLandmarkToCanvas(
            landmark,
            video.videoWidth,
            video.videoHeight,
            width,
            height,
            true,
            fit,
          ),
        );
        const spec = buildHandMaskSpec(points);
        if (spec !== null) {
          drawMaskGeometry(maskCtx, spec);
          drewAny = true;
        }
      }

      if (!drewAny) {
        maskCtx.restore();
        return false;
      }

      // Composite mirrored real hand strictly inside the anatomical mask.
      const rect = computeVideoRect(video.videoWidth, video.videoHeight, width, height, fit);
      maskCtx.globalCompositeOperation = "source-in";
      maskCtx.save();
      maskCtx.translate(width, 0);
      maskCtx.scale(-1, 1);
      maskCtx.drawImage(video, width - rect.x - rect.width, rect.y, rect.width, rect.height);
      maskCtx.restore();

      // Subtle cool holographic color harmonization over the isolated real hand.
      maskCtx.globalCompositeOperation = "source-atop";
      maskCtx.fillStyle = "rgba(0, 180, 230, 0.14)";
      maskCtx.fillRect(0, 0, width, height);
      maskCtx.restore();

      targetCtx.save();
      targetCtx.globalAlpha = 0.88;
      targetCtx.drawImage(offscreen, 0, 0, width, height);
      targetCtx.restore();
      return true;
    },

    dispose() {
      if (offscreen !== null) {
        offscreen.width = 0;
        offscreen.height = 0;
        offscreen = null;
      }
    },
  };
}
