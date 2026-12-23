import { useCallback, useEffect, useState } from 'react';
import type { VoiceGender } from './types';
import { CORE_VOICE_PHRASES } from './voicePack';

const VOICE_ENABLED_KEY = 'rubaiya_kiosk_voice_enabled';
const VOICE_GENDER_KEY = 'rubaiya_kiosk_voice_gender';
const VOICE_EVENT = 'rubaiya_kiosk_voice_changed';
const TTS_CACHE_NAME = 'rubaiya-tts-wav-v1';
const TTS_COOLDOWN_KEY = 'rubaiya_tts_cooldown_until';

let lastSpokenText = '';
let lastSpokenAt = 0;
let activePlaybackId = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let fallbackTimer: number | null = null;
let abortController: AbortController | null = null;
let apiAvailable = true;
let ttsCooldownUntilMs = 0;
let nativeTtsFallbackTimer: number | null = null;
let activeNativeUtteranceId = '';
let voiceActivityListener: ((speaking: boolean) => void) | null = null;
let cachedBrowserVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;

export type VoicePlaybackStatus = 'ok' | 'rate_limited' | 'fallback';

export interface VoicePackSyncResult {
  localCachedCount: number;
  totalCorePhrases: number;
  serverCachedCount: number;
  newlyDownloaded: number;
  rateLimited: boolean;
  retryAfterSec: number;
}

interface RubaiyaNativeTtsInterface {
  isAvailable: () => boolean;
  isReady: () => boolean;
  speak: (text: string, gender: string, rate: number, pitch: number, utteranceId: string) => boolean;
  stop: () => void;
}

declare global {
  interface Window {
    RubaiyaNativeTTS?: RubaiyaNativeTtsInterface;
    __rubaiyaNativeTtsEvent?: (type: string, utteranceId: string) => void;
  }
}

export function setVoiceActivityListener(listener: ((speaking: boolean) => void) | null): void {
  voiceActivityListener = listener;
}

function notifyVoiceSpeaking(speaking: boolean): void {
  try {
    voiceActivityListener?.(speaking);
  } catch {
    // Never disrupt audio flow
  }
}

function getNativeAndroidTts(): RubaiyaNativeTtsInterface | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.RubaiyaNativeTTS;
  if (!bridge || typeof bridge.speak !== 'function') return null;
  try {
    return bridge.isAvailable() ? bridge : null;
  } catch {
    return null;
  }
}

function getTtsCooldownUntilMs(): number {
  if (ttsCooldownUntilMs > Date.now()) return ttsCooldownUntilMs;
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(TTS_COOLDOWN_KEY);
    const parsed = raw ? Number(raw) : 0;
    if (Number.isFinite(parsed) && parsed > Date.now()) {
      ttsCooldownUntilMs = parsed;
      return parsed;
    }
    if (raw) localStorage.removeItem(TTS_COOLDOWN_KEY);
  } catch {
    // Ignore storage errors
  }
  return 0;
}

function setTtsCooldownMs(durationMs: number): void {
  const clamped = Math.min(24 * 60 * 60 * 1000, Math.max(60 * 1000, Math.ceil(durationMs)));
  ttsCooldownUntilMs = Date.now() + clamped;
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TTS_COOLDOWN_KEY, String(ttsCooldownUntilMs));
  } catch {
    // Ignore quota errors
  }
}

function canUseBrowserTts(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function getCacheKeyUrl(gender: VoiceGender, text: string): string {
  // Valid synthetic same-origin cache key URL for CacheStorage
  return `${window.location.origin}/__tts_cache__/${gender}/${encodeURIComponent(text)}`;
}

async function readCachedWav(gender: VoiceGender, text: string): Promise<Blob | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await caches.open(TTS_CACHE_NAME);
    const match = await cache.match(getCacheKeyUrl(gender, text));
    if (!match) return null;
    const blob = await match.blob();
    return blob.size > 44 ? blob : null;
  } catch {
    return null;
  }
}

async function writeCachedWav(gender: VoiceGender, text: string, blob: Blob): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window) || blob.size <= 44) return;
  try {
    const cache = await caches.open(TTS_CACHE_NAME);
    await cache.put(
      getCacheKeyUrl(gender, text),
      new Response(blob, { headers: { 'Content-Type': 'audio/wav' } })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function isVoiceEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = localStorage.getItem(VOICE_ENABLED_KEY);
    if (saved === null) return true; // Default ON as requested
    return saved === '1' || saved === 'true';
  } catch {
    return true;
  }
}

