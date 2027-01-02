import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  computeInferenceDimensions,
  computeRollingFps,
  decideMobileStepDown,
  describeTrackerError,
  getCameraConstraintCandidates,
} from "@/components/gesture/useHandTracker";
import { APP_VERSION } from "@/lib/earth-config";
import {
  isStandaloneDisplayMode,
  shouldRegisterServiceWorker,
} from "@/lib/pwa";

const PUBLIC_DIR = join(process.cwd(), "public");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

describe("PWA manifest and service worker assets", () => {
  it("provides a valid standalone web app manifest with existing icon files", () => {
    const raw = readFileSync(join(PUBLIC_DIR, "manifest.webmanifest"), "utf8");
    const parsed: unknown = JSON.parse(raw);

    expect(isRecord(parsed)).toBe(true);
    if (!isRecord(parsed)) {
      return;
    }

    expect(parsed["name"]).toBe("GX EARTH");
    expect(parsed["short_name"]).toBe("GX EARTH");
    expect(parsed["display"]).toBe("standalone");
    expect(parsed["orientation"]).toBe("any");
    expect(parsed["background_color"]).toBe("#010308");
    expect(parsed["theme_color"]).toBe("#010308");
    expect(parsed["start_url"]).toBe("/?source=pwa");

    const icons = parsed["icons"];
    expect(Array.isArray(icons)).toBe(true);
    if (!Array.isArray(icons)) {
      return;
    }
    expect(icons.length).toBeGreaterThanOrEqual(3);

    const purposes: Array<string> = [];
    for (const entry of icons) {
      expect(isRecord(entry)).toBe(true);
      if (!isRecord(entry)) {
        continue;
      }
      const src = entry["src"];
      const purpose = entry["purpose"];
      expect(typeof src).toBe("string");
      if (typeof src === "string") {
        const relative = src.startsWith("/") ? src.slice(1) : src;
        expect(existsSync(join(PUBLIC_DIR, relative))).toBe(true);
      }
      if (typeof purpose === "string") {
        purposes.push(purpose);
      }
    }

    expect(purposes).toContain("any");
    expect(purposes).toContain("maskable");
  });

  it("includes apple-touch-icon and offline-capable service worker rules", () => {
    expect(existsSync(join(PUBLIC_DIR, "icons", "apple-touch-icon.png"))).toBe(true);
    const sw = readFileSync(join(PUBLIC_DIR, "sw.js"), "utf8");

    expect(sw).toContain("gx-earth-shell-v8");
    expect(sw).toContain('url.pathname.startsWith("/api/")');
    expect(sw).toContain("/earth/earth-geography.png");
    expect(sw).toContain("mediapipe-models");
    expect(sw).toContain("buildOfflineHtml");
    expect(sw).toContain("status: 503");
  });
});

describe("PWA runtime helpers", () => {
  it("detects standalone display modes across desktop, Android, and iOS", () => {
    expect(isStandaloneDisplayMode(false, false, false)).toBe(false);
    expect(isStandaloneDisplayMode(true, false, false)).toBe(true);
    expect(isStandaloneDisplayMode(false, true, false)).toBe(true);
    expect(isStandaloneDisplayMode(false, false, true)).toBe(true);
  });

  it("registers the service worker in production or when explicitly opted in via ?pwa=1", () => {
    expect(shouldRegisterServiceWorker(false, "", true)).toBe(false);
    expect(shouldRegisterServiceWorker(true, "", true)).toBe(true);
    expect(shouldRegisterServiceWorker(false, "?pwa=1", true)).toBe(true);
    expect(shouldRegisterServiceWorker(true, "?pwa=1", false)).toBe(false);
  });
});

