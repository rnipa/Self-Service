import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Audio TTS requires v1beta (@google/genai >= 2.31.0).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VOICE_MAP: Record<'FEMALE' | 'MALE', { voice: string; style: string }> = {
  FEMALE: {
    voice: 'Kore',
    style:
      'Warm, polite, crystal-clear Bangladeshi Bengali female pharmacy counter assistant speaking smoothly at a comfortable calm pace',
  },
  MALE: {
    voice: 'Charon',
    style:
      'Calm, polite, crystal-clear Bangladeshi Bengali male pharmacy counter assistant speaking smoothly at a comfortable calm pace',
  },
};

// Bounded memory + disk WAV cache so repeated kiosk announcements survive restarts without burning API quota.
const MAX_CACHE_ENTRIES = 120;
const MAX_DISK_CACHE_FILES = 200;
const TTS_CACHE_DIR = path.resolve(ROOT_DIR, '.tts-cache');
const ttsCache = new Map<string, Buffer>();

// Server-side 429 cooldown so quota exhaustion stops hitting Google repeatedly or spamming console.error.
let rateLimitUntilMs = 0;
let rateLimitWarnedForUntil = 0;

function ensureDiskCacheDir(): void {
  try {
    if (!fs.existsSync(TTS_CACHE_DIR)) {
      fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
    }
  } catch {
    // Ignore read-only filesystem errors; memory cache still works
  }
}

function getDiskCachePath(cacheKey: string): string {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  return path.join(TTS_CACHE_DIR, `${hash}.wav`);
}

function readDiskTtsCache(cacheKey: string): Buffer | null {
  try {
    const filePath = getDiskCachePath(cacheKey);
    if (!fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    return buf.length > 44 ? buf : null;
  } catch {
    return null;
  }
}

function writeDiskTtsCache(cacheKey: string, wav: Buffer): void {
  if (wav.length <= 44) return;
  try {
    ensureDiskCacheDir();
    fs.writeFileSync(getDiskCachePath(cacheKey), wav);
    const files = fs.readdirSync(TTS_CACHE_DIR).filter((f) => f.endsWith('.wav'));
    if (files.length > MAX_DISK_CACHE_FILES) {
      const sorted = files
        .map((name) => {
          const full = path.join(TTS_CACHE_DIR, name);
          return { full, mtime: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => a.mtime - b.mtime);
      for (const item of sorted.slice(0, files.length - MAX_DISK_CACHE_FILES)) {
        try {
          fs.unlinkSync(item.full);
        } catch {
          // Ignore prune errors
        }
      }
    }
  } catch {
    // Ignore disk cache write errors
  }
}

function setTtsCache(key: string, wav: Buffer): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  }
  ttsCache.set(key, wav);
  if (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
}

function isRateLimitError(err: unknown, message: string): boolean {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? (err as { status?: unknown }).status
      : undefined;
  if (status === 429) return true;
  return /\b429\b|RESOURCE_EXHAUSTED|rate limit exceeded|quota/i.test(message);
}

function parseRetryAfterMs(message: string): number {
  const minMs = 60 * 1000;
  const maxMs = 24 * 60 * 60 * 1000;
  const defaultMs = 10 * 60 * 1000;

  const retryMatch = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (retryMatch && (retryMatch[1] || retryMatch[2] || retryMatch[3])) {
    const hours = Number(retryMatch[1] || 0);
    const mins = Number(retryMatch[2] || 0);
    const secs = Number(retryMatch[3] || 0);
    const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
    if (totalMs > 0) {
      return Math.min(maxMs, Math.max(minMs, Math.ceil(totalMs)));
    }
  }

  return defaultMs;
}

function sendRateLimitResponse(res: express.Response, message: string): void {
  const remainingMs = Math.max(60 * 1000, rateLimitUntilMs - Date.now());
  const retryAfterSec = Math.ceil(remainingMs / 1000);
  res.setHeader('Retry-After', String(retryAfterSec));
  res.status(429).json({
    error: message,
    code: 'RATE_LIMIT',
    retryAfterSec,
  });
}

async function createServer(): Promise<void> {
  ensureDiskCacheDir();
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Returns list of already-cached WAV clips on disk (keyed by gender + text) for zero-quota offline sync
  app.get('/api/tts-pack', (_req, res) => {
    const remainingMs = Math.max(0, rateLimitUntilMs - Date.now());
    const hashes: string[] = [];
    try {
      if (fs.existsSync(TTS_CACHE_DIR)) {
        for (const name of fs.readdirSync(TTS_CACHE_DIR)) {
          if (/^[a-f0-9]{64}\.wav$/.test(name)) {
            hashes.push(name.replace(/\.wav$/, ''));
          }
        }
      }
    } catch {
      // Ignore read errors
    }
    res.json({
      hashes,
      rateLimited: remainingMs > 0,
      retryAfterSec: Math.ceil(remainingMs / 1000),
    });
  });

  app.get('/api/tts-cache/:hash.wav', (req, res) => {
    const hash = req.params.hash;
    if (!/^[a-f0-9]{64}$/.test(hash)) {
      res.status(400).json({ error: 'Invalid cache hash.' });
      return;
    }
    const filePath = path.join(TTS_CACHE_DIR, `${hash}.wav`);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Cached audio not found.' });
      return;
    }
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({ error: 'TTS service is not configured on server.' });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const gender: 'FEMALE' | 'MALE' = req.body?.gender === 'MALE' ? 'MALE' : 'FEMALE';

      if (!rawText) {
        res.status(400).json({ error: 'Text is required.' });
        return;
      }
      if (rawText.length > 360) {
        res.status(400).json({ error: 'Text is too long (max 360 characters).' });
        return;
      }

      const cacheKey = `${gender}:${rawText}`;
      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-TTS-Cache', 'HIT');
        res.send(cached);
        return;
      }

      const diskCached = readDiskTtsCache(cacheKey);
      if (diskCached) {
        setTtsCache(cacheKey, diskCached);
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-TTS-Cache', 'DISK');
        res.send(diskCached);
        return;
      }

      if (Date.now() < rateLimitUntilMs) {
        sendRateLimitResponse(
          res,
          'TTS daily rate limit reached. Using device fallback until quota resets or API tier is upgraded.'
        );
        return;
      }

      const voicePreset = VOICE_MAP[gender];
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: rawText,
            annotations: [
              {
                type: 'speech_metadata',
                style: voicePreset.style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'bn-BD',
              voice: voicePreset.voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No audio returned by TTS model.' });
        return;
      }

      const wavBuffer = Buffer.from(audio.data, 'base64');
      setTtsCache(cacheKey, wavBuffer);
      writeDiskTtsCache(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-TTS-Cache', 'MISS');
      res.send(wavBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed.';
      if (isRateLimitError(err, message)) {
        const retryMs = parseRetryAfterMs(message);
        rateLimitUntilMs = Date.now() + retryMs;
        if (rateLimitWarnedForUntil !== rateLimitUntilMs) {
          rateLimitWarnedForUntil = rateLimitUntilMs;
          console.warn(
            `[/api/tts] rate-limited (429); cooling down for ${Math.ceil(retryMs / 60000)}m.`
          );
        }
        sendRateLimitResponse(res, message);
        return;
      }
      console.error('[/api/tts] error:', message);
      res.status(502).json({ error: message });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.ENABLE_HMR === 'true',
        watch: process.env.ENABLE_HMR === 'true' ? {} : null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rubaiya Self-Service server running on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