export function setVoiceEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VOICE_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore quota errors
  }
  if (!enabled) {
    stopVoice();
  }
  window.dispatchEvent(new CustomEvent(VOICE_EVENT, { detail: { enabled } }));
}

export function getVoiceGender(): VoiceGender {
  if (typeof window === 'undefined') return 'FEMALE';
  try {
    const saved = localStorage.getItem(VOICE_GENDER_KEY);
    return saved === 'MALE' ? 'MALE' : 'FEMALE';
  } catch {
    return 'FEMALE';
  }
}

export function setVoiceGender(gender: VoiceGender): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VOICE_GENDER_KEY, gender === 'MALE' ? 'MALE' : 'FEMALE');
  } catch {
    // Ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(VOICE_EVENT, { detail: { gender } }));
}

export function stopVoice(): void {
  activePlaybackId += 1;

  if (fallbackTimer !== null) {
    window.clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }

  if (nativeTtsFallbackTimer !== null) {
    window.clearTimeout(nativeTtsFallbackTimer);
    nativeTtsFallbackTimer = null;
  }
  activeNativeUtteranceId = '';

  const nativeTts = getNativeAndroidTts();
  if (nativeTts) {
    try {
      nativeTts.stop();
    } catch {
      // Ignore native stop errors
    }
  }

  if (abortController) {
    abortController.abort();
    abortController = null;
  }

  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      activeAudioEl.src = '';
    } catch {
      // Ignore audio element stop errors
    }
    activeAudioEl = null;
  }

  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore revoke errors
    }
    activeObjectUrl = null;
  }

  if (canUseBrowserTts()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }
  }

  notifyVoiceSpeaking(false);
}

function refreshBrowserVoices(): SpeechSynthesisVoice[] {
  if (!canUseBrowserTts()) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      cachedBrowserVoices = list;
    }
    if (!voicesListenerAttached && typeof window.speechSynthesis.addEventListener === 'function') {
      voicesListenerAttached = true;
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        try {
          const updated = window.speechSynthesis.getVoices();
          if (updated && updated.length > 0) {
            cachedBrowserVoices = updated;
          }
        } catch {
          // Ignore
        }
      });
    }
  } catch {
    // Ignore
  }
  return cachedBrowserVoices;
}

if (typeof window !== 'undefined') {
  refreshBrowserVoices();
}

function selectBrowserVoice(gender: VoiceGender): SpeechSynthesisVoice | null {
  if (!canUseBrowserTts()) return null;
  try {
    const voices = refreshBrowserVoices();
    if (!voices || voices.length === 0) return null;

    const bnVoices = voices.filter(
      (v) =>
        v.lang.toLowerCase().startsWith('bn') ||
        v.name.toLowerCase().includes('bengali') ||
        v.name.toLowerCase().includes('bangla')
    );
    if (bnVoices.length === 0) return null;

    const maleHints = [
      'male',
      'man',
      'bna',
      'bdb',
      'bnc',
      'karim',
      'rohim',
      'tanmoy',
      'bashkar',
      'pradeep',
      'rahim',
      'suman',
      'bangla male',
    ];
    const femaleHints = [
      'female',
      'woman',
      'ban',
      'ahp',
      'nabanita',
      'tanisha',
      'priya',
      'ananya',
      'kalpana',
      'fiona',
      'bangla female',
    ];
    const targetHints = gender === 'MALE' ? maleHints : femaleHints;

    const matched = bnVoices.find((v) => {
      const n = v.name.toLowerCase();
      return targetHints.some((h) => n.includes(h));
    });
    if (matched) return matched;

    // If two+ Bengali voices exist without gender keywords, pick distinct index (0 = female, 1 = male)
    if (bnVoices.length >= 2) {
      return gender === 'MALE' ? bnVoices[1] : bnVoices[0];
    }

    const exactBd = bnVoices.find((v) => v.lang.toLowerCase() === 'bn-bd');
    return exactBd || bnVoices[0];
  } catch {
    return null;
  }
}

/**
 * Improved non-choppy browser SpeechSynthesis fallback (used only when AI WAV cache / server TTS is unavailable).
 * Splits text by natural sentence breaks and adds a brief post-cancel delay to prevent syllable clipping.
 */
