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

// Centralized visual configuration for the digital hand skeleton renderer.
// Adjust diameter, stroke width, glow intensity, and colors here without changing rendering logic.
export type HandSkeletonStyle = {
  landmarkRadius: number;
  lineWidth: number;
  glowWidth: number;
  glowBlur: number;
  glowAlpha: number;
  primaryStroke: string;
  secondaryStroke: string;
  glowColor: string;
  jointFill: string;
  jointStroke: string;
  jointStrokeWidth: number;
};

export const HAND_SKELETON_STYLE: HandSkeletonStyle = {
  landmarkRadius: 2.5,
  lineWidth: 1.3,
  glowWidth: 2.5,
  glowBlur: 6,
  glowAlpha: 0.42,
  primaryStroke: "rgba(130, 238, 255, 0.94)",
  secondaryStroke: "rgba(56, 188, 255, 0.86)",
  glowColor: "rgba(22, 139, 255, 0.62)",
  jointFill: "#030b18",
  jointStroke: "rgba(195, 248, 255, 0.96)",
  jointStrokeWidth: 1.2,
};

export type DrawSkeletonOptions = {
  clear?: boolean;
  showBackdrop?: boolean;
  enableShadowBlur?: boolean;
};

// 20 anatomical rays from wrist (0) through each digit.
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

export function drawHolographicBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  active: boolean,
  hasHands: boolean,
  nowMs: number,
  reducedMotion: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = "rgba(0, 200, 255, 0.045)";
  ctx.lineWidth = 0.75;
  const step = 24;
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

  const cx = width / 2;
  const cy = height / 2;
  ctx.strokeStyle = "rgba(0, 200, 255, 0.14)";
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy);
  ctx.lineTo(cx - 3, cy);
  ctx.moveTo(cx + 3, cy);
  ctx.lineTo(cx + 7, cy);
  ctx.moveTo(cx, cy - 7);
  ctx.lineTo(cx, cy - 3);
  ctx.moveTo(cx, cy + 3);
  ctx.lineTo(cx, cy + 7);
  ctx.stroke();

  if (active && !hasHands) {
    const breathe = reducedMotion ? 0.45 : 0.32 + 0.32 * Math.sin(nowMs * 0.004);
    ctx.strokeStyle = `rgba(0, 200, 255, ${breathe.toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawControlGestureFeedback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  points: ReadonlyArray<CanvasPoint>,
  rawLandmarks: ReadonlyArray<Landmark>,
  frame: SkeletonFrame,
  nowMs: number,
  reducedMotion: boolean,
  enableShadowBlur: boolean,
): void {
  const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(nowMs * 0.009);
  const rawPalm = palmCentre(rawLandmarks);
  const palmCenter = projectLandmarkToCanvas(
    { x: rawPalm.x, y: rawPalm.y, z: 0 },
    frame.videoWidth,
    frame.videoHeight,
    width,
    height,
    true,
    "contain",
  );

  if (frame.status === "calibrating") {
    ctx.save();
    ctx.strokeStyle = "rgba(0, 200, 255, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(
      palmCenter.x,
      palmCenter.y,
      13,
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
      ctx.strokeStyle = "rgba(196, 248, 255, 0.92)";
      ctx.lineWidth = 1.5;
      if (enableShadowBlur) {
        ctx.shadowColor = "rgba(0, 200, 255, 0.8)";
        ctx.shadowBlur = 6;
      }
      ctx.beginPath();
      ctx.moveTo(thumb.x, thumb.y);
      ctx.lineTo(index.x, index.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx, my, 4 + pulse * 1.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  if (frame.gesture === "zoom-in") {
    ctx.save();
    ctx.strokeStyle = `rgba(0, 200, 255, ${(0.48 + pulse * 0.3).toFixed(2)})`;
    ctx.lineWidth = 1.05;
    for (const tipIdx of FINGERTIP_INDICES) {
      const pt = points[tipIdx];
      if (pt !== undefined) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5 + pulse * 1.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (frame.gesture === "zoom-out") {
    ctx.save();
    ctx.strokeStyle = "rgba(22, 139, 255, 0.82)";
    ctx.lineWidth = 1.25;
    const radius = 11 - pulse * 2;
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
    ctx.strokeStyle = "rgba(155, 240, 255, 0.75)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(palmCenter.x, palmCenter.y, 11 + pulse * 2.4, 0, Math.PI * 2);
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
  style: HandSkeletonStyle,
  enableShadowBlur: boolean,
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
  const baseAlpha = frame.physical ? 0.42 : isControl ? 0.95 : 0.78;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Pass 1: subtle electric-blue neon outer glow.
  ctx.globalAlpha = baseAlpha * style.glowAlpha;
  ctx.strokeStyle = style.glowColor;
  ctx.lineWidth = enableShadowBlur ? style.glowWidth : style.glowWidth * 1.35;
  if (enableShadowBlur) {
    ctx.shadowColor = style.glowColor;
    ctx.shadowBlur = style.glowBlur;
  }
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

  // Pass 2: consistent-thickness crisp cyan anatomical skeleton lines.
  if (enableShadowBlur) {
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = baseAlpha;
  ctx.strokeStyle = isControl ? style.primaryStroke : style.secondaryStroke;
  ctx.lineWidth = style.lineWidth;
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

  // All 21 landmarks rendered with uniform diameter (no oversized fingertip circles).
  if (enableShadowBlur) {
    ctx.shadowColor = style.glowColor;
    ctx.shadowBlur = style.glowBlur * 0.65;
  }
  ctx.lineWidth = style.jointStrokeWidth;
  for (const pt of points) {
    ctx.fillStyle = style.jointFill;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, style.landmarkRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isControl ? style.jointStroke : style.secondaryStroke;
    ctx.stroke();
  }
  if (enableShadowBlur) {
    ctx.shadowBlur = 0;
  }

  // Discreet L / R side label below wrist (0).
  const wrist = points[0];
  if (wrist !== undefined) {
    const tag = hand.side === "left" ? "L" : "R";
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = isControl ? "rgba(185, 246, 255, 0.92)" : "rgba(0, 200, 255, 0.78)";
    const labelY = Math.min(height - 11, wrist.y + style.landmarkRadius + 4);
    ctx.fillText(tag, wrist.x, labelY);
  }
  ctx.restore();

  if (isControl && !frame.physical) {
    drawControlGestureFeedback(
      ctx,
      width,
      height,
      points,
      hand.landmarks,
      frame,
      nowMs,
      reducedMotion,
      enableShadowBlur,
    );
  }
}

export function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: SkeletonFrame,
  nowMs: number,
  reducedMotion: boolean,
  style: HandSkeletonStyle = HAND_SKELETON_STYLE,
  options: DrawSkeletonOptions = {},
): void {
  if (width <= 0 || height <= 0) {
    return;
  }
  const clear = options.clear ?? true;
  const showBackdrop = options.showBackdrop ?? true;
  const enableShadowBlur = options.enableShadowBlur ?? true;

  if (clear) {
    ctx.clearRect(0, 0, width, height);
  }

  const running = frame.status !== "off" && frame.status !== "error";
  if (showBackdrop) {
    drawHolographicBackdrop(
      ctx,
      width,
      height,
      running,
      frame.hands.length > 0,
      nowMs,
      reducedMotion,
    );
  }

  for (const hand of frame.hands) {
    drawSingleHand(ctx, width, height, hand, frame, nowMs, reducedMotion, style, enableShadowBlur);
  }
}
