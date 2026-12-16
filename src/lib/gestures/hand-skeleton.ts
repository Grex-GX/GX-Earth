import type { GestureName } from "./gesture-machine";
import type { Landmark } from "./hand-metrics";
import { palmCentre } from "./hand-metrics";

export type SkeletonStatus =
  | "off"
  | "initializing"
  | "searching"
  | "calibrating"
  | "active"
  | "lost"
  | "error";

export type SkeletonFrame = {
  landmarks: ReadonlyArray<Landmark> | null;
  status: SkeletonStatus;
  gesture: GestureName;
  confidence: number;
  calibration: number;
  physical: boolean;
  videoWidth: number;
  videoHeight: number;
  updatedAt: number;
};

export type CanvasPoint = { x: number; y: number };

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  // Thumb
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  // Index finger
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  // Middle finger
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  // Ring finger
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  // Pinky finger
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  // Metacarpal palm arch
  [5, 9],
  [9, 13],
  [13, 17],
];

export const FINGERTIP_INDICES: ReadonlyArray<number> = [4, 8, 12, 16, 20];

// Projects normalized [0..1] MediaPipe landmark coordinates onto a canvas overlaid on an
// `object-cover` video element, matching horizontal mirroring (`-scale-x-100`).
export function projectLandmarkToCanvas(
  landmark: Landmark,
  videoWidth: number,
  videoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  mirrored: boolean,
): CanvasPoint {
  const normX = mirrored ? 1 - landmark.x : landmark.x;
  const normY = landmark.y;
  if (videoWidth <= 0 || videoHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return {
      x: normX * canvasWidth,
      y: normY * canvasHeight,
    };
  }
  const scale = Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight);
  const renderedWidth = videoWidth * scale;
  const renderedHeight = videoHeight * scale;
  const offsetX = (canvasWidth - renderedWidth) / 2;
  const offsetY = (canvasHeight - renderedHeight) / 2;
  return {
    x: offsetX + normX * renderedWidth,
    y: offsetY + normY * renderedHeight,
  };
}

function drawGestureCue(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<CanvasPoint>,
  frame: SkeletonFrame,
  nowMs: number,
  reducedMotion: boolean,
): void {
  const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(nowMs * 0.008);
  const palmCenter = points.reduce(
    (acc, pt, idx) => {
      if (idx === 0 || idx === 5 || idx === 9 || idx === 13 || idx === 17) {
        acc.x += pt.x / 5;
        acc.y += pt.y / 5;
      }
      return acc;
    },
    { x: 0, y: 0 },
  );

  if (frame.status === "calibrating") {
    ctx.save();
    ctx.strokeStyle = "rgba(0, 200, 255, 0.85)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(
      palmCenter.x,
      palmCenter.y,
      14,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * Math.min(1, Math.max(0.06, frame.calibration)),
    );
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (frame.gesture === "pinch") {
    const thumb = points[4];
    const index = points[8];
    if (thumb !== undefined && index !== undefined) {
      const mx = (thumb.x + index.x) / 2;
      const my = (thumb.y + index.y) / 2;
      ctx.save();
      ctx.strokeStyle = "rgba(180, 246, 255, 0.92)";
      ctx.lineWidth = 1.8;
      ctx.shadowColor = "rgba(0, 200, 255, 0.8)";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(thumb.x, thumb.y);
      ctx.lineTo(index.x, index.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx, my, 4.5 + pulse * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  if (frame.gesture === "zoom-in") {
    ctx.save();
    ctx.strokeStyle = `rgba(0, 200, 255, ${(0.55 + pulse * 0.35).toFixed(2)})`;
    ctx.lineWidth = 1.25;
    for (const tipIdx of FINGERTIP_INDICES) {
      const pt = points[tipIdx];
      if (pt !== undefined) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (frame.gesture === "zoom-out") {
    ctx.save();
    ctx.strokeStyle = "rgba(22, 139, 255, 0.82)";
    ctx.lineWidth = 1.4;
    const radius = 12 - pulse * 2.5;
    ctx.beginPath();
    ctx.arc(palmCenter.x, palmCenter.y, radius, 0.25, Math.PI - 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(palmCenter.x, palmCenter.y, radius, Math.PI + 0.25, Math.PI * 2 - 0.25);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (frame.gesture === "swipe") {
    ctx.save();
    ctx.strokeStyle = "rgba(155, 240, 255, 0.78)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(palmCenter.x, palmCenter.y, 12 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: SkeletonFrame,
  nowMs: number,
  reducedMotion: boolean,
): void {
  ctx.clearRect(0, 0, width, height);
  if (frame.landmarks === null || frame.landmarks.length < 21 || width <= 0 || height <= 0) {
    return;
  }

  const points = frame.landmarks.map((landmark) =>
    projectLandmarkToCanvas(landmark, frame.videoWidth, frame.videoHeight, width, height, true),
  );

  // Keep the overlay refined and translucent so the real hand remains clearly visible.
  const baseAlpha = frame.physical ? 0.34 : frame.status === "calibrating" ? 0.62 : 0.82;
  const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(nowMs * 0.005);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Pass 1: subtle electric-blue luminous aura.
  ctx.strokeStyle = `rgba(22, 139, 255, ${(baseAlpha * 0.48).toFixed(2)})`;
  ctx.lineWidth = 2.6;
  ctx.shadowColor = "rgba(0, 200, 255, 0.55)";
  ctx.shadowBlur = 7;
  ctx.beginPath();
  for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
    const a = points[startIdx];
    const b = points[endIdx];
    if (a !== undefined && b !== undefined) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }
  ctx.stroke();

  // Pass 2: crisp inner cyan wireframe.
  ctx.shadowBlur = 0;
  ctx.strokeStyle = `rgba(0, 200, 255, ${(baseAlpha * 0.92).toFixed(2)})`;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
    const a = points[startIdx];
    const b = points[endIdx];
    if (a !== undefined && b !== undefined) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }
  ctx.stroke();

  // Subtle palm anchor cross-reticle.
  const rawPalm = palmCentre(frame.landmarks);
  const palmPt = projectLandmarkToCanvas(
    { x: rawPalm.x, y: rawPalm.y, z: 0 },
    frame.videoWidth,
    frame.videoHeight,
    width,
    height,
    true,
  );
  ctx.strokeStyle = `rgba(0, 200, 255, ${(baseAlpha * 0.35).toFixed(2)})`;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(palmPt.x - 4, palmPt.y);
  ctx.lineTo(palmPt.x + 4, palmPt.y);
  ctx.moveTo(palmPt.x, palmPt.y - 4);
  ctx.lineTo(palmPt.x, palmPt.y + 4);
  ctx.stroke();

  // Joint nodes and fingertip markers.
  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    if (pt === undefined) {
      continue;
    }
    const isTip = FINGERTIP_INDICES.includes(i);
    const isWrist = i === 0;
    ctx.fillStyle = isTip
      ? `rgba(210, 250, 255, ${baseAlpha.toFixed(2)})`
      : `rgba(0, 200, 255, ${(baseAlpha * 0.88).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, isTip ? 2.1 : isWrist ? 2.2 : 1.5, 0, Math.PI * 2);
    ctx.fill();

    if (isTip || isWrist) {
      ctx.strokeStyle = `rgba(0, 200, 255, ${(baseAlpha * (0.45 + 0.25 * pulse)).toFixed(2)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isTip ? 3.5 : 3.8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  if (!frame.physical) {
    drawGestureCue(ctx, points, frame, nowMs, reducedMotion);
  }
}