function speakBrowserFallback(text: string, gender: VoiceGender, playbackId: number): void {
  if (!canUseBrowserTts()) {
    notifyVoiceSpeaking(false);
    return;
  }

  const sentences = text
    .split(/(?<=[।!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) {
    notifyVoiceSpeaking(false);
    return;
  }

  notifyVoiceSpeaking(true);

  const speakNext = (idx: number) => {
    if (playbackId !== activePlaybackId) return;
    if (idx >= sentences.length) {
      notifyVoiceSpeaking(false);
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(sentences[idx]);
      const voice = selectBrowserVoice(gender);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = 'bn-BD';
      }
      // Clear, distinct Male vs Female timbre even when the OS provides only one Bengali voice
      utterance.rate = gender === 'MALE' ? 0.88 : 0.91;
      utterance.pitch = gender === 'MALE' ? 0.78 : 1.09;
      utterance.volume = 1.0;

      utterance.onend = () => {
        if (playbackId !== activePlaybackId) return;
        fallbackTimer = window.setTimeout(() => speakNext(idx + 1), 150);
      };
      utterance.onerror = () => {
        if (playbackId !== activePlaybackId) return;
        fallbackTimer = window.setTimeout(() => speakNext(idx + 1), 110);
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      notifyVoiceSpeaking(false);
    }
  };

  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
  // Brief pause after cancel prevents WebView/Chrome from clipping the first word
  fallbackTimer = window.setTimeout(() => speakNext(0), 120);
}

/**
 * Uses the native Android TextToSpeech JavaScript bridge inside the Capacitor APK.
 * Plays 100% offline in Bengali on phone speakers & Bluetooth speakers (unlike WebView speechSynthesis).
 */
function speakViaNativeAndroidTts(text: string, gender: VoiceGender, playbackId: number): boolean {
  const nativeTts = getNativeAndroidTts();
  if (!nativeTts || playbackId !== activePlaybackId) return false;

  const uttId = `rubaiya-${playbackId}-${Date.now()}`;
  activeNativeUtteranceId = uttId;

  window.__rubaiyaNativeTtsEvent = (type: string, eventId: string) => {
    if (eventId !== activeNativeUtteranceId) return;
    if (type === 'start') {
      notifyVoiceSpeaking(true);
    } else if (type === 'done' || type === 'error') {
      if (nativeTtsFallbackTimer !== null) {
        window.clearTimeout(nativeTtsFallbackTimer);
        nativeTtsFallbackTimer = null;
      }
      activeNativeUtteranceId = '';
      notifyVoiceSpeaking(false);
    }
  };

  // Distinct calm Male/Female pitch & comfortable Bengali pace
  const rate = gender === 'MALE' ? 0.88 : 0.91;
  const pitch = gender === 'MALE' ? 0.78 : 1.09;

  try {
    const ok = nativeTts.speak(text, gender, rate, pitch, uttId);
    if (ok) {
      notifyVoiceSpeaking(true);
      const estMs = Math.min(20000, Math.max(3500, text.length * 130));
      nativeTtsFallbackTimer = window.setTimeout(() => {
        if (activeNativeUtteranceId === uttId) {
          activeNativeUtteranceId = '';
          notifyVoiceSpeaking(false);
        }
      }, estMs);
      return true;
    }
  } catch {
    // Fall through to browser fallback
  }
  return false;
}

async function playWavBlob(blob: Blob, playbackId: number): Promise<boolean> {
  if (playbackId !== activePlaybackId) return true;
  try {
    const objectUrl = URL.createObjectURL(blob);
    activeObjectUrl = objectUrl;
    const audio = new Audio(objectUrl);
    activeAudioEl = audio;
    audio.preload = 'auto';
    notifyVoiceSpeaking(true);

    await new Promise<void>((resolve, reject) => {
      audio.onended = () => {
        if (activeAudioEl === audio) {
          activeAudioEl = null;
        }
        if (activeObjectUrl === objectUrl) {
          URL.revokeObjectURL(objectUrl);
          activeObjectUrl = null;
        }
        notifyVoiceSpeaking(false);
        resolve();
      };
      audio.onerror = () => {
        reject(new Error('Audio playback failed'));
      };
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(reject);
      }
    });
    return true;
  } catch {
    if (activeObjectUrl) {
      try {
        URL.revokeObjectURL(activeObjectUrl);
      } catch {
        // Ignore
      }
      activeObjectUrl = null;
    }
    activeAudioEl = null;
    notifyVoiceSpeaking(false);
    return false;
  }
}

async function fetchNaturalTtsWav(
  text: string,
  gender: VoiceGender,
  signal: AbortSignal
): Promise<{ blob: Blob | null; status: VoicePlaybackStatus }> {
  // Static Capacitor APK has no local /api/tts server — use native Android TTS directly
  if (getNativeAndroidTts()) {
    return { blob: null, status: 'fallback' };
  }
  if (!apiAvailable || typeof fetch === 'undefined') {
    return { blob: null, status: 'fallback' };
  }
  if (getTtsCooldownUntilMs() > Date.now()) {
    return { blob: null, status: 'rate_limited' };
  }
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, gender }),
      signal,
    });
    if (res.status === 429) {
      let retryAfterMs = 10 * 60 * 1000;
      const headerVal = Number(res.headers.get('Retry-After'));
      if (Number.isFinite(headerVal) && headerVal > 0) {
        retryAfterMs = headerVal * 1000;
      } else {
        try {
          const data = (await res.json()) as { retryAfterSec?: number };
          if (typeof data?.retryAfterSec === 'number' && data.retryAfterSec > 0) {
            retryAfterMs = data.retryAfterSec * 1000;
          }
        } catch {
          // Ignore non-JSON error body
        }
      }
      setTtsCooldownMs(retryAfterMs);
      return { blob: null, status: 'rate_limited' };
    }
    if (res.status === 404 || res.status === 503) {
      // Static APK/hosting without backend TTS route — stop retrying repeatedly this session
      apiAvailable = false;
      return { blob: null, status: 'fallback' };
    }
    if (!res.ok) return { blob: null, status: 'fallback' };

    // Guard against SPA/Capacitor fallback returning 200 text/html (index.html) instead of WAV audio
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('audio')) {
      apiAvailable = false;
      return { blob: null, status: 'fallback' };
    }

    const blob = await res.blob();
    return blob.size > 44
      ? { blob, status: 'ok' }
      : { blob: null, status: 'fallback' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { blob: null, status: 'fallback' };
    }
    return { blob: null, status: 'fallback' };
  }
}

