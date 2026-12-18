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
const SERVICE_VERSION = '1.0.0';

const DEFAULT_PORT = 3001;
const DEFAULT_HOST = '0.0.0.0';
const DEFAULT_MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB (Whisper API limit)
const DEFAULT_MAX_JSON_AUDIO_BYTES = 35 * 1024 * 1024; // Base64 overhead for 25 MB audio
const DEFAULT_MAX_CLEANUP_BYTES = 1 * 1024 * 1024;
const DEFAULT_MAX_SYNC_BYTES = 2 * 1024 * 1024;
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
  'casual',
  'professional',
  'concise',
  'formal',
  'code',
  'email',
]);

function parsePositiveInt(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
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

function loadConfig(overrides = {}) {
  const env = process.env;
  return {
    port: parsePositiveInt(overrides.port ?? env.PORT, DEFAULT_PORT),
    host: overrides.host ?? env.HOST ?? DEFAULT_HOST,
    corsOrigin: overrides.corsOrigin ?? env.CORS_ORIGIN ?? '*',
    proxyToken: (overrides.proxyToken ?? env.OPENFLOW_PROXY_TOKEN ?? env.PROXY_AUTH_TOKEN ?? '').trim(),
    maxAudioBytes: parsePositiveInt(overrides.maxAudioBytes ?? env.MAX_AUDIO_BYTES, DEFAULT_MAX_AUDIO_BYTES),
    upstreamTimeoutMs: parsePositiveInt(overrides.upstreamTimeoutMs ?? env.UPSTREAM_TIMEOUT_MS, DEFAULT_UPSTREAM_TIMEOUT_MS),
    rateLimitWindowMs: parsePositiveInt(overrides.rateLimitWindowMs ?? env.RATE_LIMIT_WINDOW_MS, DEFAULT_RATE_LIMIT_WINDOW_MS),
    rateLimitMax: parsePositiveInt(overrides.rateLimitMax ?? env.RATE_LIMIT_MAX, DEFAULT_RATE_LIMIT_MAX),
    allowHeuristicFallback: (overrides.allowHeuristicFallback ?? env.ALLOW_HEURISTIC_FALLBACK) === true ||
      String(overrides.allowHeuristicFallback ?? env.ALLOW_HEURISTIC_FALLBACK).toLowerCase() === 'true',
    syncDataFile: (overrides.syncDataFile ?? env.SYNC_DATA_FILE ?? '').trim(),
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

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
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
  const fields = {};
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

    const headerEnd = buffer.indexOf(headerSeparator, partStart);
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

    const partBody = buffer.subarray(headerEnd + headerSeparator.length, bodyEnd);
    const parsedHeaders = parsePartHeaders(rawHeaders);

    if (parsedHeaders.name) {
      if (parsedHeaders.filename !== undefined) {
        files.push({
          fieldName: parsedHeaders.name,
          filename: sanitizeFilename(parsedHeaders.filename, parsedHeaders.contentType),
          mimeType: cleanMimeType(parsedHeaders.contentType) || 'application/octet-stream',
          buffer: Buffer.from(partBody),
        });
      } else {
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
      const nameMatch = headerValue.match(/\bname="([^"]+)"/i);
      if (nameMatch) {
        result.name = nameMatch[1];
      }
      const filenameMatch = headerValue.match(/\bfilename="([^"]*)"/i);
      if (filenameMatch) {
        result.filename = filenameMatch[1];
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
  const tone = CLEANUP_TONES.has(options.tone) ? options.tone : 'default';
  const rules = [
    'You are a precision speech-to-text dictation post-processor.',
    'Transform the raw spoken transcript inside <transcript> tags into clean, ready-to-paste text.',
    'Return ONLY the cleaned text. Do not add explanations, quotes, preambles, or markdown wrappers.',
    'Preserve the speaker’s exact meaning, facts, and intent. Never invent information or answer questions found in the transcript.',
    'Fix punctuation, capitalization, paragraph breaks, and obvious speech-recognition homophone errors.',
  ];

  if (options.removeFillers) {
    rules.push('Remove spoken filler words and hesitations (e.g., "um", "uh", "erm", false starts, stutters) unless essential to meaning.');
  }
  if (options.fixSelfCorrections) {
    rules.push('Resolve mid-sentence spoken self-corrections (e.g., "let us meet Tuesday, actually Wednesday" -> "let us meet Wednesday").');
  }
  if (tone !== 'default') {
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

  for (const snippet of options.snippets) {
    if (snippet.trigger && typeof snippet.replacement === 'string') {
      const pattern = new RegExp(`\\b${escapeRegExp(snippet.trigger)}\\b`, 'gi');
      result = result.replace(pattern, snippet.replacement);
    }
  }

  for (const term of options.dictionary) {
    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi');
    result = result.replace(pattern, term);
  }

  result = result
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();

  if (result) {
    result = result.charAt(0).toUpperCase() + result.slice(1);
    if (!/[.!?]$/.test(result) && options.tone !== 'code') {
      result += '.';
    }
  }

  return result;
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

function createSyncStore(syncDataFile) {
  const namespaces = new Map();

  if (syncDataFile) {
    try {
      if (fs.existsSync(syncDataFile)) {
        const raw = fs.readFileSync(syncDataFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [key, value] of Object.entries(parsed)) {
            if (value && typeof value === 'object') {
              namespaces.set(key, value);
            }
          }
        }
      }
    } catch (err) {
      console.warn(`[${SERVICE_NAME}] Failed to load sync file "${syncDataFile}": ${err.message}`);
    }
  }

  function persist(nextMap = namespaces) {
    if (!syncDataFile) {
      return;
    }
    const dir = path.dirname(syncDataFile);
    fs.mkdirSync(dir, { recursive: true });
    const tempFile = `${syncDataFile}.${process.pid}.${Date.now()}.tmp`;
    const serialized = JSON.stringify(Object.fromEntries(nextMap.entries()), null, 2);
    fs.writeFileSync(tempFile, serialized, 'utf8');
    fs.renameSync(tempFile, syncDataFile);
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
        next.settings = mode === 'replace' ? { ...incoming.settings } : { ...current.settings, ...incoming.settings };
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

function resolveSyncNamespace(req) {
  const syncKey = typeof req.headers['x-sync-key'] === 'string' ? req.headers['x-sync-key'].trim() : '';
  if (!syncKey) {
    return 'default';
  }
  return crypto.createHash('sha256').update(syncKey).digest('hex').slice(0, 32);
}

function normalizeCleanupRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'INVALID_REQUEST_BODY', 'Request body must be a JSON object.');
  }
  if (typeof body.text !== 'string') {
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
  const temperature = Number.isFinite(Number(rawTemp))
    ? Math.min(1, Math.max(0, Number(rawTemp)))
    : 0.1;

  return {
    text: body.text,
    appName: typeof (body.appName ?? body.activeApp) === 'string' ? String(body.appName ?? body.activeApp).trim() : '',
    windowTitle: typeof (body.windowTitle ?? body.appContext) === 'string' ? String(body.windowTitle ?? body.appContext).trim() : '',
    selectedText: typeof body.selectedText === 'string' ? body.selectedText : '',
    tone: typeof (body.tone ?? body.style) === 'string' ? String(body.tone ?? body.style).trim().toLowerCase() : 'default',
    language: typeof body.language === 'string' ? body.language.trim() : '',
    customPrompt: typeof (body.customPrompt ?? body.instructions) === 'string' ? String(body.customPrompt ?? body.instructions).trim() : '',
    removeFillers: body.removeFillers !== false,
    fixSelfCorrections: body.fixSelfCorrections !== false,
    allowFallback: body.allowFallback === true,
    provider: typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '',
    model: typeof body.model === 'string' ? body.model.trim() : '',
    bodyApiKey: typeof body.apiKey === 'string' ? body.apiKey.trim() : '',
    temperature,
    dictionary,
    snippets,
  };
}

function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const syncStore = createSyncStore(config.syncDataFile);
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
        sync: true,
      },
      providers: {
        openai: Boolean(config.apiKeys.openai),
        groq: Boolean(config.apiKeys.groq),
        anthropic: Boolean(config.apiKeys.anthropic),
        deepgram: Boolean(config.apiKeys.deepgram),
      },
    });
  }

  app.get('/', (_req, res) => {
    return res.status(200).json({
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      endpoints: ['/health', '/api/transcribe', '/api/cleanup', '/api/sync'],
    });
  });

  app.get('/health', handleHealth);
  app.get('/api/health', handleHealth);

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
        const supported = new Set(['openai', 'groq', 'deepgram']);
        if (!supported.has(audio.provider)) {
          throw new HttpError(
            400,
            'UNSUPPORTED_PROVIDER',
            `Unsupported transcription provider "${audio.provider}". Supported providers: openai, groq, deepgram.`
          );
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
        if (!options.text.trim()) {
          return res.status(200).json({
            text: '',
            rawText: options.text,
            changed: false,
            provider: 'none',
            model: null,
          });
        }

        const requestedProvider = options.provider;
        if (requestedProvider === 'heuristic' || requestedProvider === 'local') {
          const cleaned = heuristicCleanup(options.text, options);
          return res.status(200).json({
            text: cleaned,
            rawText: options.text,
            changed: cleaned !== options.text,
            provider: 'heuristic',
            model: 'rule-based-v1',
          });
        }

        const supported = new Set(['openai', 'anthropic', 'groq']);
        if (requestedProvider && !supported.has(requestedProvider)) {
          throw new HttpError(
            400,
            'UNSUPPORTED_PROVIDER',
            `Unsupported cleanup provider "${requestedProvider}". Supported providers: openai, anthropic, groq, heuristic.`
          );
        }

        const provider = pickCleanupProvider(req, config, requestedProvider, options.bodyApiKey);
        if (!provider) {
          if (options.allowFallback || config.allowHeuristicFallback) {
            const cleaned = heuristicCleanup(options.text, options);
            return res.status(200).json({
              text: cleaned,
              rawText: options.text,
              changed: cleaned !== options.text,
              provider: 'heuristic',
              model: 'rule-based-v1',
            });
          }

          throw new HttpError(
            401,
            'MISSING_API_KEY',
            'No LLM API key configured for cleanup. Supply X-API-Key, OPENAI_API_KEY, ANTHROPIC_API_KEY, or GROQ_API_KEY (or set provider: "heuristic").'
          );
        }

        const apiKey = resolveProviderApiKey(req, config, provider, options.bodyApiKey);
        if (!apiKey) {
          throw new HttpError(
            401,
            'MISSING_API_KEY',
            `Missing API key for cleanup provider "${provider}".`
          );
        }

        const prompts = buildCleanupPrompts(options);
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

        return res.status(200).json({
          text: result.text,
          rawText: options.text,
          changed: result.text !== options.text,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        });
      } catch (err) {
        return next(err);
      }
    }
  );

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
    console.log(`[${SERVICE_NAME}] Listening on http://${config.host}:${config.port}`);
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

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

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
};
