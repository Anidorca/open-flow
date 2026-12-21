'use strict';

try {
  require('dotenv').config();
} catch {
  // dotenv is optional; Render provides environment variables directly.
}

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');

const SERVICE_NAME = 'open-flow-server';
const SERVICE_VERSION = '0.5.3';
const CANONICAL_MAC_RELEASE = {
  url: 'https://github.com/Anidorca/open-flow/releases/download/v0.5.3/Open-Flow-0.5.3-arm64.dmg',
  sizeBytes: 134805439,
  sha256: 'd0ae9a4f85b45e78307d53be6abd8bca9777c676b4d1e59aaaa0e9a648555f33',
};

const DEFAULT_PORT = 3001;
const DEFAULT_HOST = '0.0.0.0';
const DEFAULT_MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB (Whisper API limit)
const DEFAULT_MAX_JSON_AUDIO_BYTES = 35 * 1024 * 1024; // Base64 overhead for 25 MB audio
const DEFAULT_MAX_CLEANUP_BYTES = 1 * 1024 * 1024;
const DEFAULT_MAX_TRANSFORM_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_COLLECTION_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_SYNC_BYTES = 2 * 1024 * 1024;
const DEFAULT_DIST_WEB_DIR = path.resolve(__dirname, '..', 'dist-web');
const DEFAULT_RELEASE_DIR = path.resolve(__dirname, '..', 'release');
const DEFAULT_MAX_ONBOARDING_BYTES = 256 * 1024;
const DEFAULT_UPSTREAM_TIMEOUT_MS = 60_000;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_RATE_LIMIT_MAX = 120;
const MAX_RATE_LIMIT_ENTRIES = 10_000;

const MIME_TO_EXTENSION = {
  'audio/webm': 'webm',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'application/octet-stream': 'webm',
};

const CLEANUP_TONES = new Set([
  'default',
  'natural',
  'casual',
  'professional',
  'concise',
  'formal',
  'technical',
  'code',
  'email',
]);

const TRANSFORM_MODE_DIRECTIVES = {
  cleanup: 'Clean up punctuation, capitalization, paragraph breaks, and spoken artifacts while preserving exact meaning.',
  default: 'Clean up punctuation, capitalization, paragraph breaks, and spoken artifacts while preserving exact meaning.',
  natural: 'Clean up the text so it reads naturally and smoothly while preserving the speaker’s exact voice and meaning.',
  casual: 'Rewrite in a natural, friendly, casual tone while keeping all facts intact.',
  professional: 'Rewrite in a clear, polished, professional business tone.',
  formal: 'Rewrite in a polished, formal tone suitable for executive or official communication.',
  concise: 'Make the text concise and direct by removing redundancy without losing key facts.',
  shorten: 'Shorten the text significantly while keeping the core message and key facts.',
  summarize: 'Summarize the key points clearly and concisely based only on the provided text.',
  summary: 'Summarize the key points clearly and concisely based only on the provided text.',
  bullets: 'Convert the key points into a clean Markdown bulleted list ("- ...").',
  'bullet-points': 'Convert the key points into a clean Markdown bulleted list ("- ...").',
  'format-bullets': 'Convert the key points into a clean Markdown bulleted list ("- ...").',
  'action-items': 'Extract clear, actionable tasks and next steps as a Markdown bulleted list ("- [ ] ...").',
  'extract-actions': 'Extract clear, actionable tasks and next steps as a Markdown bulleted list ("- [ ] ...").',
  tasks: 'Extract clear, actionable tasks and next steps as a Markdown bulleted list ("- [ ] ...").',
  'meeting-notes': 'Structure the text into concise meeting notes with Summary, Key Points, and Action Items sections.',
  note: 'Structure the text as a clean note with Title, Summary, Key Points, and Action Items.',
  't3-note': 'Structure the text as a crisp T3 note with Title, Summary, Key Points, and Action Items.',
  'structured-prompt': 'Transform the spoken dictation into a crisp, structured AI prompt with Goal, Requirements, and Constraints.',
  'coding-task': 'Transform the spoken dictation into a clear engineering task prompt with Goal, Implementation Requirements, Constraints, and Verification.',
  'engineering-task': 'Transform the spoken dictation into a clear engineering task prompt with Goal, Implementation Requirements, Constraints, and Verification.',
  'concise-brief': 'Condense the input into a crisp executive brief with key points.',
  email: 'Format the text as a clear, well-structured email body ready to send.',
  'format-email': 'Format the text as a clear, well-structured email body ready to send.',
  slack: 'Format the text as a crisp, scannable Slack/chat message.',
  message: 'Format the text as a crisp, scannable chat message.',
  code: 'Preserve technical identifiers, symbols, file paths, camelCase/snake_case names, and CLI commands accurately.',
  'format-code': 'Format and preserve technical identifiers, symbols, file paths, and code snippets accurately.',
  technical: 'Preserve technical terminology, identifiers, acronyms, and architectural details accurately.',
  expand: 'Expand rough shorthand notes into clear, complete sentences without inventing facts not present in the source.',
  translate: 'Translate the text accurately and naturally into the specified target language.',
  rewrite: 'Rewrite the text cleanly for clarity and flow while preserving exact meaning.',
  polish: 'Polish grammar, flow, clarity, and formatting while preserving exact meaning.',
  custom: 'Follow the provided instructions carefully while preserving factual accuracy.',
};

function parsePositiveInt(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parsePort(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 65535 ? parsed : fallback;
}

function normalizeBaseUrl(url, fallback) {
  const candidate = (url || fallback || '').trim().replace(/\/+$/, '');
  if (!candidate) {
    return fallback;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    return candidate;
  } catch {
    return fallback;
  }
}

function isSemverOlder(candidateVersion, referenceVersion) {
  const a = String(candidateVersion || '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const b = String(referenceVersion || '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] || 0) < (b[i] || 0)) return true;
    if ((a[i] || 0) > (b[i] || 0)) return false;
  }
  return false;
}

function loadConfig(overrides = {}) {
  const env = process.env;
  const dataDir = (overrides.dataDir ?? env.DATA_DIR ?? '').trim();
  const syncDataFile = (
    overrides.syncDataFile ??
    env.SYNC_DATA_FILE ??
    (dataDir ? path.join(dataDir, 'sync.json') : '')
  ).trim();
  const fallbackDataDir = dataDir || (syncDataFile ? path.dirname(syncDataFile) : '');
  const distWebInput = overrides.distWebDir ?? env.DIST_WEB_DIR;
  const distWebDir = distWebInput ? path.resolve(String(distWebInput)) : DEFAULT_DIST_WEB_DIR;
  const releaseDirInput = overrides.releaseDir ?? env.RELEASE_DIR;
  const releaseDir = releaseDirInput ? path.resolve(String(releaseDirInput)) : DEFAULT_RELEASE_DIR;
  const macDmgPath = (overrides.macDmgPath ?? env.MAC_DMG_PATH ?? '').trim();
  const hasExplicitFallbackOverride = Object.prototype.hasOwnProperty.call(
    overrides,
    'macDmgFallbackUrl'
  );
  let macDmgFallbackUrl = normalizeBaseUrl(
    overrides.macDmgFallbackUrl ?? env.MAC_DMG_DOWNLOAD_URL ?? '',
    ''
  );
  let macDmgFallbackSizeBytes = parsePositiveInt(
    overrides.macDmgFallbackSizeBytes ?? env.MAC_DMG_SIZE_BYTES,
    0
  );
  let macDmgFallbackSha256 = (
    overrides.macDmgFallbackSha256 ?? env.MAC_DMG_SHA256 ?? ''
  ).trim() || null;

  // If a hosted env var (e.g. Render Blueprint lag) still points to an older release DMG than
  // SERVICE_VERSION, automatically promote it to this release's canonical GitHub DMG.
  if (!hasExplicitFallbackOverride && macDmgFallbackUrl) {
    const envVerMatch = macDmgFallbackUrl.match(/(\d+\.\d+\.\d+)/);
    if (envVerMatch && isSemverOlder(envVerMatch[1], SERVICE_VERSION)) {
      macDmgFallbackUrl = CANONICAL_MAC_RELEASE.url;
      macDmgFallbackSizeBytes = CANONICAL_MAC_RELEASE.sizeBytes;
      macDmgFallbackSha256 = CANONICAL_MAC_RELEASE.sha256;
    }
  }

  return {
    port: parsePort(overrides.port ?? env.PORT, DEFAULT_PORT),
    host: overrides.host ?? env.HOST ?? DEFAULT_HOST,
    corsOrigin: overrides.corsOrigin ?? env.CORS_ORIGIN ?? '*',
    proxyToken: (overrides.proxyToken ?? env.OPENFLOW_PROXY_TOKEN ?? env.PROXY_AUTH_TOKEN ?? '').trim(),
    distWebDir,
    releaseDir,
    macDmgPath,
    macDmgFallbackUrl,
    macDmgFallbackSizeBytes,
    macDmgFallbackSha256,
    maxAudioBytes: parsePositiveInt(overrides.maxAudioBytes ?? env.MAX_AUDIO_BYTES, DEFAULT_MAX_AUDIO_BYTES),
    upstreamTimeoutMs: parsePositiveInt(overrides.upstreamTimeoutMs ?? env.UPSTREAM_TIMEOUT_MS, DEFAULT_UPSTREAM_TIMEOUT_MS),
    rateLimitWindowMs: parsePositiveInt(overrides.rateLimitWindowMs ?? env.RATE_LIMIT_WINDOW_MS, DEFAULT_RATE_LIMIT_WINDOW_MS),
    rateLimitMax: parsePositiveInt(overrides.rateLimitMax ?? env.RATE_LIMIT_MAX, DEFAULT_RATE_LIMIT_MAX),
    allowHeuristicFallback: (overrides.allowHeuristicFallback ?? env.ALLOW_HEURISTIC_FALLBACK) === true ||
      String(overrides.allowHeuristicFallback ?? env.ALLOW_HEURISTIC_FALLBACK).toLowerCase() === 'true',
    dataDir,
    syncDataFile,
    onboardingDataFile: (
      overrides.onboardingDataFile ??
      env.ONBOARDING_DATA_FILE ??
      (fallbackDataDir ? path.join(fallbackDataDir, 'onboarding.json') : '')
    ).trim(),
    callsDataFile: (
      overrides.callsDataFile ??
      env.CALLS_DATA_FILE ??
      (fallbackDataDir ? path.join(fallbackDataDir, 'calls.json') : '')
    ).trim(),
    t3NotesDataFile: (
      overrides.t3NotesDataFile ??
      env.T3_NOTES_DATA_FILE ??
      (fallbackDataDir ? path.join(fallbackDataDir, 't3-notes.json') : '')
    ).trim(),
    defaultTranscribeProvider: (overrides.defaultTranscribeProvider ?? env.DEFAULT_TRANSCRIBE_PROVIDER ?? 'openai').toLowerCase(),
    defaultTranscribeModel: {
      openai: overrides.openaiTranscribeModel ?? env.OPENAI_TRANSCRIBE_MODEL ?? 'whisper-1',
      groq: overrides.groqTranscribeModel ?? env.GROQ_TRANSCRIBE_MODEL ?? 'whisper-large-v3-turbo',
      deepgram: overrides.deepgramTranscribeModel ?? env.DEEPGRAM_TRANSCRIBE_MODEL ?? 'nova-2',
    },
    defaultCleanupModel: {
      openai: overrides.openaiCleanupModel ?? env.OPENAI_CLEANUP_MODEL ?? 'gpt-4o-mini',
      anthropic: overrides.anthropicCleanupModel ?? env.ANTHROPIC_CLEANUP_MODEL ?? 'claude-3-5-haiku-latest',
      groq: overrides.groqCleanupModel ?? env.GROQ_CLEANUP_MODEL ?? 'llama-3.3-70b-versatile',
    },
    baseUrls: {
      openai: normalizeBaseUrl(overrides.openaiBaseUrl ?? env.OPENAI_BASE_URL, 'https://api.openai.com/v1'),
      groq: normalizeBaseUrl(overrides.groqBaseUrl ?? env.GROQ_BASE_URL, 'https://api.groq.com/openai/v1'),
      anthropic: normalizeBaseUrl(overrides.anthropicBaseUrl ?? env.ANTHROPIC_BASE_URL, 'https://api.anthropic.com/v1'),
      deepgram: normalizeBaseUrl(overrides.deepgramBaseUrl ?? env.DEEPGRAM_BASE_URL, 'https://api.deepgram.com/v1'),
    },
    apiKeys: {
      openai: (overrides.openaiApiKey ?? env.OPENAI_API_KEY ?? '').trim(),
      groq: (overrides.groqApiKey ?? env.GROQ_API_KEY ?? '').trim(),
      anthropic: (overrides.anthropicApiKey ?? env.ANTHROPIC_API_KEY ?? '').trim(),
      deepgram: (overrides.deepgramApiKey ?? env.DEEPGRAM_API_KEY ?? '').trim(),
    },
    fetchImpl: overrides.fetchImpl ?? globalThis.fetch,
  };
}

