/**
 * Pure Web Audio Mechanical Robotic Insect Voice Synthesizer for NeuralFly.
 * Generates cybernetic dragonfly chirps, mandible/servo clicks, wing-flutter
 * harmonics, and ring-modulated formant syllables for status cues ONLY
 * (never uses human TTS or reads chat answers out loud).
 */

export type MachineCueKind =
  | "wake"
  | "listening"
  | "thinking"
  | "tool"
  | "failover"
  | "done"
  | "error";

let sharedCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
const activeSources = new Set<AudioScheduledSourceNode>();

let lastCueKey = "";
let lastCueTs = 0;
let lastReplyVoiceTs = 0;
let replySyllableIdx = 0;
let thinkingStepIdx = 0;

function getAudioContext(): { ctx: AudioContext; master: GainNode } | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;

  if (!sharedCtx) {
    sharedCtx = new Ctx();
    const compressor = sharedCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, sharedCtx.currentTime);
    compressor.knee.setValueAtTime(12, sharedCtx.currentTime);
    compressor.ratio.setValueAtTime(6, sharedCtx.currentTime);
    compressor.attack.setValueAtTime(0.003, sharedCtx.currentTime);
    compressor.release.setValueAtTime(0.12, sharedCtx.currentTime);

    masterGain = sharedCtx.createGain();
    masterGain.gain.setValueAtTime(0.62, sharedCtx.currentTime);

    masterGain.connect(compressor);
    compressor.connect(sharedCtx.destination);
  }

  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => undefined);
  }

  if (!masterGain) return null;
  masterGain.gain.cancelScheduledValues(sharedCtx.currentTime);
  masterGain.gain.setValueAtTime(0.62, sharedCtx.currentTime);

  return { ctx: sharedCtx, master: masterGain };
}

