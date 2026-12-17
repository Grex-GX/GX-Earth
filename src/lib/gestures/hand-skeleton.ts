import type { HandSide } from "./dual-hand-tracker";
import type { GestureName } from "./gesture-machine";
import { palmCentre } from "./hand-metrics";
import type { Landmark } from "./hand-metrics";

export type SkeletonStatus =
  | "off"
  | "initializing"
  | "searching"
  | "calibrating"
  | "active"
  | "lost"
  | "error";

export type SkeletonHand = {
  side: HandSide;
  role: "control" | "tracked";
  landmarks: ReadonlyArray<Landmark>;
  confidence: number;
};

export type SkeletonFrame = {
  hands: ReadonlyArray<SkeletonHand>;
  status: SkeletonStatus;
  gesture: GestureName;
  confidence: number;
  calibration: number;
  physical: boolean;
  videoWidth: number;
  videoHeight: number;
  latencyMs: number;
  updatedAt: number;
};

export type CanvasPoint = { x: number; y: number };
export type ProjectionFit = "contain" | "cover";

// 20 anatomical rays from wrist (0) through each digit matching the reference layout.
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
];

export const FINGERTIP_INDICES: ReadonlyArray<number> = [4, 8, 12, 16, 20];
export const RING_NODE_INDICES: ReadonlyArray<number> = [0, 4, 8, 12, 16, 20];

// Projects normalized [0..1] MediaPipe landmark coordinates onto the digital canvas.
export function projectLandmarkToCanvas(
  landmark: Landmark,
  videoWidth: number,
  videoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  mirrored: boolean,
  fit: ProjectionFit = "contain",
): CanvasPoint {
  const normX = mirrored ? 1 - landmark.x : landmark.x;
  const normY = landmark.y;
  if (videoWidth <= 0 || videoHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return {
      x: normX * canvasWidth,
      y: normY * canvasHeight,
    };
  }
  const scaleX = canvasWidth / videoWidth;
  const scaleY = canvasHeight / videoHeight;
  const scale = fit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
  const renderedWidth = videoWidth * scale;
  const renderedHeight = videoHeight * scale;
  const offsetX = (canvasWidth - renderedWidth) / 2;
  const offsetY = (canvasHeight - renderedHeight) / 2;
  return {
    x: offsetX + normX * renderedWidth,
    y: offsetY + normY * renderedHeight,
  };
}

function drawHolographicBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  active: boolean,
  hasHands: boolean,
  nowMs: number,
  reducedMotion: boolean,
): void {
  ctx.save();
  // Subtle micro-grid lines.
  ctx.strokeStyle = "rgba(0, 200, 255, 0.05)";
  ctx.lineWidth = 0.75;
  const step = 22;
  ctx.beginPath();
  for (let x = step; x < width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = step; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Subtle center crosshair ticks.
  const cx = width / 2;
  const cy = height / 2;
  ctx.strokeStyle = "rgba(0, 200, 255, 0.14)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy);
  ctx.lineTo(cx - 3, cy);
  ctx.moveTo(cx + 3, cy);
  ctx.lineTo(cx + 8, cy);
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx, cy - 3);
  ctx.moveTo(cx, cy + 3);
  ctx.lineTo(cx, cy + 8);
  ctx.stroke();

  if (active && !hasHands) {
    const breathe = reducedMotion ? 0.45 : 0.35 + 0.35 * Math.sin(nowMs * 0.004);
    ctx.strokeStyle = `rgba(0, 200, 255, ${breathe.toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawControlGestureFeedback(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<CanvasPoint>,
  rawLandmarks: ReadonlyArray<Landmark>,
  frame: SkeletonFrame,
  nowMs: number,
  reducedMotion: boolean,
): void {
  const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(nowMs * 0.009);
  const rawPalm = palmCentre(rawLandmarks);
  const palmCenter = projectLandmarkToCanvas(
    { x: rawPalm.x, y: rawPalm.y, z: 0 },
    frame.videoWidth,
    frame.videoHeight,
    ctx.canvas.width / (window.devicePixelRatio > 0 ? Math.min(2, window.devicePixelRatio) : 1),
    ctx.canvas.height / (window.devicePixelRatio > 0 ? Math.min(2, window.devicePixelRatio) : 1),
    true,
    "contain",
  );

  if (frame.status === "calibrating") {
    ctx.save();
    ctx.strokeStyle = "rgba(0, 200, 255, 0.88)";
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
      ctx.strokeStyle = "rgba(196, 248, 255, 0.94)";
      ctx.lineWidth = 1.7;
      ctx.shadowColor = "rgba(0, 200, 255, 0.85)";
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.moveTo(thumb.x, thumb.y);
      ctx.lineTo(index.x, index.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx, my, 4.5 + pulse * 1.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  if (frame.gesture === "zoom-in") {
    ctx.save();
    ctx.strokeStyle = `rgba(0, 200, 255, ${(0.5 + pulse * 0.35).toFixed(2)})`;
    ctx.lineWidth = 1.15;
    for (const tipIdx of FINGERTIP_INDICES) {
      const pt = points[tipIdx];
      if (pt !== undefined) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6 + pulse * 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (frame.gesture === "zoom-out") {
    ctx.save();
    ctx.strokeStyle = "rgba(22, 139, 255, 0.85)";
    ctx.lineWidth = 1.35;
    const radius = 12 - pulse * 2.2;
    ctx.beginPath();
    ctx.arc(palmCenter.x, palmCenter.y, radius, 0.28, Math.PI - 0.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(palmCenter.x, palmCenter.y, radius, Math.PI + 0.28, Math.PI * 2 - 0.28);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (frame.gesture === "swipe") {
    ctx.save();
    ctx.strokeStyle = "rgba(155, 240, 255, 0.78)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(palmCenter.x, palmCenter.y, 12 + pulse * 2.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSingleHand(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hand: SkeletonHand,
  frame: SkeletonFrame,
  nowMs: number,
  reducedMotion: boolean,
): void {
  if (hand.landmarks.length < 21) {
    return;
  }
  const points = hand.landmarks.map((landmark) =>
    projectLandmarkToCanvas(
      landmark,
      frame.videoWidth,
      frame.videoHeight,
      width,
      height,
      true,
      "contain",
    ),
  );

  const isControl = hand.role === "control";
  const baseAlpha = frame.physical ? 0.42 : isControl ? 0.94 : 0.76;
  const lineAlpha = (baseAlpha * 0.92).toFixed(2);
  const glowAlpha = (baseAlpha * 0.45).toFixed(2);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Pass 1: subtle electric-blue neon outer glow.
  ctx.strokeStyle = `rgba(22, 139, 255, ${glowAlpha})`;
  ctx.lineWidth = 2.6;
  ctx.shadowColor = "rgba(0, 200, 255, 0.65)";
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

  // Pass 2: crisp inner cyan-white skeleton rays.
  ctx.shadowBlur = 0;
  ctx.strokeStyle = isControl
    ? `rgba(140, 240, 255, ${lineAlpha})`
    : `rgba(56, 186, 255, ${lineAlpha})`;
  ctx.lineWidth = 1.35;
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

  // Intermediate joints: compact bright cyan dots.
  for (let i = 0; i < points.length; i += 1) {
    if (RING_NODE_INDICES.includes(i)) {
      continue;
    }
    const pt = points[i];
    if (pt === undefined) {
      continue;
    }
    ctx.fillStyle = `rgba(196, 248, 255, ${baseAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wrist (0) and fingertips (4, 8, 12, 16, 20): clean hollow glowing rings (reference design).
  ctx.shadowColor = "rgba(0, 200, 255, 0.75)";
  ctx.shadowBlur = 5;
  for (const idx of RING_NODE_INDICES) {
    const pt = points[idx];
    if (pt === undefined) {
      continue;
    }
    const radius = idx === 0 ? 4.4 : 3.9;
    ctx.fillStyle = "#030916";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isControl
      ? `rgba(205, 250, 255, ${baseAlpha.toFixed(2)})`
      : `rgba(0, 200, 255, ${baseAlpha.toFixed(2)})`;
    ctx.lineWidth = idx === 0 ? 1.65 : 1.45;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Compact L / R side label tucked below the wrist ring.
  const wrist = points[0];
  if (wrist !== undefined) {
    const tag = hand.side === "left" ? "L" : "R";
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = isControl
      ? "rgba(180, 246, 255, 0.92)"
      : "rgba(0, 200, 255, 0.78)";
    const labelY = Math.min(height - 11, wrist.y + 7);
    ctx.fillText(tag, wrist.x, labelY);
  }
  ctx.restore();

  if (isControl && !frame.physical) {
    drawControlGestureFeedback(ctx, points, hand.landmarks, frame, nowMs, reducedMotion);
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
  if (width <= 0 || height <= 0) {
    return;
  }

  const running = frame.status !== "off" && frame.status !== "error";
  drawHolographicBackdrop(
    ctx,
    width,
    height,
    running,
    frame.hands.length > 0,
    nowMs,
    reducedMotion,
  );

  for (const hand of frame.hands) {
    drawSingleHand(ctx, width, height, hand, frame, nowMs, reducedMotion);
  }
}