class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function sendError(res, status, code, message, details) {
  const payload = {
    error: {
      code,
      message,
    },
  };
  if (details !== undefined) {
    payload.error.details = details;
  }
  return res.status(status).json(payload);
}

function timingSafeMatch(expected, candidate) {
  if (!expected || !candidate) {
    return false;
  }
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(candidate));
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function extractBearerToken(headerValue) {
  if (typeof headerValue !== 'string') {
    return '';
  }
  const match = headerValue.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function createCorsMiddleware(corsOrigin) {
  const raw = String(corsOrigin || '*').trim();
  const allowAll = raw === '*' || raw === '';
  const allowedOrigins = allowAll
    ? null
    : new Set(
        raw
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      );

  return (req, res, next) => {
    const requestOrigin = req.headers.origin;
    if (allowAll) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (requestOrigin && allowedOrigins.has(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Proxy-Token, X-Sync-Key, X-API-Key, X-OpenAI-API-Key, X-Groq-API-Key, X-Anthropic-API-Key, X-Deepgram-API-Key'
    );
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  };
}

function createSecurityHeadersMiddleware() {
  return (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  };
}

function createRateLimiter({ windowMs, max }) {
  const buckets = new Map();

  function pruneExpired(now) {
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }

  return (req, res, next) => {
    if (req.path === '/health' || req.path === '/api/health') {
      return next();
    }

    const now = Date.now();
    if (buckets.size >= MAX_RATE_LIMIT_ENTRIES) {
      pruneExpired(now);
      if (buckets.size >= MAX_RATE_LIMIT_ENTRIES) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) {
          buckets.delete(oldestKey);
        }
      }
    }

    const clientKey = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = buckets.get(clientKey);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(clientKey, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return sendError(res, 429, 'RATE_LIMITED', 'Too many requests. Please slow down.', {
        retryAfterSeconds: retryAfterSec,
      });
    }

    return next();
  };
}

function createProxyAuthMiddleware(proxyToken) {
  return (req, res, next) => {
    if (!proxyToken) {
      return next();
    }

    const headerToken = typeof req.headers['x-proxy-token'] === 'string'
      ? req.headers['x-proxy-token'].trim()
      : '';
    const bearerToken = extractBearerToken(req.headers.authorization);

    if (timingSafeMatch(proxyToken, headerToken) || timingSafeMatch(proxyToken, bearerToken)) {
      return next();
    }

    return sendError(res, 401, 'UNAUTHORIZED', 'Valid proxy authentication token required.');
  };
}

/**
 * Parses an RFC 7578 multipart/form-data Buffer without altering binary part bytes.
 */
function parseMultipartFormData(buffer, contentType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new HttpError(400, 'EMPTY_MULTIPART_BODY', 'Multipart request body is empty.');
  }

  const boundaryMatch = String(contentType || '').match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : '';
  if (!boundary) {
    throw new HttpError(400, 'INVALID_MULTIPART_BOUNDARY', 'Missing multipart boundary in Content-Type header.');
  }

  const boundaryMarker = Buffer.from(`--${boundary}`);
  const headerSeparator = Buffer.from('\r\n\r\n');
  const lfHeaderSeparator = Buffer.from('\n\n');
  const fields = Object.create(null);
  const files = [];

  let cursor = buffer.indexOf(boundaryMarker);
  if (cursor === -1) {
    throw new HttpError(400, 'INVALID_MULTIPART_BODY', 'Multipart boundary not found in body.');
  }

  while (cursor !== -1) {
    const afterMarker = cursor + boundaryMarker.length;
    // Closing boundary ends with "--"
    if (buffer.subarray(afterMarker, afterMarker + 2).equals(Buffer.from('--'))) {
      break;
    }

    // Skip optional CRLF after boundary marker
    let partStart = afterMarker;
    if (buffer[partStart] === 0x0d && buffer[partStart + 1] === 0x0a) {
      partStart += 2;
    } else if (buffer[partStart] === 0x0a) {
      partStart += 1;
    }

    const nextBoundary = buffer.indexOf(boundaryMarker, partStart);
    if (nextBoundary === -1) {
      break;
    }

    let sepLen = headerSeparator.length;
    let headerEnd = buffer.indexOf(headerSeparator, partStart);
    if (headerEnd === -1 || headerEnd >= nextBoundary) {
      headerEnd = buffer.indexOf(lfHeaderSeparator, partStart);
      sepLen = lfHeaderSeparator.length;
    }
    if (headerEnd === -1 || headerEnd >= nextBoundary) {
      throw new HttpError(400, 'MALFORMED_MULTIPART_PART', 'Malformed multipart headers.');
    }

    const rawHeaders = buffer.subarray(partStart, headerEnd).toString('utf8');
    let bodyEnd = nextBoundary;
    if (bodyEnd >= 2 && buffer[bodyEnd - 2] === 0x0d && buffer[bodyEnd - 1] === 0x0a) {
      bodyEnd -= 2;
    } else if (bodyEnd >= 1 && buffer[bodyEnd - 1] === 0x0a) {
      bodyEnd -= 1;
    }

    const partBody = buffer.subarray(headerEnd + sepLen, bodyEnd);
    const parsedHeaders = parsePartHeaders(rawHeaders);

    if (parsedHeaders.name) {
      if (parsedHeaders.filename !== undefined) {
        files.push({
          fieldName: parsedHeaders.name,
          filename: sanitizeFilename(parsedHeaders.filename, parsedHeaders.contentType),
          mimeType: cleanMimeType(parsedHeaders.contentType) || 'application/octet-stream',
          buffer: Buffer.from(partBody),
        });
      } else if (
        parsedHeaders.name !== '__proto__' &&
        parsedHeaders.name !== 'constructor' &&
        parsedHeaders.name !== 'prototype'
      ) {
        fields[parsedHeaders.name] = partBody.toString('utf8');
      }
    }

    cursor = nextBoundary;
  }

  return { fields, files };
}

function parsePartHeaders(rawHeaders) {
  const result = {
    name: '',
    filename: undefined,
    contentType: '',
  };

  for (const line of rawHeaders.split(/\r?\n/)) {
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) {
      continue;
    }
    const headerName = line.slice(0, colonIndex).trim().toLowerCase();
    const headerValue = line.slice(colonIndex + 1).trim();

    if (headerName === 'content-disposition') {
      const nameMatch = headerValue.match(/\bname=(?:"([^"]+)"|([^;\s]+))/i);
      if (nameMatch) {
        result.name = nameMatch[1] || nameMatch[2];
      }
      const filenameMatch = headerValue.match(/\bfilename=(?:"([^"]*)"|([^;\s]+))/i);
      if (filenameMatch) {
        result.filename = filenameMatch[1] ?? filenameMatch[2];
      }
    } else if (headerName === 'content-type') {
      result.contentType = headerValue;
    }
  }

  return result;
}

function cleanMimeType(mimeType) {
  if (typeof mimeType !== 'string') {
    return '';
  }
  return mimeType.split(';')[0].trim().toLowerCase();
}

function sanitizeFilename(filename, mimeType) {
  const cleanMime = cleanMimeType(mimeType);
  const ext = MIME_TO_EXTENSION[cleanMime] || 'webm';
  const base = path.basename(String(filename || '').trim()).replace(/[^\w.\-]+/g, '_');
  if (!base || base === '.' || base === '..') {
    return `audio.${ext}`;
  }
  return base;
}

function decodeBase64Audio(rawInput, fallbackMimeType) {
  if (typeof rawInput !== 'string' || !rawInput.trim()) {
    throw new HttpError(400, 'MISSING_AUDIO', 'Audio data must be a non-empty base64 string.');
  }

  let mimeType = cleanMimeType(fallbackMimeType) || 'audio/webm';
  let base64Payload = rawInput.trim();

  const dataUrlMatch = base64Payload.match(/^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/i);
  if (dataUrlMatch) {
    mimeType = cleanMimeType(dataUrlMatch[1]) || mimeType;
    base64Payload = dataUrlMatch[2].trim();
  }

  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(base64Payload)) {
    throw new HttpError(400, 'INVALID_BASE64_AUDIO', 'Audio payload is not valid base64.');
  }

  const buffer = Buffer.from(base64Payload, 'base64');
  if (buffer.length === 0) {
    throw new HttpError(400, 'EMPTY_AUDIO', 'Decoded audio payload is empty.');
  }

  return { buffer, mimeType };
}

function extractAudioFromRequest(req, maxAudioBytes, defaultProvider) {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();

  let buffer;
  let mimeType = 'audio/webm';
  let filename;
  let options = {};

  if (contentType.startsWith('multipart/form-data')) {
    const { fields, files } = parseMultipartFormData(req.body, req.headers['content-type']);
    const audioFile =
      files.find((f) => f.fieldName === 'file') ||
      files.find((f) => f.fieldName === 'audio') ||
      files[0];

    if (!audioFile || audioFile.buffer.length === 0) {
      throw new HttpError(400, 'MISSING_AUDIO', 'Multipart form must include a non-empty audio file field ("file" or "audio").');
    }

    buffer = audioFile.buffer;
    mimeType = audioFile.mimeType;
    filename = audioFile.filename;
    options = fields;
  } else if (contentType.includes('application/json')) {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawAudio = body.audioBase64 ?? body.audio ?? body.file;
    const decoded = decodeBase64Audio(rawAudio, body.mimeType || body.contentType);
    buffer = decoded.buffer;
    mimeType = decoded.mimeType;
    filename = sanitizeFilename(body.filename, mimeType);
    options = body;
  } else if (Buffer.isBuffer(req.body)) {
    if (req.body.length === 0) {
      throw new HttpError(400, 'EMPTY_AUDIO', 'Audio request body is empty.');
    }
    buffer = req.body;
    mimeType = cleanMimeType(contentType) || 'audio/webm';
    filename = sanitizeFilename(req.query.filename, mimeType);
    options = req.query || {};
  } else {
    throw new HttpError(
      415,
      'UNSUPPORTED_CONTENT_TYPE',
      'Send audio as multipart/form-data, application/json (audioBase64), or raw binary audio/*.'
    );
  }

  if (buffer.length > maxAudioBytes) {
    throw new HttpError(
      413,
      'AUDIO_TOO_LARGE',
      `Audio payload exceeds maximum allowed size of ${maxAudioBytes} bytes.`
    );
  }

  const provider = String(options.provider || req.query.provider || defaultProvider || 'openai')
    .trim()
    .toLowerCase();

  return {
    buffer,
    mimeType,
    filename: filename || sanitizeFilename('', mimeType),
    provider,
    model: typeof options.model === 'string' ? options.model.trim() : '',
    language: typeof options.language === 'string' ? options.language.trim() : '',
    prompt: typeof options.prompt === 'string' ? options.prompt.trim() : '',
    temperature: options.temperature !== undefined && options.temperature !== '' ? Number(options.temperature) : undefined,
    responseFormat: typeof options.response_format === 'string'
      ? options.response_format.trim()
      : (typeof options.responseFormat === 'string' ? options.responseFormat.trim() : ''),
    bodyApiKey: typeof options.apiKey === 'string' ? options.apiKey.trim() : '',
    mockText: typeof options.mockText === 'string' ? options.mockText.trim() : '',
  };
}

