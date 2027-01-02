"use client";

/**
 * WHAT:   The HUD panel that wraps the sign-in and sign-up content.
 * WHY:    Matches NeuralFly's symmetrical Mecha Hex-Core HUD design:
 *         chamfered octagonal frame, clean identity + 2 short dragonfly/agent
 *         points on the left, double-beveled hex dragonfly emblem dead-center,
 *         and compact auth buttons on the right. Clicking an auth button
 *         draws the yellow hex border line for 3 seconds before running the action.
 * RUN:    Imported by /sign-in and /sign-up. No command.
 * TOKENS: 0 AI tokens. Pure layout, decoration, and click delay.
 */
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Bot, Sparkles } from "lucide-react";
import { HexCoreEmblem, HexHudSvg } from "@/components/HexHudFrame";

const LAUNCH_DELAY_MS = 3000;

export function AuthFrame({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: ReactNode;
}) {
  const [isLaunching, setIsLaunching] = useState(false);
  const bypassRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClerkClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (bypassRef.current) return;

    const target = e.target as HTMLElement | null;
    const button = target?.closest<HTMLButtonElement>(
      "button.cl-socialButtonsBlockButton, button.cl-formButtonPrimary, button[type='submit']",
    );
    if (!button) return;

    e.preventDefault();
    e.stopPropagation();

    if (isLaunching) return;

    setIsLaunching(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setIsLaunching(false);
      if (button.isConnected) {
        bypassRef.current = true;
        button.click();
        bypassRef.current = false;
      }
    }, LAUNCH_DELAY_MS);
  };

  return (
    <main
      data-theme="dark"
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050506] px-4 py-10"
    >
      {/* Subtle warm gold ambient haze behind the HUD */}
      <div aria-hidden className="auth-haze pointer-events-none absolute inset-0" />

      <section className="nf-hex-hud-wrap auth-frame w-full max-w-[840px]">
        <div className="nf-hex-hud relative w-full overflow-hidden px-8 py-12 sm:px-12 sm:py-14">
          {/* Symmetrical Mecha Hex-Core HUD SVG Frame */}
          <HexHudSvg />

          {/* Symmetrical 3-Column HUD Layout: Equal 1fr wings keep Center Hex Core at exact 50% */}
          <div className="relative z-20 grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_140px_minmax(0,1fr)] md:gap-7">
            {/* CENTER HEX CORE (first on mobile, dead-center column on desktop) */}
            <div className="order-1 flex min-w-0 items-center justify-center md:order-2">
              <HexCoreEmblem isDark size="lg" animating={isLaunching}>
                <img
                  src="/neuralfly-logo.png"
                  alt="NeuralFly"
                  className="h-[54px] w-[54px] object-contain brightness-0 invert drop-shadow-[0_0_10px_rgba(245,196,67,0.28)]"
                  draggable={false}
                />
              </HexCoreEmblem>
            </div>

            {/* LEFT WING: Clean identity + two short dragonfly & agent points */}
            <div className="order-2 flex min-w-0 flex-col justify-center text-center md:order-1 md:text-left">
              <p className="nf-kicker text-[#f5c443]">{kicker}</p>
              <h1 className="mt-2.5 font-display text-[22px] font-semibold leading-[1.2] tracking-[-0.015em] text-zinc-100 sm:text-[24px]">
                {title}
              </h1>

              <ul className="mt-4 flex flex-col items-center gap-2.5 text-[13px] text-zinc-300 md:items-start">
                <li className="flex items-center gap-2.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#f5c443]" />
                  <span>3D dragonfly AI companion</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Bot className="h-3.5 w-3.5 shrink-0 text-[#f5c443]" />
                  <span>Custom agents with smart failover</span>
                </li>
              </ul>
            </div>

            {/* RIGHT WING: Compact Clerk auth buttons directly on the HUD canvas */}
            <div className="order-3 flex min-w-0 flex-col items-center justify-center">
              <div
                onClickCapture={handleClerkClickCapture}
                aria-busy={isLaunching}
                className={`auth-clerk-slot mx-auto w-full max-w-[240px] transition-opacity duration-200 ${
                  isLaunching ? "pointer-events-none opacity-75" : ""
                }`}
              >
                {children}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
