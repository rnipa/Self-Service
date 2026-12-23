import type { BgMusicTrack } from './types';

export interface BgMusicTrackOption {
  id: BgMusicTrack;
  titleBn: string;
  subtitleBn: string;
  src: string;
}

export const BG_MUSIC_TRACKS: BgMusicTrackOption[] = [
  {
    id: 'calm_chime',
    titleBn: 'শান্ত ফার্মেসি অ্যাম্বিয়েন্ট',
    subtitleBn: 'নরম ওয়ার্ম প্যাড ও হালকা ঘণ্টার মৃদু সুর',
    src: '/audio/music/calm_chime.mp3',
  },
  {
    id: 'warm_piano',
    titleBn: 'মৃদু সফট পিয়ানো',
    subtitleBn: 'স্নিগ্ধ, ধীর ও আরামদায়ক ছোট পিয়ানো লুপ',
    src: '/audio/music/warm_piano.mp3',
  },
  {
    id: 'nature_breeze',
    titleBn: 'হালকা প্রকৃতি ও বাঁশি',
    subtitleBn: 'শান্ত সকালের বাঁশি ও মৃদু বাতাসের আবহ',
    src: '/audio/music/nature_breeze.mp3',
  },
  {
    id: 'soft_lounge',
    titleBn: 'মডার্ন সফট লাউঞ্জ',
    subtitleBn: 'ভদ্র ও প্রাণবন্ত ব্যাকগ্রাউন্ড কর্ড লুপ',
    src: '/audio/music/soft_lounge.mp3',
  },
];

export const BG_MUSIC_CACHE_NAME = 'rubaiya-music-v1';

interface MusicState {
  playing: boolean;
  track: BgMusicTrack;
  volume: number; // 0.05..0.85
  ducked: boolean;
  customUrl: string;
  currentSrc: string;
  awaitingGesture: boolean;
}

const state: MusicState = {
  playing: false,
  track: 'calm_chime',
  volume: 0.35,
  ducked: false,
  customUrl: '',
  currentSrc: '',
  awaitingGesture: false,
};

let audioEl: HTMLAudioElement | null = null;
let fadeTimer: number | null = null;
let duckSafetyTimer: number | null = null;
let gestureListenerAttached = false;

function getTrackSrc(track: BgMusicTrack): string {
  const found = BG_MUSIC_TRACKS.find((t) => t.id === track);
  return found ? found.src : BG_MUSIC_TRACKS[0].src;
}

function getEffectiveVolume(): number {
  const base = Math.max(0.05, Math.min(0.85, state.volume));
  // Smoothly duck down when Bengali voice instructions or announcements are speaking
  return state.ducked ? Math.max(0.03, base * 0.16) : base;
}

function ensureAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.loop = true;
    audioEl.preload = 'auto';
    audioEl.setAttribute('playsinline', 'true');
    audioEl.addEventListener('error', () => {
      // If a custom external URL fails (offline / blocked), fall back automatically to local offline MP3
      if (state.playing && state.customUrl && state.currentSrc === state.customUrl) {
        const localSrc = getTrackSrc(state.track);
        state.customUrl = '';
        state.currentSrc = localSrc;
        if (audioEl) {
          audioEl.src = localSrc;
          audioEl.load();
          void tryPlay();
        }
      }
    });
  }
  return audioEl;
}

function clearFadeTimer(): void {
  if (fadeTimer !== null) {
    window.clearInterval(fadeTimer);
    fadeTimer = null;
  }
}

function fadeVolumeTo(target: number, durationMs = 380): void {
  const el = audioEl;
  if (!el) return;
  clearFadeTimer();
  const clampedTarget = Math.max(0, Math.min(1, target));
  const start = el.volume;
  const diff = clampedTarget - start;
  if (Math.abs(diff) < 0.01 || durationMs <= 0) {
    el.volume = clampedTarget;
    return;
  }
  const steps = Math.max(4, Math.round(durationMs / 40));
  let step = 0;
  fadeTimer = window.setInterval(() => {
    step += 1;
    const ratio = Math.min(1, step / steps);
    if (audioEl) {
      audioEl.volume = Math.max(0, Math.min(1, start + diff * ratio));
    }
    if (ratio >= 1) {
      clearFadeTimer();
    }
  }, 40);
}

function detachGestureUnlock(): void {
  if (!gestureListenerAttached || typeof window === 'undefined') return;
  gestureListenerAttached = false;
  window.removeEventListener('pointerdown', onUserGestureUnlock, true);
  window.removeEventListener('touchstart', onUserGestureUnlock, true);
  window.removeEventListener('click', onUserGestureUnlock, true);
}

