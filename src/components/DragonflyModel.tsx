"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import type {
  AgentMode,
  HeadCalloutPoints,
  SocketPoint,
  ThemeMode,
} from "@/types/neuralfly";

interface DragonflyModelProps {
  agentMode?: AgentMode;
  pulseStrength?: number;
  wingSpeed?: number;
  theme?: ThemeMode;
  resetSignal?: number;
  isListening?: boolean;
  onSocketsUpdate?: (point: SocketPoint) => void;
  onHeadCalloutsUpdate?: (points: HeadCalloutPoints) => void;
  onDragonflyClick?: () => void;
  replyStartTick?: number;
  replyChunkTick?: number;
  replyDoneTick?: number;
  replyErrorTick?: number;
  failoverTick?: number;
  assistantSwitchTick?: number;
  newChatTick?: number;
  toolTick?: number;
}

/**
 * Interactive 3D robotic mecha dragonfly + tiered illuminated launch pad pedestal.
 * Features chrome/gunmetal armor, transparent glass dome with glowing neural brain,
 * a single machined chrome dome socket (no antennae), hex-membrane wings, and 3D pedestal.
 */
export function DragonflyModel({
  agentMode = "IDLE",
  pulseStrength = 1.0,
  wingSpeed = 1.0,
  theme = "dark",
  resetSignal = 0,
  isListening = false,
  onSocketsUpdate,
  onHeadCalloutsUpdate,
  onDragonflyClick,
  replyStartTick = 0,
  replyChunkTick = 0,
  replyDoneTick = 0,
  replyErrorTick = 0,
  failoverTick = 0,
  assistantSwitchTick = 0,
  newChatTick = 0,
  toolTick = 0,
}: DragonflyModelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSocketsUpdateRef = useRef(onSocketsUpdate);
  const onHeadCalloutsUpdateRef = useRef(onHeadCalloutsUpdate);
  const onDragonflyClickRef = useRef(onDragonflyClick);
  const propsRef = useRef({
    agentMode,
    pulseStrength,
    wingSpeed,
    theme,
    isListening,
    replyStartTick,
    replyChunkTick,
    replyDoneTick,
    replyErrorTick,
    failoverTick,
    assistantSwitchTick,
    newChatTick,
    toolTick,
  });
  const resetOrbitRef = useRef<(() => void) | null>(null);
  const lightsRef = useRef<{
    ambient: THREE.AmbientLight;
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    renderer: THREE.WebGLRenderer;
  } | null>(null);

  useEffect(() => {
    onSocketsUpdateRef.current = onSocketsUpdate;
    onHeadCalloutsUpdateRef.current = onHeadCalloutsUpdate;
    onDragonflyClickRef.current = onDragonflyClick;
  }, [onSocketsUpdate, onHeadCalloutsUpdate, onDragonflyClick]);

  useEffect(() => {
    propsRef.current = {
      agentMode,
      pulseStrength,
      wingSpeed,
      theme,
      isListening,
      replyStartTick,
      replyChunkTick,
      replyDoneTick,
      replyErrorTick,
      failoverTick,
      assistantSwitchTick,
      newChatTick,
      toolTick,
    };
    if (lightsRef.current) {
      const isDark = theme === "dark";
      lightsRef.current.ambient.intensity = isDark ? 1.0 : 1.45;
      lightsRef.current.key.intensity = isDark ? 2.8 : 3.1;
      lightsRef.current.rim.intensity = isDark ? 2.0 : 2.3;
      lightsRef.current.renderer.toneMappingExposure = isDark ? 1.24 : 1.32;
    }
  }, [
    agentMode,
    pulseStrength,
    wingSpeed,
    theme,
    isListening,
    replyStartTick,
    replyChunkTick,
    replyDoneTick,
    replyErrorTick,
    failoverTick,
    assistantSwitchTick,
    newChatTick,
    toolTick,
  ]);

  useEffect(() => {
    if (resetSignal > 0) {
      resetOrbitRef.current?.();
    }
  }, [resetSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const wings: {
      mesh: THREE.Group;
      baseRotZ: number;
      baseRotX: number;
      side: number;
      isFore: boolean;
    }[] = [];
    const legs: {
      mesh: THREE.Group;
      baseRotZ: number;
      phase: number;
      side: number;
    }[] = [];
    const redPulseMaterials: THREE.MeshStandardMaterial[] = [];
    const socketAnchors: THREE.Object3D[] = [];
    const headCalloutAnchors: {
      upperLeft?: THREE.Object3D;
      lowerRight?: THREE.Object3D;
    } = {};
    const eyeGroups: { group: THREE.Group; side: number }[] = [];
    let brainGroup: THREE.Group | null = null;
    let brainCoreLight: THREE.PointLight | null = null;
    let brainAuraSprite: THREE.Sprite | null = null;
    let headGroup: THREE.Group | null = null;
    let abdomenGroup: THREE.Group | null = null;
    let domeRingMesh: THREE.Mesh | null = null;
    let domeRingMat: THREE.MeshBasicMaterial | null = null;
    let eyeBeamGroup: THREE.Group | null = null;
    let eyeBeamMat: THREE.MeshBasicMaterial | null = null;
    let pedTurningRing: THREE.Group | null = null;
    let pedGlowMat: THREE.SpriteMaterial | null = null;
    let rafId = 0;

    // Dramatic 3/4 hero angle framing all wing tips, tail, dome sockets, and pedestal cleanly
    // Target Y sits slightly above center so the dragonfly + pedestal sit balanced with room for wires to arch up
    const DEFAULT_ORBIT = {
      target: new THREE.Vector3(0.48, 0.15, -1.0),
      radius: 14.1,
      theta: -0.76,
      phi: 1.24,
    };
    const orbit = {
      target: DEFAULT_ORBIT.target.clone(),
      radius: DEFAULT_ORBIT.radius,
      targetRadius: DEFAULT_ORBIT.radius,
      theta: DEFAULT_ORBIT.theta,
      targetTheta: DEFAULT_ORBIT.theta,
      phi: DEFAULT_ORBIT.phi,
      targetPhi: DEFAULT_ORBIT.phi,
      isDragging: false,
      prevX: 0,
      prevY: 0,
      pinchDist: 0,
    };
    resetOrbitRef.current = () => {
      orbit.targetRadius = DEFAULT_ORBIT.radius;
      orbit.targetTheta = DEFAULT_ORBIT.theta;
      orbit.targetPhi = DEFAULT_ORBIT.phi;
    };

    // Cursor tracking: eyes and core follow the pointer, dome brightens on hover
    const pointer = { x: 0, y: 0, tx: 0, ty: 0, hover: 0, hoverTarget: 0 };

    // One-shot reaction values driven only by real chat events (0..1, ease to 0)
    const fx = {
      replyStart: 0,
      nod: 0,
      failover: 0,
      error: 0,
      turn: 0,
      newChat: 0,
      tool: 0,
      click: 0,
    };
    const prevTicks = {
      replyStart: propsRef.current.replyStartTick ?? 0,
      replyChunk: propsRef.current.replyChunkTick ?? 0,
      replyDone: propsRef.current.replyDoneTick ?? 0,
      replyError: propsRef.current.replyErrorTick ?? 0,
      failover: propsRef.current.failoverTick ?? 0,
      assistant: propsRef.current.assistantSwitchTick ?? 0,
      newChat: propsRef.current.newChatTick ?? 0,
      tool: propsRef.current.toolTick ?? 0,
    };
    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let doneGlow = 0;
    let blinkTimer = 2.6 + Math.random() * 3.0;
    let blinkPhase = 0;
    let twitchTimer = 1.8 + Math.random() * 2.4;
    let twitchPhase = 0;
    let dragMoved = false;

    const createGlowTexture = (innerColor: string, outerColor: string) => {
      const canvas = document.createElement("canvas");
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
        grad.addColorStop(0, innerColor);
        grad.addColorStop(0.35, outerColor);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      return tex;
    };

    const createStudioEnvMap = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#030304";
        ctx.fillRect(0, 0, 512, 256);

        const strip1 = ctx.createLinearGradient(0, 10, 0, 75);
        strip1.addColorStop(0, "#ffffff");
        strip1.addColorStop(0.5, "#d4d4d8");
        strip1.addColorStop(1, "#121214");
        ctx.fillStyle = strip1;
        ctx.fillRect(40, 18, 190, 48);
        ctx.fillRect(280, 22, 180, 42);

        ctx.fillStyle = "#a1a1aa";
        ctx.fillRect(10, 96, 65, 22);
        ctx.fillRect(435, 96, 65, 22);

        const redBounce = ctx.createRadialGradient(256, 200, 10, 256, 200, 150);
        redBounce.addColorStop(0, "rgba(250, 204, 21, 0.65)");
        redBounce.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = redBounce;
        ctx.fillRect(0, 110, 512, 146);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.needsUpdate = true;
      return tex;
    };

    const createHexWingTexture = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const bg = ctx.createLinearGradient(0, 0, 512, 256);
        bg.addColorStop(0, "rgba(180, 186, 196, 0.34)");
        bg.addColorStop(0.5, "rgba(110, 116, 126, 0.28)");
        bg.addColorStop(1, "rgba(250, 204, 21, 0.30)");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 256);

        const r = 14;
        const dx = r * 1.5;
        const dy = r * Math.sqrt(3);
        ctx.strokeStyle = "rgba(235, 245, 255, 0.42)";
        ctx.lineWidth = 1.1;

        for (let col = -1; col < 512 / dx + 2; col++) {
          for (let row = -1; row < 256 / dy + 2; row++) {
            const cx = col * dx;
            const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const ang = (Math.PI / 3) * i;
              const px = cx + r * Math.cos(ang);
              const py = cy + r * Math.sin(ang);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
          }
        }

        ctx.strokeStyle = "rgba(20, 22, 28, 0.78)";
        ctx.lineWidth = 2.6;
        for (let v = 0; v < 5; v++) {
          ctx.beginPath();
          ctx.moveTo(0, 35 + v * 36);
          ctx.bezierCurveTo(170, 25 + v * 32, 340, 50 + v * 28, 512, 70 + v * 24);
          ctx.stroke();
        }

        const edgeGlow = ctx.createLinearGradient(0, 0, 0, 256);
        edgeGlow.addColorStop(0, "rgba(250, 204, 21, 0.48)");
        edgeGlow.addColorStop(0.18, "rgba(250, 204, 21, 0)");
        edgeGlow.addColorStop(0.84, "rgba(250, 204, 21, 0)");
        edgeGlow.addColorStop(1, "rgba(234, 179, 8, 0.42)");
        ctx.fillStyle = edgeGlow;
        ctx.fillRect(0, 0, 512, 256);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      return tex;
    };

    const createCompoundEyeTexture = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 130);
        grad.addColorStop(0, "#fef08a");
        grad.addColorStop(0.42, "#eab308");
        grad.addColorStop(1, "#27272a");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);

        const r = 6;
        const dx = r * 1.5;
        const dy = r * Math.sqrt(3);
        ctx.strokeStyle = "rgba(18, 18, 22, 0.72)";
        ctx.lineWidth = 1.0;

        for (let col = 0; col < 256 / dx + 2; col++) {
          for (let row = 0; row < 256 / dy + 2; row++) {
            const cx = col * dx;
            const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const ang = (Math.PI / 3) * i;
              const px = cx + r * Math.cos(ang);
              const py = cy + r * Math.sin(ang);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
          }
        }
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      return tex;
    };

    // Light brushed-metal texture for armor plates
    const createBrushedMetalMap = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#b8b8b8";
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 2200; i++) {
          const x = Math.random() * 256;
          const y = Math.random() * 256;
          const len = 20 + Math.random() * 90;
          const shade = 150 + Math.floor(Math.random() * 90);
          ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.35)`;
          ctx.lineWidth = 0.6 + Math.random() * 0.8;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + len, y);
          ctx.stroke();
        }
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      tex.needsUpdate = true;
      return tex;
    };

    const createStencilTexture = (label: string) => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 128;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 256, 128);
        ctx.fillStyle = "rgba(240, 220, 150, 0.85)";
        ctx.font = "bold 54px monospace";
        ctx.textBaseline = "middle";
        ctx.fillText(label, 14, 48);
        ctx.fillStyle = "rgba(240, 220, 150, 0.55)";
        ctx.fillRect(14, 86, 220, 5);
        ctx.font = "bold 22px monospace";
        ctx.fillText("MECHA UNIT", 14, 106);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      return tex;
    };

    const brushedTex = createBrushedMetalMap();
    const envMap = createStudioEnvMap();
    const chromeMetal = new THREE.MeshStandardMaterial({
      color: 0xd4dce8,
      metalness: 0.94,
      roughness: 0.2,
      roughnessMap: brushedTex,
      envMap,
      envMapIntensity: 1.35,
    });
    const darkMetal = new THREE.MeshStandardMaterial({
      color: 0x2a303a,
      metalness: 0.88,
      roughness: 0.36,
      roughnessMap: brushedTex,
      envMap,
      envMapIntensity: 1.15,
    });
    const stencilMat = new THREE.MeshBasicMaterial({
      map: createStencilTexture("NF-01"),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const carbonMetal = new THREE.MeshStandardMaterial({
      color: 0x12151b,
      metalness: 0.78,
      roughness: 0.44,
      envMap,
      envMapIntensity: 0.9,
    });
    const redGlow = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 1.65,
      roughness: 0.22,
      metalness: 0.12,
    });
    const hotRedGlow = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.95,
      roughness: 0.18,
      metalness: 0.1,
    });
    redPulseMaterials.push(redGlow, hotRedGlow);

    const glassDomeMat = new THREE.MeshPhysicalMaterial({
      color: 0xdce8ff,
      metalness: 0.08,
      roughness: 0.05,
      transparent: true,
      opacity: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMap,
      envMapIntensity: 1.8,
      depthWrite: false,
    });

    const eyeTex = createCompoundEyeTexture();
    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: eyeTex,
      bumpMap: eyeTex,
      bumpScale: 0.025,
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 1.15,
      roughness: 0.14,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMap,
      envMapIntensity: 1.25,
    });

    const brainMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.15,
      roughness: 0.36,
      metalness: 0.12,
    });
    redPulseMaterials.push(brainMat);

    const wingMembraneMat = new THREE.MeshPhysicalMaterial({
      map: createHexWingTexture(),
      color: 0xe4e4e7,
      emissive: 0x423508,
      emissiveIntensity: 0.35,
      metalness: 0.35,
      roughness: 0.16,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      envMap,
      envMapIntensity: 1.4,
      depthWrite: false,
    });

    const scene = new THREE.Scene();
    const width = container.clientWidth || 500;
    const height = container.clientHeight || 400;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(
      0x27272a,
      propsRef.current.theme === "dark" ? 1.0 : 1.45
    );
    scene.add(ambientLight);
    const keyLight = new THREE.DirectionalLight(
      0xfafafa,
      propsRef.current.theme === "dark" ? 2.8 : 3.1
    );
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      0xd4d4d8,
      propsRef.current.theme === "dark" ? 2.0 : 2.3
    );
    rimLight.position.set(-8, 6, -7);
    scene.add(rimLight);

    const underRedFill = new THREE.PointLight(0xfacc15, 2.8, 18);
    underRedFill.position.set(0, -2.1, 0.6);
    scene.add(underRedFill);

    lightsRef.current = {
      ambient: ambientLight,
      key: keyLight,
      rim: rimLight,
      renderer,
    };

    // Brain
    const buildBrain = () => {
      const group = new THREE.Group();
      [-1, 1].forEach((side) => {
        const hemiGeo = new THREE.SphereGeometry(0.46, 36, 28);
        const pos = hemiGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          if (side * x < 0) x *= 0.25;
          const fold1 = Math.sin(x * 16.0 + y * 10.0) * Math.cos(z * 14.0);
          const fold2 = Math.sin(z * 19.0 - y * 13.0) * 0.6;
          const bump = 1.0 + (fold1 + fold2) * 0.085;
          pos.setXYZ(i, x * bump * 0.86, y * bump * 0.92, z * bump * 1.18);
        }
        hemiGeo.computeVertexNormals();
        const hemi = new THREE.Mesh(hemiGeo, brainMat);
        hemi.position.set(side * 0.2, 0.05, 0);
        group.add(hemi);
      });

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.18, 0.34, 14),
        hotRedGlow
      );
      stem.position.set(0, -0.26, -0.04);
      group.add(stem);

      const brainAura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowTexture(
            "rgba(254, 240, 138, 0.85)",
            "rgba(234, 179, 8, 0.38)"
          ),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        })
      );
      brainAura.scale.set(1.55, 1.35, 1);
      brainAura.position.set(0, 0.04, 0);
      group.add(brainAura);
      brainAuraSprite = brainAura;

      brainCoreLight = new THREE.PointLight(0xfacc15, 2.6, 7.5);
      brainCoreLight.position.set(0, 0.08, 0.05);
      group.add(brainCoreLight);

      return group;
    };

    // Thorax & Glass Dome
    const buildThoraxAndDome = () => {
      const thorax = new THREE.Group();
      brainGroup = buildBrain();
      brainGroup.scale.set(0.92, 0.92, 0.92);
      brainGroup.position.set(0, 0.44, 0.18);
      thorax.add(brainGroup);

      const domeGeo = new THREE.SphereGeometry(
        0.86,
        56,
        42,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.64
      );
      const dome = new THREE.Mesh(domeGeo, glassDomeMat);
      dome.scale.set(0.94, 1.0, 1.15);
      dome.position.set(0, 0.3, 0.16);
      dome.renderOrder = 10;
      thorax.add(dome);

      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.82, 0.065, 18, 56),
        chromeMetal
      );
      bezel.rotation.x = Math.PI / 2 + 0.12;
      bezel.scale.set(0.95, 1.15, 1.0);
      bezel.position.set(0, 0.16, 0.14);
      thorax.add(bezel);

      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const bolt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 0.06, 8),
          chromeMetal
        );
        bolt.position.set(
          Math.cos(ang) * 0.79,
          0.17 - Math.sin(ang) * 0.1,
          0.14 + Math.sin(ang) * 0.94
        );
        bolt.rotation.x = 0.12;
        thorax.add(bolt);
      }

      const redArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.875, 0.024, 12, 42, Math.PI * 0.96),
        hotRedGlow
      );
      redArc.rotation.x = Math.PI / 2 + 0.12;
      redArc.rotation.z = Math.PI * 0.52;
      redArc.scale.set(0.95, 1.15, 1.0);
      redArc.position.set(0, 0.21, 0.12);
      thorax.add(redArc);

      domeRingMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      domeRingMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.045, 14, 56),
        domeRingMat
      );
      domeRingMesh.rotation.x = Math.PI / 2 + 0.12;
      domeRingMesh.scale.set(0.95, 1.15, 1.0);
      domeRingMesh.position.set(0, 0.21, 0.12);
      thorax.add(domeRingMesh);

      const coreChassis = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.78, 1.85),
        carbonMetal
      );
      coreChassis.position.set(0, -0.18, -0.02);
      coreChassis.rotation.x = -0.14;
      thorax.add(coreChassis);

      const rearCowl = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.42, 0.96),
        darkMetal
      );
      rearCowl.position.set(0, 0.22, -0.78);
      rearCowl.rotation.x = -0.34;
      thorax.add(rearCowl);

      const spineRidge = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.18, 0.92),
        chromeMetal
      );
      spineRidge.position.set(0, 0.42, -0.82);
      spineRidge.rotation.x = -0.32;
      thorax.add(spineRidge);

      const keel = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.36, 1.62),
        darkMetal
      );
      keel.position.set(0, -0.52, -0.05);
      keel.rotation.x = -0.1;
      thorax.add(keel);

      for (let i = 0; i < 5; i++) {
        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(0.84 - i * 0.05, 0.07, 0.12),
          chromeMetal
        );
        rib.position.set(0, -0.64 + i * 0.02, 0.48 - i * 0.28);
        thorax.add(rib);
      }

      [-1, 1].forEach((side) => {
        const sidePod = new THREE.Group();
        sidePod.position.set(side * 0.78, -0.02, 0.14);

        const pauldron = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.56, 1.48),
          darkMetal
        );
        pauldron.position.set(side * 0.04, 0.02, -0.18);
        pauldron.rotation.z = side * -0.22;
        sidePod.add(pauldron);

        const trimBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.12, 1.54),
          chromeMetal
        );
        trimBar.position.set(side * 0.16, 0.22, -0.18);
        trimBar.rotation.z = side * -0.22;
        sidePod.add(trimBar);

        const outerCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.31, 0.22, 24),
          chromeMetal
        );
        outerCyl.rotation.z = Math.PI / 2;
        outerCyl.position.set(side * 0.12, 0.0, 0.24);
        sidePod.add(outerCyl);

        const innerCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.19, 0.19, 0.25, 24),
          carbonMetal
        );
        innerCyl.rotation.z = Math.PI / 2;
        innerCyl.position.set(side * 0.12, 0.0, 0.24);
        sidePod.add(innerCyl);

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.13, 0.026, 12, 24),
          hotRedGlow
        );
        ring.rotation.y = Math.PI / 2;
        ring.position.set(side * 0.24, 0.0, 0.24);
        sidePod.add(ring);

        const coreDot = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 14, 14),
          redGlow
        );
        coreDot.position.set(side * 0.24, 0.0, 0.24);
        sidePod.add(coreDot);

        for (let v = 0; v < 3; v++) {
          const slit = new THREE.Mesh(
            new THREE.BoxGeometry(0.06, 0.042, 0.26),
            hotRedGlow
          );
          slit.position.set(side * 0.16, -0.24, 0.12 - v * 0.34);
          slit.rotation.x = 0.22;
          sidePod.add(slit);
        }

        const piston = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.92, 12),
          chromeMetal
        );
        piston.rotation.x = Math.PI / 2 + 0.18;
        piston.position.set(side * 0.14, 0.16, -0.58);
        sidePod.add(piston);

        thorax.add(sidePod);
      });

      // Shoulder armor blocks, cooling vents, stencil marks and exposed pipes
      [-1, 1].forEach((side) => {
        // Big gunmetal wing-root housing with a chrome cap and gold trim
        const shoulder = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.36, 0.96),
          darkMetal
        );
        shoulder.position.set(side * 0.86, 0.26, -0.2);
        shoulder.rotation.z = side * -0.16;
        thorax.add(shoulder);

        const shoulderCap = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.15, 1.06),
          chromeMetal
        );
        shoulderCap.position.set(side * 0.9, 0.48, -0.2);
        shoulderCap.rotation.z = side * -0.16;
        thorax.add(shoulderCap);

        const shoulderTrim = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.09, 1.08),
          hotRedGlow
        );
        shoulderTrim.position.set(side * 1.08, 0.36, -0.2);
        shoulderTrim.rotation.z = side * -0.16;
        thorax.add(shoulderTrim);

        const shoulderGap = new THREE.Mesh(
          new THREE.BoxGeometry(0.54, 0.06, 0.98),
          carbonMetal
        );
        shoulderGap.position.set(side * 0.86, 0.09, -0.2);
        shoulderGap.rotation.z = side * -0.16;
        thorax.add(shoulderGap);

        [-0.52, 0.12].forEach((bz) => {
          const bolt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, 0.58, 10),
            chromeMetal
          );
          bolt.rotation.z = Math.PI / 2 + side * -0.16;
          bolt.position.set(side * 0.88, 0.34, bz);
          thorax.add(bolt);
        });

        for (let v = 0; v < 3; v++) {
          const slat = new THREE.Mesh(
            new THREE.BoxGeometry(0.05, 0.05, 0.34),
            hotRedGlow
          );
          slat.position.set(side * 0.95, -0.16, -0.2 - v * 0.24);
          slat.rotation.x = 0.18;
          thorax.add(slat);
        }

        const stencil = new THREE.Mesh(
          new THREE.PlaneGeometry(0.52, 0.26),
          stencilMat
        );
        stencil.position.set(side * 0.6, -0.1, 0.12);
        stencil.rotation.y = side * (Math.PI / 2);
        thorax.add(stencil);

        const pipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.5, 0.14, 0.42),
          new THREE.Vector3(side * 0.66, 0.2, -0.12),
          new THREE.Vector3(side * 0.5, 0.34, -0.62),
        ]);
        thorax.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(pipeCurve, 20, 0.028, 8, false),
            chromeMetal
          )
        );
      });

      // Chest armor: gunmetal backing, angled chrome breastplates, gold trim and core reactor
      const chestBack = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.56, 0.3),
        carbonMetal
      );
      chestBack.position.set(0, -0.34, 0.72);
      chestBack.rotation.x = -0.1;
      thorax.add(chestBack);

      [-1, 1].forEach((side) => {
        const breast = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.46, 0.34),
          chromeMetal
        );
        breast.position.set(side * 0.36, -0.34, 0.86);
        breast.rotation.y = side * -0.24;
        breast.rotation.x = -0.1;
        thorax.add(breast);

        const chestEdge = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.07, 0.1),
          hotRedGlow
        );
        chestEdge.position.set(side * 0.38, -0.12, 0.98);
        chestEdge.rotation.y = side * -0.24;
        thorax.add(chestEdge);

        const chestPipe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.62, 10),
          darkMetal
        );
        chestPipe.rotation.z = Math.PI / 2;
        chestPipe.position.set(side * 0.36, -0.56, 0.9);
        thorax.add(chestPipe);
      });

      const reactorHousing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.27, 0.3, 0.2, 24),
        darkMetal
      );
      reactorHousing.rotation.x = Math.PI / 2;
      reactorHousing.position.set(0, -0.34, 0.98);
      thorax.add(reactorHousing);

      const reactorRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.05, 14, 28),
        hotRedGlow
      );
      reactorRing.position.set(0, -0.34, 1.09);
      thorax.add(reactorRing);

      const reactorCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 18, 18),
        redGlow
      );
      reactorCore.position.set(0, -0.34, 1.08);
      thorax.add(reactorCore);

      const reactorGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowTexture(
            "rgba(254, 240, 138, 0.85)",
            "rgba(234, 179, 8, 0.3)"
          ),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        })
      );
      reactorGlow.scale.set(1.3, 1.3, 1);
      reactorGlow.position.set(0, -0.34, 1.12);
      thorax.add(reactorGlow);

      // Two rear thruster vents with gold glow
      [-1, 1].forEach((side) => {
        const housing = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.28, 0.42),
          darkMetal
        );
        housing.position.set(side * 0.34, 0.36, -1.08);
        housing.rotation.x = -0.34;
        thorax.add(housing);

        const ventGlow = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.12, 0.08),
          hotRedGlow
        );
        ventGlow.position.set(side * 0.34, 0.36, -1.3);
        ventGlow.rotation.x = -0.34;
        thorax.add(ventGlow);

        const nozzle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.14, 0.2, 16, 1, true),
          chromeMetal
        );
        nozzle.rotation.x = Math.PI / 2 - 0.34;
        nozzle.position.set(side * 0.34, 0.33, -1.32);
        thorax.add(nozzle);
      });

      return thorax;
    };

    // Single chrome socket nozzle on the upper-front glass dome (clear of wings)
    const buildDomeSockets = () => {
      const group = new THREE.Group();
      const socketConfigs = [
        { x: 0.0, y: 1.13, z: -0.17, rotX: -0.36, rotZ: 0.0 },
      ];

      socketConfigs.forEach((cfg) => {
        const port = new THREE.Group();
        port.position.set(cfg.x, cfg.y, cfg.z);
        port.rotation.set(cfg.rotX, 0, cfg.rotZ);

        const gasket = new THREE.Mesh(
          new THREE.CylinderGeometry(0.125, 0.145, 0.065, 24),
          darkMetal
        );
        gasket.position.y = -0.03;
        port.add(gasket);

        const baseRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.122, 0.017, 10, 24),
          hotRedGlow
        );
        baseRing.rotation.x = Math.PI / 2;
        baseRing.position.y = 0.01;
        port.add(baseRing);

        const sleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(0.104, 0.116, 0.2, 24),
          chromeMetal
        );
        sleeve.position.y = 0.1;
        port.add(sleeve);

        const topRim = new THREE.Mesh(
          new THREE.TorusGeometry(0.098, 0.019, 12, 24),
          chromeMetal
        );
        topRim.rotation.x = Math.PI / 2;
        topRim.position.y = 0.2;
        port.add(topRim);

        const cavity = new THREE.Mesh(
          new THREE.CylinderGeometry(0.076, 0.076, 0.08, 20),
          carbonMetal
        );
        cavity.position.y = 0.17;
        port.add(cavity);

        const innerLed = new THREE.Mesh(
          new THREE.TorusGeometry(0.062, 0.011, 8, 20),
          redGlow
        );
        innerLed.rotation.x = Math.PI / 2;
        innerLed.position.y = 0.205;
        port.add(innerLed);

        const anchor = new THREE.Object3D();
        anchor.position.y = 0.195;
        port.add(anchor);
        socketAnchors.push(anchor);

        group.add(port);
      });

      return group;
    };

    // Head (NO antennae per project rules)
    const buildHead = () => {
      const head = new THREE.Group();
      head.position.set(0, -0.04, 1.34);
      head.rotation.x = 0.12;

      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.3, 0.42, 16),
        carbonMetal
      );
      neck.rotation.x = Math.PI / 2;
      neck.position.set(0, 0.02, -0.34);
      head.add(neck);

      const neckRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.032, 10, 20),
        chromeMetal
      );
      neckRing.position.set(0, 0.02, -0.28);
      head.add(neckRing);

      const cranium = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.72, 0.62),
        darkMetal
      );
      cranium.position.set(0, 0.02, 0.0);
      head.add(cranium);

      const crest = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.74, 0.56),
        chromeMetal
      );
      crest.position.set(0, 0.14, 0.16);
      crest.rotation.x = 0.24;
      head.add(crest);

      const browSensor = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.1, 0.05),
        hotRedGlow
      );
      browSensor.position.set(0, 0.24, 0.46);
      head.add(browSensor);

      const chinPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.32, 0.42),
        darkMetal
      );
      chinPlate.position.set(0, -0.34, 0.18);
      chinPlate.rotation.x = 0.25;
      head.add(chinPlate);

      [-1, 1].forEach((side) => {
        const mandible = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.34, 0.2),
          chromeMetal
        );
        mandible.position.set(side * 0.18, -0.42, 0.28);
        mandible.rotation.z = side * 0.24;
        mandible.rotation.x = -0.18;
        head.add(mandible);

        const fang = new THREE.Mesh(
          new THREE.ConeGeometry(0.052, 0.22, 5),
          darkMetal
        );
        fang.position.set(side * 0.11, -0.6, 0.34);
        fang.rotation.z = side * -0.32;
        fang.rotation.x = Math.PI - 0.18;
        head.add(fang);

        const vent = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, 0.12, 0.04),
          hotRedGlow
        );
        vent.position.set(side * 0.16, -0.36, 0.4);
        head.add(vent);

        const eyeGroup = new THREE.Group();
        eyeGroup.position.set(side * 0.36, 0.06, 0.08);
        eyeGroup.rotation.y = side * 0.36;
        eyeGroup.rotation.z = side * -0.1;

        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.46, 40, 32), eyeMat);
        eye.scale.set(0.88, 1.12, 0.96);
        eyeGroup.add(eye);

        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(0.44, 0.048, 14, 36),
          chromeMetal
        );
        rim.scale.set(0.9, 1.1, 1.0);
        rim.position.z = -0.1;
        eyeGroup.add(rim);

        const eyeGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: createGlowTexture(
              "rgba(254, 240, 138, 0.72)",
              "rgba(234, 179, 8, 0.32)"
            ),
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            transparent: true,
          })
        );
        eyeGlow.scale.set(1.42, 1.42, 1);
        eyeGlow.position.set(side * 0.06, 0.02, 0.3);
        eyeGroup.add(eyeGlow);

        head.add(eyeGroup);
        eyeGroups.push({ group: eyeGroup, side });
      });

      // Smooth chrome helmet: fitted crown shell, visor rim, gold band and round side pods
      const helmetMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.96,
        roughness: 0.14,
        envMap,
        envMapIntensity: 1.5,
      });
      const helmetShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.64, 64, 36, 0, Math.PI * 2, 0, Math.PI * 0.3),
        helmetMat
      );
      helmetShell.scale.set(0.98, 0.86, 1.0);
      helmetShell.position.set(0, 0.12, 0);
      head.add(helmetShell);

      const browBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.5, 0.065, 20, 56, Math.PI * 1.1),
        helmetMat
      );
      browBand.rotation.x = Math.PI / 2;
      browBand.position.set(0, 0.58, -0.02);
      head.add(browBand);

      const goldRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.47, 0.022, 12, 64),
        hotRedGlow
      );
      goldRim.rotation.x = Math.PI / 2;
      goldRim.position.set(0, 0.545, -0.02);
      head.add(goldRim);

      const helmetSensor = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 16, 16),
        hotRedGlow
      );
      helmetSensor.position.set(0, 0.66, 0.21);
      head.add(helmetSensor);

      [-1, 1].forEach((side) => {
        const podStrut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, 0.34, 14),
          darkMetal
        );
        podStrut.rotation.z = Math.PI / 2;
        podStrut.position.set(side * 0.36, 0.66, -0.06);
        head.add(podStrut);

        const pod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.12, 24),
          helmetMat
        );
        pod.rotation.z = Math.PI / 2;
        pod.position.set(side * 0.52, 0.66, -0.06);
        head.add(pod);

        const podCore = new THREE.Mesh(
          new THREE.CylinderGeometry(0.075, 0.075, 0.14, 20),
          redGlow
        );
        podCore.rotation.z = Math.PI / 2;
        podCore.position.set(side * 0.52, 0.66, -0.06);
        head.add(podCore);
      });

      // Gold eye beams toward the chat card (only visible while thinking)
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beamGroup = new THREE.Group();
      [-1, 1].forEach((side) => {
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.1, 4.4, 10, 1, true),
          beamMat
        );
        beam.rotation.z = -Math.PI / 2 - 0.1;
        beam.position.set(side * 0.36 + 2.35, 0.02, 0.36);
        beamGroup.add(beam);
      });
      beamGroup.visible = false;
      head.add(beamGroup);
      eyeBeamGroup = beamGroup;
      eyeBeamMat = beamMat;

      // 2 clean 3D anchor points flanking the dragonfly head (clear of dome socket & wire)
      const addHeadAnchor = (
        key: "upperLeft" | "lowerRight",
        x: number,
        y: number,
        z: number
      ) => {
        const marker = new THREE.Object3D();
        marker.position.set(x, y, z);
        head.add(marker);
        headCalloutAnchors[key] = marker;
      };
      addHeadAnchor("upperLeft", -0.56, 0.62, 0.0);
      addHeadAnchor("lowerRight", 0.46, -0.38, 0.22);

      headGroup = head;
      return head;
    };

    // 10-segment Abdomen
    const buildAbdomen = () => {
      const abdomen = new THREE.Group();
      abdomen.position.set(0, -0.06, -0.96);
      abdomen.rotation.x = -0.08;

      const segCount = 10;
      let zCursor = 0;

      for (let i = 0; i < segCount; i++) {
        const t = i / (segCount - 1);
        let rFront: number;
        let rBack: number;
        let segLen: number;
        if (i === 0) {
          rFront = 0.44;
          rBack = 0.32;
          segLen = 0.42;
        } else if (i === 1) {
          rFront = 0.32;
          rBack = 0.24;
          segLen = 0.46;
        } else {
          const flare = i >= 7 ? 0.03 * Math.sin(((i - 6) / 3) * Math.PI) : 0;
          rFront = Math.max(0.145, 0.23 - t * 0.075 + flare);
          rBack = Math.max(0.135, rFront * 0.92);
          segLen = 0.56 - t * 0.12;
        }

        const segGroup = new THREE.Group();
        const archY = -Math.sin(t * Math.PI * 0.85) * 0.14 - t * 0.18;
        segGroup.position.set(0, archY, zCursor);
        segGroup.rotation.x = -0.04 + t * 0.05;

        const shell = new THREE.Mesh(
          new THREE.CylinderGeometry(rFront, rBack, segLen, 8),
          i % 2 === 0 ? darkMetal : carbonMetal
        );
        shell.rotation.x = Math.PI / 2;
        shell.rotation.y = Math.PI / 8;
        segGroup.add(shell);

        const dorsalSpine = new THREE.Mesh(
          new THREE.BoxGeometry(rFront * 0.72, 0.085, segLen * 0.86),
          chromeMetal
        );
        dorsalSpine.position.set(0, rFront * 0.96, 0);
        segGroup.add(dorsalSpine);

        const dorsalFin = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.3, segLen * 0.52),
          chromeMetal
        );
        dorsalFin.position.set(0, rFront * 1.12 + 0.08, -segLen * 0.06);
        dorsalFin.rotation.x = -0.35;
        segGroup.add(dorsalFin);

        const dorsalFinBase = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.08, segLen * 0.7),
          darkMetal
        );
        dorsalFinBase.position.set(0, rFront * 0.98, 0);
        segGroup.add(dorsalFinBase);

        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(rFront * 1.02, 0.024, 10, 16),
          chromeMetal
        );
        collar.position.z = segLen * 0.42;
        segGroup.add(collar);

        const glowRing = new THREE.Mesh(
          new THREE.TorusGeometry(rBack * 0.96, 0.022, 10, 20),
          hotRedGlow
        );
        glowRing.position.z = -segLen * 0.5;
        segGroup.add(glowRing);

        const hingeLink = new THREE.Mesh(
          new THREE.BoxGeometry(rBack * 0.55, 0.07, 0.2),
          chromeMetal
        );
        hingeLink.position.set(0, rBack * 0.92, -segLen * 0.48);
        segGroup.add(hingeLink);

        [-1, 1].forEach((side) => {
          const rail = new THREE.Mesh(
            new THREE.BoxGeometry(0.042, 0.036, segLen * 0.68),
            hotRedGlow
          );
          rail.position.set(side * (rFront * 0.96), 0.0, 0);
          segGroup.add(rail);

          const bracket = new THREE.Mesh(
            new THREE.BoxGeometry(0.055, rFront * 0.65, segLen * 0.24),
            chromeMetal
          );
          bracket.position.set(side * (rFront * 1.02), -0.02, segLen * 0.12);
          segGroup.add(bracket);

          const skirt = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, rFront * 0.72, segLen * 0.74),
            i % 2 === 0 ? chromeMetal : darkMetal
          );
          skirt.position.set(side * (rFront * 1.12), -0.03, -segLen * 0.06);
          skirt.rotation.z = side * -0.16;
          segGroup.add(skirt);
        });

        abdomen.add(segGroup);
        zCursor -= segLen * 0.94;
      }

      const tailTipGroup = new THREE.Group();
      tailTipGroup.position.set(0, -0.24, zCursor - 0.06);

      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.08, 0.34, 12),
        darkMetal
      );
      nozzle.rotation.x = Math.PI / 2;
      tailTipGroup.add(nozzle);

      const nozzleGlow = new THREE.Mesh(
        new THREE.TorusGeometry(0.075, 0.022, 10, 18),
        hotRedGlow
      );
      nozzleGlow.position.z = -0.17;
      tailTipGroup.add(nozzleGlow);

      [-1, 1].forEach((side) => {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.045, 0.11, 0.68),
          chromeMetal
        );
        blade.position.set(side * 0.13, 0.04, -0.34);
        blade.rotation.y = side * -0.18;
        blade.rotation.z = side * 0.22;
        tailTipGroup.add(blade);

        const bladeLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.02, 0.03, 0.52),
          hotRedGlow
        );
        bladeLed.position.set(side * 0.145, 0.04, -0.34);
        bladeLed.rotation.y = side * -0.18;
        tailTipGroup.add(bladeLed);
      });

      abdomen.add(tailTipGroup);
      abdomenGroup = abdomen;
      return abdomen;
    };

    // Wings
    const buildSingleWing = (isForewing: boolean, side: number) => {
      const pivot = new THREE.Group();
      const length = isForewing ? 5.35 : 4.85;
      const width = isForewing ? 1.04 : 1.12;

      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.bezierCurveTo(
        length * 0.3,
        width * 0.16,
        length * 0.72,
        width * 0.18,
        length * 0.98,
        width * 0.06
      );
      shape.bezierCurveTo(
        length * 1.03,
        -width * 0.06,
        length * 0.94,
        -width * 0.34,
        length * 0.7,
        -width * 0.52
      );
      shape.bezierCurveTo(
        length * 0.42,
        -width * 0.68,
        length * 0.16,
        -width * 0.58,
        0,
        -width * 0.16
      );
      shape.closePath();

      const wingGeo = new THREE.ShapeGeometry(shape, 40);
      const pos = wingGeo.attributes.position;
      const uv = wingGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const u = vx / length;
        const v = (vy + width * 0.72) / (width * 1.0);
        uv.setXY(i, u, v);
        const camber = Math.sin(u * Math.PI) * 0.06 - Math.abs(v - 0.55) * 0.04;
        pos.setZ(i, camber);
      }
      wingGeo.computeVertexNormals();

      const membrane = new THREE.Mesh(wingGeo, wingMembraneMat);
      membrane.renderOrder = 5;
      pivot.add(membrane);

      const sparCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, 0.0, 0.0),
        new THREE.Vector3(length * 0.28, width * 0.1, 0.05),
        new THREE.Vector3(length * 0.65, width * 0.14, 0.06),
        new THREE.Vector3(length * 0.94, width * 0.09, 0.03),
        new THREE.Vector3(length * 0.99, -0.02, 0.0),
      ]);
      pivot.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(sparCurve, 40, isForewing ? 0.054 : 0.048, 8, false),
          chromeMetal
        )
      );

      [0.2, 0.48, 0.78].forEach((tVal, idx) => {
        const pt = sparCurve.getPoint(tVal);
        const tan = sparCurve.getTangent(tVal);
        const clamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.22, 0.14),
          idx === 2 ? hotRedGlow : darkMetal
        );
        clamp.position.copy(pt);
        clamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
        pivot.add(clamp);
      });

      const ledCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.22, -0.03, 0.02),
        new THREE.Vector3(length * 0.3, width * 0.05, 0.04),
        new THREE.Vector3(length * 0.66, width * 0.09, 0.05),
        new THREE.Vector3(length * 0.93, width * 0.04, 0.02),
      ]);
      pivot.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(ledCurve, 36, 0.022, 8, false),
          hotRedGlow
        )
      );

      const midCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, -0.08, 0.0),
        new THREE.Vector3(length * 0.4, -0.08, 0.04),
        new THREE.Vector3(length * 0.82, -0.14, 0.02),
      ]);
      pivot.add(
        new THREE.Mesh(new THREE.TubeGeometry(midCurve, 24, 0.022, 6, false), darkMetal)
      );

      const lowerVeinCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, -0.16, 0.0),
        new THREE.Vector3(length * 0.35, -width * 0.44, 0.02),
        new THREE.Vector3(length * 0.72, -width * 0.44, 0.0),
      ]);
      pivot.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(lowerVeinCurve, 22, 0.018, 6, false),
          darkMetal
        )
      );

      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.24), darkMetal);
      hinge.position.set(0.18, -0.02, 0);
      pivot.add(hinge);

      const hingeRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.115, 0.024, 10, 18),
        hotRedGlow
      );
      hingeRing.rotation.y = Math.PI / 2;
      hingeRing.position.set(0.04, -0.02, 0);
      pivot.add(hingeRing);

      if (side < 0) pivot.scale.x = -1;
      return pivot;
    };

    const buildWings = () => {
      const wingGroup = new THREE.Group();
      [-1, 1].forEach((side) => {
        const fore = buildSingleWing(true, side);
        fore.position.set(side * 0.8, 0.34, 0.02);
        fore.rotation.set(-0.14, side * 0.14, side * 0.22);
        wingGroup.add(fore);
        wings.push({
          mesh: fore,
          baseRotZ: fore.rotation.z,
          baseRotX: fore.rotation.x,
          side,
          isFore: true,
        });

        const hind = buildSingleWing(false, side);
        hind.position.set(side * 0.78, 0.16, -0.54);
        hind.rotation.set(-0.1, side * 0.26, side * 0.03);
        wingGroup.add(hind);
        wings.push({
          mesh: hind,
          baseRotZ: hind.rotation.z,
          baseRotX: hind.rotation.x,
          side,
          isFore: false,
        });
      });
      return wingGroup;
    };

    // Legs
    const buildLegs = () => {
      const legGroup = new THREE.Group();
      const legSpecs = [
        { z: 0.56, x: 0.36, spread: 0.44, fwd: 0.42, len1: 0.68, len2: 0.86, len3: 0.56, yaw: 0.48 },
        { z: 0.14, x: 0.44, spread: 0.58, fwd: 0.22, len1: 0.82, len2: 1.02, len3: 0.7, yaw: 0.16 },
        { z: -0.32, x: 0.44, spread: 0.68, fwd: -0.05, len1: 0.94, len2: 1.22, len3: 0.84, yaw: -0.24 },
      ];

      legSpecs.forEach((spec, pairIdx) => {
        [-1, 1].forEach((side) => {
          const root = new THREE.Group();
          root.position.set(side * spec.x, -0.48, spec.z);
          root.rotation.y = side * spec.yaw;

          const addSegment = (
            pA: THREE.Vector3,
            pB: THREE.Vector3,
            rTop: number,
            rBot: number,
            addSpikes: boolean
          ) => {
            const dir = new THREE.Vector3().subVectors(pB, pA);
            const len = dir.length();
            const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);

            const seg = new THREE.Mesh(
              new THREE.CylinderGeometry(rTop, rBot, len, 6),
              darkMetal
            );
            seg.position.copy(mid);
            seg.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              dir.clone().normalize()
            );
            root.add(seg);

            const guard = new THREE.Mesh(
              new THREE.BoxGeometry(rTop * 2.2, len * 0.52, rTop * 1.6),
              chromeMetal
            );
            guard.position.copy(mid);
            guard.quaternion.copy(seg.quaternion);
            root.add(guard);

            if (addSpikes) {
              for (let s = -1; s <= 1; s++) {
                const spike = new THREE.Mesh(
                  new THREE.ConeGeometry(0.018, 0.14, 4),
                  chromeMetal
                );
                const spPos = mid
                  .clone()
                  .addScaledVector(dir.clone().normalize(), s * len * 0.24);
                spike.position.copy(spPos);
                spike.rotation.x = Math.PI * 0.65;
                root.add(spike);
              }
            }
          };

          const addJoint = (pos: THREE.Vector3, radius: number) => {
            const cyl = new THREE.Mesh(
              new THREE.CylinderGeometry(radius, radius, radius * 1.4, 12),
              chromeMetal
            );
            cyl.rotation.z = Math.PI / 2;
            cyl.position.copy(pos);
            root.add(cyl);

            const led = new THREE.Mesh(
              new THREE.SphereGeometry(radius * 0.6, 10, 10),
              hotRedGlow
            );
            led.position
              .copy(pos)
              .add(new THREE.Vector3(side * radius * 0.65, 0, radius * 0.25));
            root.add(led);
          };

          const p0 = new THREE.Vector3(0, 0, 0);
          const p1 = new THREE.Vector3(
            side * spec.spread * 0.85,
            -spec.len1 * 0.58,
            spec.fwd * 0.45
          );
          const p2 = new THREE.Vector3(
            side * spec.spread * 0.52,
            -spec.len1 * 0.58 - spec.len2 * 0.85,
            spec.fwd * 0.95
          );
          const p3 = new THREE.Vector3(
            side * spec.spread * 0.72,
            -spec.len1 * 0.58 - spec.len2 * 0.85 - spec.len3 * 0.58,
            spec.fwd * 1.25
          );

          addJoint(p0, 0.095);
          addSegment(p0, p1, 0.068, 0.052, false);
          addJoint(p1, 0.076);
          addSegment(p1, p2, 0.05, 0.032, true);
          addJoint(p2, 0.048);
          addSegment(p2, p3, 0.028, 0.008, false);

          legGroup.add(root);
          legs.push({
            mesh: root,
            baseRotZ: root.rotation.z,
            phase: pairIdx * 1.1 + (side > 0 ? 0 : Math.PI * 0.5),
            side,
          });
        });
      });

      return legGroup;
    };

    const dragonflyRoot = new THREE.Group();
    dragonflyRoot.position.y = 0.25;
    dragonflyRoot.add(buildThoraxAndDome());
    dragonflyRoot.add(buildDomeSockets());
    dragonflyRoot.add(buildHead());
    dragonflyRoot.add(buildAbdomen());
    dragonflyRoot.add(buildWings());
    dragonflyRoot.add(buildLegs());
    scene.add(dragonflyRoot);

    // Tiered metallic launch pad pedestal beneath the dragonfly
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(0, -2.25, -0.35);

    const outerPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.8, 0.24, 64),
      carbonMetal
    );
    pedestalGroup.add(outerPlinth);

    const midTier = new THREE.Mesh(
      new THREE.CylinderGeometry(2.86, 3.08, 0.18, 64),
      darkMetal
    );
    midTier.position.y = 0.18;
    pedestalGroup.add(midTier);

    const chromeTrim = new THREE.Mesh(
      new THREE.TorusGeometry(2.88, 0.042, 16, 80),
      chromeMetal
    );
    chromeTrim.rotation.x = Math.PI / 2;
    chromeTrim.position.y = 0.27;
    pedestalGroup.add(chromeTrim);

    const innerTier = new THREE.Mesh(
      new THREE.CylinderGeometry(2.18, 2.34, 0.14, 64),
      chromeMetal
    );
    innerTier.position.y = 0.3;
    pedestalGroup.add(innerTier);

    const innerWell = new THREE.Mesh(
      new THREE.CylinderGeometry(1.94, 1.98, 0.16, 64),
      carbonMetal
    );
    innerWell.position.y = 0.31;
    pedestalGroup.add(innerWell);

    const pedGoldOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.38, 0.028, 14, 80),
      hotRedGlow
    );
    pedGoldOuterRing.rotation.x = Math.PI / 2;
    pedGoldOuterRing.position.y = 0.36;
    pedestalGroup.add(pedGoldOuterRing);

    const pedGoldCoreRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.62, 0.045, 16, 72),
      hotRedGlow
    );
    pedGoldCoreRing.rotation.x = Math.PI / 2;
    pedGoldCoreRing.position.y = 0.39;
    pedestalGroup.add(pedGoldCoreRing);

    const pedCoreDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.15, 0.04, 48),
      hotRedGlow
    );
    pedCoreDisc.position.y = 0.38;
    pedestalGroup.add(pedCoreDisc);

    const pedGlowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowTexture(
          "rgba(254, 240, 138, 0.9)",
          "rgba(234, 179, 8, 0.28)"
        ),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      })
    );
    pedGlowSprite.scale.set(5.4, 2.1, 1);
    pedGlowSprite.position.set(0, 0.44, 0);
    pedestalGroup.add(pedGlowSprite);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.12, 0.42),
        chromeMetal
      );
      fin.position.set(Math.cos(a) * 3.15, 0.18, Math.sin(a) * 3.15);
      fin.rotation.y = -a + Math.PI / 2;
      pedestalGroup.add(fin);
    }

    const pedHoloArc = new THREE.Mesh(
      new THREE.TorusGeometry(3.25, 0.018, 8, 72, Math.PI * 1.1),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.48,
      })
    );
    pedHoloArc.rotation.x = Math.PI / 2;
    pedHoloArc.position.y = 0.35;
    pedestalGroup.add(pedHoloArc);

    scene.add(pedestalGroup);
    pedGlowMat = pedGlowSprite.material as THREE.SpriteMaterial;

    // Pedestal bolts, panel lines and a turning tick ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.07, 8),
        chromeMetal
      );
      bolt.position.set(Math.cos(a) * 3.34, 0.13, Math.sin(a) * 3.34);
      pedestalGroup.add(bolt);

      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.012, 0.86),
        carbonMetal
      );
      panel.position.set(Math.cos(a) * 1.72, 0.43, Math.sin(a) * 1.72);
      panel.rotation.y = -a + Math.PI / 2;
      pedestalGroup.add(panel);
    }

    const turningRing = new THREE.Group();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(i % 3 === 0 ? 0.1 : 0.05, 0.05, 0.24),
        i % 3 === 0 ? hotRedGlow : chromeMetal
      );
      tick.position.set(Math.cos(a) * 2.62, 0.44, Math.sin(a) * 2.62);
      tick.rotation.y = -a + Math.PI / 2;
      turningRing.add(tick);
    }
    pedestalGroup.add(turningRing);
    pedTurningRing = turningRing;

    // Gold particles that rise from the pedestal after a reply completes
    const PARTICLE_COUNT = 70;
    const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particlePositions[i * 3 + 1] = -999;
    }
    const particleGeo = new THREE.BufferGeometry();
    const particleAttr = new THREE.BufferAttribute(particlePositions, 3);
    particleGeo.setAttribute("position", particleAttr);
    const particleMat = new THREE.PointsMaterial({
      color: 0xfde047,
      size: 0.12,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    particlePoints.position.set(0, -2.25, -0.35);
    scene.add(particlePoints);
    const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
    }));
    const spawnBurst = () => {
      particles.forEach((p) => {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 1.7;
        p.x = Math.cos(a) * r;
        p.z = Math.sin(a) * r;
        p.y = 0.45 + Math.random() * 0.15;
        p.vx = Math.cos(a) * 0.25;
        p.vz = Math.sin(a) * 0.25;
        p.vy = 1.6 + Math.random() * 2.0;
        p.life = 1.0 + Math.random() * 0.8;
      });
    };

    const updateCamera = () => {
      orbit.theta += (orbit.targetTheta - orbit.theta) * 0.12;
      orbit.phi += (orbit.targetPhi - orbit.phi) * 0.12;
      orbit.radius += (orbit.targetRadius - orbit.radius) * 0.12;
      const sinPhi = Math.sin(orbit.phi);
      camera.position.x = orbit.target.x + orbit.radius * sinPhi * Math.sin(orbit.theta);
      camera.position.y = orbit.target.y + orbit.radius * Math.cos(orbit.phi);
      camera.position.z = orbit.target.z + orbit.radius * sinPhi * Math.cos(orbit.theta);
      camera.lookAt(orbit.target);
    };

    const dom = renderer.domElement;
    const onMouseDown = (e: MouseEvent) => {
      orbit.isDragging = true;
      orbit.prevX = e.clientX;
      orbit.prevY = e.clientY;
      dragMoved = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointer.tx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
        pointer.ty = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
      }
      if (!orbit.isDragging) return;
      const dx = e.clientX - orbit.prevX;
      const dy = e.clientY - orbit.prevY;
      if (Math.abs(dx) + Math.abs(dy) > 4) dragMoved = true;
      orbit.prevX = e.clientX;
      orbit.prevY = e.clientY;
      orbit.targetTheta -= dx * 0.0075;
      orbit.targetPhi = Math.max(0.2, Math.min(Math.PI - 0.2, orbit.targetPhi - dy * 0.0075));
    };
    const onMouseUp = () => {
      if (orbit.isDragging && !dragMoved) {
        // Wake/interact pulse + trigger callback when user clicks the dragonfly
        fx.click = 1;
        onDragonflyClickRef.current?.();
      }
      orbit.isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.targetRadius = Math.max(6.5, Math.min(20.0, orbit.targetRadius + e.deltaY * 0.008));
    };
    const onHoverEnter = () => {
      pointer.hoverTarget = 1;
    };
    const onHoverLeave = () => {
      pointer.hoverTarget = 0;
    };

    dom.addEventListener("mousedown", onMouseDown);
    dom.addEventListener("mouseenter", onHoverEnter);
    dom.addEventListener("mouseleave", onHoverLeave);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    const tmpVec = new THREE.Vector3();
    let lastSocket: SocketPoint | null = null;
    let lastHeadCallouts: HeadCalloutPoints | null = null;
    const eyeEmissiveGold = new THREE.Color(0xca8a04);
    const eyeEmissiveOrange = new THREE.Color(0xea580c);
    let eyeLookX = 0;
    let legTuck = 0;
    let beamAmt = 0;
    let thinkTime = 0;
    let lastT = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const dt = Math.min(0.06, Math.max(0, t - lastT));
      lastT = t;
      const {
        agentMode: mode,
        pulseStrength: pStr,
        wingSpeed: wSpd,
        isListening: listeningNow,
        replyStartTick,
        replyChunkTick,
        replyDoneTick,
        replyErrorTick,
        failoverTick,
        assistantSwitchTick,
        newChatTick,
        toolTick,
      } = propsRef.current;

      // Real chat events -> one-shot animation triggers
      const syncTick = (
        key: keyof typeof prevTicks,
        value: number | undefined,
        apply: () => void
      ) => {
        const v = value ?? 0;
        if (v !== prevTicks[key]) {
          prevTicks[key] = v;
          if (!reduceMotion) apply();
        }
      };
      syncTick("replyStart", replyStartTick, () => {
        fx.replyStart = 1;
      });
      syncTick("replyChunk", replyChunkTick, () => {
        fx.nod = 1;
      });
      syncTick("replyDone", replyDoneTick, () => {
        doneGlow = 1;
        spawnBurst();
      });
      syncTick("replyError", replyErrorTick, () => {
        fx.error = 1;
      });
      syncTick("failover", failoverTick, () => {
        fx.failover = 1;
      });
      syncTick("assistant", assistantSwitchTick, () => {
        fx.turn = 1;
      });
      syncTick("newChat", newChatTick, () => {
        fx.newChat = 1;
      });
      syncTick("tool", toolTick, () => {
        fx.tool = 1;
      });

      fx.replyStart = Math.max(0, fx.replyStart - dt / 0.9);
      fx.nod = Math.max(0, fx.nod - dt / 0.28);
      fx.failover = Math.max(0, fx.failover - dt / 0.7);
      fx.error = Math.max(0, fx.error - dt / 1.4);
      fx.turn = Math.max(0, fx.turn - dt / 0.9);
      fx.newChat = Math.max(0, fx.newChat - dt / 1.5);
      fx.tool = Math.max(0, fx.tool - dt / 0.85);
      fx.click = Math.max(0, fx.click - dt / 1.1);
      doneGlow = Math.max(0, doneGlow - dt / 1.6);

      const thinking = mode === "THINKING";
      const runningTool = mode === "TOOL";
      const fallback = mode === "FALLBACK";
      const replying = mode === "REPLYING";
      const busy = thinking || runningTool || fallback || replying;
      thinkTime = thinking || runningTool ? thinkTime + dt : 0;
      const ramp = Math.min(1, thinkTime / 6);

      const modePulseMult = runningTool
        ? 2.25
        : thinking
          ? 1.85 + ramp * 0.7
          : fallback
            ? 2.1
            : replying
              ? 1.45
              : listeningNow
                ? 1.25
                : 1.0;
      const modeWingMult =
        (runningTool
          ? 1.85
          : thinking
            ? 1.65 + ramp * 0.6
            : fallback
              ? 1.95
              : replying
                ? 1.3
                : listeningNow
                  ? 1.15
                  : 1.0) *
        (reduceMotion ? 0.35 : 1) *
        (1 + fx.click * 1.6);
      const startFlash = reduceMotion
        ? 0
        : Math.max(Math.sin(fx.replyStart * Math.PI), Math.sin(fx.tool * Math.PI) * 0.85);
      const clickBurst = reduceMotion ? 0 : Math.sin(fx.click * Math.PI);

      pointer.x += (pointer.tx - pointer.x) * 0.07;
      pointer.y += (pointer.ty - pointer.y) * 0.07;
      pointer.hover += (pointer.hoverTarget - pointer.hover) * 0.08;

      const floatMult =
        (runningTool
          ? 2.2
          : thinking
            ? 2.0 + ramp * 0.8
            : fallback
              ? 2.4
              : replying
                ? 1.5
                : 1.0) * (reduceMotion ? 0.45 : 1);
      const hoverLift = runningTool
        ? 0.34 + Math.sin(t * 1.4) * 0.06
        : thinking
          ? 0.3 + Math.sin(t * 0.9) * 0.05
          : fallback
            ? 0.36
            : replying
              ? 0.2
              : listeningNow
                ? 0.1
                : 0;
      const listenLean = listeningNow && !busy && !reduceMotion ? 0.09 : 0;
      const newChatPhase = fx.newChat > 0 ? 1 - fx.newChat : 0;
      const newChatLift = Math.sin(Math.min(1, newChatPhase) * Math.PI) * 0.9;
      const shakeAmt = reduceMotion ? 0 : fx.failover * 0.075;
      const errorAmt = reduceMotion ? 0 : fx.error;

      dragonflyRoot.position.y =
        0.25 + hoverLift + newChatLift + Math.sin(t * 2.1) * 0.11 * floatMult;
      dragonflyRoot.position.x = Math.sin(t * 58) * shakeAmt;
      dragonflyRoot.position.z = listenLean * 1.6;
      dragonflyRoot.rotation.x =
        Math.sin(t * 1.4) * 0.025 * (0.6 + floatMult * 0.4) +
        errorAmt * 0.12 +
        listenLean;
      dragonflyRoot.rotation.z =
        Math.cos(t * 1.1) * 0.02 +
        Math.sin(t * 47) * shakeAmt * 0.8 +
        errorAmt * 0.18;
      dragonflyRoot.rotation.y =
        newChatPhase * Math.PI * 2 +
        (fx.click > 0 ? (1 - fx.click) * Math.PI * 2 : 0) +
        (fx.turn > 0 ? Math.sin((1 - fx.turn) * Math.PI) * 1.1 : 0);

      pedHoloArc.rotation.z =
        t *
        0.35 *
        (mode === "IDLE" ? 0.8 : 2.2 + ramp * 0.8) *
        (reduceMotion ? 0.4 : 1);
      if (pedTurningRing) {
        pedTurningRing.rotation.y = t * (busy ? 0.9 : 0.28) * (reduceMotion ? 0.5 : 1);
      }
      underRedFill.intensity =
        2.4 +
        Math.sin(t * 3.2) * 0.45 +
        (reduceMotion ? 0 : startFlash * 0.8) +
        doneGlow * 0.9;

      // Small idle wing twitch
      twitchTimer -= dt;
      if (twitchTimer <= 0) {
        twitchTimer = 1.8 + Math.random() * 3.2;
        twitchPhase = 1;
      }
      twitchPhase = Math.max(0, twitchPhase - dt / 0.55);
      const twitch = reduceMotion ? 0 : Math.sin(twitchPhase * Math.PI);

      wings.forEach((w) => {
        const flutter =
          Math.sin(
            t * 24.0 * wSpd * (mode === "IDLE" ? 0.8 : 1) * modeWingMult +
              (w.isFore ? 0 : Math.PI * 0.65)
          ) *
          (0.028 + twitch * 0.03 + clickBurst * 0.05);
        const slowWave = Math.sin(t * 2.6 + (w.isFore ? 0.8 : 0)) * 0.038;
        const flare = w.side * startFlash * 0.5;
        const droopAngle = -w.side * errorAmt * 0.32;
        w.mesh.rotation.z =
          w.baseRotZ + w.side * (flutter + slowWave) + flare + droopAngle;
        w.mesh.rotation.x =
          w.baseRotX +
          Math.sin(t * 1.8 + (w.isFore ? 0 : 1.2)) * 0.02 -
          errorAmt * 0.18;
      });

      // Legs tuck in while the AI thinks or fails over
      legTuck += ((thinking || fallback ? 1 : 0) - legTuck) * Math.min(1, dt * 5);
      legs.forEach((leg) => {
        leg.mesh.rotation.z =
          leg.baseRotZ -
          leg.side * 0.32 * legTuck +
          Math.sin(t * (2.2 + legTuck * 2.4) + leg.phase) * 0.028 * leg.side;
        leg.mesh.rotation.x = -0.25 * legTuck + Math.sin(t * 1.6 + leg.phase) * 0.02;
      });

      // Head: idle look-around, thinking tilt, reply nod, error droop
      if (headGroup) {
        const lookYaw = replying
          ? 0.3
          : Math.sin(t * 0.55) * 0.26 + pointer.x * 0.24;
        headGroup.rotation.y = thinking
          ? Math.sin(t * 0.85) * 0.24
          : lookYaw;
        headGroup.rotation.z =
          (thinking ? Math.sin(t * 1.6) * 0.16 : Math.sin(t * 0.4) * 0.04) +
          Math.sin(t * 9) * 0.02 * fx.failover;
        headGroup.rotation.x =
          0.12 +
          Math.sin(fx.nod * Math.PI) * 0.2 +
          errorAmt * 0.3 +
          (thinking ? Math.sin(t * 1.1) * 0.04 : 0);
      }
      if (abdomenGroup) {
        abdomenGroup.rotation.y =
          Math.sin(t * (2.2 + (thinking ? 2.6 + ramp * 1.5 : 0))) * 0.06;
        abdomenGroup.rotation.x = -0.08 + Math.sin(t * 1.3) * 0.02;
      }

      // Brain pulse (speeds up on long waits)
      const pulseFreq = thinking
        ? 8.4 + ramp * 5
        : fallback
          ? 9.6
          : replying
            ? 5.4
            : 3.4;
      const blinkDim = 1 - errorAmt * 0.55;
      const pulse =
        (0.86 + Math.sin(t * pulseFreq) * 0.2) *
        pStr *
        modePulseMult *
        (1 + startFlash * 0.9) *
        (reduceMotion ? 0.6 : 1);

      if (brainCoreLight) brainCoreLight.intensity = 2.6 * pulse * blinkDim;
      if (brainGroup) {
        const s =
          0.92 *
          (1.0 +
            Math.sin(t * pulseFreq) * 0.016 +
            startFlash * 0.08 +
            doneGlow * 0.04);
        brainGroup.scale.set(s, s, s);
        brainGroup.position.set(
          pointer.x * 0.07,
          0.44 - pointer.y * 0.05,
          0.18 + pointer.x * 0.03
        );
      }
      if (brainAuraSprite) {
        const auraMat = brainAuraSprite.material as THREE.SpriteMaterial;
        auraMat.opacity =
          Math.min(1, 0.72 + 0.18 * Math.sin(t * pulseFreq) + startFlash * 0.4) *
          blinkDim;
        const auraS = 1 + startFlash * 0.35 + doneGlow * 0.15;
        brainAuraSprite.scale.set(1.55 * auraS, 1.35 * auraS, 1);
      }
      redPulseMaterials.forEach((m) => {
        m.emissiveIntensity = 1.6 * pulse * (0.55 + 0.45 * blinkDim);
      });

      // Dome light ring: pulses while the AI works, ripples on reply start
      if (domeRingMesh && domeRingMat) {
        const ringPeriod = thinking ? 1.5 : fallback ? 1.1 : replying ? 2.0 : 3.4;
        const ringCycle = 1 - (t % ringPeriod) / ringPeriod;
        const ringAmt = busy ? Math.max(0, ringCycle - 0.25) / 0.75 : 0;
        const ripple = Math.max(
          ringAmt * (reduceMotion ? 0.35 : 0.6),
          startFlash
        );
        const ringScale = 1 + ripple * 0.3;
        domeRingMesh.scale.set(0.95 * ringScale, 1.15 * ringScale, ringScale);
        domeRingMat.opacity = Math.min(1, ripple * 0.95);
      }

      // Faint gold eye beams toward the chat card while thinking
      const beamTarget = thinking && !reduceMotion ? 1 : 0;
      beamAmt += (beamTarget - beamAmt) * Math.min(1, dt * 6);
      if (eyeBeamGroup && eyeBeamMat) {
        eyeBeamMat.opacity = beamAmt * (0.28 + Math.sin(t * 14) * 0.1);
        eyeBeamGroup.visible = beamAmt > 0.01;
        const bs = 1 + Math.sin(t * 16) * 0.15;
        eyeBeamGroup.scale.set(1, bs, bs);
      }

      // Eyes: look at the chat card while busy, track cursor in idle, rare blink
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkTimer = 3.5 + Math.random() * 3.5;
        blinkPhase = 1;
      }
      blinkPhase = Math.max(0, blinkPhase - dt / 0.16);
      const blinkScale = 1 - Math.sin(blinkPhase * Math.PI) * 0.85;
      const lookTargetX = busy ? 0.85 : pointer.x;
      eyeLookX += (lookTargetX - eyeLookX) * Math.min(1, dt * 5);
      eyeGroups.forEach((eg) => {
        eg.group.rotation.y = eg.side * 0.36 + eyeLookX * 0.3;
        eg.group.rotation.z = eg.side * -0.1 - pointer.y * 0.16;
        eg.group.position.x = eg.side * 0.36 + eyeLookX * 0.05;
        eg.group.position.y = 0.06 - pointer.y * 0.05;
        eg.group.scale.y = blinkScale;
      });
      eyeMat.emissive
        .copy(eyeEmissiveGold)
        .lerp(eyeEmissiveOrange, Math.min(1, fx.failover));
      eyeMat.emissiveIntensity = reduceMotion
        ? 1.15 + pointer.hover * 0.5
        : 1.15 +
          pointer.hover * 0.7 +
          (mode === "IDLE" ? 0 : 0.35) +
          startFlash * 1.5 -
          errorAmt * 0.8 +
          fx.failover * 0.9 +
          doneGlow * 0.3;
      glassDomeMat.opacity = Math.min(
        0.6,
        0.24 +
          pointer.hover * 0.2 +
          (mode === "IDLE" ? 0 : 0.05) +
          startFlash * 0.14 +
          doneGlow * 0.06
      );
      glassDomeMat.envMapIntensity =
        1.8 + pointer.hover * 1.1 + startFlash * 0.6;

      // Pedestal core glow + rising gold particles after done
      if (pedGlowMat) {
        pedGlowMat.opacity = Math.min(
          1,
          0.82 +
            0.14 * Math.sin(t * 2.6) +
            doneGlow * 0.5 +
            (busy ? 0.1 : 0)
        );
      }
      pedGlowSprite.scale.set(
        5.4 * (1 + doneGlow * 0.25 + startFlash * 0.12),
        2.1 * (1 + doneGlow * 0.2),
        1
      );
      particleMat.opacity = Math.min(1, doneGlow * 1.4);
      let anyParticle = doneGlow > 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.life > 0) {
          anyParticle = true;
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vy -= 0.4 * dt;
          p.vx *= 1 - dt * 0.6;
          p.vz *= 1 - dt * 0.6;
        }
        particlePositions[i * 3] = p.life > 0 ? p.x : 0;
        particlePositions[i * 3 + 1] = p.life > 0 ? p.y : -999;
        particlePositions[i * 3 + 2] = p.life > 0 ? p.z : 0;
      }
      if (anyParticle) particleAttr.needsUpdate = true;

      updateCamera();
      renderer.render(scene, camera);

      // Emit viewport coordinates for the single dome socket & container-local head callout anchors
      const rect = dom.getBoundingClientRect();
      if (onSocketsUpdateRef.current && socketAnchors[0]) {
        socketAnchors[0].getWorldPosition(tmpVec);
        tmpVec.project(camera);
        const pt: SocketPoint = {
          x: rect.left + (tmpVec.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-tmpVec.y * 0.5 + 0.5) * rect.height,
        };
        if (
          !lastSocket ||
          Math.abs(pt.x - lastSocket.x) >= 0.25 ||
          Math.abs(pt.y - lastSocket.y) >= 0.25
        ) {
          lastSocket = pt;
          onSocketsUpdateRef.current(pt);
        }
      }

      if (
        onHeadCalloutsUpdateRef.current &&
        headCalloutAnchors.upperLeft &&
        headCalloutAnchors.lowerRight
      ) {
        const projectLocal = (obj: THREE.Object3D): SocketPoint => {
          obj.getWorldPosition(tmpVec);
          tmpVec.project(camera);
          return {
            x: (tmpVec.x * 0.5 + 0.5) * rect.width,
            y: (-tmpVec.y * 0.5 + 0.5) * rect.height,
          };
        };
        const nextHead: HeadCalloutPoints = {
          upperLeft: projectLocal(headCalloutAnchors.upperLeft),
          lowerRight: projectLocal(headCalloutAnchors.lowerRight),
          width: rect.width,
          height: rect.height,
        };
        const changed =
          !lastHeadCallouts ||
          Math.abs(nextHead.width - lastHeadCallouts.width) >= 0.5 ||
          Math.abs(nextHead.height - lastHeadCallouts.height) >= 0.5 ||
          (["upperLeft", "lowerRight"] as const).some(
            (k) =>
              Math.abs(nextHead[k].x - lastHeadCallouts![k].x) >= 0.5 ||
              Math.abs(nextHead[k].y - lastHeadCallouts![k].y) >= 0.5
          );
        if (changed) {
          lastHeadCallouts = nextHead;
          onHeadCalloutsUpdateRef.current(nextHead);
        }
      }
    };

    updateCamera();
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      lightsRef.current = null;
      resetOrbitRef.current = null;
      dom.removeEventListener("mousedown", onMouseDown);
      dom.removeEventListener("mouseenter", onHoverEnter);
      dom.removeEventListener("mouseleave", onHoverLeave);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      dom.removeEventListener("wheel", onWheel);
      renderer.dispose();
      if (container.contains(dom)) {
        container.removeChild(dom);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-full w-full cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D robotic dragonfly"
    />
  );
}