function resolveProviderApiKey(req, config, provider, bodyApiKey) {
  const providerHeaderMap = {
    openai: 'x-openai-api-key',
    groq: 'x-groq-api-key',
    anthropic: 'x-anthropic-api-key',
    deepgram: 'x-deepgram-api-key',
  };

  const specificHeader = providerHeaderMap[provider] ? req.headers[providerHeaderMap[provider]] : '';
  const genericHeader = req.headers['x-api-key'];
  const bearerHeader = extractBearerToken(req.headers.authorization);

  // If Authorization Bearer was used to authenticate with OPENFLOW_PROXY_TOKEN, don't treat it as an upstream provider key.
  const usableBearer =
    bearerHeader && config.proxyToken && timingSafeMatch(config.proxyToken, bearerHeader)
      ? ''
      : bearerHeader;

  const candidates = [
    specificHeader,
    genericHeader,
    bodyApiKey,
    usableBearer,
    config.apiKeys[provider],
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return '';
}

async function fetchWithTimeout(fetchImpl, url, init, timeoutMs) {
  if (typeof fetchImpl !== 'function') {
    throw new HttpError(500, 'FETCH_UNAVAILABLE', 'Global fetch is unavailable in this Node runtime.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new HttpError(504, 'UPSTREAM_TIMEOUT', 'Upstream AI provider request timed out.');
    }
    throw new HttpError(502, 'UPSTREAM_NETWORK_ERROR', 'Failed to reach upstream AI provider.');
  } finally {
    clearTimeout(timer);
  }
}

async function readUpstreamJson(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return { rawText: text };
  }
}

function extractUpstreamErrorMessage(payload, fallback) {
  if (!payload || typeof payload !== 'object') {
    return fallback;
  }
  if (typeof payload.error?.message === 'string') {
    return payload.error.message;
  }
  if (typeof payload.message === 'string') {
    return payload.message;
  }
  if (typeof payload.err_msg === 'string') {
    return payload.err_msg;
  }
  if (typeof payload.rawText === 'string' && payload.rawText.trim()) {
    return payload.rawText.slice(0, 300);
  }
  return fallback;
}

async function transcribeWithOpenAICompatible({ config, provider, apiKey, audio }) {
  const baseUrl = provider === 'groq' ? config.baseUrls.groq : config.baseUrls.openai;
  const model = audio.model || config.defaultTranscribeModel[provider];
  const endpoint = `${baseUrl}/audio/transcriptions`;

  const form = new FormData();
  const blob = new Blob([audio.buffer], { type: audio.mimeType });
  form.append('file', blob, audio.filename);
  form.append('model', model);

  if (audio.language && audio.language.toLowerCase() !== 'auto') {
    form.append('language', audio.language);
  }
  if (audio.prompt) {
    form.append('prompt', audio.prompt);
  }
  if (Number.isFinite(audio.temperature)) {
    form.append('temperature', String(audio.temperature));
  }
  if (audio.responseFormat) {
    form.append('response_format', audio.responseFormat);
  } else {
    form.append('response_format', 'verbose_json');
  }

  const response = await fetchWithTimeout(
    config.fetchImpl,
    endpoint,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
    },
    config.upstreamTimeoutMs
  );

  const payload = await readUpstreamJson(response);
  if (!response.ok) {
    const status = response.status >= 400 && response.status < 600 ? response.status : 502;
    throw new HttpError(
      status,
      'TRANSCRIBE_UPSTREAM_ERROR',
      extractUpstreamErrorMessage(payload, `Transcription provider (${provider}) returned HTTP ${response.status}.`)
    );
  }

  const text = typeof payload?.text === 'string'
    ? payload.text
    : (typeof payload?.rawText === 'string' ? payload.rawText : '');

  return {
    text: text.trim(),
    provider,
    model,
    language: payload?.language || audio.language || null,
    duration: typeof payload?.duration === 'number' ? payload.duration : null,
    segments: Array.isArray(payload?.segments) ? payload.segments : undefined,
  };
}

async function transcribeWithDeepgram({ config, apiKey, audio }) {
  const model = audio.model || config.defaultTranscribeModel.deepgram;
  const params = new URLSearchParams({
    model,
    smart_format: 'true',
    punctuate: 'true',
  });
  if (audio.language && audio.language.toLowerCase() !== 'auto') {
    params.set('language', audio.language);
  } else {
    params.set('detect_language', 'true');
  }

  const endpoint = `${config.baseUrls.deepgram}/listen?${params.toString()}`;
  const response = await fetchWithTimeout(
    config.fetchImpl,
    endpoint,
    {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'Content-Type': audio.mimeType || 'audio/webm',
      },
      body: audio.buffer,
    },
    config.upstreamTimeoutMs
  );

  const payload = await readUpstreamJson(response);
  if (!response.ok) {
    const status = response.status >= 400 && response.status < 600 ? response.status : 502;
    throw new HttpError(
      status,
      'TRANSCRIBE_UPSTREAM_ERROR',
      extractUpstreamErrorMessage(payload, `Deepgram returned HTTP ${response.status}.`)
    );
  }

  const alternative = payload?.results?.channels?.[0]?.alternatives?.[0];
  const transcript = typeof alternative?.transcript === 'string' ? alternative.transcript : '';
  const detectedLanguage = payload?.results?.channels?.[0]?.detected_language || audio.language || null;
  const duration = typeof payload?.metadata?.duration === 'number' ? payload.metadata.duration : null;

  return {
    text: transcript.trim(),
    provider: 'deepgram',
    model,
    language: detectedLanguage,
    duration,
  };
}

function buildCleanupPrompts(options) {
  return buildTransformPrompts({ ...options, mode: options.tone || 'default' });
}

function buildTransformPrompts(options) {
  const mode = String(options.mode || options.tone || 'cleanup').trim().toLowerCase();
  const tone = CLEANUP_TONES.has(options.tone) ? options.tone : 'default';
  const modeDirective = TRANSFORM_MODE_DIRECTIVES[mode] || TRANSFORM_MODE_DIRECTIVES.cleanup;

  const rules = [
    'You are a precision speech-to-text dictation and text transformation assistant.',
    'Transform the input text inside <transcript> tags into ready-to-use output.',
    'Return ONLY the transformed text. Do not add explanations, quotes, preambles, or markdown fences unless the target format requires structure.',
    'Preserve the speaker’s facts and intent. Never invent facts that are not supported by the source text.',
    modeDirective,
  ];

  if (options.removeFillers) {
    rules.push('Remove spoken filler words and hesitations (e.g., "um", "uh", "erm", false starts, stutters) unless essential to meaning.');
  }
  if (options.fixSelfCorrections) {
    rules.push('Resolve mid-sentence spoken self-corrections (e.g., "let us meet Tuesday, actually Wednesday" -> "let us meet Wednesday").');
  }
  if (tone !== 'default' && tone !== mode) {
    rules.push(`Target tone/style: ${tone}.`);
  }
  if (options.appName) {
    rules.push(`Destination application: ${options.appName}. Match standard formatting conventions for this app.`);
  }
  if (options.windowTitle) {
    rules.push(`Active window context: ${options.windowTitle}`);
  }
  if (options.selectedText) {
    rules.push(`Selected text context being replied to or replaced:\n${options.selectedText.slice(0, 1000)}`);
  }
  if (options.language && options.language.toLowerCase() !== 'auto') {
    rules.push(`Output language: ${options.language}.`);
  }
  if (options.dictionary.length > 0) {
    rules.push(`Preferred vocabulary / exact spellings: ${options.dictionary.join(', ')}.`);
  }
  if (options.snippets.length > 0) {
    const formattedSnippets = options.snippets
      .map((s) => `"${s.trigger}" -> "${s.replacement}"`)
      .join('; ');
    rules.push(`Expand spoken snippet triggers when clearly invoked: ${formattedSnippets}.`);
  }
  if (options.keywords && options.keywords.length > 0) {
    rules.push(`Focus keywords to incorporate accurately: ${options.keywords.join(', ')}.`);
  }
  if (options.title) {
    rules.push(`Preferred title/heading: ${options.title}`);
  }
  if (options.customPrompt) {
    rules.push(`Additional user instructions: ${options.customPrompt}`);
  }

  return {
    systemPrompt: rules.join('\n'),
    userPrompt: `<transcript>\n${options.text}\n</transcript>`,
  };
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function heuristicCleanup(text, options) {
  let result = String(text || '').trim();
  if (!result) {
    return '';
  }

  if (options.removeFillers) {
    result = result
      .replace(/(^|\s)(?:um+|uh+|erm+|hmm+)(?=[,\s.!?]|$)/gi, '$1')
      .replace(/\s+,/g, ',')
      .replace(/,\s*,+/g, ',');
  }

  for (const snippet of options.snippets || []) {
    if (snippet.trigger && typeof snippet.replacement === 'string') {
      const pattern = new RegExp(`\\b${escapeRegExp(snippet.trigger)}\\b`, 'gi');
      result = result.replace(pattern, snippet.replacement);
    }
  }

  for (const term of options.dictionary || []) {
    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi');
    result = result.replace(pattern, term);
  }

  result = result
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();

  if (result) {
    result = result.charAt(0).toUpperCase() + result.slice(1);
    if (!/[.!?]$/.test(result) && options.tone !== 'code' && options.mode !== 'code') {
      result += '.';
    }
  }

  return result;
}

function splitSentencesAndLines(text) {
  return String(text || '')
    .split(/\r?\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((part) => part.replace(/^(?:[-*•]+(?:\s+\[[xX\s]\])?)\s+/, '').trim())
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
}

function heuristicTransform(text, options = {}) {
  const cleaned = heuristicCleanup(text, options);
  if (!cleaned) {
    return '';
  }

  const mode = String(options.mode || options.tone || 'cleanup').trim().toLowerCase();
  if (mode === 'bullets' || mode === 'bullet-points' || mode === 'format-bullets') {
    const items = splitSentencesAndLines(cleaned);
    return items.map((item) => `- ${item}`).join('\n');
  }
  if (mode === 'action-items' || mode === 'extract-actions' || mode === 'tasks') {
    const items = splitSentencesAndLines(cleaned);
    return items.map((item) => `- [ ] ${item}`).join('\n');
  }
  if (mode === 'summarize' || mode === 'summary' || mode === 'concise-brief') {
    const sentences = splitSentencesAndLines(cleaned);
    return sentences.slice(0, 3).join(' ');
  }
  if (mode === 'meeting-notes' || mode === 'note' || mode === 't3-note') {
    const items = splitSentencesAndLines(cleaned);
    const summary = items.slice(0, 2).join(' ');
    const bullets = items.map((item) => `- ${item}`).join('\n');
    const heading = options.title ? `# ${options.title}\n\n` : '';
    return `${heading}## Summary\n${summary}\n\n## Key Points\n${bullets}`;
  }
  if (mode === 'structured-prompt' || mode === 'coding-task' || mode === 'engineering-task') {
    const items = splitSentencesAndLines(cleaned);
    const title = options.title || deriveTitleFromText(cleaned, 'Structured Prompt');
    const lines = [`# ${title}`, '', '## Goal', items[0] || cleaned];
    if (options.keywords && options.keywords.length > 0) {
      lines.push('', '## Keywords', ...options.keywords.map((k) => `- ${k}`));
    }
    if (items.length > 1) {
      lines.push('', '## Requirements', ...items.slice(1).map((item) => `- ${item}`));
    }
    return lines.join('\n');
  }
  if (mode === 'concise' || mode === 'shorten') {
    return cleaned
      .replace(/\b(?:basically|actually|literally|honestly)\b,?\s*/gi, '')
      .replace(/\bin order to\b/gi, 'to')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  return cleaned;
}

function pickCleanupProvider(req, config, requestedProvider, bodyApiKey) {
  if (requestedProvider) {
    return requestedProvider;
  }

  for (const candidate of ['openai', 'anthropic', 'groq']) {
    if (resolveProviderApiKey(req, config, candidate, bodyApiKey)) {
      return candidate;
    }
  }
  return '';
}

async function cleanupWithOpenAICompatible({ config, provider, apiKey, model, temperature, prompts }) {
  const baseUrl = provider === 'groq' ? config.baseUrls.groq : config.baseUrls.openai;
  const chosenModel = model || config.defaultCleanupModel[provider];
  const endpoint = `${baseUrl}/chat/completions`;

  const response = await fetchWithTimeout(
    config.fetchImpl,
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: chosenModel,
        temperature,
        messages: [
          { role: 'system', content: prompts.systemPrompt },
          { role: 'user', content: prompts.userPrompt },
        ],
      }),
    },
    config.upstreamTimeoutMs
  );

  const payload = await readUpstreamJson(response);
  if (!response.ok) {
    const status = response.status >= 400 && response.status < 600 ? response.status : 502;
    throw new HttpError(
      status,
      'CLEANUP_UPSTREAM_ERROR',
      extractUpstreamErrorMessage(payload, `Cleanup provider (${provider}) returned HTTP ${response.status}.`)
    );
  }

  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    throw new HttpError(502, 'INVALID_UPSTREAM_RESPONSE', `Provider (${provider}) returned an unexpected response shape.`);
  }

  return {
    text: content.trim(),
    provider,
    model: chosenModel,
    usage: payload.usage || undefined,
  };
}