function attachGestureUnlock(): void {
  if (gestureListenerAttached || typeof window === 'undefined') return;
  gestureListenerAttached = true;
  window.addEventListener('pointerdown', onUserGestureUnlock, { capture: true, passive: true });
  window.addEventListener('touchstart', onUserGestureUnlock, { capture: true, passive: true });
  window.addEventListener('click', onUserGestureUnlock, { capture: true, passive: true });
}

function onUserGestureUnlock(): void {
  if (!state.playing) {
    detachGestureUnlock();
    return;
  }
  void tryPlay();
}

async function tryPlay(): Promise<boolean> {
  const el = ensureAudioElement();
  if (!el || !state.playing) return false;
  try {
    el.volume = getEffectiveVolume();
    await el.play();
    state.awaitingGesture = false;
    detachGestureUnlock();
    fadeVolumeTo(getEffectiveVolume(), 300);
    return true;
  } catch {
    // Browser autoplay policy blocked playback until a user taps the screen.
    // Keep persistent gesture listeners active so ANY next tap starts music reliably.
    state.awaitingGesture = true;
    attachGestureUnlock();
    return false;
  }
}

export function isBgMusicAwaitingGesture(): boolean {
  return state.playing && state.awaitingGesture;
}

/**
 * Starts or updates offline-bundled pharmacy background music (real stereo MP3 loops).
 * Plays immediately in Android APK (no gesture required) and unlocks on first tap in browsers.
 */
export function startBgMusic(options: {
  track?: BgMusicTrack;
  volumePercent?: number;
  customUrl?: string;
}): void {
  if (typeof window === 'undefined') return;
  const el = ensureAudioElement();
  if (!el) return;

  const nextTrack: BgMusicTrack = options.track || 'calm_chime';
  const nextVol = Math.max(0.05, Math.min(0.85, (options.volumePercent ?? 25) / 100));
  const rawCustom = (options.customUrl || '').trim();
  const safeCustom = /^https:\/\/.+/i.test(rawCustom) ? rawCustom : '';
  const nextSrc = safeCustom || getTrackSrc(nextTrack);

  const srcChanged = state.currentSrc !== nextSrc;
  const wasStopped = !state.playing;

  state.track = nextTrack;
  state.volume = nextVol;
  state.customUrl = safeCustom;
  state.currentSrc = nextSrc;
  state.playing = true;

  if (srcChanged) {
    el.src = nextSrc;
    el.load();
  }

  if (srcChanged || wasStopped || el.paused) {
    void tryPlay();
  } else {
    fadeVolumeTo(getEffectiveVolume(), 260);
  }
}

/**
 * Smoothly fades out and stops background music.
 */
export function stopBgMusic(): void {
  state.playing = false;
  state.awaitingGesture = false;
  state.ducked = false;
  detachGestureUnlock();
  clearFadeTimer();
  if (duckSafetyTimer !== null) {
    window.clearTimeout(duckSafetyTimer);
    duckSafetyTimer = null;
  }
  if (audioEl) {
    try {
      audioEl.pause();
      audioEl.currentTime = 0;
    } catch {
      // Ignore stop errors
    }
  }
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
    // Safety auto-restore in case an utterance callback never fires
    duckSafetyTimer = window.setTimeout(() => {
      state.ducked = false;
      if (state.playing) fadeVolumeTo(getEffectiveVolume(), 450);
    }, 18000);
  }
  if (state.playing && audioEl && !audioEl.paused) {
    fadeVolumeTo(getEffectiveVolume(), ducked ? 180 : 500);
  }
}

/**
 * Attempts to start/resume background music after any user interaction.
 */
export function unlockBgMusicAudio(): void {
  if (!state.playing) return;
  if (!audioEl || audioEl.paused) {
    void tryPlay();
  }
}

/**
 * Pre-caches all 4 built-in ambient music MP3 files into CacheStorage for instant offline playback.
 */
export async function cacheAllBgMusicTracks(): Promise<{ cached: number; total: number }> {
  const total = BG_MUSIC_TRACKS.length;
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { cached: 0, total };
  }
  let cached = 0;
  try {
    const cache = await caches.open(BG_MUSIC_CACHE_NAME);
    for (const track of BG_MUSIC_TRACKS) {
      try {
        const existing = await cache.match(track.src);
        if (existing) {
          cached += 1;
          continue;
        }
        const res = await fetch(track.src);
        if (res.ok) {
          await cache.put(track.src, res.clone());
          cached += 1;
        }
      } catch {
        // Ignore single track cache failure
      }
    }
  } catch {
    // Ignore CacheStorage errors
  }
  return { cached, total };
}
