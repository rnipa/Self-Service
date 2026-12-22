import type { BgMusicTrack } from './types';

export interface BgMusicTrackOption {
  id: BgMusicTrack;
  titleBn: string;
  subtitleBn: string;
}

export const BG_MUSIC_TRACKS: BgMusicTrackOption[] = [
  {
    id: 'calm_chime',
    titleBn: 'শান্ত ফার্মেসি অ্যাম্বিয়েন্ট',
    subtitleBn: 'নরম ওয়ার্ম প্যাড ও হালকা ঘণ্টার মৃদু সুর',
  },
  {
    id: 'warm_piano',
    titleBn: 'মৃদু সফট পিয়ানো',
    subtitleBn: 'স্নিগ্ধ, ধীর ও আরামদায়ক ছোট পিয়ানো লুপ',
  },
  {
    id: 'nature_breeze',
    titleBn: 'হালকা প্রকৃতি ও বাঁশি',
    subtitleBn: 'শান্ত সকালের বাঁশি ও মৃদু বাতাসের আবহ',
  },
  {
    id: 'soft_lounge',
    titleBn: 'মডার্ন সফট লাউঞ্জ',
    subtitleBn: 'ভদ্র ও প্রাণবন্ত ব্যাকগ্রাউন্ড কর্ড লুপ',
  },
];

interface MusicState {
  playing: boolean;
  track: BgMusicTrack;
  volume: number; // 0..1
  ducked: boolean;
  customUrl: string;
}

const state: MusicState = {
  playing: false,
  track: 'calm_chime',
  volume: 0.25,
  ducked: false,
  customUrl: '',
};

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let loopTimer: number | null = null;
let stepIndex = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let duckSafetyTimer: number | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getEffectiveGain(): number {
  const base = Math.max(0.02, Math.min(0.8, state.volume));
  // Gentle ducking while Bengali voice guide / announcement speaks
  return state.ducked ? base * 0.14 : base;
}

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(audioCtx.destination);
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {
      // Browser may require a user gesture first
    });
  }
  return audioCtx;
}

function rampMasterGain(target: number, timeSec = 0.5): void {
  if (audioCtx && masterGain) {
    const now = audioCtx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(Math.max(0.0001, target), now, timeSec / 3);
    } catch {
      masterGain.gain.value = Math.max(0.0001, target);
    }
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.volume = Math.max(0, Math.min(1, target));
    } catch {
      // Ignore volume errors
    }
  }
}

function playSoftNote(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  filterCutoff = 1200,
  startOffset = 0
): void {
  if (!masterGain) return;
  const t = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterCutoff, t);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gainPeak, t + Math.min(0.18, durationSec * 0.25));
  env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

  osc.connect(filter);
  filter.connect(env);
  env.connect(masterGain);

  osc.start(t);
  osc.stop(t + durationSec + 0.05);
}

function playSoftBreeze(ctx: AudioContext, durationSec: number, gainPeak: number): void {
  if (!masterGain) return;
  if (!noiseBuffer) {
    const length = ctx.sampleRate * 4;
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink-ish smoothing
      data[i] = (last + 0.03 * white) / 1.03;
      last = data[i];
      data[i] *= 2.4;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 520;
  filter.Q.value = 0.8;
  const env = ctx.createGain();
  const t = ctx.currentTime;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gainPeak, t + 1.0);
  env.gain.linearRampToValueAtTime(0.0001, t + durationSec);

  src.connect(filter);
  filter.connect(env);
  env.connect(masterGain);
  src.start(t);
  src.stop(t + durationSec + 0.05);
}

function scheduleTrackStep(): void {
  if (!state.playing || state.customUrl) return;
  const ctx = ensureAudioContext();
  if (!ctx || !masterGain || ctx.state !== 'running') return;

  const idx = stepIndex;
  stepIndex += 1;

  if (state.track === 'calm_chime') {
    // Warm Fmaj7 - Em7 - Dm7 - Cmaj7 calm pharmacy pad + soft bell
    const chords = [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 174.61, 220.0, 261.63],
      [130.81, 164.81, 196.0, 246.94],
    ];
    const bells = [523.25, 659.25, 587.33, 493.88];
    const chord = chords[idx % chords.length];
    chord.forEach((f) => playSoftNote(ctx, f, 4.4, 0.075, 'sine', 950));
    playSoftNote(ctx, bells[idx % bells.length], 2.2, 0.045, 'triangle', 1600, 0.8);
    playSoftNote(ctx, bells[(idx + 2) % bells.length], 2.0, 0.032, 'sine', 1500, 2.3);
  } else if (state.track === 'warm_piano') {
    // Gentle soft piano arpeggio loop (Cmaj7 - Am7 - Fmaj7 - G6)
    const bars = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 329.63],
    ];
    const bar = bars[idx % bars.length];
    playSoftNote(ctx, bar[0] / 2, 3.6, 0.09, 'sine', 700);
    bar.forEach((freq, i) => {
      playSoftNote(ctx, freq, 2.1, 0.068, 'triangle', 1050, i * 0.72);
    });
  } else if (state.track === 'nature_breeze') {
    // Soft airy flute pentatonic notes + whisper breeze
    const melody = [
      [392.0, 440.0, 523.25],
      [440.0, 392.0, 329.63],
      [293.66, 329.63, 392.0],
      [329.63, 293.66, 261.63],
    ];
    playSoftBreeze(ctx, 4.1, 0.035);
    const phrase = melody[idx % melody.length];
    phrase.forEach((freq, i) => {
      playSoftNote(ctx, freq, 1.8, 0.055, 'sine', 1350, i * 1.15);
    });
  } else {
    // soft_lounge: gentle modern chord pulse
    const chords = [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 196.0, 246.94, 329.63],
      [174.61, 220.0, 261.63, 329.63],
      [146.83, 196.0, 246.94, 293.66],
    ];
    const chord = chords[idx % chords.length];
    chord.forEach((f) => playSoftNote(ctx, f, 1.65, 0.062, 'triangle', 850, 0));
    chord.forEach((f) => playSoftNote(ctx, f, 1.65, 0.048, 'sine', 850, 1.85));
    playSoftNote(ctx, chord[0] / 2, 1.2, 0.08, 'sine', 420, 0);
    playSoftNote(ctx, chord[0] / 2, 1.2, 0.065, 'sine', 420, 1.85);
  }
}