async function cleanupWithAnthropic({ config, apiKey, model, temperature, prompts }) {
  const chosenModel = model || config.defaultCleanupModel.anthropic;
  const endpoint = `${config.baseUrls.anthropic}/messages`;

  const response = await fetchWithTimeout(
    config.fetchImpl,
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: chosenModel,
        max_tokens: 2048,
        temperature,
        system: prompts.systemPrompt,
        messages: [{ role: 'user', content: prompts.userPrompt }],
      }),
    },
    config.upstreamTimeoutMs
  );

  const payload = await readUpstreamJson(response);
  if (!response.ok) {
    const status = response.status >= 400 && response.status < 600 ? response.status : 502;
    throw new HttpError(
      status,
      'CLEANUP_UPSTREAM_ERROR',
      extractUpstreamErrorMessage(payload, `Anthropic returned HTTP ${response.status}.`)
    );
  }

  const textBlock = Array.isArray(payload?.content)
    ? payload.content.filter((block) => block?.type === 'text' && typeof block.text === 'string').map((b) => b.text).join('')
    : '';

  if (!textBlock) {
    throw new HttpError(502, 'INVALID_UPSTREAM_RESPONSE', 'Anthropic returned an empty or unexpected response shape.');
  }

  return {
    text: textBlock.trim(),
    provider: 'anthropic',
    model: chosenModel,
    usage: payload.usage || undefined,
  };
}

function atomicWriteJsonFile(filePath, data) {
  if (!filePath) {
    return;
  }
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempFile = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempFile, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
    } catch {
      // Ignore cleanup errors.
    }
    throw err;
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function deepMergeObjects(base, patch) {
  const result = isPlainObject(base) ? { ...base } : {};
  if (!isPlainObject(patch)) {
    return result;
  }
  for (const [key, val] of Object.entries(patch)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    if (isPlainObject(val) && isPlainObject(result[key])) {
      result[key] = deepMergeObjects(result[key], val);
    } else {
      result[key] = val;
    }
  }
  return result;
}

function loadJsonObjectFile(filePath, label) {
  const namespaces = new Map();
  if (!filePath) {
    return namespaces;
  }
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [key, value] of Object.entries(parsed)) {
          if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
            continue;
          }
          if (value && typeof value === 'object') {
            namespaces.set(key, value);
          }
        }
      }
    }
  } catch (err) {
    console.warn(`[${SERVICE_NAME}] Failed to load ${label} file "${filePath}": ${err.message}`);
  }
  return namespaces;
}

function createSyncStore(syncDataFile) {
  const namespaces = loadJsonObjectFile(syncDataFile, 'sync');

  function persist(nextMap = namespaces) {
    atomicWriteJsonFile(syncDataFile, Object.fromEntries(nextMap.entries()));
  }

  function defaultState() {
    return {
      version: 0,
      updatedAt: null,
      settings: {},
      dictionary: [],
      snippets: [],
      history: [],
    };
  }

  return {
    get(namespaceId) {
      return namespaces.get(namespaceId) || defaultState();
    },

    upsert(namespaceId, incoming, { mode = 'merge', expectedVersion } = {}) {
      const current = namespaces.get(namespaceId) || defaultState();
      if (expectedVersion !== undefined && expectedVersion !== null && expectedVersion !== current.version) {
        throw new HttpError(409, 'SYNC_VERSION_CONFLICT', 'Sync version mismatch; fetch latest state and retry.', {
          currentVersion: current.version,
          expectedVersion,
        });
      }

      const next = mode === 'replace' ? defaultState() : { ...current };
      if (incoming.settings && typeof incoming.settings === 'object' && !Array.isArray(incoming.settings)) {
        next.settings = mode === 'replace'
          ? deepMergeObjects({}, incoming.settings)
          : deepMergeObjects(current.settings, incoming.settings);
      }
      if (Array.isArray(incoming.dictionary)) {
        next.dictionary = incoming.dictionary.filter((item) => typeof item === 'string' && item.trim()).slice(0, 2000);
      }
      if (Array.isArray(incoming.snippets)) {
        next.snippets = incoming.snippets
          .filter((item) => item && typeof item.trigger === 'string' && typeof item.replacement === 'string')
          .slice(0, 1000);
      }
      if (Array.isArray(incoming.history)) {
        next.history = incoming.history.slice(0, 500);
      }

      next.version = current.version + 1;
      next.updatedAt = new Date().toISOString();

      const nextMap = new Map(namespaces);
      nextMap.set(namespaceId, next);
      persist(nextMap);
      namespaces.set(namespaceId, next);
      return next;
    },

    remove(namespaceId) {
      if (!namespaces.has(namespaceId)) {
        return false;
      }
      const nextMap = new Map(namespaces);
      nextMap.delete(namespaceId);
      persist(nextMap);
      namespaces.delete(namespaceId);
      return true;
    },
  };
}

/**
 * Creates a namespace-scoped, atomically persisted JSON collection store for CRUD resources.
 */
function createJsonCollectionStore(dataFile, { label, notFoundCode, normalizeRecord, sortItems }) {
  const namespaces = new Map();
  const loaded = loadJsonObjectFile(dataFile, label);
  for (const [namespaceId, items] of loaded.entries()) {
    if (Array.isArray(items)) {
      namespaces.set(namespaceId, items);
    }
  }

  function persist(nextMap = namespaces) {
    atomicWriteJsonFile(dataFile, Object.fromEntries(nextMap.entries()));
  }

  function getBucket(namespaceId) {
    return namespaces.get(namespaceId) || [];
  }

  return {
    list(namespaceId, filterFn, query = {}) {
      let items = [...getBucket(namespaceId)];
      if (typeof filterFn === 'function') {
        items = items.filter((item) => filterFn(item, query));
      }
      if (typeof sortItems === 'function') {
        items.sort(sortItems);
      }
      const total = items.length;
      const offset = Math.max(0, Number.parseInt(String(query.offset ?? '0'), 10) || 0);
      const rawLimit = Number.parseInt(String(query.limit ?? '100'), 10);
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 100;
      return {
        items: items.slice(offset, offset + limit),
        total,
        offset,
        limit,
      };
    },

    getById(namespaceId, id) {
      return getBucket(namespaceId).find((item) => item.id === id) || null;
    },

    create(namespaceId, payload) {
      const bucket = getBucket(namespaceId);
      const record = normalizeRecord(payload, null);
      if (bucket.some((item) => item.id === record.id)) {
        throw new HttpError(409, 'DUPLICATE_ID', `${label} record with id "${record.id}" already exists.`);
      }
      const nextBucket = [record, ...bucket];
      const nextMap = new Map(namespaces);
      nextMap.set(namespaceId, nextBucket);
      persist(nextMap);
      namespaces.set(namespaceId, nextBucket);
      return record;
    },

    update(namespaceId, id, payload, { mode = 'patch' } = {}) {
      const bucket = getBucket(namespaceId);
      const index = bucket.findIndex((item) => item.id === id);
      if (index === -1) {
        throw new HttpError(404, notFoundCode, `${label} record "${id}" not found.`);
      }
      const existing = bucket[index];
      const updated = normalizeRecord(payload, existing, { mode });
      const nextBucket = [...bucket];
      nextBucket[index] = updated;
      const nextMap = new Map(namespaces);
      nextMap.set(namespaceId, nextBucket);
      persist(nextMap);
      namespaces.set(namespaceId, nextBucket);
      return updated;
    },

    remove(namespaceId, id) {
      const bucket = getBucket(namespaceId);
      const nextBucket = bucket.filter((item) => item.id !== id);
      if (nextBucket.length === bucket.length) {
        throw new HttpError(404, notFoundCode, `${label} record "${id}" not found.`);
      }
      const nextMap = new Map(namespaces);
      nextMap.set(namespaceId, nextBucket);
      persist(nextMap);
      namespaces.set(namespaceId, nextBucket);
      return true;
    },
  };
}

function normalizeStringArray(value, limit = 100) {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set();
  const out = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      continue;
    }
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}

function normalizeOptionalObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
}

function normalizeNonNegativeNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function deriveTitleFromText(text, fallback) {
  const firstLine = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, '').trim())
    .find(Boolean);
  if (!firstLine) {
    return fallback;
  }
  return firstLine.length > 80 ? `${firstLine.slice(0, 77).trimEnd()}...` : firstLine;
}

function deriveTranscriptFromSegments(segments) {
  if (!Array.isArray(segments) || segments.length === 0) {
    return '';
  }
  return segments
    .map((seg) => {
      if (typeof seg === 'string') return seg.trim();
      if (!seg || typeof seg !== 'object') return '';
      const text = typeof seg.text === 'string' ? seg.text.trim() : '';
      if (!text) return '';
      const speaker = typeof seg.speakerLabel === 'string'
        ? seg.speakerLabel.trim()
        : (typeof seg.speaker === 'string' ? seg.speaker.trim() : '');
      return speaker ? `${speaker}: ${text}` : text;
    })
    .filter(Boolean)
    .join('\n');
}

