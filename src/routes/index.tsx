import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { EarthScene } from "@/components/earth/EarthScene";
import { CornerBrackets } from "@/components/hud/CornerBrackets";
import { ExplorationOverlay } from "@/components/hud/ExplorationOverlay";
import { LandingOverlay } from "@/components/hud/LandingOverlay";
import type { ExperienceMode } from "@/lib/earth-config";
import { createGestureInput } from "@/lib/gestures/gesture-input";
import { usePwaState } from "@/lib/pwa";

// WebGL is browser-only, so this page renders on the client.
export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "GX SPACE — Explore Earth" },
      {
        name: "description",
        content: "Explore a rotating 3D Earth in a futuristic planetary exploration interface.",
      },
      { property: "og:title", content: "GX SPACE — Explore Earth" },
      {
        property: "og:description",
        content: "Explore a rotating 3D Earth in a futuristic planetary exploration interface.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [mode, setMode] = useState<ExperienceMode>("landing");
  const [ready, setReady] = useState(false);
  const [gesture] = useState(createGestureInput);
  const pwa = usePwaState();
  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  return (
    <main
      className="relative h-dvh w-full touch-none select-none overflow-hidden bg-space text-foreground"
      data-scene-ready={ready ? "true" : undefined}
    >
      <EarthScene mode={mode} gesture={gesture} onReady={handleReady} />
      <div aria-hidden="true" className="vignette pointer-events-none absolute inset-0" />
      <CornerBrackets />
      {mode === "landing" ? (
        <LandingOverlay
          isOnline={pwa.isOnline}
          canInstall={pwa.canInstall}
          onInstall={() => {
            void pwa.installApp();
          }}
          onEnter={() => {
            setMode("exploring");
          }}
        />
      ) : (
        <ExplorationOverlay
          gesture={gesture}
          isOnline={pwa.isOnline}
          onExit={() => {
            setMode("landing");
          }}
        />
      )}
    </main>
  );
}