function stopInternalLoop(): void {
  if (loopTimer !== null) {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // Ignore audio stop errors
    }
    activeAudioEl = null;
  }
}

function startCustomUrlAudio(url: string): void {
  stopInternalLoop();
  try {
    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = getEffectiveGain();
    activeAudioEl = audio;
    void audio.play().catch(() => {
      // Fallback silently to built-in ambient loop if external URL is blocked/offline
      if (activeAudioEl === audio) {
        activeAudioEl = null;
      }
      state.customUrl = '';
      startSynthLoop();
    });
  } catch {
    state.customUrl = '';
    startSynthLoop();
  }
}

function startSynthLoop(): void {
  stopInternalLoop();
  const ctx = ensureAudioContext();
  if (!ctx) return;
  rampMasterGain(getEffectiveGain(), 0.7);
  scheduleTrackStep();
  const intervalMs = state.track === 'warm_piano' ? 3200 : state.track === 'soft_lounge' ? 3700 : 3900;
  loopTimer = window.setInterval(scheduleTrackStep, intervalMs);
}

/**
 * Starts or updates calm pharmacy background music.
 */
export function startBgMusic(options: {
  track?: BgMusicTrack;
  volumePercent?: number;
  customUrl?: string;
}): void {
  if (typeof window === 'undefined') return;
  const nextTrack: BgMusicTrack = options.track || 'calm_chime';
  const nextVol = Math.max(0.05, Math.min(0.8, (options.volumePercent ?? 25) / 100));
  const nextCustom = (options.customUrl || '').trim();
  const safeCustom = /^https:\/\/.+/i.test(nextCustom) ? nextCustom : '';

  const needsRestart =
    !state.playing || state.track !== nextTrack || state.customUrl !== safeCustom;

  state.track = nextTrack;
  state.volume = nextVol;
  state.customUrl = safeCustom;
  state.playing = true;

  if (!needsRestart) {
    ensureAudioContext();
    rampMasterGain(getEffectiveGain(), 0.35);
    return;
  }

  stepIndex = 0;
  if (safeCustom) {
    startCustomUrlAudio(safeCustom);
  } else {
    startSynthLoop();
  }
}

/**
 * Gently fades out and stops background music.
 */
export function stopBgMusic(): void {
  state.playing = false;
  if (duckSafetyTimer !== null) {
    window.clearTimeout(duckSafetyTimer);
    duckSafetyTimer = null;
  }
  state.ducked = false;
  rampMasterGain(0.0001, 0.3);
  stopInternalLoop();
}

/**
 * Called automatically when Bengali voice guide starts/stops speaking to duck music smoothly.
 */
export function setBgMusicDucked(ducked: boolean): void {
  if (duckSafetyTimer !== null) {
    window.clearTimeout(duckSafetyTimer);
    duckSafetyTimer = null;
  }
  state.ducked = ducked;
  if (ducked) {
    // Safety auto-restore in case an utterance event never fires
    duckSafetyTimer = window.setTimeout(() => {
      state.ducked = false;
      if (state.playing) rampMasterGain(getEffectiveGain(), 0.4);
    }, 18000);
  }
  if (state.playing) {
    rampMasterGain(getEffectiveGain(), ducked ? 0.2 : 0.6);
  }
}

/**
 * Attempts to resume a suspended AudioContext after a user tap on web browsers.
 */
export function unlockBgMusicAudio(): void {
  if (!state.playing) return;
  if (state.customUrl && activeAudioEl && activeAudioEl.paused) {
    void activeAudioEl.play().catch(() => {
      // Ignore autoplay errors
    });
    return;
  }
  const ctx = ensureAudioContext();
  if (ctx && ctx.state === 'running' && loopTimer === null && !state.customUrl) {
    startSynthLoop();
  } else if (ctx && ctx.state === 'running') {
    rampMasterGain(getEffectiveGain(), 0.35);
  }
}
