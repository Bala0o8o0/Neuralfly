/**
 * Decorative mecha HUD frame for the main workspace panel.
 * Frame lines live in a stretched SVG with non-scaling strokes, so they stay
 * crisp at every panel size. Bars, hatch blocks, traces and dots are fixed-size
 * HTML elements pinned in px, so they keep their shape and never collide.
 */

export function PanelFrame() {
  return (
    <>
      {/* Stretched frame lines (strokes stay 1px / 4px at any size) */}
      <svg
        className="nf-frame-svg"
        viewBox="0 0 1000 700"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          className="nf-f-line"
          d="M 26 2 H 974 L 998 24 V 676 L 974 698 H 26 L 2 676 V 24 Z"
        />
        <path
          className="nf-f-dim"
          d="M 30 10 H 970 L 990 30 V 670 L 970 690 H 30 L 10 670 V 30 Z"
        />

        {/* Thick corner brackets */}
        <path className="nf-f-accent nf-f-thick" d="M 2 74 V 24 L 26 2 H 92" />
        <path
          className="nf-f-accent nf-f-thick"
          d="M 908 2 H 974 L 998 24 V 74"
        />
        <path
          className="nf-f-accent nf-f-thick"
          d="M 998 626 V 676 L 974 698 H 908"
        />
        <path
          className="nf-f-accent nf-f-thick"
          d="M 92 698 H 26 L 2 676 V 626"
        />
      </svg>

      {/* Top band: gold bar on the edge */}
      <span
        className="nf-frame-bar"
        style={{ top: 0, right: 96, width: 72 }}
        aria-hidden="true"
      />

      {/* Bottom band: mirror of the top band */}
      <span
        className="nf-frame-bar"
        style={{ bottom: 0, left: 96, width: 72 }}
        aria-hidden="true"
      />

      {/* Side edge bars */}
      <span
        className="nf-frame-bar nf-frame-bar-v"
        style={{ left: 0, top: "44%" }}
        aria-hidden="true"
      />
      <span
        className="nf-frame-bar nf-frame-bar-v"
        style={{ right: 0, top: "32%" }}
        aria-hidden="true"
      />
    </>
  );
}