describe("Hand tracker HTTPS and offline error reporting", () => {
  it("explains HTTPS, offline model download, and hardware camera errors clearly", () => {
    expect(
      describeTrackerError("SecurityError", {
        isSecureContext: false,
        isOnline: true,
        stage: "camera",
      }),
    ).toContain("HTTPS");

    expect(
      describeTrackerError("TypeError", {
        isSecureContext: true,
        isOnline: false,
        stage: "model",
      }),
    ).toContain("Offline");

    expect(
      describeTrackerError("NotAllowedError", {
        isSecureContext: true,
        isOnline: true,
        stage: "camera",
      }),
    ).toBe("Camera permission denied");

    expect(
      describeTrackerError("NotFoundError", {
        isSecureContext: true,
        isOnline: true,
        stage: "camera",
      }),
    ).toBe("No camera found");

    expect(
      describeTrackerError("NotReadableError", {
        isSecureContext: true,
        isOnline: true,
        stage: "camera",
      }),
    ).toBe("Camera is in use by another app");

    expect(
      describeTrackerError("OverconstrainedError", {
        isSecureContext: true,
        isOnline: true,
        stage: "camera",
      }),
    ).toContain("not supported");

    expect(
      describeTrackerError("TimeoutError", {
        isSecureContext: true,
        isOnline: true,
        stage: "video",
      }),
    ).toContain("video frames");

    expect(
      describeTrackerError("NotAllowedError", {
        isSecureContext: true,
        isOnline: true,
        stage: "video",
      }),
    ).toContain("video frames");

    expect(
      describeTrackerError("TypeError", {
        isSecureContext: true,
        isOnline: true,
        stage: "model",
      }),
    ).toContain("reload page");
  });

  it("provides progressive camera constraints without a rigid minimum framerate", () => {
    const mobile = getCameraConstraintCandidates(true);
    expect(mobile.length).toBe(3);
    expect(mobile[1]).toEqual({ audio: false, video: { facingMode: "user" } });
    expect(mobile[2]).toEqual({ audio: false, video: true });
    const preferredVideo = mobile[0]?.video;
    expect(typeof preferredVideo).toBe("object");
    if (isRecord(preferredVideo)) {
      if (isRecord(preferredVideo["frameRate"])) {
        expect(preferredVideo["frameRate"]["min"]).toBeUndefined();
      }
      if (isRecord(preferredVideo["width"])) {
        expect(preferredVideo["width"]["max"]).toBeUndefined();
      }
      if (isRecord(preferredVideo["height"])) {
        expect(preferredVideo["height"]["max"]).toBeUndefined();
      }
    }
  });

  it("downscales oversized mobile frames while preserving aspect ratio", () => {
    expect(computeInferenceDimensions(240, 180, 256)).toEqual({
      width: 240,
      height: 180,
      scaled: false,
    });
    const landscape = computeInferenceDimensions(1280, 720, 256);
    expect(landscape.scaled).toBe(true);
    expect(landscape.width).toBe(256);
    expect(landscape.height).toBe(144);

    const portrait = computeInferenceDimensions(720, 1280, 256);
    expect(portrait.scaled).toBe(true);
    expect(portrait.height).toBe(256);
    expect(portrait.width).toBe(144);
  });

  it("measures rolling FPS over a 1-second window and exposes v0.9.17 app version", () => {
    const timestamps: Array<number> = [];
    let fps = 0;
    for (let i = 1; i <= 20; i += 1) {
      fps = computeRollingFps(timestamps, i * 50, 0);
    }
    expect(fps).toBe(20);
    expect(APP_VERSION).toBe("v0.9.17");
  });

  it("steps down mobile hand tracking cleanly without getting trapped on a slower CPU delegate", () => {
    expect(
      decideMobileStepDown({
        mobile: false,
        steadyFrames: 30,
        steadyMs: 120,
        numHands: 2,
        delegate: "GPU",
        triedCpu: false,
        gpuBenchmarkMs: null,
      }),
    ).toBe("none");

    expect(
      decideMobileStepDown({
        mobile: true,
        steadyFrames: 12,
        steadyMs: 75,
        numHands: 2,
        delegate: "GPU",
        triedCpu: false,
        gpuBenchmarkMs: null,
      }),
    ).toBe("reduce-hands");

    expect(
      decideMobileStepDown({
        mobile: true,
        steadyFrames: 12,
        steadyMs: 110,
        numHands: 1,
        delegate: "GPU",
        triedCpu: false,
        gpuBenchmarkMs: null,
      }),
    ).toBe("try-cpu");

    expect(
      decideMobileStepDown({
        mobile: true,
        steadyFrames: 10,
        steadyMs: 135,
        numHands: 1,
        delegate: "CPU",
        triedCpu: true,
        gpuBenchmarkMs: 110,
      }),
    ).toBe("restore-gpu");

    expect(
      decideMobileStepDown({
        mobile: true,
        steadyFrames: 10,
        steadyMs: 42,
        numHands: 1,
        delegate: "CPU",
        triedCpu: true,
        gpuBenchmarkMs: 110,
      }),
    ).toBe("none");
  });
});