function withAudioReady(
  fn: (ctx: AudioContext, master: GainNode) => void
): void {
  const audio = getAudioContext();
  if (!audio) return;
  const { ctx, master } = audio;
  if (ctx.state === "suspended") {
    void ctx
      .resume()
      .then(() => {
        try {
          fn(ctx, master);
        } catch {
          // Ignore Web Audio errors
        }
      })
      .catch(() => undefined);
    return;
  }
  try {
    fn(ctx, master);
  } catch {
    // Ignore Web Audio errors
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function trackSource(node: AudioScheduledSourceNode): void {
  activeSources.add(node);
  node.onended = () => {
    activeSources.delete(node);
  };
}

/**
 * Chitinous mandible / micro-servo click for mechanical insect articulation.
 */
function scheduleInsectClick(
  ctx: AudioContext,
  dest: AudioNode,
  startOffset: number,
  centerFreq = 3200,
  gainPeak = 0.14
): void {
  const t0 = ctx.currentTime + startOffset;
  const dur = 0.016;

  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(centerFreq, t0);
  filter.Q.setValueAtTime(5.5, t0);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  trackSource(src);
  src.start(t0);
  src.stop(t0 + dur + 0.01);
}

/**
 * Subtle dragonfly wing-flutter / stridulation buzz.
 */
function scheduleWingFlutter(
  ctx: AudioContext,
  dest: AudioNode,
  startOffset: number,
  duration: number,
  baseFreq = 135,
  flutterHz = 46,
  gainPeak = 0.075
): void {
  const t0 = ctx.currentTime + startOffset;
  const t1 = t0 + duration;

  const carrier = ctx.createOscillator();
  carrier.type = "sawtooth";
  carrier.frequency.setValueAtTime(baseFreq, t0);

  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.setValueAtTime(flutterHz, t0);

  const lfoGain = ctx.createGain();
  lfoGain.gain.setValueAtTime(0.45, t0);

  const modAmp = ctx.createGain();
  modAmp.gain.setValueAtTime(0.55, t0);
  lfo.connect(lfoGain);
  lfoGain.connect(modAmp.gain);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1150, t0);
  filter.Q.setValueAtTime(2.6, t0);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(gainPeak, t0 + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, t1);

  carrier.connect(modAmp);
  modAmp.connect(filter);
  filter.connect(env);
  env.connect(dest);

  trackSource(carrier);
  trackSource(lfo);
  carrier.start(t0);
  lfo.start(t0);
  carrier.stop(t1 + 0.02);
  lfo.stop(t1 + 0.02);
}

/**
 * Single ring-modulated, formant-filtered robotic insect syllable.
 */
function scheduleInsectSyllable(
  ctx: AudioContext,
  dest: AudioNode,
  opts: {
    startOffset: number;
    duration: number;
    pitchStart: number;
    pitchEnd: number;
    f1: number;
    f2: number;
    ringHz: number;
    buzzHz: number;
    gainPeak: number;
  }
): void {
  const t0 = ctx.currentTime + opts.startOffset;
  const t1 = t0 + opts.duration;

  // Main vocal cord oscillator
  const voice = ctx.createOscillator();
  voice.type = "sawtooth";
  voice.frequency.setValueAtTime(opts.pitchStart, t0);
  voice.frequency.exponentialRampToValueAtTime(
    Math.max(55, opts.pitchEnd),
    t1
  );

  // Insectoid vocal flutter (FM)
  const fmLfo = ctx.createOscillator();
  fmLfo.type = "triangle";
  fmLfo.frequency.setValueAtTime(opts.buzzHz, t0);
  const fmDepth = ctx.createGain();
  fmDepth.gain.setValueAtTime(18, t0);
  fmLfo.connect(fmDepth);
  fmDepth.connect(voice.frequency);

  // Metallic ring-modulation (AM)
  const ringOsc = ctx.createOscillator();
  ringOsc.type = "square";
  ringOsc.frequency.setValueAtTime(opts.ringHz, t0);
  const ringDepth = ctx.createGain();
  ringDepth.gain.setValueAtTime(0.42, t0);
  const ringStage = ctx.createGain();
  ringStage.gain.setValueAtTime(0.58, t0);
  ringOsc.connect(ringDepth);
  ringDepth.connect(ringStage.gain);

  // Dual vocal-tract formants (F1 + F2)
  const formant1 = ctx.createBiquadFilter();
  formant1.type = "bandpass";
  formant1.frequency.setValueAtTime(opts.f1, t0);
  formant1.Q.setValueAtTime(5.2, t0);

  const formant2 = ctx.createBiquadFilter();
  formant2.type = "bandpass";
  formant2.frequency.setValueAtTime(opts.f2, t0);
  formant2.Q.setValueAtTime(6.8, t0);

  const f1Gain = ctx.createGain();
  f1Gain.gain.setValueAtTime(0.75, t0);
  const f2Gain = ctx.createGain();
  f2Gain.gain.setValueAtTime(0.65, t0);

  // Syllable envelope
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(opts.gainPeak, t0 + 0.01);
  env.gain.setValueAtTime(opts.gainPeak * 0.85, Math.max(t0 + 0.012, t1 - 0.018));
  env.gain.exponentialRampToValueAtTime(0.0001, t1);

  voice.connect(ringStage);
  ringStage.connect(formant1);
  ringStage.connect(formant2);
  formant1.connect(f1Gain);
  formant2.connect(f2Gain);
  f1Gain.connect(env);
  f2Gain.connect(env);
  env.connect(dest);

  trackSource(voice);
  trackSource(fmLfo);
  trackSource(ringOsc);

  voice.start(t0);
  fmLfo.start(t0);
  ringOsc.start(t0);
  voice.stop(t1 + 0.02);
  fmLfo.stop(t1 + 0.02);
  ringOsc.stop(t1 + 0.02);
}

function getFormantsForToken(token: string): [number, number] {
  const lower = token.toLowerCase();
  if (/[iy]/.test(lower)) return [340, 2250];
  if (/[e]/.test(lower)) return [540, 1850];
  if (/[a]/.test(lower)) return [740, 1180];
  if (/[o]/.test(lower)) return [500, 920];
  if (/[u]/.test(lower)) return [360, 840];
  return [480, 1520];
}

function tokenizePhrase(phrase: string): string[] {
  const words = phrase
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const syllables: string[] = [];
  for (const w of words) {
    const parts = w.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy](?![aeiouy]))?/gi);
    if (parts && parts.length > 0) {
      syllables.push(...parts);
    } else {
      syllables.push(w);
    }
    if (syllables.length >= 6) break;
  }
  return syllables.slice(0, 6);
}