function normalizeCallRecord(input, existing = null, { mode = 'patch' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'INVALID_REQUEST_BODY', 'Request body must be a JSON object.');
  }

  const now = new Date().toISOString();
  const base = existing && mode === 'patch' ? existing : {};
  const id = existing ? existing.id : (typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID());

  const segments = input.segments !== undefined
    ? (Array.isArray(input.segments) ? input.segments.slice(0, 5000) : [])
    : (Array.isArray(base.segments) ? base.segments : []);

  const incomingTranscript = input.transcript ?? input.fullText ?? input.rawText;
  const transcript = incomingTranscript !== undefined
    ? String(incomingTranscript ?? '')
    : (base.transcript || deriveTranscriptFromSegments(segments));
  const rawTitle = input.title !== undefined ? String(input.title ?? '').trim() : base.title;
  const title = rawTitle || deriveTitleFromText(transcript || deriveTranscriptFromSegments(segments), 'Untitled Call');

  const durationMs = input.durationMs !== undefined
    ? normalizeNonNegativeNumber(input.durationMs, 0)
    : (input.durationSeconds !== undefined
      ? Math.round(normalizeNonNegativeNumber(input.durationSeconds, 0) * 1000)
      : (input.duration !== undefined
        ? normalizeNonNegativeNumber(input.duration, 0)
        : (base.durationMs ?? 0)));

  const participants = input.participants !== undefined
    ? (Array.isArray(input.participants) ? input.participants.slice(0, 100) : [])
    : (Array.isArray(base.participants) ? base.participants : []);

  const actionItems = input.actionItems !== undefined
    ? (Array.isArray(input.actionItems) ? input.actionItems.slice(0, 200) : [])
    : (Array.isArray(base.actionItems) ? base.actionItems : []);

  const keyPoints = input.keyPoints !== undefined
    ? normalizeStringArray(input.keyPoints, 200)
    : (base.keyPoints || []);

  const decisions = input.decisions !== undefined
    ? normalizeStringArray(input.decisions, 200)
    : (base.decisions || []);

  return {
    id,
    title,
    status: typeof input.status === 'string' && input.status.trim()
      ? input.status.trim().toLowerCase()
      : (base.status || 'completed'),
    platform: input.platform !== undefined ? String(input.platform ?? '').trim() : (base.platform || 'other'),
    audioSource: input.audioSource !== undefined ? String(input.audioSource ?? '').trim() : (base.audioSource || 'microphone'),
    startedAt: input.startedAt !== undefined
      ? (typeof input.startedAt === 'number' ? new Date(input.startedAt).toISOString() : (String(input.startedAt ?? '').trim() || now))
      : (existing?.startedAt || now),
    endedAt: input.endedAt !== undefined
      ? (typeof input.endedAt === 'number'
        ? new Date(input.endedAt).toISOString()
        : (typeof input.endedAt === 'string' && input.endedAt.trim() ? input.endedAt.trim() : null))
      : (base.endedAt ?? null),
    durationMs,
    participants,
    transcript,
    segments,
    summary: input.summary !== undefined ? String(input.summary ?? '') : (base.summary ?? ''),
    keyPoints,
    decisions,
    actionItems,
    notes: input.notes !== undefined ? String(input.notes ?? '') : (base.notes ?? ''),
    tags: input.tags !== undefined ? normalizeStringArray(input.tags) : (base.tags || []),
    provider: input.provider !== undefined ? String(input.provider ?? '').trim() : (base.provider ?? ''),
    model: input.model !== undefined ? String(input.model ?? '').trim() : (base.model ?? ''),
    language: input.language !== undefined ? String(input.language ?? '').trim() : (base.language ?? ''),
    metadata: input.metadata !== undefined ? normalizeOptionalObject(input.metadata) : (base.metadata || {}),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

function filterCallRecord(call, query) {
  const search = String(query.search ?? query.q ?? '').trim().toLowerCase();
  if (search) {
    const haystack = [
      call.title,
      call.transcript,
      call.summary,
      call.notes,
      ...(call.tags || []),
      ...(Array.isArray(call.participants) ? call.participants.map((p) => (typeof p === 'string' ? p : p?.name || '')) : []),
    ]
      .join('\n')
      .toLowerCase();
    if (!haystack.includes(search)) {
      return false;
    }
  }
  const status = String(query.status ?? '').trim().toLowerCase();
  if (status && call.status !== status) {
    return false;
  }
  const tag = String(query.tag ?? '').trim().toLowerCase();
  if (tag && !(call.tags || []).some((t) => t.toLowerCase() === tag)) {
    return false;
  }
  return true;
}

function normalizeT3NoteRecord(input, existing = null, { mode = 'patch' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'INVALID_REQUEST_BODY', 'Request body must be a JSON object.');
  }

  const now = new Date().toISOString();
  const base = existing && mode === 'patch' ? existing : {};
  const id = existing ? existing.id : (typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID());

  const incomingContent = input.content ?? input.body ?? input.text ?? input.markdown ?? input.polishedPrompt;
  const content = incomingContent !== undefined ? String(incomingContent ?? '') : (base.content ?? '');
  const incomingTranscript = input.rawTranscript ?? input.transcript ?? input.rawText;
  const rawTranscript = incomingTranscript !== undefined ? String(incomingTranscript ?? '') : (base.rawTranscript ?? '');
  const rawTitle = input.title !== undefined ? String(input.title ?? '').trim() : base.title;
  const title = rawTitle || deriveTitleFromText(content || rawTranscript, 'Untitled Note');

  const incomingFolder = input.folder ?? input.category;
  const folder = incomingFolder !== undefined ? String(incomingFolder ?? '').trim() : (base.folder ?? '');
  const incomingCallId = input.callId !== undefined ? input.callId : input.callRecordingId;
  const callId = incomingCallId !== undefined
    ? (typeof incomingCallId === 'string' && incomingCallId.trim() ? incomingCallId.trim() : null)
    : (base.callId ?? null);

  return {
    id,
    title,
    content,
    rawTranscript,
    summary: input.summary !== undefined ? String(input.summary ?? '') : (base.summary ?? ''),
    kind: input.kind !== undefined ? String(input.kind ?? '').trim() : (base.kind || 'note'),
    priority: input.priority !== undefined ? String(input.priority ?? '').trim() : (base.priority || 'normal'),
    tags: input.tags !== undefined ? normalizeStringArray(input.tags) : (base.tags || []),
    keywords: input.keywords !== undefined ? normalizeStringArray(input.keywords) : (base.keywords || []),
    folder,
    channel: input.channel !== undefined ? String(input.channel ?? '').trim() : (base.channel || ''),
    project: input.project !== undefined
      ? (typeof input.project === 'string' && input.project.trim() ? input.project.trim() : null)
      : (base.project ?? null),
    threadId: input.threadId !== undefined
      ? (typeof input.threadId === 'string' && input.threadId.trim() ? input.threadId.trim() : null)
      : (base.threadId ?? null),
    author: input.author !== undefined ? String(input.author ?? '').trim() : (base.author || ''),
    format: input.format !== undefined ? String(input.format ?? '').trim() : (base.format || ''),
    tone: input.tone !== undefined ? String(input.tone ?? '').trim() : (base.tone || ''),
    pinned: input.pinned !== undefined ? Boolean(input.pinned) : Boolean(base.pinned),
    archived: input.archived !== undefined ? Boolean(input.archived) : Boolean(base.archived),
    source: input.source !== undefined ? String(input.source ?? '').trim() : (base.source || 't3'),
    callId,
    metadata: input.metadata !== undefined ? normalizeOptionalObject(input.metadata) : (base.metadata || {}),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

function filterT3NoteRecord(note, query) {
  const search = String(query.search ?? query.q ?? '').trim().toLowerCase();
  if (search) {
    const haystack = [
      note.title,
      note.content,
      note.rawTranscript,
      note.summary,
      note.folder,
      note.channel,
      note.project,
      ...(note.tags || []),
      ...(note.keywords || []),
    ]
      .join('\n')
      .toLowerCase();
    if (!haystack.includes(search)) {
      return false;
    }
  }
  const tag = String(query.tag ?? '').trim().toLowerCase();
  if (tag && !(note.tags || []).some((t) => t.toLowerCase() === tag)) {
    return false;
  }
  const folder = String(query.folder ?? query.category ?? '').trim().toLowerCase();
  if (folder && (note.folder || '').toLowerCase() !== folder) {
    return false;
  }
  const kind = String(query.kind ?? '').trim().toLowerCase();
  if (kind && (note.kind || '').toLowerCase() !== kind) {
    return false;
  }
  const channel = String(query.channel ?? '').trim().toLowerCase();
  if (channel && (note.channel || '').toLowerCase() !== channel) {
    return false;
  }
  const project = String(query.project ?? '').trim();
  if (project && note.project !== project) {
    return false;
  }
  if (query.pinned !== undefined && query.pinned !== '') {
    const wantPinned = String(query.pinned).toLowerCase() === 'true';
    if (Boolean(note.pinned) !== wantPinned) {
      return false;
    }
  }
  if (query.archived !== undefined && query.archived !== '') {
    const wantArchived = String(query.archived).toLowerCase() === 'true';
    if (Boolean(note.archived) !== wantArchived) {
      return false;
    }
  }
  const callId = String(query.callId ?? query.callRecordingId ?? '').trim();
  if (callId && note.callId !== callId) {
    return false;
  }
  return true;
}

function sortByUpdatedDesc(a, b) {
  return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
}

function sortT3Notes(a, b) {
  if (Boolean(a.pinned) !== Boolean(b.pinned)) {
    return a.pinned ? -1 : 1;
  }
  return sortByUpdatedDesc(a, b);
}

function resolveSyncNamespace(req) {
  const syncKey = typeof req.headers['x-sync-key'] === 'string' ? req.headers['x-sync-key'].trim() : '';
  if (!syncKey) {
    return 'default';
  }
  return crypto.createHash('sha256').update(syncKey).digest('hex').slice(0, 32);
}

function normalizeTextRequest(body, { defaultMode = 'default', allowTextAliases = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'INVALID_REQUEST_BODY', 'Request body must be a JSON object.');
  }
  const rawText = allowTextAliases
    ? (body.text ?? body.transcript ?? body.input ?? body.content)
    : body.text;
  if (typeof rawText !== 'string') {
    throw new HttpError(400, 'MISSING_TEXT', 'Field "text" must be a string.');
  }

  const dictionary = Array.isArray(body.dictionary)
    ? body.dictionary.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim()).slice(0, 500)
    : [];

  const snippets = Array.isArray(body.snippets)
    ? body.snippets
        .filter((s) => s && typeof s.trigger === 'string' && typeof s.replacement === 'string')
        .map((s) => ({ trigger: s.trigger.trim(), replacement: s.replacement }))
        .filter((s) => s.trigger)
        .slice(0, 200)
    : [];

  const rawTemp = body.temperature;
  const hasNumericTemp =
    rawTemp !== undefined &&
    rawTemp !== null &&
    rawTemp !== '' &&
    typeof rawTemp !== 'boolean' &&
    Number.isFinite(Number(rawTemp));
  const temperature = hasNumericTemp
    ? Math.min(1, Math.max(0, Number(rawTemp)))
    : 0.1;

  const rawTone = body.tone ?? body.style;
  const tone = typeof rawTone === 'string' && rawTone.trim() ? rawTone.trim().toLowerCase() : 'default';
  const rawMode = body.mode ?? body.preset ?? body.action ?? body.transform ?? body.format ?? rawTone;
  const mode = typeof rawMode === 'string' && rawMode.trim() ? rawMode.trim().toLowerCase() : defaultMode;

  const keywords = Array.isArray(body.keywords)
    ? normalizeStringArray(body.keywords, 64)
    : (typeof body.keywords === 'string'
      ? normalizeStringArray(body.keywords.split(/[\n,;|]+/), 64)
      : []);

  return {
    text: rawText,
    mode,
    tone,
    title: typeof body.title === 'string' ? body.title.trim() : '',
    keywords,
    appName: typeof (body.appName ?? body.activeApp) === 'string' ? String(body.appName ?? body.activeApp).trim() : '',
    windowTitle: typeof (body.windowTitle ?? body.appContext) === 'string' ? String(body.windowTitle ?? body.appContext).trim() : '',
    selectedText: typeof body.selectedText === 'string' ? body.selectedText : '',
    language: typeof (body.language ?? body.targetLanguage) === 'string' ? String(body.language ?? body.targetLanguage).trim() : '',
    customPrompt: typeof (body.customPrompt ?? body.customInstructions ?? body.instructions ?? body.prompt) === 'string'
      ? String(body.customPrompt ?? body.customInstructions ?? body.instructions ?? body.prompt).trim()
      : '',
    removeFillers: body.removeFillers !== false,
    fixSelfCorrections: body.fixSelfCorrections !== false,
    allowFallback: body.allowFallback === undefined ? undefined : body.allowFallback === true,
    provider: typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '',
    model: typeof body.model === 'string' ? body.model.trim() : '',
    bodyApiKey: typeof body.apiKey === 'string' ? body.apiKey.trim() : '',
    temperature,
    dictionary,
    snippets,
  };
}

function normalizeCleanupRequest(body) {
  return normalizeTextRequest(body, { defaultMode: 'default', allowTextAliases: false });
}

