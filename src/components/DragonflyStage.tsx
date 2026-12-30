"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export type AgentMode = "IDLE" | "REASONING" | "EXECUTING" | "FALLBACK";

interface DragonflyStageProps {
  agentMode?: AgentMode;
  pulseRate?: number;
  wingFreq?: number;
  resetSignal?: number;
  onReady?: () => void;
}

export function DragonflyStage({
  agentMode = "IDLE",
  pulseRate = 1.4,
  wingFreq = 1.0,
  resetSignal = 0,
  onReady,
}: DragonflyStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onReadyRef = useRef(onReady);
  const stateRef = useRef({
    agentMode,
    pulseRate,
    wingFreq,
    cameraTargetYaw: -0.52,
    cameraTargetPitch: 0.26,
    cameraDistance: 8.8,
    isDragging: false,
    lastPointer: { x: 0, y: 0 },
  });

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    stateRef.current.agentMode = agentMode;
    stateRef.current.pulseRate = pulseRate;
    stateRef.current.wingFreq = wingFreq;
  }, [agentMode, pulseRate, wingFreq]);

  useEffect(() => {
    if (resetSignal > 0) {
      stateRef.current.cameraTargetYaw = -0.52;
      stateRef.current.cameraTargetPitch = 0.26;
      stateRef.current.cameraDistance = 8.8;
    }
  }, [resetSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    const updateCameraPosition = () => {
      const s = stateRef.current;
      const r = s.cameraDistance;
      camera.position.set(
        r * Math.sin(s.cameraTargetYaw) * Math.cos(s.cameraTargetPitch),
        r * Math.sin(s.cameraTargetPitch) + 0.55,
        r * Math.cos(s.cameraTargetYaw) * Math.cos(s.cameraTargetPitch)
      );
      camera.lookAt(0, -0.1, 0);
    };
    updateCameraPosition();

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight(0xb8c4d4, 0.68));
    const keyLight = new THREE.DirectionalLight(0xeef5ff, 2.25);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x94a3b8, 1.5);
    rimLight.position.set(-8, 6, -6);
    scene.add(rimLight);

    const redAccent = new THREE.PointLight(0xff2222, 3.0, 14);
    redAccent.position.set(-2.5, 2.2, 3.2);
    scene.add(redAccent);

    const underGlow = new THREE.PointLight(0xff1e1e, 2.2, 9);
    underGlow.position.set(0, -0.6, 0);
    scene.add(underGlow);

    // Materials
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdbe3ec,
      metalness: 0.92,
      roughness: 0.18,
    });
    const brushedSilverMat = new THREE.MeshStandardMaterial({
      color: 0x9aa5b4,
      metalness: 0.86,
      roughness: 0.3,
    });
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x222731,
      metalness: 0.85,
      roughness: 0.38,
    });
    const darkJointMat = new THREE.MeshStandardMaterial({
      color: 0x101319,
      metalness: 0.72,
      roughness: 0.45,
    });
    const redGlowMat = new THREE.MeshStandardMaterial({
      color: 0xff2a2a,
      emissive: 0xff1111,
      emissiveIntensity: 2.3,
      roughness: 0.2,
      metalness: 0.3,
    });
    const glassDomeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.06,
      metalness: 0.15,
      reflectivity: 1.0,
      depthWrite: false,
    });

    // Pedestal
    const holoRings: { mesh: THREE.Mesh; speed: number }[] = [];
    const ped = new THREE.Group();
    ped.position.set(0, -1.35, 0);
    scene.add(ped);

    ped.add(
      new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.85, 0.26, 64), gunmetalMat)
    );
    const bMid = new THREE.Mesh(
      new THREE.CylinderGeometry(2.18, 2.38, 0.22, 64),
      brushedSilverMat
    );
    bMid.position.y = 0.2;
    ped.add(bMid);

    const bTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.78, 1.92, 0.16, 48),
      gunmetalMat
    );
    bTop.position.y = 0.36;
    ped.add(bTop);

    const pRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.12, 0.032, 16, 96),
      redGlowMat
    );
    pRing.rotation.x = Math.PI / 2;
    pRing.position.y = 0.31;
    ped.add(pRing);

    const pIn = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.02, 12, 64),
      chromeMat
    );
    pIn.rotation.x = Math.PI / 2;
    pIn.position.y = 0.45;
    ped.add(pIn);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.14, 0.42),
        chromeMat
      );
      fin.position.set(Math.cos(a) * 2.45, 0.14, Math.sin(a) * 2.45);
      fin.rotation.y = -a + Math.PI / 2;
      ped.add(fin);
    }

    const mkHolo = (
      r: number,
      t: number,
      color: number,
      opacity: number,
      segs: number,
      arc: number
    ) => {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(r, t, 8, segs, arc),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity })
      );
      mesh.rotation.x = Math.PI / 2;
      return mesh;
    };

    const h1 = mkHolo(2.85, 0.014, 0xff3333, 0.55, 90, Math.PI * 1.45);
    h1.position.y = 0.28;
    ped.add(h1);
    holoRings.push({ mesh: h1, speed: 0.25 });

    const h2 = mkHolo(3.15, 0.01, 0xcbd5e1, 0.28, 90, Math.PI * 1.15);
    h2.position.y = 0.55;
    ped.add(h2);
    holoRings.push({ mesh: h2, speed: -0.18 });

    const h3 = mkHolo(2.45, 0.012, 0xff2a2a, 0.4, 64, Math.PI * 0.7);
    h3.position.y = 1.45;
    h3.rotation.y = 0.25;
    ped.add(h3);
    holoRings.push({ mesh: h3, speed: 0.42 });

    // Dragonfly
    const dragonflyGroup = new THREE.Group();
    dragonflyGroup.position.set(0, 0.28, 0.15);
    scene.add(dragonflyGroup);

    const thorax = new THREE.Group();
    dragonflyGroup.add(thorax);

    const chest = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 32, 24),
      gunmetalMat
    );
    chest.scale.set(0.92, 0.72, 1.32);
    chest.position.set(0, -0.12, 0.05);
    thorax.add(chest);

    [-1, 1].forEach((s) => {
      const sp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.52, 1.05, 16),
        chromeMat
      );
      sp.rotation.x = Math.PI / 2;
      sp.rotation.z = s * 0.22;
      sp.scale.set(0.55, 1, 0.75);
      sp.position.set(s * 0.48, -0.05, 0.05);
      thorax.add(sp);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.05, 0.85),
        redGlowMat
      );
      strip.position.set(s * 0.63, -0.05, 0.05);
      thorax.add(strip);

      const conduit = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.04, 1.05),
        redGlowMat
      );
      conduit.position.set(s * 0.42, 0.14, 0.06);
      thorax.add(conduit);
    });

    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.065, 16, 48),
      chromeMat
    );
    bezel.rotation.x = Math.PI / 2 - 0.18;
    bezel.scale.set(0.92, 1.18, 1);
    bezel.position.set(0, 0.22, 0.05);
    thorax.add(bezel);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.57, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.62),
      glassDomeMat
    );
    dome.scale.set(0.92, 0.95, 1.18);
    dome.rotation.x = -0.18;
    dome.position.set(0, 0.2, 0.05);
    thorax.add(dome);

    // Brain core inside dome
    const brainGroup = new THREE.Group();
    brainGroup.position.set(0, 0.34, 0.08);
    thorax.add(brainGroup);

    const brainLight = new THREE.PointLight(0xff2222, 3.6, 5.5);
    brainGroup.add(brainLight);

    const brainMat = new THREE.MeshStandardMaterial({
      color: 0xff4d4d,
      emissive: 0xff1414,
      emissiveIntensity: 1.85,
      roughness: 0.25,
      metalness: 0.15,
    });
    const ll = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.18, 0.065, 64, 12, 2, 3),
      brainMat
    );
    ll.position.set(-0.14, 0, 0);
    ll.scale.set(0.85, 0.95, 1.35);

    const rl = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.18, 0.065, 64, 12, 2, 3),
      brainMat
    );
    rl.position.set(0.14, 0, 0);
    rl.rotation.y = Math.PI;
    rl.scale.set(0.85, 0.95, 1.35);

    const brainCoreMesh = new THREE.Group();
    brainCoreMesh.add(ll, rl);
    brainGroup.add(brainCoreMesh);

    const brainWireMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.42, 2),
      new THREE.MeshBasicMaterial({
        color: 0xff8080,
        wireframe: true,
        transparent: true,
        opacity: 0.32,
      })
    );
    brainWireMesh.scale.set(0.9, 0.72, 1.15);
    brainGroup.add(brainWireMesh);

    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(55 * 3);
    for (let i = 0; i < 55; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const r = 0.18 + Math.random() * 0.25;
      pPos[i * 3] = r * Math.sin(ph) * Math.cos(th) * 0.9;
      pPos[i * 3 + 1] = r * Math.cos(ph) * 0.7;
      pPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) * 1.15;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const brainParticles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.045,
        transparent: true,
        opacity: 0.9,
      })
    );
    brainGroup.add(brainParticles);

    // Head
    const eyeMeshes: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>[] = [];
    const head = new THREE.Group();
    head.position.set(0, -0.02, 1.02);
    head.rotation.x = 0.16;
    dragonflyGroup.add(head);

    const cran = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 24, 20),
      chromeMat
    );
    cran.scale.set(1.05, 0.85, 0.95);
    head.add(cran);

    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.12, 0.35),
      gunmetalMat
    );
    brow.position.set(0, 0.18, 0.1);
    head.add(brow);

    [-1, 1].forEach((s) => {
      const eg = new THREE.Group();
      eg.position.set(s * 0.3, 0.02, 0.12);
      head.add(eg);

      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0xff1e1e,
        emissiveIntensity: 1.6,
        metalness: 0.5,
        roughness: 0.15,
      });
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 16), eyeMat);
      eye.scale.set(0.88, 1.05, 1.12);
      eg.add(eye);
      eyeMeshes.push(eye);

      const ef = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.26, 2),
        new THREE.MeshBasicMaterial({
          color: 0x000000,
          wireframe: true,
          transparent: true,
          opacity: 0.35,
        })
      );
      ef.scale.set(0.88, 1.05, 1.12);
      eg.add(ef);
    });

    const chin = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.32, 6),
      gunmetalMat
    );
    chin.rotation.x = Math.PI * 0.85;
    chin.position.set(0, -0.22, 0.18);
    head.add(chin);

    // Tail / Abdomen
    const abdomenRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshStandardMaterial>[] = [];
    const abd = new THREE.Group();
    abd.position.set(0, 0.15, -0.78);
    abd.rotation.x = 0.24;
    dragonflyGroup.add(abd);

    let zc = 0;
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const rf = 0.34 * (1 - t * 0.62);
      const rb = 0.31 * (1 - t * 0.64);
      const len = 0.38 - t * 0.06;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rb, rf, len, 18),
        i % 2 === 0 ? brushedSilverMat : gunmetalMat
      );
      seg.rotation.x = Math.PI / 2;
      seg.position.set(0, Math.sin(t * 1.4) * 0.12, zc - len / 2);
      abd.add(seg);

      const ridge = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.07, len * 0.8),
        chromeMat
      );
      ridge.position.set(0, seg.position.y + rf * 0.92, seg.position.z);
      abd.add(ridge);

      if (i < 7) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(rb * 1.03, 0.018, 10, 28),
          redGlowMat.clone()
        );
        ring.position.set(0, seg.position.y, zc - len);
        abd.add(ring);
        abdomenRings.push(ring);
      }
      zc -= len + 0.025;
    }
    [-1, 1].forEach((s) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.42, 8), chromeMat);
      c.rotation.x = -Math.PI / 2;
      c.rotation.z = s * 0.18;
      c.position.set(s * 0.08, 0.12, zc - 0.16);
      abd.add(c);
    });

    // Wings
    const mkWing = (len: number, w: number) => {
      const p = new THREE.Group();
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.bezierCurveTo(len * 0.25, w * 0.35, len * 0.72, w * 0.42, len, w * 0.08);
      sh.bezierCurveTo(
        len * 1.02,
        -w * 0.15,
        len * 0.78,
        -w * 0.52,
        len * 0.45,
        -w * 0.48
      );
      sh.bezierCurveTo(len * 0.22, -w * 0.44, len * 0.08, -w * 0.15, 0, 0);

      const mem = new THREE.Mesh(
        new THREE.ShapeGeometry(sh, 20),
        new THREE.MeshPhysicalMaterial({
          color: 0xcbd5e1,
          emissive: 0x3b0a0a,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.22,
          roughness: 0.15,
          metalness: 0.4,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      mem.rotation.x = -Math.PI / 2;
      p.add(mem);

      const spar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.032, len * 0.96, 8),
        chromeMat
      );
      spar.rotation.z = -Math.PI / 2;
      spar.position.set(len * 0.48, 0.01, -w * 0.18);
      p.add(spar);

      p.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(
            sh.getPoints(32).map((pt) => new THREE.Vector3(pt.x, 0.012, -pt.y))
          ),
          new THREE.LineBasicMaterial({
            color: 0xff4545,
            transparent: true,
            opacity: 0.85,
          })
        )
      );

      const vv: number[] = [];
      for (let r = 1; r < 9; r++) {
        const x = (r / 9) * len * 0.92;
        vv.push(
          x,
          0.01,
          -w * 0.24 * Math.sin((r / 9) * Math.PI),
          x - 0.12,
          0.01,
          w * 0.36 * Math.sin((r / 9) * Math.PI)
        );
      }
      vv.push(0.1, 0.01, 0, len * 0.95, 0.01, 0.02);
      const vg = new THREE.BufferGeometry();
      vg.setAttribute("position", new THREE.Float32BufferAttribute(vv, 3));
      p.add(
        new THREE.LineSegments(
          vg,
          new THREE.LineBasicMaterial({
            color: 0xe2e8f0,
            transparent: true,
            opacity: 0.44,
          })
        )
      );

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), redGlowMat);
      tip.position.set(len * 0.96, 0.015, -w * 0.08);
      p.add(tip);

      return p;
    };

    const wingConfigs = [
      { side: 1, z: 0.18, y: 0.22, len: 3.15, wid: 0.86, yaw: -0.22, pitch: 0.16 },
      { side: -1, z: 0.18, y: 0.22, len: 3.15, wid: 0.86, yaw: 0.22, pitch: 0.16 },
      { side: 1, z: -0.26, y: 0.18, len: 2.85, wid: 0.96, yaw: -0.52, pitch: 0.08 },
      { side: -1, z: -0.26, y: 0.18, len: 2.85, wid: 0.96, yaw: 0.52, pitch: 0.08 },
    ];
    const wings = wingConfigs.map((cfg, i) => {
      const w = mkWing(cfg.len, cfg.wid);
      w.position.set(cfg.side * 0.48, cfg.y, cfg.z);
      if (cfg.side === -1) w.scale.x = -1;
      w.rotation.y = cfg.yaw;
      w.rotation.z = cfg.side * cfg.pitch;
      dragonflyGroup.add(w);
      return { mesh: w, cfg, phase: i * 0.9 };
    });

    // Legs
    const addLeg = (side: number, zOff: number, rx: number, rz: number) => {
      const lg = new THREE.Group();
      const s = new THREE.Vector3(side * 0.45, -0.32, zOff);
      const k = new THREE.Vector3(
        side * (0.88 + rx * 0.2),
        -0.45,
        zOff + rz * 0.45
      );
      const f = new THREE.Vector3(
        side * (1.05 + rx * 0.35),
        -1.16,
        zOff + rz
      );
      const limb = (
        p1: THREE.Vector3,
        p2: THREE.Vector3,
        r1: number,
        r2: number,
        m: THREE.Material
      ) => {
        const d = new THREE.Vector3().subVectors(p2, p1);
        const ms = new THREE.Mesh(
          new THREE.CylinderGeometry(r2, r1, d.length(), 10),
          m
        );
        ms.position.copy(p1).add(d.clone().multiplyScalar(0.5));
        ms.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          d.clone().normalize()
        );
        return ms;
      };
      lg.add(
        limb(s, k, 0.055, 0.042, chromeMat),
        limb(k, f, 0.042, 0.024, gunmetalMat)
      );
      const j = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 12), darkJointMat);
      j.position.copy(k);
      lg.add(j);
      const cl = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 6), chromeMat);
      cl.position.copy(f);
      cl.rotation.x = Math.PI;
      lg.add(cl);
      dragonflyGroup.add(lg);
    };

    [-1, 1].forEach((s) => {
      addLeg(s, 0.48, 0.15, 0.65);
      addLeg(s, 0.08, 0.48, 0.1);
      addLeg(s, -0.32, 0.38, -0.55);
    });

    // Interactions
    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      stateRef.current.isDragging = true;
      stateRef.current.lastPointer = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => {
      stateRef.current.isDragging = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      const s = stateRef.current;
      if (!s.isDragging) return;
      s.cameraTargetYaw -= (e.clientX - s.lastPointer.x) * 0.0065;
      s.cameraTargetPitch = Math.max(
        -0.12,
        Math.min(0.95, s.cameraTargetPitch + (e.clientY - s.lastPointer.y) * 0.0055)
      );
      s.lastPointer = { x: e.clientX, y: e.clientY };
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stateRef.current.cameraDistance = Math.max(
        5.5,
        Math.min(13, stateRef.current.cameraDistance + e.deltaY * 0.004)
      );
    };
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);

    // Animation Loop
    const clock = new THREE.Clock();
    let frameId = 0;
    let signaledReady = false;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const s = stateRef.current;

      const activity =
        s.agentMode === "EXECUTING"
          ? 0.98
          : s.agentMode === "FALLBACK"
            ? 0.95
            : s.agentMode === "REASONING"
              ? 0.84
              : 0.35;

      if (!s.isDragging) {
        s.cameraTargetYaw += Math.sin(t * 0.25) * 0.00035;
      }
      updateCameraPosition();

      dragonflyGroup.position.y = 0.28 + Math.sin(t * 2.1) * 0.03;
      const pSpd = 3.2 * s.pulseRate * (0.5 + activity);
      const pulse = 1 + Math.sin(t * pSpd) * 0.055 * activity;
      brainCoreMesh.scale.set(pulse, pulse, pulse);
      brainWireMesh.rotation.y = t * 0.45 * s.pulseRate;
      brainParticles.rotation.y = -t * 0.8 * s.pulseRate;
      brainLight.intensity = 2.6 + Math.sin(t * pSpd) * 1.4 * activity;

      eyeMeshes.forEach((eye) => {
        eye.material.emissiveIntensity =
          1.2 + Math.sin(t * pSpd) * 0.65 * activity;
      });
      abdomenRings.forEach((r, i) => {
        r.material.emissiveIntensity =
          0.8 + (Math.sin(t * 4.5 - i * 0.7) * 0.5 + 0.5) * 2.2 * activity;
      });

      const amp =
        s.agentMode === "EXECUTING"
          ? 0.095
          : s.agentMode === "REASONING" || s.agentMode === "FALLBACK"
            ? 0.045
            : 0.018;
      const spd = (s.agentMode === "EXECUTING" ? 24 : 11) * s.wingFreq;
      wings.forEach((w) => {
        w.mesh.rotation.z =
          w.cfg.side * w.cfg.pitch + Math.sin(t * spd + w.phase) * amp;
      });
      holoRings.forEach((hr) => {
        hr.mesh.rotation.z = t * hr.speed * (0.6 + activity);
      });

      renderer.render(scene, camera);
      if (!signaledReady) {
        signaledReady = true;
        onReadyRef.current?.();
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
      aria-label="Interactive 3D robotic dragonfly stage"
    />
  );
}
