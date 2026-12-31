/**
 * Decorative mecha HUD frame for the main workspace panel.
 * Corners are fixed-size 64px SVGs with non-scaling strokes, so the chamfer
 * and gold brackets keep their shape at any panel width. Straight edges are
 * 1px lines that stretch cleanly between the corners.
 */

function Corner({
  position,
  outer,
  dim,
  accent,
}: {
  position: "tl" | "tr" | "bl" | "br";
  outer: string;
  dim: string;
  accent: string;
}) {
  const pos =
    position === "tl"
      ? { top: 0, left: 0 }
      : position === "tr"
        ? { top: 0, right: 0 }
        : position === "bl"
          ? { bottom: 0, left: 0 }
          : { bottom: 0, right: 0 };
  return (
    <svg
      className="nf-frame-corner"
      style={pos}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <path className="nf-f-line" d={outer} />
      <path className="nf-f-dim" d={dim} />
      <path className="nf-f-accent nf-f-thick" d={accent} />
    </svg>
  );
}

export function PanelFrame() {
  return (
    <>
      {/* Fixed-size corner brackets and chamfers */}
      <Corner
        position="tl"
        outer="M 64 2 H 21 L 2 21 V 64"
        dim="M 64 7 H 26 L 7 26 V 64"
        accent="M 2 64 V 21 L 21 2 H 64"
      />
      <Corner
        position="tr"
        outer="M 0 2 H 43 L 62 21 V 64"
        dim="M 0 7 H 38 L 57 26 V 64"
        accent="M 62 64 V 21 L 43 2 H 0"
      />
      <Corner
        position="bl"
        outer="M 64 62 H 21 L 2 43 V 0"
        dim="M 64 57 H 26 L 7 38 V 0"
        accent="M 2 0 V 43 L 21 62 H 64"
      />
      <Corner
        position="br"
        outer="M 0 62 H 43 L 62 43 V 0"
        dim="M 0 57 H 38 L 57 38 V 0"
        accent="M 62 0 V 43 L 43 62 H 0"
      />

      {/* Straight frame lines between the corners */}
      <span
        className="nf-frame-edge"
        style={{ top: 1, left: 63, right: 63, height: 1 }}
        aria-hidden="true"
      />
      <span
        className="nf-frame-edge"
        style={{ bottom: 1, left: 63, right: 63, height: 1 }}
        aria-hidden="true"
      />
      <span
        className="nf-frame-edge"
        style={{ left: 1, top: 63, bottom: 63, width: 1 }}
        aria-hidden="true"
      />
      <span
        className="nf-frame-edge"
        style={{ right: 1, top: 63, bottom: 63, width: 1 }}
        aria-hidden="true"
      />

      {/* Inner dim lines */}
      <span
        className="nf-frame-edge nf-frame-edge-dim"
        style={{ top: 6, left: 64, right: 64, height: 1 }}
        aria-hidden="true"
      />
      <span
        className="nf-frame-edge nf-frame-edge-dim"
        style={{ bottom: 6, left: 64, right: 64, height: 1 }}
        aria-hidden="true"
      />
      <span
        className="nf-frame-edge nf-frame-edge-dim"
        style={{ left: 6, top: 64, bottom: 64, width: 1 }}
        aria-hidden="true"
      />
      <span
        className="nf-frame-edge nf-frame-edge-dim"
        style={{ right: 6, top: 64, bottom: 64, width: 1 }}
        aria-hidden="true"
      />

      {/* Top band: gold bar on the edge */}
      <span
        className="nf-frame-bar"
        style={{ top: 0, right: 112, width: 72 }}
        aria-hidden="true"
      />

      {/* Bottom band: mirror of the top band */}
      <span
        className="nf-frame-bar"
        style={{ bottom: 0, left: 112, width: 72 }}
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