async function runTextTransformation({ req, config, options, prompts, heuristicFn, defaultAutoFallback = false }) {
  if (!options.text.trim()) {
    return {
      text: '',
      rawText: options.text,
      changed: false,
      provider: 'none',
      model: null,
      fallback: false,
    };
  }

  const requestedProvider = options.provider;
  if (requestedProvider === 'heuristic' || requestedProvider === 'local') {
    const transformed = heuristicFn(options.text, options);
    return {
      text: transformed,
      rawText: options.text,
      changed: transformed !== options.text,
      provider: 'heuristic',
      model: 'rule-based-v1',
      fallback: false,
    };
  }

  const supported = new Set(['openai', 'anthropic', 'groq']);
  if (requestedProvider && !supported.has(requestedProvider)) {
    throw new HttpError(
      400,
      'UNSUPPORTED_PROVIDER',
      `Unsupported provider "${requestedProvider}". Supported providers: openai, anthropic, groq, heuristic.`
    );
  }

  const provider = pickCleanupProvider(req, config, requestedProvider, options.bodyApiKey);
  if (!provider) {
    const shouldFallback = options.allowFallback === true ||
      config.allowHeuristicFallback ||
      (defaultAutoFallback && !requestedProvider && options.allowFallback !== false);

    if (shouldFallback) {
      const transformed = heuristicFn(options.text, options);
      return {
        text: transformed,
        rawText: options.text,
        changed: transformed !== options.text,
        provider: 'heuristic',
        model: 'rule-based-v1',
        fallback: true,
      };
    }

    throw new HttpError(
      401,
      'MISSING_API_KEY',
      'No LLM API key configured. Supply X-API-Key, OPENAI_API_KEY, ANTHROPIC_API_KEY, or GROQ_API_KEY (or set provider: "heuristic").'
    );
  }

  const apiKey = resolveProviderApiKey(req, config, provider, options.bodyApiKey);
  if (!apiKey) {
    throw new HttpError(
      401,
      'MISSING_API_KEY',
      `Missing API key for provider "${provider}".`
    );
  }

  const result = provider === 'anthropic'
    ? await cleanupWithAnthropic({
        config,
        apiKey,
        model: options.model,
        temperature: options.temperature,
        prompts,
      })
    : await cleanupWithOpenAICompatible({
        config,
        provider,
        apiKey,
        model: options.model,
        temperature: options.temperature,
        prompts,
      });

  return {
    text: result.text,
    rawText: options.text,
    changed: result.text !== options.text,
    provider: result.provider,
    model: result.model,
    fallback: false,
    usage: result.usage,
  };
}

function resolveDistWebIndex(distWebDir) {
  if (!distWebDir) {
    return null;
  }
  const candidates = [
    path.join(distWebDir, 'index.html'),
    path.join(distWebDir, 'hub', 'index.html'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // Ignore inaccessible dist-web paths.
    }
  }
  return null;
}

const installerHashCache = new Map();
const MAX_INSTALLER_HASH_CACHE_ENTRIES = 32;

function computeFileSha256Async(filePath, cacheKey) {
  const cached = installerHashCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (installerHashCache.size >= MAX_INSTALLER_HASH_CACHE_ENTRIES) {
    const oldestKey = installerHashCache.keys().next().value;
    if (oldestKey !== undefined) {
      installerHashCache.delete(oldestKey);
    }
  }

  const hashPromise = new Promise((resolve) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => {
      hash.update(chunk);
    });
    stream.on('end', () => {
      resolve(hash.digest('hex'));
    });
    stream.on('error', () => {
      installerHashCache.delete(cacheKey);
      resolve(null);
    });
  });

  installerHashCache.set(cacheKey, hashPromise);
  return hashPromise;
}

function formatBytesHuman(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${kb.toFixed(1)} KB`;
}

function findLatestMacDmg(releaseDir, explicitDmgPath) {
  if (explicitDmgPath) {
    const resolved = path.resolve(explicitDmgPath);
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
      }
    } catch {
      // Fall through to scanning releaseDir.
    }
  }
  if (!releaseDir) {
    return null;
  }
  try {
    if (!fs.existsSync(releaseDir)) {
      return null;
    }
    const found = [];
    const stack = [releaseDir];
    while (stack.length > 0) {
      const current = stack.pop();
      const entries = fs.readdirSync(current, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'mac-arm64' && entry.name !== 'mac' && !entry.name.endsWith('.app')) {
            stack.push(full);
          }
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.dmg')) {
          const stat = fs.statSync(full);
          found.push({ path: full, mtimeMs: stat.mtimeMs, size: stat.size });
        }
      }
    }
    if (found.length === 0) return null;
    found.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return found[0].path;
  } catch {
    return null;
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHref(rawUrl, fallback = '/download/mac?raw=1') {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) return fallback;
  if (candidate.startsWith('/') && !candidate.startsWith('//')) {
    return candidate;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fall through to fallback.
  }
  return fallback;
}

function safeDecodeFilename(rawName, fallback) {
  try {
    const decoded = decodeURIComponent(rawName);
    return decoded || fallback;
  } catch {
    return rawName || fallback;
  }
}

function resolveMacInstallerInfo(
  releaseDir,
  explicitDmgPath,
  { fallbackUrl = '', fallbackSizeBytes = 0, fallbackSha256 = null } = {}
) {
  const defaultDmgName = `Open-Flow-${SERVICE_VERSION}-arm64.dmg`;
  const filePath = findLatestMacDmg(releaseDir, explicitDmgPath);
  if (!filePath) {
    if (fallbackUrl) {
      const urlFilename = safeDecodeFilename(
        fallbackUrl.split('/').pop() || defaultDmgName,
        defaultDmgName
      );
      const versionMatch = urlFilename.match(/(\d+\.\d+\.\d+)/);
      const archMatch = urlFilename.match(/(arm64|x64|universal)/i);
      return {
        available: true,
        filename: urlFilename,
        downloadFilename: urlFilename.replace(/[^A-Za-z0-9._-]+/g, '-'),
        version: versionMatch ? versionMatch[1] : SERVICE_VERSION,
        arch: archMatch ? archMatch[1].toLowerCase() : 'arm64',
        platform: 'darwin',
        sizeBytes: fallbackSizeBytes,
        sizeFormatted: fallbackSizeBytes > 0 ? formatBytesHuman(fallbackSizeBytes) : 'Apple Silicon DMG',
        signed: 'developer',
        sha256: fallbackSha256,
        downloadUrl: '/download/mac',
        remoteUrl: fallbackUrl,
        filePath: null,
      };
    }
    return {
      available: false,
      filename: defaultDmgName,
      version: SERVICE_VERSION,
      arch: 'arm64',
      platform: 'darwin',
      sizeBytes: 0,
      sizeFormatted: null,
      signed: 'developer',
      sha256: null,
      downloadUrl: '/download/mac',
      filePath: null,
    };
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return {
      available: false,
      filename: defaultDmgName,
      version: SERVICE_VERSION,
      arch: 'arm64',
      platform: 'darwin',
      sizeBytes: 0,
      sizeFormatted: null,
      signed: 'developer',
      sha256: null,
      downloadUrl: '/download/mac',
      filePath: null,
    };
  }

  const rawName = path.basename(filePath);
  const versionMatch = rawName.match(/(\d+\.\d+\.\d+)/);
  const archMatch = rawName.match(/(arm64|x64|universal)/i);

  return {
    available: true,
    filename: rawName,
    downloadFilename: rawName.replace(/[^A-Za-z0-9._-]+/g, '-'),
    version: versionMatch ? versionMatch[1] : SERVICE_VERSION,
    arch: archMatch ? archMatch[1].toLowerCase() : 'arm64',
    platform: 'darwin',
    sizeBytes: stat.size,
    sizeFormatted: formatBytesHuman(stat.size),
    signed: 'developer',
    sha256: null,
    updatedAt: new Date(stat.mtimeMs).toISOString(),
    downloadUrl: '/download/mac',
    filePath,
    _cacheKey: `${filePath}:${stat.size}:${stat.mtimeMs}`,
  };
}

async function resolveMacInstallerInfoAsync(
  releaseDir,
  explicitDmgPath,
  { computeSha256 = false, fallbackUrl = '', fallbackSizeBytes = 0, fallbackSha256 = null } = {}
) {
  const info = resolveMacInstallerInfo(releaseDir, explicitDmgPath, {
    fallbackUrl,
    fallbackSizeBytes,
    fallbackSha256,
  });
  const { _cacheKey, ...cleanInfo } = info;
  if (computeSha256 && cleanInfo.available && cleanInfo.filePath && !cleanInfo.sha256 && _cacheKey) {
    cleanInfo.sha256 = await computeFileSha256Async(cleanInfo.filePath, _cacheKey);
  }
  return cleanInfo;
}

function createOnboardingStore(dataFile) {
  const namespaces = new Map();

  function loadFromDisk() {
    if (!dataFile) return;
    try {
      if (!fs.existsSync(dataFile)) return;
      const raw = fs.readFileSync(dataFile, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [ns, value] of Object.entries(parsed)) {
          if (value && typeof value === 'object') {
            namespaces.set(ns, value);
          }
        }
      }
    } catch {
      // Ignore corrupt/missing onboarding persistence file on boot.
    }
  }

  function persistToDisk() {
    if (!dataFile) return;
    const dir = path.dirname(dataFile);
    fs.mkdirSync(dir, { recursive: true });
    const serialized = JSON.stringify(Object.fromEntries(namespaces.entries()), null, 2);
    const tmpFile = `${dataFile}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(tmpFile, serialized, 'utf8');
      fs.renameSync(tmpFile, dataFile);
    } catch (err) {
      try {
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      } catch {
        // Ignore cleanup errors.
      }
      throw err;
    }
  }

  loadFromDisk();

  function sanitizeText(val, maxLen) {
    if (typeof val !== 'string') return '';
    return val.trim().slice(0, maxLen);
  }

  return {
    get(namespaceId) {
      return namespaces.get(namespaceId) ?? {
        completed: false,
        lastStep: 'permissions',
        account: null,
        setupId: null,
        updatedAt: null,
      };
    },
    save(namespaceId, body) {
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new HttpError(400, 'INVALID_ONBOARDING_PAYLOAD', 'Onboarding payload must be a JSON object.');
      }
      const prev = namespaces.get(namespaceId) ?? {};
      const rawAccount = body.account && typeof body.account === 'object' && !Array.isArray(body.account)
        ? body.account
        : null;
      const email = rawAccount ? sanitizeText(rawAccount.email, 200) : '';
      if (rawAccount && email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new HttpError(400, 'INVALID_EMAIL', 'Please provide a valid email address.');
      }

      const validSteps = new Set([
        'permissions',
        'shortcut',
        'test',
        'ready',
        'account',
        'profile',
        'engine',
        'install',
      ]);
      const lastStep = validSteps.has(body.lastStep) ? body.lastStep : (prev.lastStep || 'permissions');

      const account = rawAccount
        ? {
            fullName: sanitizeText(rawAccount.fullName, 120),
            email,
            workspaceName: sanitizeText(rawAccount.workspaceName, 120),
            teamSize: sanitizeText(rawAccount.teamSize, 40),
            role: sanitizeText(rawAccount.role, 80),
            useCases: Array.isArray(rawAccount.useCases)
              ? rawAccount.useCases
                  .filter((u) => typeof u === 'string' && u.trim())
                  .map((u) => u.trim().slice(0, 60))
                  .slice(0, 10)
              : [],
            authMode: rawAccount.authMode === 'login' ? 'login' : 'signup',
            createdAt: typeof rawAccount.createdAt === 'number' && Number.isFinite(rawAccount.createdAt)
              ? rawAccount.createdAt
              : Date.now(),
          }
        : (prev.account ?? null);

      const hasValidTestWpm =
        typeof body.testWpm === 'number' &&
        Number.isFinite(body.testWpm) &&
        body.testWpm >= 0 &&
        body.testWpm <= 1000;
      const testWpm = hasValidTestWpm
        ? Math.round(body.testWpm)
        : (typeof prev.testWpm === 'number' && Number.isFinite(prev.testWpm) ? prev.testWpm : undefined);

      const testedTranscript =
        typeof body.testedTranscript === 'string'
          ? sanitizeText(body.testedTranscript, 2000)
          : (typeof prev.testedTranscript === 'string' ? prev.testedTranscript : undefined);

      const nowIso = new Date().toISOString();
      const record = {
        setupId: prev.setupId || `of_${crypto.randomBytes(6).toString('hex')}`,
        completed: typeof body.completed === 'boolean' ? body.completed : Boolean(prev.completed),
        completedAt: body.completed === true ? (prev.completedAt || nowIso) : (prev.completedAt ?? null),
        lastStep,
        skipped: typeof body.skipped === 'boolean' ? body.skipped : Boolean(prev.skipped),
        account,
        macAppInstalled: typeof body.macAppInstalled === 'boolean' ? body.macAppInstalled : Boolean(prev.macAppInstalled),
        micVerified: typeof body.micVerified === 'boolean' ? body.micVerified : Boolean(prev.micVerified),
        hotkeyVerified: typeof body.hotkeyVerified === 'boolean' ? body.hotkeyVerified : Boolean(prev.hotkeyVerified),
        mouseVerified: typeof body.mouseVerified === 'boolean' ? body.mouseVerified : Boolean(prev.mouseVerified),
        installerDownloaded: typeof body.installerDownloaded === 'boolean' ? body.installerDownloaded : Boolean(prev.installerDownloaded),
        ...(testWpm !== undefined ? { testWpm } : {}),
        ...(testedTranscript !== undefined ? { testedTranscript } : {}),
        updatedAt: nowIso,
      };

      namespaces.set(namespaceId, record);
      persistToDisk();
      return record;
    },
    remove(namespaceId) {
      const deleted = namespaces.delete(namespaceId);
      if (deleted) persistToDisk();
      return deleted;
    },
  };
}

