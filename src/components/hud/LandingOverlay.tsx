import { Download } from "lucide-react";
import type { ReactElement } from "react";

import { getTranslations } from "@/lib/i18n/translations";
import type { AppLanguage } from "@/lib/settings/config-store";
import { EnterButton } from "./EnterButton";
import { Logo } from "./Logo";
import { StatusDot } from "./StatusDot";

export function LandingOverlay({
  onEnter,
  isOnline = true,
  canInstall = false,
  onInstall,
  language = "en",
}: {
  onEnter: () => void;
  isOnline?: boolean;
  canInstall?: boolean;
  onInstall?: () => void;
  language?: AppLanguage;
}): ReactElement {
  const t = getTranslations(language);
  const statusLabel = isOnline ? t.landing.systemOnline : t.landing.offlineCached;
  const statusVariant = isOnline ? "online" : "offline";
  const showInstall = canInstall && onInstall !== undefined;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] duration-700 animate-in fade-in desktop:px-10 desktop:pb-11 desktop:pt-9 landscape-phone:px-[max(1.25rem,env(safe-area-inset-left))] landscape-phone:pr-[max(1.25rem,env(safe-area-inset-right))] landscape-phone:pb-[max(0.85rem,env(safe-area-inset-bottom))] landscape-phone:pt-[max(0.75rem,env(safe-area-inset-top))]">
      {/* Top header: centered brand on desktop/portrait, split compact rail on mobile landscape */}
      <header className="flex items-center justify-center landscape-phone:justify-between">
        <div className="hidden desktop:block desktop:w-44" />
        <Logo align="center" compact className="landscape-phone:hidden" />
        <Logo align="start" compact className="hidden landscape-phone:flex" />
        <div className="hidden desktop:flex desktop:w-44 desktop:justify-end landscape-phone:flex">
          <StatusDot label={statusLabel} variant={statusVariant} />
        </div>
      </header>

      {/* Hero title block: open dark space above Earth on desktop/portrait, compact left rail on mobile landscape */}
      <div className="mt-[2.5vh] text-center desktop:mt-[2vh] landscape-phone:my-auto landscape-phone:max-w-[16rem] landscape-phone:text-left">
        <h1 className="font-display font-medium leading-[0.95] tracking-[0.16em] text-glow">
          <span className="block text-[clamp(2.1rem,9vw,3.4rem)] text-foreground desktop:inline landscape-phone:block landscape-phone:text-[clamp(1.5rem,6.8dvh,2.15rem)]">
            {`${t.landing.exploreWord} `}
          </span>
          <span className="block text-[clamp(2.1rem,9vw,3.4rem)] text-hud desktop:inline landscape-phone:block landscape-phone:text-[clamp(1.5rem,6.8dvh,2.15rem)]">
            {t.landing.earthWord}
          </span>
        </h1>
        <p className="mt-2.5 text-xs tracking-[0.14em] text-foreground/75 drop-shadow-[0_2px_12px_rgba(1,3,8,0.95)] desktop:text-sm landscape-phone:mt-1.5 landscape-phone:text-[0.7rem]">
          {t.landing.subtitle}
        </p>

        <div className="pointer-events-auto mt-3.5 hidden flex-col items-start gap-2 landscape-phone:flex">
          <EnterButton onClick={onEnter} />
          {showInstall ? (
            <button
              type="button"
              onClick={onInstall}
              className="hud-label hud-pill inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[0.58rem] text-foreground/85 transition-colors hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud"
            >
              <Download className="size-3 text-hud" />
              {t.landing.installApp}
            </button>
          ) : null}
        </div>
      </div>

      {/* Bottom CTA */}
      <div className="mt-auto flex flex-col items-center gap-2.5 landscape-phone:hidden">
        <div className="pointer-events-auto w-full max-w-xs desktop:w-auto">
          <EnterButton onClick={onEnter} />
        </div>
        {showInstall ? (
          <button
            type="button"
            onClick={onInstall}
            className="hud-label hud-pill pointer-events-auto inline-flex h-8 items-center gap-2 rounded-full px-4 text-foreground/85 transition-colors hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud"
          >
            <Download className="size-3.5 text-hud" />
            {t.landing.installApp}
          </button>
        ) : null}
        <div className="desktop:hidden">
          <StatusDot label={statusLabel} variant={statusVariant} />
        </div>
      </div>
    </div>
  );
}
