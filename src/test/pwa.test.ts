import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  describeTrackerError,
  getCameraConstraintCandidates,
} from "@/components/gesture/useHandTracker";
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

    expect(sw).toContain("gx-earth-shell-v2");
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
  });

  it("provides progressive camera constraints without a rigid minimum framerate", () => {
    const mobile = getCameraConstraintCandidates(true);
    expect(mobile.length).toBe(3);
    expect(mobile[1]).toEqual({ audio: false, video: { facingMode: "user" } });
    expect(mobile[2]).toEqual({ audio: false, video: true });
    const preferredVideo = mobile[0]?.video;
    expect(typeof preferredVideo).toBe("object");
    if (isRecord(preferredVideo) && isRecord(preferredVideo["frameRate"])) {
      expect(preferredVideo["frameRate"]["min"]).toBeUndefined();
    }
  });
});