function registerCollectionRoutes(app, basePath, store, { itemKey, listKey, filterFn }) {
  const jsonParser = express.json({ limit: DEFAULT_MAX_COLLECTION_BYTES });

  app.get(basePath, (req, res, next) => {
    try {
      const namespaceId = resolveSyncNamespace(req);
      const result = store.list(namespaceId, filterFn, req.query || {});
      return res.status(200).json({
        [listKey]: result.items,
        total: result.total,
        offset: result.offset,
        limit: result.limit,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.get(`${basePath}/:id`, (req, res, next) => {
    try {
      const namespaceId = resolveSyncNamespace(req);
      const record = store.getById(namespaceId, req.params.id);
      if (!record) {
        throw new HttpError(404, `${itemKey.toUpperCase()}_NOT_FOUND`, `${itemKey} "${req.params.id}" not found.`);
      }
      return res.status(200).json(record);
    } catch (err) {
      return next(err);
    }
  });

  app.post(basePath, jsonParser, (req, res, next) => {
    try {
      const namespaceId = resolveSyncNamespace(req);
      const created = store.create(namespaceId, req.body);
      return res.status(201).json(created);
    } catch (err) {
      return next(err);
    }
  });

  const handleUpdate = (mode) => [
    jsonParser,
    (req, res, next) => {
      try {
        const namespaceId = resolveSyncNamespace(req);
        const updated = store.update(namespaceId, req.params.id, req.body, { mode });
        return res.status(200).json(updated);
      } catch (err) {
        return next(err);
      }
    },
  ];

  app.put(`${basePath}/:id`, ...handleUpdate('replace'));
  app.patch(`${basePath}/:id`, ...handleUpdate('patch'));

  app.delete(`${basePath}/:id`, (req, res, next) => {
    try {
      const namespaceId = resolveSyncNamespace(req);
      store.remove(namespaceId, req.params.id);
      return res.status(200).json({ deleted: true, id: req.params.id });
    } catch (err) {
      return next(err);
    }
  });
}

function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const syncStore = createSyncStore(config.syncDataFile);
  const onboardingStore = createOnboardingStore(config.onboardingDataFile);
  const callsStore = createJsonCollectionStore(config.callsDataFile, {
    label: 'calls',
    notFoundCode: 'CALL_NOT_FOUND',
    normalizeRecord: normalizeCallRecord,
    sortItems: sortByUpdatedDesc,
  });
  const t3NotesStore = createJsonCollectionStore(config.t3NotesDataFile, {
    label: 't3-notes',
    notFoundCode: 'NOTE_NOT_FOUND',
    normalizeRecord: normalizeT3NoteRecord,
    sortItems: sortT3Notes,
  });

  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(createSecurityHeadersMiddleware());
  app.use(createCorsMiddleware(config.corsOrigin));
  app.use(createRateLimiter({ windowMs: config.rateLimitWindowMs, max: config.rateLimitMax }));

  function handleHealth(_req, res) {
    return res.status(200).json({
      status: 'ok',
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      timestamp: new Date().toISOString(),
      capabilities: {
        transcribe: true,
        cleanup: true,
        transform: true,
        calls: true,
        t3Notes: true,
        sync: true,
        onboarding: true,
        macInstaller: resolveMacInstallerInfo(config.releaseDir, config.macDmgPath, {
          fallbackUrl: config.macDmgFallbackUrl,
          fallbackSizeBytes: config.macDmgFallbackSizeBytes,
          fallbackSha256: config.macDmgFallbackSha256,
        }).available,
        staticWeb: Boolean(resolveDistWebIndex(config.distWebDir)),
      },
      providers: {
        openai: Boolean(config.apiKeys.openai),
        groq: Boolean(config.apiKeys.groq),
        anthropic: Boolean(config.apiKeys.anthropic),
        deepgram: Boolean(config.apiKeys.deepgram),
      },
    });
  }

  app.get('/health', handleHealth);
  app.get('/api/health', handleHealth);

  function renderShareDownloadPage(info) {
    const hrefUrl = sanitizeHref(info.remoteUrl || '/download/mac?raw=1');
    const safeUrl = escapeHtml(hrefUrl);
    const safeVersion = escapeHtml(info.version || SERVICE_VERSION);
    const safeSize = escapeHtml(info.sizeFormatted || 'Apple Silicon DMG');
    const safeFilename = escapeHtml(info.downloadFilename || `Open-Flow-${SERVICE_VERSION}-arm64.dmg`);
    const ctaBlock = info.available
      ? `<a class="cta" href="${safeUrl}" rel="noopener noreferrer">Download for Mac (v${safeVersion})</a>
    <div class="meta">${safeFilename} · ${safeSize} · Apple Silicon (M1, M2, M3, M4)</div>`
      : `<div class="cta is-disabled" role="status">Mac installer is updating — please refresh in a moment</div>
    <div class="meta">Open Flow v${safeVersion} · Apple Silicon (M1, M2, M3, M4)</div>`;
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Download Open Flow for Mac</title>
  <meta name="description" content="Talk instead of typing on your Mac. Fast, private, 100% on-device voice dictation — no account or API key needed." />
  <meta property="og:title" content="Open Flow for Mac — Fast, Private Voice Typing" />
  <meta property="og:description" content="Download Open Flow (v${safeVersion}) for Apple Silicon Mac. 100% local voice typing with zero setup hassle." />
  <style>
    :root{--bg:#090802;--card:#121210;--border:rgba(255,255,255,.1);--ink:#f5f5f2;--muted:#a3a39e;--mint:#c2eae0;--green:#2ce890}
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(640px circle at 50% 10%,rgba(194,234,224,.10),transparent 65%),var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Inter","SF Pro Text",sans-serif;-webkit-font-smoothing:antialiased}
    .card{width:100%;max-width:480px;padding:34px 30px;border-radius:20px;background:var(--card);border:1px solid var(--border);box-shadow:0 24px 70px rgba(0,0,0,.6)}
    .brand{display:inline-flex;align-items:center;gap:10px;margin-bottom:18px;font-size:15px;font-weight:600;letter-spacing:-.01em}
    .logo{width:28px;height:28px;border-radius:8px;background:var(--mint);color:var(--bg);display:grid;place-items:center;font-weight:700;font-size:14px}
    .pill{display:inline-flex;align-items:center;gap:7px;padding:5px 11px;border-radius:999px;background:rgba(44,232,144,.1);border:1px solid rgba(44,232,144,.25);color:var(--green);font-size:12px;font-weight:500;margin-bottom:16px}
    .dot{width:7px;height:7px;border-radius:999px;background:var(--green)}
    h1{margin:0 0 8px;font-size:26px;font-weight:600;letter-spacing:-.02em;line-height:1.2}
    .sub{margin:0 0 24px;color:var(--muted);font-size:14.5px;line-height:1.5}
    .cta{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:14px 20px;border-radius:12px;background:var(--mint);color:var(--bg);text-decoration:none;font-weight:600;font-size:15px;transition:transform .12s ease,opacity .12s ease}
    .cta:hover{opacity:.94;transform:translateY(-1px)}
    .cta.is-disabled{background:rgba(255,255,255,.08);color:var(--muted);cursor:default}
    .cta.is-disabled:hover{opacity:1;transform:none}
    .meta{margin-top:10px;text-align:center;font-size:12px;color:#82827c}
    .steps{margin:26px 0 0;padding:20px 0 0;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:14px}
    .steps-title{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:#82827c;margin:0}
    .step{display:flex;gap:12px;align-items:flex-start;font-size:13.5px;line-height:1.5;color:#d6d6d0}
    .num{width:22px;height:22px;border-radius:999px;background:rgba(194,234,224,.12);border:1px solid rgba(194,234,224,.28);color:var(--mint);display:grid;place-items:center;font-size:12px;font-weight:600;flex-shrink:0;margin-top:1px}
    .step strong{color:var(--ink);font-weight:600}
    .tip{display:block;margin-top:4px;font-size:12.5px;color:var(--muted)}
    .foot{margin-top:22px;padding-top:16px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#82827c;gap:12px;flex-wrap:wrap}
    .foot a{color:var(--mint);text-decoration:none}
    .foot a:hover{text-decoration:underline}
  </style>
</head>
<body>
  <main class="card">
    <div class="brand"><span class="logo">|||</span><span>Open Flow</span></div>
    <div><span class="pill"><span class="dot"></span>100% Private on Your Mac · Free · No API Key</span></div>
    <h1>Download Open Flow for Mac</h1>
    <p class="sub">Hold a key, talk naturally, and let go — clean text appears right where you&rsquo;re typing.</p>
    ${ctaBlock}
    <section class="steps" aria-label="How to install">
      <p class="steps-title">3 easy steps to start</p>
      <div class="step">
        <span class="num">1</span>
        <div>Open the downloaded file and drag <strong>Open Flow</strong> into <strong>Applications</strong>.</div>
      </div>
      <div class="step">
        <span class="num">2</span>
        <div>
          Open <strong>Open Flow</strong> from Applications.
          <span class="tip">First time only: if Mac says &ldquo;Apple could not verify&hellip;&rdquo;, click <strong>Done</strong>, open <strong>System Settings &rarr; Privacy &amp; Security</strong>, scroll down, and click <strong>Open Anyway</strong>.</span>
        </div>
      </div>
      <div class="step">
        <span class="num">3</span>
        <div>Follow the quick 1-minute setup inside the app. Your voice engine downloads automatically — no account or login needed.</div>
      </div>
    </section>
    <div class="foot">
      <span>Requires macOS 13+ on Apple Silicon</span>
      <a href="/app">Open Web Preview &rarr;</a>
    </div>
  </main>
</body>
</html>`;
  }

  // Clean public shareable download page for sending directly to friends/family.
  app.get(['/download', '/share'], (_req, res) => {
    const info = resolveMacInstallerInfo(config.releaseDir, config.macDmgPath, {
      fallbackUrl: config.macDmgFallbackUrl,
      fallbackSizeBytes: config.macDmgFallbackSizeBytes,
      fallbackSha256: config.macDmgFallbackSha256,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(info.available ? 200 : 503).send(renderShareDownloadPage(info));
  });

  // Public macOS DMG installer download + metadata endpoint
  app.get('/download/mac', (req, res, next) => {
    const info = resolveMacInstallerInfo(config.releaseDir, config.macDmgPath, {
      fallbackUrl: config.macDmgFallbackUrl,
      fallbackSizeBytes: config.macDmgFallbackSizeBytes,
      fallbackSha256: config.macDmgFallbackSha256,
    });
    if (!info.available) {
      return sendError(
        res,
        404,
        'INSTALLER_NOT_FOUND',
        'macOS DMG installer has not been built yet. Run "npm run dist:mac" to generate it.'
      );
    }
    if (!info.filePath && info.remoteUrl) {
      res.setHeader('Cache-Control', 'no-store');
      const acceptHeader = String(req.headers.accept || '').toLowerCase();
      const wantsRaw = req.query.raw === '1' || req.query.raw === 'true';
      // For browser navigations (Accept: text/html), return a 200 HTML page that
      // immediately replaces Render's cold-start waking-up splash page so its 5s
      // refresh timer is unloaded instead of re-triggering downloads in a loop.
      if (!wantsRaw && acceptHeader.includes('text/html')) {
        const rawHref = sanitizeHref(info.remoteUrl);
        const safeUrl = escapeHtml(rawHref);
        const safeName = escapeHtml(info.downloadFilename || `Open-Flow-${SERVICE_VERSION}-arm64.dmg`);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Download Open Flow for macOS</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#090802;color:#f5f5f2;font-family:-apple-system,BlinkMacSystemFont,Inter,sans-serif}
    .card{max-width:440px;padding:32px;border-radius:16px;background:#141414;border:1px solid rgba(255,255,255,.1);text-align:center}
    h1{margin:0 0 8px;font-size:20px;font-weight:500}
    p{margin:0 0 20px;color:#a3a39e;font-size:14px;line-height:1.5}
    a.btn{display:inline-block;padding:12px 22px;border-radius:10px;background:#c2eae0;color:#090802;text-decoration:none;font-weight:600;font-size:14px}
    .sub{margin-top:16px;font-size:12px;color:#73736e}
  </style>
</head>
<body>
  <div class="card">
    <h1>Open Flow for macOS</h1>
    <p>Your download of <strong>${safeName}</strong> is ready. Click below if it doesn't start automatically.</p>
    <a class="btn" id="dl" href="${safeUrl}">Download ${safeName}</a>
    <div class="sub"><a href="/download" style="color:#c2eae0">Back to Open Flow Download</a></div>
  </div>
  <script>
    (function(){
      var key = 'of_dl_started_' + window.location.pathname;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        var a = document.createElement('a');
        a.href = ${JSON.stringify(rawHref)};
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
      }
    })();
  </script>
</body>
</html>`);
      }
      return res.redirect(302, info.remoteUrl);
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${info.downloadFilename}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(path.basename(info.filePath), { root: path.dirname(info.filePath) }, (err) => {
      if (err && !res.headersSent) {
        return next(err);
      }
    });
  });

  app.get('/api/installer/info', async (_req, res, next) => {
    try {
      const info = await resolveMacInstallerInfoAsync(config.releaseDir, config.macDmgPath, {
        computeSha256: true,
        fallbackUrl: config.macDmgFallbackUrl,
        fallbackSizeBytes: config.macDmgFallbackSizeBytes,
        fallbackSha256: config.macDmgFallbackSha256,
      });
      const { filePath: _omitFilePath, ...publicInfo } = info;
      return res.status(200).json(publicInfo);
    } catch (err) {
      return next(err);
    }
  });

  // Serve built web frontend assets from dist-web/ when present.
  app.use(express.static(config.distWebDir, { index: ['index.html'], fallthrough: true }));

  app.get('/', (_req, res) => {
    const indexFile = resolveDistWebIndex(config.distWebDir);
    if (indexFile) {
      return res.sendFile(path.basename(indexFile), { root: path.dirname(indexFile) });
    }
    return res.status(200).json({
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      endpoints: [
        '/health',
        '/api/transcribe',
        '/api/transform',
        '/api/cleanup',
        '/api/calls',
        '/api/t3-notes',
        '/api/sync',
      ],
    });
  });

  // Protect all /api/* routes if OPENFLOW_PROXY_TOKEN is configured.
  app.use('/api', createProxyAuthMiddleware(config.proxyToken));

  const maxMultipartBytes = config.maxAudioBytes + 1024 * 1024;
  const maxJsonAudioBytes = Math.max(DEFAULT_MAX_JSON_AUDIO_BYTES, Math.ceil(config.maxAudioBytes * 1.45));

  app.post(
    '/api/transcribe',
    express.raw({ type: 'multipart/form-data', limit: maxMultipartBytes }),
    express.raw({ type: ['audio/*', 'application/octet-stream'], limit: config.maxAudioBytes }),
    express.json({ limit: maxJsonAudioBytes }),
    async (req, res, next) => {
      try {
        const audio = extractAudioFromRequest(req, config.maxAudioBytes, config.defaultTranscribeProvider);
        const supported = new Set(['openai', 'groq', 'deepgram', 'mock']);
        if (!supported.has(audio.provider)) {
          throw new HttpError(
            400,
            'UNSUPPORTED_PROVIDER',
            `Unsupported transcription provider "${audio.provider}". Supported providers: openai, groq, deepgram, mock.`
          );
        }

        if (audio.provider === 'mock') {
          const mockText = audio.mockText || 'Mock transcription output.';
          return res.status(200).json({
            text: mockText,
            provider: 'mock',
            model: audio.model || 'mock-v1',
            language: audio.language || 'en',
            duration: null,
          });
        }

        const apiKey = resolveProviderApiKey(req, config, audio.provider, audio.bodyApiKey);
        if (!apiKey) {
          throw new HttpError(
            401,
            'MISSING_API_KEY',
            `Missing API key for transcription provider "${audio.provider}". Configure server env or supply an API key header.`
          );
        }

        const result = audio.provider === 'deepgram'
          ? await transcribeWithDeepgram({ config, apiKey, audio })
          : await transcribeWithOpenAICompatible({ config, provider: audio.provider, apiKey, audio });

        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/cleanup',
    express.json({ limit: DEFAULT_MAX_CLEANUP_BYTES }),
    async (req, res, next) => {
      try {
        const options = normalizeCleanupRequest(req.body);
        const result = await runTextTransformation({
          req,
          config,
          options,
          prompts: buildCleanupPrompts(options),
          heuristicFn: heuristicCleanup,
          defaultAutoFallback: false,
        });

        const payload = {
          text: result.text,
          rawText: result.rawText,
          changed: result.changed,
          provider: result.provider,
          model: result.model,
        };
        if (result.usage !== undefined) {
          payload.usage = result.usage;
        }
        return res.status(200).json(payload);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/transform',
    express.json({ limit: DEFAULT_MAX_TRANSFORM_BYTES }),
    async (req, res, next) => {
      try {
        const options = normalizeTextRequest(req.body, {
          defaultMode: 'cleanup',
          allowTextAliases: true,
        });
        const result = await runTextTransformation({
          req,
          config,
          options,
          prompts: buildTransformPrompts(options),
          heuristicFn: heuristicTransform,
          defaultAutoFallback: true,
        });

        const payload = {
          text: result.text,
          transformedText: result.text,
          rawText: result.rawText,
          changed: result.changed,
          mode: options.mode,
          tone: options.tone,
          provider: result.provider,
          model: result.model,
          fallback: result.fallback,
        };
        if (result.usage !== undefined) {
          payload.usage = result.usage;
        }
        return res.status(200).json(payload);
      } catch (err) {
        return next(err);
      }
    }
  );

  registerCollectionRoutes(app, '/api/calls', callsStore, {
    itemKey: 'call',
    listKey: 'calls',
    filterFn: filterCallRecord,
  });

  app.post(
    '/api/calls/:id/transform',
    express.json({ limit: DEFAULT_MAX_TRANSFORM_BYTES }),
    async (req, res, next) => {
      try {
        const namespaceId = resolveSyncNamespace(req);
        const call = callsStore.getById(namespaceId, req.params.id);
        if (!call) {
          throw new HttpError(404, 'CALL_NOT_FOUND', `call "${req.params.id}" not found.`);
        }

        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
        const fallbackTranscript = call.transcript || deriveTranscriptFromSegments(call.segments);
        const options = normalizeTextRequest(
          {
            ...body,
            text: typeof body.text === 'string' ? body.text : fallbackTranscript,
          },
          { defaultMode: 'meeting-notes', allowTextAliases: true }
        );

        const result = await runTextTransformation({
          req,
          config,
          options,
          prompts: buildTransformPrompts(options),
          heuristicFn: heuristicTransform,
          defaultAutoFallback: true,
        });

        let updatedCall = call;
        if (body.save === true) {
          const patch = options.mode === 'summarize' || options.mode === 'summary' || options.mode === 'meeting-notes'
            ? { summary: result.text }
            : { notes: result.text };
          updatedCall = callsStore.update(namespaceId, call.id, patch, { mode: 'patch' });
        }

        return res.status(200).json({
          text: result.text,
          transformedText: result.text,
          mode: options.mode,
          provider: result.provider,
          model: result.model,
          fallback: result.fallback,
          call: updatedCall,
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  registerCollectionRoutes(app, '/api/t3-notes', t3NotesStore, {
    itemKey: 'note',
    listKey: 'notes',
    filterFn: filterT3NoteRecord,
  });

  app.get('/api/sync', (req, res) => {
    const namespaceId = resolveSyncNamespace(req);
    return res.status(200).json(syncStore.get(namespaceId));
  });

  const handleSyncWrite = (mode) => [
    express.json({ limit: DEFAULT_MAX_SYNC_BYTES }),
    (req, res, next) => {
      try {
        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
          throw new HttpError(400, 'INVALID_SYNC_PAYLOAD', 'Sync payload must be a JSON object.');
        }
        const namespaceId = resolveSyncNamespace(req);
        const updated = syncStore.upsert(namespaceId, req.body, {
          mode,
          expectedVersion: req.body.expectedVersion,
        });
        return res.status(200).json(updated);
      } catch (err) {
        return next(err);
      }
    },
  ];

  app.post('/api/sync', ...handleSyncWrite('merge'));
  app.put('/api/sync', ...handleSyncWrite('replace'));

  app.delete('/api/sync', (req, res) => {
    const namespaceId = resolveSyncNamespace(req);
    const deleted = syncStore.remove(namespaceId);
    return res.status(200).json({ deleted });
  });

  app.get('/api/onboarding', (req, res) => {
    const namespaceId = resolveSyncNamespace(req);
    return res.status(200).json(onboardingStore.get(namespaceId));
  });

  app.post(
    '/api/onboarding',
    express.json({ limit: DEFAULT_MAX_ONBOARDING_BYTES }),
    (req, res, next) => {
      try {
        const namespaceId = resolveSyncNamespace(req);
        const saved = onboardingStore.save(namespaceId, req.body);
        return res.status(200).json(saved);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.delete('/api/onboarding', (req, res) => {
    const namespaceId = resolveSyncNamespace(req);
    const deleted = onboardingStore.remove(namespaceId);
    return res.status(200).json({ deleted });
  });

  // SPA fallback for client-side routes when dist-web/ is built.
  app.use((req, res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api') && !path.extname(req.path)) {
      const indexFile = resolveDistWebIndex(config.distWebDir);
      if (indexFile) {
        return res.sendFile(path.basename(indexFile), { root: path.dirname(indexFile) });
      }
    }
    return next();
  });

  app.use((req, res) => {
    return sendError(res, 404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found.`);
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) {
      return sendError(res, err.status, err.code, err.message, err.details);
    }
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds maximum allowed size.');
    }
    if (err && err.type === 'entity.parse.failed') {
      return sendError(res, 400, 'INVALID_JSON', 'Request body contains malformed JSON.');
    }

    console.error(`[${SERVICE_NAME}] Unhandled error:`, err && err.stack ? err.stack : err);
    return sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected internal error occurred.');
  });

  return { app, config };
}

function startServer(overrides = {}) {
  const { app, config } = createApp(overrides);
  const server = app.listen(config.port, config.host, () => {
    const addr = server.address();
    const actualPort = addr && typeof addr === 'object' ? addr.port : config.port;
    console.log(`[${SERVICE_NAME}] Listening on http://${config.host}:${actualPort}`);
  });

  // Render's load balancer keeps connections open; keepAliveTimeout should exceed 60s.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`[${SERVICE_NAME}] Received ${signal}, shutting down gracefully...`);
    server.close((err) => {
      if (err) {
        console.error(`[${SERVICE_NAME}] Error during shutdown:`, err);
        process.exit(1);
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  const onSigTerm = () => shutdown('SIGTERM');
  const onSigInt = () => shutdown('SIGINT');
  process.on('SIGTERM', onSigTerm);
  process.on('SIGINT', onSigInt);
  server.once('close', () => {
    process.off('SIGTERM', onSigTerm);
    process.off('SIGINT', onSigInt);
  });

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  startServer,
  parseMultipartFormData,
  heuristicCleanup,
  buildCleanupPrompts,
  heuristicTransform,
  buildTransformPrompts,
  createJsonCollectionStore,
};