/**
 * Translates a short status phrase into a rapid sequence of mechanical
 * robotic insect vocalizations (formant chirps + mandible clicks).
 */
function scheduleInsectSpeech(
  ctx: AudioContext,
  dest: AudioNode,
  kind: MachineCueKind,
  phrase: string,
  baseOffset: number
): void {
  const tokens = tokenizePhrase(phrase);
  if (!tokens.length) return;

  const basePitchMap: Record<MachineCueKind, number> = {
    wake: 215,
    listening: 255,
    thinking: 195,
    tool: 270,
    failover: 175,
    done: 245,
    error: 135,
  };

  const basePitch = basePitchMap[kind];
  let cursor = baseOffset;

  tokens.forEach((tok, idx) => {
    const isLast = idx === tokens.length - 1;
    const dur = isLast ? 0.088 : 0.062;
    const [f1, f2] = getFormantsForToken(tok);

    // Subtle pitch inflection across the phrase
    let pStart = basePitch + (idx % 2 === 0 ? 18 : -14);
    let pEnd = pStart;

    if (kind === "error") {
      pStart = basePitch - idx * 8;
      pEnd = Math.max(70, pStart * 0.72);
    } else if (kind === "listening" && isLast) {
      pEnd = pStart * 1.32;
    } else if (kind === "done" && isLast) {
      pEnd = pStart * 1.24;
    } else if (kind === "failover") {
      pEnd = idx % 2 === 0 ? pStart * 0.78 : pStart * 1.22;
    } else {
      pEnd = pStart * (idx % 2 === 0 ? 1.12 : 0.94);
    }

    scheduleInsectClick(
      ctx,
      dest,
      cursor,
      2600 + ((idx * 530) % 1800),
      0.11
    );

    scheduleInsectSyllable(ctx, dest, {
      startOffset: cursor + 0.008,
      duration: dur,
      pitchStart: pStart,
      pitchEnd: pEnd,
      f1,
      f2,
      ringHz: kind === "error" ? 58 : 78 + (idx % 3) * 14,
      buzzHz: kind === "thinking" || kind === "tool" ? 54 : 42,
      gainPeak: 0.22,
    });

    cursor += dur + 0.024;
  });
}

export function playMachineCue(
  kind: MachineCueKind,
  enabled: boolean,
  spokenPhrase?: string
): void {
  if (!enabled) return;
  const now = Date.now();
  const dedupeKey = `${kind}:${spokenPhrase ?? ""}`;
  if (dedupeKey === lastCueKey && now - lastCueTs < 900) return;
  lastCueKey = dedupeKey;
  lastCueTs = now;

  withAudioReady((ctx, master) => {
    // Signature mechanical insect telemetry intro per cue kind
    switch (kind) {
      case "wake":
        scheduleInsectClick(ctx, master, 0, 3400, 0.14);
        scheduleWingFlutter(ctx, master, 0.01, 0.16, 145, 52, 0.085);
        break;

      case "listening":
        scheduleInsectClick(ctx, master, 0, 3900, 0.13);
        scheduleWingFlutter(ctx, master, 0.01, 0.12, 185, 58, 0.075);
        break;

      case "thinking":
        scheduleWingFlutter(ctx, master, 0, 0.14, 125, 48, 0.07);
        break;

      case "tool":
        scheduleInsectClick(ctx, master, 0, 4200, 0.14);
        scheduleInsectClick(ctx, master, 0.035, 3100, 0.12);
        break;

      case "failover":
        scheduleInsectClick(ctx, master, 0, 2200, 0.15);
        scheduleWingFlutter(ctx, master, 0.01, 0.15, 110, 38, 0.09);
        break;

      case "done":
        scheduleInsectClick(ctx, master, 0, 3600, 0.13);
        break;

      case "error":
        scheduleInsectClick(ctx, master, 0, 1800, 0.16);
        scheduleWingFlutter(ctx, master, 0.01, 0.18, 88, 32, 0.1);
        break;
    }

    // Mechanical robotic insect vocalization for the status phrase
    const phrase =
      spokenPhrase?.trim() ||
      (kind === "wake"
        ? "online"
        : kind === "listening"
          ? "scan"
          : kind === "done"
            ? "ready"
            : kind === "error"
              ? "fault"
              : "");

    if (phrase) {
      scheduleInsectSpeech(ctx, master, kind, phrase, 0.055);
    }
  });
}

