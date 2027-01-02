import type { ReactNode } from "react";

export const HEX_HUD_BUTTON_CLIP =
  "polygon(6px 0, calc(100% - 6px) 0, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 0 calc(100% - 6px), 0 6px)";

/**
 * Symmetrical Mecha Hex-Core HUD SVG overlay.
 * Aligned 1:1 with the `.nf-hex-hud` clip-path using non-scaling strokes.
 */
export function HexHudSvg() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="nf-hex-hud-svg pointer-events-none absolute inset-0 z-10 h-full w-full"
    >
      {/* Outer thin chamfered silhouette */}
      <polygon
        points="2.5,0.2 97.5,0.2 99.8,6 99.8,94 97.5,99.8 2.5,99.8 0.2,94 0.2,6"
        fill="none"
        stroke="var(--nf-hud-outer)"
        strokeWidth="0.85"
      />

      {/* Inner thin HUD frame */}
      <polygon
        points="3.4,3 96.6,3 98.8,8 98.8,92 96.6,97 3.4,97 1.2,92 1.2,8"
        fill="none"
        stroke="var(--nf-hud-inner)"
        strokeWidth="0.6"
      />

      {/* 4 Gold Corner Brackets */}
      <polyline
        points="1.2,22 1.2,8 3.4,3 9,3"
        fill="none"
        stroke="var(--nf-hud-accent)"
        strokeWidth="0.45"
      />
      <polyline
        points="98.8,22 98.8,8 96.6,3 91,3"
        fill="none"
        stroke="var(--nf-hud-accent)"
        strokeWidth="0.45"
      />
      <polyline
        points="1.2,78 1.2,92 3.4,97 9,97"
        fill="none"
        stroke="var(--nf-hud-accent)"
        strokeWidth="0.45"
      />
      <polyline
        points="98.8,78 98.8,92 96.6,97 91,97"
        fill="none"
        stroke="var(--nf-hud-accent)"
        strokeWidth="0.45"
      />

      {/* Top & bottom subtle angled HUD notch lines + gold accent bars */}
      <polyline
        points="32,3 35,8 65,8 68,3"
        fill="none"
        stroke="var(--nf-hud-inner)"
        strokeWidth="0.6"
      />
      <polyline
        points="32,97 35,92 65,92 68,97"
        fill="none"
        stroke="var(--nf-hud-inner)"
        strokeWidth="0.6"
      />
      <line
        x1="37"
        y1="3"
        x2="46"
        y2="3"
        stroke="var(--nf-hud-accent)"
        strokeWidth="1.2"
      />
      <line
        x1="54"
        y1="3"
        x2="63"
        y2="3"
        stroke="var(--nf-hud-accent)"
        strokeWidth="1.2"
      />
      <line
        x1="37"
        y1="97"
        x2="46"
        y2="97"
        stroke="var(--nf-hud-accent)"
        strokeWidth="1.2"
      />
      <line
        x1="54"
        y1="97"
        x2="63"
        y2="97"
        stroke="var(--nf-hud-accent)"
        strokeWidth="1.2"
      />

      {/* Directional HUD triangle markers */}
      <polygon points="50,4.8 49.4,6.3 50.6,6.3" fill="var(--nf-hud-accent)" />
      <polygon points="50,95.2 49.4,93.7 50.6,93.7" fill="var(--nf-hud-accent)" />
      <polygon points="2.2,50 3,49 3,51" fill="var(--nf-hud-accent)" />
      <polygon points="97.8,50 97,49 97,51" fill="var(--nf-hud-accent)" />
    </svg>
  );
}

/**
 * Pointy-top double-beveled hexagon emblem with facet lines, gold glow,
 * and optional 6-second launch charge animation.
 */
export function HexCoreEmblem({
  isDark = true,
  size = "md",
  animating = false,
  children,
}: {
  isDark?: boolean;
  size?: "md" | "lg";
  animating?: boolean;
  children: ReactNode;
}) {
  const sizeClass =
    size === "lg" ? "h-[136px] w-[128px]" : "h-[132px] w-[124px]";

  return (
    <div className={`relative flex items-center justify-center ${sizeClass}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 124 132"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_0_18px_rgba(245,196,67,0.22)]"
      >
        {/* Outer Pointy-Top Hex */}
        <polygon
          points="62,4 118,35 118,97 62,128 6,97 6,35"
          fill={isDark ? "rgba(18, 18, 22, 0.72)" : "rgba(255, 255, 255, 0.85)"}
          stroke="var(--nf-hud-outer)"
          strokeWidth="1"
        />
        {/* Inner Beveled Hex */}
        <polygon
          points="62,15 107,40 107,92 62,117 17,92 17,40"
          fill={isDark ? "rgba(24, 22, 16, 0.55)" : "rgba(254, 252, 245, 0.82)"}
          stroke={animating ? "rgba(245, 196, 67, 0.25)" : "var(--nf-hud-accent)"}
          strokeWidth="1"
        />
        {/* Bevel facet lines */}
        <line x1="62" y1="4" x2="62" y2="15" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
        <line x1="118" y1="35" x2="107" y2="40" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
        <line x1="118" y1="97" x2="107" y2="92" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
        <line x1="62" y1="128" x2="62" y2="117" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
        <line x1="6" y1="97" x2="17" y2="92" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
        <line x1="6" y1="35" x2="17" y2="40" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />

        {/* 6-second yellow border line drawing around the inner hexagon */}
        {animating && (
          <polygon
            points="62,15 107,40 107,92 62,117 17,92 17,40"
            pathLength={100}
            fill="none"
            stroke="#fde047"
            strokeWidth="2"
            strokeLinecap="round"
            className="nf-hex-charge-stroke"
          />
        )}
      </svg>
      <div
        className={`relative z-10 flex items-center justify-center ${
          size === "lg" ? "h-[68px] w-[68px]" : "h-12 w-12"
        } ${isDark ? "text-amber-300" : "text-amber-600"}`}
      >
        {children}
      </div>
    </div>
  );
}
