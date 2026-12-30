"use client";

import { useEffect, useRef } from "react";
import type { AgentMode, ThemeMode } from "@/types/neuralfly";

interface BrainVisualizerProps {
  agentMode: AgentMode;
  theme: ThemeMode;
}

interface Node3D {
  x: number;
  y: number;
  z: number;
  phase: number;
  size: number;
}

/**
 * Dual-mode animated 3D wireframe neural node sphere.
 * - Dark mode: glowing neural nodes & wireframe filaments
 * - Light mode: crisp dark-slate wireframe filaments & active nodes
 */
export function BrainVisualizer({ agentMode, theme }: BrainVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ agentMode, theme });

  useEffect(() => {
    stateRef.current = { agentMode, theme };
  }, [agentMode, theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const nodeCount = 68;
    const nodes: Node3D[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const lobe = i % 2 === 0 ? -1 : 1;
      const u = ((i * 73) % 100) / 100;
      const v = ((i * 41) % 100) / 100;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 0.74 + ((i * 19) % 100) / 280;

      const x = r * Math.sin(phi) * Math.cos(theta) * 0.8 + lobe * 0.14;
      const y = r * Math.sin(phi) * Math.sin(theta) * 0.72 - Math.abs(Math.sin(theta)) * 0.05;
      const z = r * Math.cos(phi) * 0.94;

      nodes.push({
        x,
        y,
        z,
        phase: (i * 0.73) % (Math.PI * 2),
        size: 1.8 + (i % 4) * 0.65,
      });
    }

    const edges: [number, number][] = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const dz = nodes[i].z - nodes[j].z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 0.56) {
          edges.push([i, j]);
        }
      }
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 160;
      const h = canvas.clientHeight || 120;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let rafId = 0;
    let angle = 0;
    let last = performance.now();

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const { agentMode: mode, theme: curTheme } = stateRef.current;
      const isDark = curTheme === "dark";
      const speed =
        mode === "TOOL"
          ? 1.25
          : mode === "THINKING"
            ? 1.1
            : mode === "FALLBACK"
              ? 1.45
              : mode === "REPLYING"
                ? 0.8
                : 0.34;
      angle += dt * speed;

      const w = canvas.clientWidth || 160;
      const h = canvas.clientHeight || 120;
      const cx = w / 2;
      const cy = h / 2;
      const scale = Math.min(w, h) * 0.41;

      ctx.clearRect(0, 0, w, h);

      const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, scale * 1.25);
      bgGrad.addColorStop(0, "rgba(148, 163, 184, 0.08)");
      bgGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const cosY = Math.cos(angle);
      const sinY = Math.sin(angle);
      const cosX = Math.cos(0.28);
      const sinX = Math.sin(0.28);

      const projected = nodes.map((n) => {
        const x1 = n.x * cosY - n.z * sinY;
        const z1 = n.x * sinY + n.z * cosY;
        const y2 = n.y * cosX - z1 * sinX;
        const z2 = n.y * sinX + z1 * cosX;
        const persp = 2.6 / (2.6 - z2);
        return {
          x: cx + x1 * scale * persp,
          y: cy + y2 * scale * persp,
          z: z2,
          persp,
          phase: n.phase,
          size: n.size,
        };
      });

      const t = now * 0.003;

      ctx.lineWidth = 0.8;
      for (const [i, j] of edges) {
        const a = projected[i];
        const b = projected[j];
        const depthAlpha = Math.max(0.14, Math.min(0.7, ((a.z + b.z) * 0.5 + 1.1) * 0.32));
        ctx.strokeStyle = isDark
          ? `rgba(148, 163, 184, ${depthAlpha * 0.35})`
          : `rgba(148, 163, 184, ${depthAlpha * 0.45})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (let idx = 0; idx < projected.length; idx++) {
        const p = projected[idx];
        const radius = Math.max(1.2, p.size * p.persp * 0.72);
        const alpha = Math.max(0.32, Math.min(1, (p.z + 1.2) * 0.5));
        void t;

        ctx.beginPath();
        ctx.arc(p.x, p.y, radius * 0.72, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(100, 116, 139, ${alpha * 0.7})`;
        ctx.fill();
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full"
      aria-label="Animated 3D wireframe brain visualizer"
    />
  );
}