async function speakBnInternal(
  text: string,
  options?: { force?: boolean; gender?: VoiceGender }
): Promise<VoicePlaybackStatus> {
  if (typeof window === 'undefined') return 'fallback';
  const clean = text.trim();
  if (!clean) return 'fallback';
  if (!options?.force && !isVoiceEnabled()) return 'ok';

  const now = Date.now();
  if (!options?.force && clean === lastSpokenText && now - lastSpokenAt < 1500) {
    return 'ok';
  }
  lastSpokenText = clean;
  lastSpokenAt = now;

  stopVoice();
  const playbackId = activePlaybackId;
  const gender = options?.gender || getVoiceGender();

  // 1. Instant offline playback if WAV is already cached
  const cached = await readCachedWav(gender, clean);
  if (playbackId !== activePlaybackId) return 'ok';
  if (cached) {
    const ok = await playWavBlob(cached, playbackId);
    if (ok || playbackId !== activePlaybackId) return 'ok';
  }

  // 2. Inside Android APK, go straight to native Android TextToSpeech (100% offline & reliable!)
  if (getNativeAndroidTts()) {
    if (speakViaNativeAndroidTts(clean, gender, playbackId)) {
      return 'ok';
    }
  }

  // 3. On Web, fetch natural studio-quality Bengali WAV from server /api/tts (respects 429 cooldown)
  const controller = new AbortController();
  abortController = controller;
  const result = await fetchNaturalTtsWav(clean, gender, controller.signal);
  if (abortController === controller) {
    abortController = null;
  }
  if (playbackId !== activePlaybackId) return result.status;

  if (result.blob) {
    void writeCachedWav(gender, clean, result.blob);
    const ok = await playWavBlob(result.blob, playbackId);
    if (ok || playbackId !== activePlaybackId) return 'ok';
  }

  // 4. Smooth sentence-queued fallback for offline / rate-limited / standalone browser
  speakBrowserFallback(clean, gender, playbackId);
  return result.status;
}

/**
 * Speaks a natural, crystal-clear Bengali instruction.
 * Uses cached studio-quality Gemini TTS WAV first, then server /api/tts, then smooth sentence-queued OS TTS offline fallback.
 */
export function speakBn(
  text: string,
  options?: { force?: boolean; gender?: VoiceGender }
): void {
  void speakBnInternal(text, options);
}

/**
 * Plays a short sample announcement in the selected Male/Female voice (used in Admin Settings).
 * Returns whether AI audio played, rate limit cooldown is active, or device fallback was used.
 */
export async function previewVoice(gender: VoiceGender): Promise<VoicePlaybackStatus> {
  apiAvailable = true; // Re-enable route check on explicit admin test
  const sample =
    gender === 'MALE'
      ? 'রুবাইয়া ফার্মেসিতে আপনাকে স্বাগতম। আপনার লেনদেনটি সফলভাবে সম্পন্ন হয়েছে। ধন্যবাদ।'
      : 'রুবাইয়া ফার্মেসিতে আপনাকে স্বাগতম। প্রয়োজনীয় সেবাটি নির্বাচন করুন এবং নিরাপদে লেনদেন সম্পন্ন করুন।';
  return speakBnInternal(sample, { force: true, gender });
}

