import { GESTURE_CONFIG } from "./gesture-config";
import type { GestureConfig } from "./gesture-config";
import type { HandFrame } from "./gesture-machine";
import { palmCentre } from "./hand-metrics";
import type { Landmark, PalmPoint } from "./hand-metrics";
import { createHandSmoother } from "./smoothing";
import type { HandSmoother } from "./smoothing";

export type HandSide = "left" | "right";

export type RawHandDetection = {
  landmarks: ReadonlyArray<Landmark>;
  handedness: string;
  confidence: number;
};

export type TrackedHand = {
  side: HandSide;
  role: "control" | "tracked";
  landmarks: ReadonlyArray<Landmark>;
  rawLandmarks: ReadonlyArray<Landmark>;
  confidence: number;
  palm: PalmPoint;
};

export type DualHandSnapshot = {
  hands: ReadonlyArray<TrackedHand>;
  primarySide: HandSide | null;
  primaryRawFrame: HandFrame | null;
  handCount: number;
  leftDetected: boolean;
  rightDetected: boolean;
};

export type DualHandTracker = {
  update: (detections: ReadonlyArray<RawHandDetection>, nowMs: number) => DualHandSnapshot;
  reset: () => void;
};

type HandSlot = {
  side: HandSide;
  active: boolean;
  smoother: HandSmoother;
  lastPalm: PalmPoint;
  vx: number;
  vy: number;
  lastSeenMs: number;
  oppositeVotes: number;
  ageFrames: number;
};

const MAX_PREDICT_DT_S = 0.08;
const MAX_SINGLE_SLOT_JUMP = 0.35;
const STRONG_HANDEDNESS_CONFIDENCE = 0.78;
const STRONG_HANDEDNESS_PENALTY = 0.18;
const MILD_HANDEDNESS_PENALTY = 0.04;
const INITIAL_HANDEDNESS_CONFIDENCE = 0.72;
const INITIAL_POSITION_DEADZONE = 0.08;
const REASSIGN_CONFIDENCE = 0.72;
const REASSIGN_STRONG_CONFIDENCE = 0.88;
const REASSIGN_VOTE_THRESHOLD = 4;

// When passing raw unmirrored <video> directly to @mediapipe/tasks-vision HandLandmarker,
// reported handedness matches the user's own physical hand ("Left" -> left, "Right" -> right).
export function normalizeCameraHandedness(label: string): HandSide | null {
  const lower = label.trim().toLowerCase();
  if (lower === "left") {
    return "left";
  }
  if (lower === "right") {
    return "right";
  }
  return null;
}

function createSlot(side: HandSide, c: GestureConfig): HandSlot {
  return {
    side,
    active: false,
    smoother: createHandSmoother(c.visualMinCutoff, c.visualBeta),
    lastPalm: { x: 0.5, y: 0.5 },
    vx: 0,
    vy: 0,
    lastSeenMs: -Infinity,
    oppositeVotes: 0,
    ageFrames: 0,
  };
}

function resetSlot(slot: HandSlot): void {
  slot.active = false;
  slot.vx = 0;
  slot.vy = 0;
  slot.lastSeenMs = -Infinity;
  slot.oppositeVotes = 0;
  slot.ageFrames = 0;
  slot.smoother.reset();
}

function predictPalm(slot: HandSlot, nowMs: number): PalmPoint {
  const dt = Math.min(MAX_PREDICT_DT_S, Math.max(0, (nowMs - slot.lastSeenMs) / 1000));
  return {
    x: slot.lastPalm.x + slot.vx * dt,
    y: slot.lastPalm.y + slot.vy * dt,
  };
}

function handednessCost(detection: RawHandDetection, side: HandSide): number {
  const reported = normalizeCameraHandedness(detection.handedness);
  if (reported === null || reported === side) {
    return 0;
  }
  return detection.confidence >= STRONG_HANDEDNESS_CONFIDENCE
    ? STRONG_HANDEDNESS_PENALTY
    : MILD_HANDEDNESS_PENALTY;
}

function matchCost(slot: HandSlot, detection: RawHandDetection, palm: PalmPoint, nowMs: number): number {
  const predicted = predictPalm(slot, nowMs);
  const dist = Math.hypot(palm.x - predicted.x, palm.y - predicted.y);
  return dist + handednessCost(detection, slot.side);
}

function fallbackSideByPosition(palm: PalmPoint): HandSide {
  // In raw camera coordinates (before mirroring), smaller X appears on the mirrored right.
  return palm.x < 0.5 ? "right" : "left";
}