/**
 * Emits a rhythmic mechanical robotic insect thinking/analyzing pulse while
 * the AI is processing a request or running tools.
 */
export function playInsectThinkingPulse(enabled: boolean): void {
  if (!enabled) return;

  withAudioReady((ctx, master) => {
    const idx = thinkingStepIdx++;
    const formantSets: [number, number][] = [
      [480, 1520],
      [340, 2150],
      [560, 1780],
      [420, 1280],
    ];
    const [f1, f2] = formantSets[idx % formantSets.length];
    const p1 = 175 + (idx % 3) * 22;
    const p2 = p1 * (idx % 2 === 0 ? 1.18 : 0.86);

    scheduleInsectClick(ctx, master, 0, 2900 + (idx % 3) * 450, 0.095);
    scheduleWingFlutter(ctx, master, 0.01, 0.14, 120, 48, 0.055);
    scheduleInsectSyllable(ctx, master, {
      startOffset: 0.01,
      duration: 0.064,
      pitchStart: p1,
      pitchEnd: p2,
      f1,
      f2,
      ringHz: 68 + (idx % 3) * 11,
      buzzHz: 52,
      gainPeak: 0.15,
    });
    scheduleInsectClick(ctx, master, 0.095, 3400, 0.08);
    scheduleInsectSyllable(ctx, master, {
      startOffset: 0.102,
      duration: 0.052,
      pitchStart: p2,
      pitchEnd: p1 * 1.06,
      f2: f2 * 0.9,
      f1: f1 * 1.08,
      ringHz: 82,
      buzzHz: 56,
      gainPeak: 0.13,
    });
  });
}

/**
 * Emits a short, expressive mechanical robotic insect syllable while the agent
 * is streaming a response, throttled so rapid text chunks sound like rhythmic
 * cyber-insect speech rather than overlapping noise.
 */
export function playInsectResponsePulse(
  enabled: boolean,
  textChunk: string
): void {
  if (!enabled) return;
  const clean = textChunk.replace(/[^a-zA-Z0-9]/g, "");
  if (!clean) return;

  const now = Date.now();
  if (now - lastReplyVoiceTs < 135) return;
  lastReplyVoiceTs = now;

  withAudioReady((ctx, master) => {
    const idx = replySyllableIdx++;
    const [f1, f2] = getFormantsForToken(clean);
    const charCode = clean.charCodeAt(0) || 65;
    const pitchBase = 195 + (charCode % 7) * 18;
    const pitchEnd =
      idx % 3 === 0 ? pitchBase * 1.18 : idx % 3 === 1 ? pitchBase * 0.88 : pitchBase * 1.04;

    scheduleInsectClick(ctx, master, 0, 2700 + (idx % 4) * 420, 0.085);
    scheduleInsectSyllable(ctx, master, {
      startOffset: 0.006,
      duration: 0.068,
      pitchStart: pitchBase,
      pitchEnd,
      f1,
      f2,
      ringHz: 74 + (idx % 3) * 13,
      buzzHz: 48,
      gainPeak: 0.17,
    });
  });
}

export function stopMachineAudio(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }

  if (sharedCtx && masterGain) {
    try {
      const now = sharedCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    } catch {
      // Ignore
    }
  }

  for (const src of activeSources) {
    try {
      src.stop();
    } catch {
      // Already stopped
    }
  }
  activeSources.clear();
}