async function sha256Hex(input: string): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

/**
 * Counts how many studio AI WAV voice clips are already stored locally in this device's CacheStorage.
 */
export async function getLocalVoiceCacheCount(): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const cache = await caches.open(TTS_CACHE_NAME);
    const keys = await cache.keys();
    return keys.length;
  } catch {
    return 0;
  }
}

/**
 * Downloads already-cached studio WAV voice clips from server `/api/tts-pack` into local device
 * CacheStorage once — zero Gemini API quota used and instant 0ms offline playback thereafter!
 */
export async function syncCachedVoicePackFromServer(): Promise<VoicePackSyncResult> {
  const totalCorePhrases = CORE_VOICE_PHRASES.length;
  const fallbackResult: VoicePackSyncResult = {
    localCachedCount: await getLocalVoiceCacheCount(),
    totalCorePhrases,
    serverCachedCount: 0,
    newlyDownloaded: 0,
    rateLimited: getTtsCooldownUntilMs() > Date.now(),
    retryAfterSec: Math.max(0, Math.ceil((getTtsCooldownUntilMs() - Date.now()) / 1000)),
  };

  if (typeof window === 'undefined' || getNativeAndroidTts() || !('caches' in window)) {
    return fallbackResult;
  }

  try {
    const res = await fetch('/api/tts-pack');
    if (!res.ok) return fallbackResult;
    const data = (await res.json()) as {
      hashes?: string[];
      rateLimited?: boolean;
      retryAfterSec?: number;
    };
    const serverHashes = new Set(Array.isArray(data.hashes) ? data.hashes : []);
    const rateLimited = Boolean(data.rateLimited);
    const retryAfterSec = typeof data.retryAfterSec === 'number' ? data.retryAfterSec : 0;

    let newlyDownloaded = 0;
    const genders: VoiceGender[] = ['FEMALE', 'MALE'];
    if (serverHashes.size > 0) {
      for (const gender of genders) {
        for (const phrase of CORE_VOICE_PHRASES) {
          const existing = await readCachedWav(gender, phrase);
          if (existing) continue;
          const hash = await sha256Hex(`${gender}:${phrase}`);
          if (!hash || !serverHashes.has(hash)) continue;
          try {
            const wavRes = await fetch(`/api/tts-cache/${hash}.wav`);
            const ctype = (wavRes.headers.get('content-type') || '').toLowerCase();
            if (wavRes.ok && ctype.includes('audio')) {
              const blob = await wavRes.blob();
              if (blob.size > 44) {
                await writeCachedWav(gender, phrase, blob);
                newlyDownloaded += 1;
              }
            }
          } catch {
            // Skip single clip error
          }
        }
      }
    }

    return {
      localCachedCount: await getLocalVoiceCacheCount(),
      totalCorePhrases,
      serverCachedCount: serverHashes.size,
      newlyDownloaded,
      rateLimited,
      retryAfterSec,
    };
  } catch {
    return fallbackResult;
  }
}

/**
 * Syncs voice preference (enable + Male/Female) from Firestore AppSettings into localStorage cache.
 */
export function syncVoiceSettingsFromAdmin(settings?: {
  voiceEnabled?: boolean;
  voiceGender?: VoiceGender;
} | null): void {
  if (!settings) return;
  if (typeof settings.voiceEnabled === 'boolean') {
    setVoiceEnabled(settings.voiceEnabled);
  }
  if (settings.voiceGender === 'MALE' || settings.voiceGender === 'FEMALE') {
    setVoiceGender(settings.voiceGender);
  }
}

/**
 * Reactive voice toggle hook synced across the Customer Kiosk and all open modals.
 */
export function useVoiceEnabled(): [boolean, () => void] {
  const [enabled, setEnabled] = useState<boolean>(() => isVoiceEnabled());

  useEffect(() => {
    const sync = (e: Event) => {
      const detail = (e as CustomEvent<{ enabled?: boolean }>).detail;
      if (typeof detail?.enabled === 'boolean') {
        setEnabled(detail.enabled);
      } else {
        setEnabled(isVoiceEnabled());
      }
    };
    window.addEventListener(VOICE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(VOICE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !isVoiceEnabled();
    setVoiceEnabled(next);
    setEnabled(next);
    if (next) {
      speakBn('ভয়েস নির্দেশনা চালু হয়েছে।', { force: true });
    }
  }, []);

  return [enabled, toggle];
}