function updateSlot(
  slot: HandSlot,
  detection: RawHandDetection,
  palm: PalmPoint,
  nowMs: number,
): ReadonlyArray<Landmark> {
  if (!slot.active) {
    slot.smoother.reset();
    slot.vx = 0;
    slot.vy = 0;
    slot.ageFrames = 0;
  } else {
    const dt = (nowMs - slot.lastSeenMs) / 1000;
    if (dt > 0.001 && dt <= 0.15) {
      const nextVx = (palm.x - slot.lastPalm.x) / dt;
      const nextVy = (palm.y - slot.lastPalm.y) / dt;
      slot.vx = slot.vx * 0.4 + nextVx * 0.6;
      slot.vy = slot.vy * 0.4 + nextVy * 0.6;
    } else {
      slot.vx = 0;
      slot.vy = 0;
    }
  }
  slot.active = true;
  slot.lastPalm = palm;
  slot.lastSeenMs = nowMs;
  slot.ageFrames += 1;
  return slot.smoother.sample(detection.landmarks, nowMs);
}

// Tracks up to two hands independently with persistent left/right slots and velocity-predicted
// assignment so crossing or briefly overlapping hands keep stable identities, while delegating
// camera control to one sticky primary hand at a time.
export function createDualHandTracker(c: GestureConfig = GESTURE_CONFIG): DualHandTracker {
  const leftSlot = createSlot("left", c);
  const rightSlot = createSlot("right", c);
  let primarySide: HandSide | null = null;

  return {
    reset() {
      resetSlot(leftSlot);
      resetSlot(rightSlot);
      primarySide = null;
    },

    update(detections, nowMs) {
      const valid = detections
        .filter((d) => d.landmarks.length >= 21 && d.confidence >= c.keepConfidence)
        .slice(0, 2);

      if (valid.length === 0) {
        resetSlot(leftSlot);
        resetSlot(rightSlot);
        primarySide = null;
        return {
          hands: [],
          primarySide: null,
          primaryRawFrame: null,
          handCount: 0,
          leftDetected: false,
          rightDetected: false,
        };
      }

      let assignedLeft: { detection: RawHandDetection; palm: PalmPoint } | null = null;
      let assignedRight: { detection: RawHandDetection; palm: PalmPoint } | null = null;
      let sameHandSideCorrection = false;

      if (valid.length === 1) {
        const det = valid[0];
        if (det !== undefined) {
          const palm = palmCentre(det.landmarks);
          const reported = normalizeCameraHandedness(det.handedness);
          let targetSide: HandSide;
          if (leftSlot.active && rightSlot.active) {
            const costL = matchCost(leftSlot, det, palm, nowMs);
            const costR = matchCost(rightSlot, det, palm, nowMs);
            targetSide = costL <= costR ? "left" : "right";
          } else if (leftSlot.active || rightSlot.active) {
            const activeSlot = leftSlot.active ? leftSlot : rightSlot;
            const otherSlot = leftSlot.active ? rightSlot : leftSlot;
            const predicted = predictPalm(activeSlot, nowMs);
            const dist = Math.hypot(palm.x - predicted.x, palm.y - predicted.y);
            if (dist <= MAX_SINGLE_SLOT_JUMP || reported === activeSlot.side || reported === null) {
              if (
                reported !== null &&
                reported !== activeSlot.side &&
                det.confidence >= REASSIGN_CONFIDENCE
              ) {
                const voteWeight =
                  det.confidence >= REASSIGN_STRONG_CONFIDENCE && activeSlot.ageFrames <= 6
                    ? 2
                    : 1;
                activeSlot.oppositeVotes += voteWeight;
              } else if (reported === activeSlot.side) {
                activeSlot.oppositeVotes = 0;
              } else {
                activeSlot.oppositeVotes = Math.max(0, activeSlot.oppositeVotes - 1);
              }

              if (activeSlot.oppositeVotes >= REASSIGN_VOTE_THRESHOLD && dist <= MAX_SINGLE_SLOT_JUMP) {
                // Sustained high-confidence disagreement means Frame 1 picked the wrong slot:
                // move motion state across without jumping the skeleton or resetting gestures.
                otherSlot.active = true;
                otherSlot.lastPalm = activeSlot.lastPalm;
                otherSlot.vx = activeSlot.vx;
                otherSlot.vy = activeSlot.vy;
                otherSlot.lastSeenMs = activeSlot.lastSeenMs;
                otherSlot.oppositeVotes = 0;
                otherSlot.ageFrames = activeSlot.ageFrames;
                targetSide = otherSlot.side;
                sameHandSideCorrection = true;
              } else {
                targetSide = activeSlot.side;
              }
            } else {
              targetSide = otherSlot.side;
            }
          } else if (reported !== null && det.confidence >= INITIAL_HANDEDNESS_CONFIDENCE) {
            targetSide = reported;
          } else if (Math.abs(palm.x - 0.5) >= INITIAL_POSITION_DEADZONE) {
            targetSide = fallbackSideByPosition(palm);
          } else {
            targetSide = reported ?? fallbackSideByPosition(palm);
          }

          if (targetSide === "left") {
            assignedLeft = { detection: det, palm };
          } else {
            assignedRight = { detection: det, palm };
          }
        }
      } else {
        leftSlot.oppositeVotes = 0;
        rightSlot.oppositeVotes = 0;
        const det0 = valid[0];
        const det1 = valid[1];
        if (det0 !== undefined && det1 !== undefined) {
          const palm0 = palmCentre(det0.landmarks);
          const palm1 = palmCentre(det1.landmarks);

          if (leftSlot.active || rightSlot.active) {
            const cost0L = leftSlot.active
              ? matchCost(leftSlot, det0, palm0, nowMs)
              : handednessCost(det0, "left");
            const cost1R = rightSlot.active
              ? matchCost(rightSlot, det1, palm1, nowMs)
              : handednessCost(det1, "right");
            const cost0R = rightSlot.active
              ? matchCost(rightSlot, det0, palm0, nowMs)
              : handednessCost(det0, "right");
            const cost1L = leftSlot.active
              ? matchCost(leftSlot, det1, palm1, nowMs)
              : handednessCost(det1, "left");

            if (cost0L + cost1R <= cost0R + cost1L) {
              assignedLeft = { detection: det0, palm: palm0 };
              assignedRight = { detection: det1, palm: palm1 };
            } else {
              assignedRight = { detection: det0, palm: palm0 };
              assignedLeft = { detection: det1, palm: palm1 };
            }
          } else {
            const side0 = normalizeCameraHandedness(det0.handedness);
            const side1 = normalizeCameraHandedness(det1.handedness);
            if (side0 === "left" && side1 !== "left") {
              assignedLeft = { detection: det0, palm: palm0 };
              assignedRight = { detection: det1, palm: palm1 };
            } else if (side0 === "right" && side1 !== "right") {
              assignedRight = { detection: det0, palm: palm0 };
              assignedLeft = { detection: det1, palm: palm1 };
            } else if (side1 === "left" && side0 !== "left") {
              assignedLeft = { detection: det1, palm: palm1 };
              assignedRight = { detection: det0, palm: palm0 };
            } else if (side1 === "right" && side0 !== "right") {
              assignedRight = { detection: det1, palm: palm1 };
              assignedLeft = { detection: det0, palm: palm0 };
            } else if (palm0.x >= palm1.x) {
              // Larger raw X sits on the mirrored left side.
              assignedLeft = { detection: det0, palm: palm0 };
              assignedRight = { detection: det1, palm: palm1 };
            } else {
              assignedRight = { detection: det0, palm: palm0 };
              assignedLeft = { detection: det1, palm: palm1 };
            }
          }
        }
      }

      if (assignedLeft === null) {
        resetSlot(leftSlot);
      }
      if (assignedRight === null) {
        resetSlot(rightSlot);
      }

      const prevPrimary = primarySide;
      const leftDetected = assignedLeft !== null;
      const rightDetected = assignedRight !== null;

      let handoffResetFrame = false;
      if (sameHandSideCorrection) {
        primarySide = leftDetected ? "left" : rightDetected ? "right" : null;
      } else if (prevPrimary === "left" && !leftDetected) {
        primarySide = rightDetected ? "right" : null;
        handoffResetFrame = rightDetected;
      } else if (prevPrimary === "right" && !rightDetected) {
        primarySide = leftDetected ? "left" : null;
        handoffResetFrame = leftDetected;
      } else if (prevPrimary === null) {
        if (rightDetected) {
          primarySide = "right";
        } else if (leftDetected) {
          primarySide = "left";
        }
      }

      const hands: Array<TrackedHand> = [];
      let primaryRawFrame: HandFrame | null = null;

      if (assignedLeft !== null) {
        const smoothed = updateSlot(leftSlot, assignedLeft.detection, assignedLeft.palm, nowMs);
        const isPrimary = primarySide === "left";
        hands.push({
          side: "left",
          role: isPrimary ? "control" : "tracked",
          landmarks: smoothed,
          rawLandmarks: assignedLeft.detection.landmarks,
          confidence: assignedLeft.detection.confidence,
          palm: assignedLeft.palm,
        });
        if (isPrimary && !handoffResetFrame) {
          primaryRawFrame = {
            landmarks: assignedLeft.detection.landmarks,
            confidence: assignedLeft.detection.confidence,
          };
        }
      }

      if (assignedRight !== null) {
        const smoothed = updateSlot(rightSlot, assignedRight.detection, assignedRight.palm, nowMs);
        const isPrimary = primarySide === "right";
        hands.push({
          side: "right",
          role: isPrimary ? "control" : "tracked",
          landmarks: smoothed,
          rawLandmarks: assignedRight.detection.landmarks,
          confidence: assignedRight.detection.confidence,
          palm: assignedRight.palm,
        });
        if (isPrimary && !handoffResetFrame) {
          primaryRawFrame = {
            landmarks: assignedRight.detection.landmarks,
            confidence: assignedRight.detection.confidence,
          };
        }
      }

      return {
        hands,
        primarySide,
        primaryRawFrame,
        handCount: hands.length,
        leftDetected,
        rightDetected,
      };
    },
  };
}
