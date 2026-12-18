import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type TranscriptionProvider = 'openai' | 'groq' | 'local' | 'mock';
export type ProviderPreference = TranscriptionProvider | 'auto' | 'whisper-local' | 'custom';
export type CleanupMode = 'off' | 'rules' | 'llm' | 'hybrid';
export type SpokenPunctuationMode = 'off' | 'safe' | 'aggressive';
export type SnippetMatchMode = 'phrase' | 'exact' | 'command' | 'prefix' | 'contains';
export type WritingStyle =
  | 'natural'
  | 'formal'
  | 'casual'
  | 'concise'
  | 'technical'
  | 'email'
  | 'code';

export type TranscriberErrorCode =
  | 'EMPTY_AUDIO'
  | 'MISSING_API_KEY'
  | 'PROVIDER_ERROR'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'LOCAL_UNAVAILABLE'
  | 'INVALID_RESPONSE'
  | 'ABORTED';

export class TranscriberError extends Error {
  public readonly code: TranscriberErrorCode;
  public readonly provider?: TranscriptionProvider;
  public readonly statusCode?: number;
  public readonly retryable: boolean;

  constructor(
    code: TranscriberErrorCode,
    message: string,
    options?: {
      provider?: TranscriptionProvider;
      statusCode?: number;
      retryable?: boolean;
      cause?: unknown;
    },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'TranscriberError';
    this.code = code;
    this.provider = options?.provider;
    this.statusCode = options?.statusCode;
    this.retryable = options?.retryable ?? false;
  }
}

export interface DictionaryEntry {
  id?: string;
  /** Spoken word or phrase to match (standalone format). */
  spoken?: string;
  /**
   * Canonical replacement text (standalone format), OR spoken/misheard text when
   * `phrase` is provided (`shared/types.ts` format).
   */
  replacement?: string | null;
  /** Canonical spelling to preserve or insert (`shared/types.ts` format). */
  phrase?: string;
  /** Additional misspellings or phonetic variants mapped to `phrase`. */
  aliases?: string[];
  /** Match exact character casing instead of case-insensitive matching. Default: false. */
  caseSensitive?: boolean;
  /** Enforce word/token boundaries around the match. Default: true. */
  wholeWord?: boolean;
  /** Whether this entry is active. Default: true. */
  enabled?: boolean;
}

export interface SnippetEntry {
  id?: string;
  /** Spoken trigger phrase or command (e.g., "my email", "/sig"). */
  trigger: string;
  /** Expanded content inserted when the trigger matches (standalone format). */
  content?: string;
  /** Expanded content inserted when the trigger matches (`shared/types.ts` format). */
  expansion?: string;
  /** Additional trigger phrases for this snippet. */
  aliases?: string[];
  /**
   * - 'phrase' | 'contains': matches trigger anywhere at word/token boundaries (default)
   * - 'exact': matches only when the full cleaned utterance equals the trigger
   * - 'prefix': matches when the utterance begins with the trigger
   * - 'command': matches `<trigger>`, `insert <trigger>`, or `/<trigger>`
   */
  matchMode?: SnippetMatchMode;
  /** Match exact character casing instead of case-insensitive matching. Default: false. */
  caseSensitive?: boolean;
  /** Whether this snippet is active. Default: true. */
  enabled?: boolean;
}

export interface AppContext {
  appName?: string | null;
  windowTitle?: string | null;
  bundleId?: string | null;
  processName?: string | null;
  url?: string | null;
  tone?: 'casual' | 'neutral' | 'formal' | 'code';
}

export interface AudioInput {
  buffer: Buffer | Uint8Array | ArrayBuffer;
  mimeType?: string;
  fileName?: string;
  durationMs?: number;
  sampleRate?: number;
  channels?: number;
}

export interface TranscriptionSegment {
  start?: number;
  end?: number;
  text: string;
}

export interface TranscriberConfig {
  /** Primary provider or 'auto' cascade (OpenAI -> Groq -> local -> mock). Default: 'auto'. */
  provider?: ProviderPreference;
  /** Allow fallback to local/mock when the primary provider fails or lacks credentials. Default: true in 'auto', false when a specific cloud provider is requested. */
  allowFallback?: boolean;

  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiWhisperModel?: string;
  openaiCleanupModel?: string;

  groqApiKey?: string;
  groqBaseUrl?: string;
  groqWhisperModel?: string;
  groqCleanupModel?: string;

  /** Local Whisper HTTP endpoint (OpenAI-compatible `/v1/audio/transcriptions` or whisper.cpp `/inference`). */
  localEndpoint?: string;
  /** Path to local whisper CLI binary (e.g., `whisper-cli`) invoked via execFile (never shell). */
  localCommand?: string;
  /** Path to GGML/GGUF model file passed to `localCommand`. */
  localModelPath?: string;

  /** Deterministic transcript or generator function used in 'mock' mode or offline fallback. */
  mockTranscript?: string | ((audio: AudioInput) => string);

  language?: string;
  prompt?: string;
  temperature?: number;

  cleanupMode?: CleanupMode;
  cleanupProvider?: 'auto' | 'openai' | 'groq';
  writingStyle?: WritingStyle;
  removeFillers?: boolean;
  fixPunctuation?: boolean;
  autoCapitalization?: boolean;
  smartFormatting?: boolean;
  spokenPunctuation?: SpokenPunctuationMode;
  appendTrailingPeriod?: boolean;
  customPrompt?: string;

  dictionary?: DictionaryEntry[];
  snippets?: SnippetEntry[];

  timeoutMs?: number;
  maxRetries?: number;
  fetchFn?: typeof fetch;
}

export interface TranscribeOptions {
  provider?: ProviderPreference;
  allowFallback?: boolean;
  language?: string;
  prompt?: string;
  cleanupMode?: CleanupMode;
  writingStyle?: WritingStyle;
  removeFillers?: boolean;
  fixPunctuation?: boolean;
  autoCapitalization?: boolean;
  smartFormatting?: boolean;
  spokenPunctuation?: SpokenPunctuationMode;
  appendTrailingPeriod?: boolean;
  customPrompt?: string;
  dictionary?: DictionaryEntry[];
  snippets?: SnippetEntry[];
  appContext?: AppContext;
  signal?: AbortSignal;
}

export interface CleanupStats {
  mode: 'off' | 'rules' | 'llm';
  fillersRemoved: number;
  stuttersRemoved: number;
  dictionaryReplacements: number;
  snippetExpansions: number;
  punctuationFixed: boolean;
  appliedDictionaryIds: string[];
  appliedSnippetIds: string[];
}

export interface CleanupOptions {
  removeFillers?: boolean;
  fixPunctuation?: boolean;
  autoCapitalization?: boolean;
  smartFormatting?: boolean;
  spokenPunctuation?: SpokenPunctuationMode;
  appendTrailingPeriod?: boolean;
  dictionary?: DictionaryEntry[];
  snippets?: SnippetEntry[];
}

export interface CleanupResult {
  rawText: string;
  text: string;
  stats: CleanupStats;
}

export interface TranscriptionResult {
  rawText: string;
  text: string;
  providerUsed: TranscriptionProvider;
  modelUsed: string;
  cleanupApplied: CleanupStats;
  durationMs: number;
  audioDurationMs?: number;
  language?: string;
  segments?: TranscriptionSegment[];
  warnings?: string[];
}

export interface TranscriberCapabilities {
  openaiConfigured: boolean;
  groqConfigured: boolean;
  localConfigured: boolean;
  mockAvailable: boolean;
  llmCleanupAvailable: boolean;
  effectiveProvider: TranscriptionProvider;
}

const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_OPENAI_WHISPER_MODEL = 'whisper-1';
const DEFAULT_OPENAI_CLEANUP_MODEL = 'gpt-4o-mini';
const DEFAULT_GROQ_WHISPER_MODEL = 'whisper-large-v3-turbo';
const DEFAULT_GROQ_CLEANUP_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 1;
const MAX_RETRY_DELAY_MS = 5_000;
const SNIPPET_SENTINEL_PREFIX = '\uE000OPENFLOW_SNIPPET_';
const SNIPPET_SENTINEL_SUFFIX = '\uE001';

const MIME_TO_EXTENSION: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/wav': 'wav',
  'audio/wave': 'wav',
  'audio/x-wav': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/ogg': 'ogg',
  'audio/opus': 'ogg',
  'audio/flac': 'flac',
  'audio/aac': 'm4a',
};

const ABBREVIATIONS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
  'sr',
  'jr',
  'vs',
  'etc',
  'inc',
  'ltd',
  'corp',
  'st',
  'ave',
  'blvd',
  'eg',
  'ie',
  'approx',
  'est',
  'fig',
  'no',
  'vol',
]);

const STUTTER_WORDS = new Set([
  'i',
  'a',
  'an',
  'the',
  'to',
  'and',
  'or',
  'but',
  'so',
  'is',
  'are',
  'was',
  'were',
  'be',
  'it',
  'we',
  'you',
  'they',
  'he',
  'she',
  'that',
  'this',
  'in',
  'on',
  'at',
  'of',
  'for',
  'with',
  'from',
  'my',
  'your',
  'our',
  'their',
  'if',
  'as',
  'have',
  'has',
  'had',
  'do',
  'did',
  'will',
  'would',
  'can',
  'could',
  'should',
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

function toUint8Array(input: Buffer | Uint8Array | ArrayBuffer): Uint8Array {
  if (input instanceof Uint8Array) {
    return input;
  }
  return new Uint8Array(input);
}

function detectMimeType(bytes: Uint8Array, explicitMime?: string, fileName?: string): string {
  if (explicitMime) {
    const clean = explicitMime.split(';')[0]?.trim().toLowerCase();
    if (clean) return clean;
  }
  if (fileName) {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext) {
      for (const [mime, mappedExt] of Object.entries(MIME_TO_EXTENSION)) {
        if (mappedExt === ext) return mime;
      }
    }
  }
  if (bytes.length >= 12) {
    const riff =
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    const wave =
      bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
    if (riff && wave) return 'audio/wav';
  }
  if (bytes.length >= 4) {
    if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
      return 'audio/ogg';
    }
    if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
      return 'audio/flac';
    }
    if (
      (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
      (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
    ) {
      return 'audio/mpeg';
    }
    if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
      return 'audio/webm';
    }
  }
  return 'audio/webm';
}

function resolveFileName(mimeType: string, providedName?: string): string {
  const ext = MIME_TO_EXTENSION[mimeType] ?? 'webm';
  if (providedName && providedName.trim().length > 0) {
    return providedName.trim();
  }
  return `recording.${ext}`;
}

function createAudioFormData(
  bytes: Uint8Array,
  mimeType: string,
  fileName: string,
  fields: Record<string, string | undefined>,
): FormData {
  const form = new FormData();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  form.append('file', new Blob([copy], { type: mimeType }), fileName);
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value.trim().length > 0) {
      form.append(key, value.trim());
    }
  }
  return form;
}

function getBoundaryAffixes(
  pattern: string,
  wholeWord: boolean,
): { prefix: string; suffix: string } {
  if (!wholeWord) {
    return { prefix: '', suffix: '' };
  }
  const chars = Array.from(pattern);
  const firstChar = chars[0] ?? '';
  const lastChar = chars[chars.length - 1] ?? '';
  const startsWord = /^[\p{L}\p{N}_]$/u.test(firstChar);
  const endsWord = /^[\p{L}\p{N}_]$/u.test(lastChar);
  const prefix = startsWord
    ? '(?<![\\p{L}\\p{N}_])'
    : `(?<=^|[\\s"'(\\[{])(?<!${escapeRegExp(firstChar)})`;
  const suffix = endsWord
    ? '(?![\\p{L}\\p{N}_])'
    : `(?=$|[\\s,.;:!?)\\]}"'\\u2014\\u2013\\u2026])(?!${escapeRegExp(lastChar)})`;
  return { prefix, suffix };
}

function buildBoundaryRegex(
  pattern: string,
  options: { wholeWord: boolean; flags: string },
): RegExp {
  const flags = options.flags.includes('u') ? options.flags : `${options.flags}u`;
  const escaped = escapeRegExp(pattern);
  const { prefix, suffix } = getBoundaryAffixes(pattern, options.wholeWord);
  return new RegExp(`${prefix}${escaped}${suffix}`, flags);
}

interface BoundaryMatchItem {
  pattern: string;
  caseSensitive: boolean;
  wholeWord: boolean;
}

interface MatchedSpan<T extends BoundaryMatchItem> {
  start: number;
  end: number;
  item: T;
}

function resolveBucketMatch<T extends BoundaryMatchItem>(
  text: string,
  start: number,
  end: number,
  bucket: T[],
): T | undefined {
  if (bucket.length === 1) {
    return bucket[0];
  }
  const slice = text.slice(start, end);
  for (const candidate of bucket) {
    if (!candidate.wholeWord) {
      return candidate;
    }
    const checkRegex = buildBoundaryRegex(candidate.pattern, {
      wholeWord: true,
      flags: candidate.caseSensitive ? 'u' : 'iu',
    });
    const matched = text.slice(Math.max(0, start - 2), Math.min(text.length, end + 2));
    if (checkRegex.test(matched) && slice.length === candidate.pattern.length) {
      return candidate;
    }
  }
  return bucket[0];
}

function collectBoundaryMatches<T extends BoundaryMatchItem>(
  text: string,
  items: T[],
): MatchedSpan<T>[] {
  if (items.length === 0 || !text) {
    return [];
  }

  const csItems: T[] = [];
  const ciItems: T[] = [];
  const csMap = new Map<string, T[]>();
  const ciMap = new Map<string, T[]>();

  for (const item of items) {
    if (item.caseSensitive) {
      csItems.push(item);
      const bucket = csMap.get(item.pattern);
      if (bucket) {
        bucket.push(item);
      } else {
        csMap.set(item.pattern, [item]);
      }
    } else {
      ciItems.push(item);
      const lower = item.pattern.toLowerCase();
      const bucket = ciMap.get(lower);
      if (bucket) {
        bucket.push(item);
      } else {
        ciMap.set(lower, [item]);
      }
    }
  }

  const spans: MatchedSpan<T>[] = [];

  const runGrouped = (
    groupItems: T[],
    itemMap: Map<string, T[]>,
    flags: 'gu' | 'giu',
    normalizeKey: (value: string) => string,
  ): void => {
    if (groupItems.length === 0) return;
    const byAffix = new Map<string, { prefix: string; suffix: string; patterns: string[] }>();
    for (const item of groupItems) {
      const { prefix, suffix } = getBoundaryAffixes(item.pattern, item.wholeWord);
      const key = `${prefix}\0${suffix}`;
      const existing = byAffix.get(key);
      if (existing) {
        existing.patterns.push(escapeRegExp(item.pattern));
      } else {
        byAffix.set(key, { prefix, suffix, patterns: [escapeRegExp(item.pattern)] });
      }
    }

    for (const group of byAffix.values()) {
      const regex = new RegExp(`${group.prefix}(?:${group.patterns.join('|')})${group.suffix}`, flags);
      for (const match of text.matchAll(regex)) {
        if (match.index === undefined) continue;
        const bucket = itemMap.get(normalizeKey(match[0]));
        if (!bucket) continue;
        const end = match.index + match[0].length;
        const item = resolveBucketMatch(text, match.index, end, bucket);
        if (item) {
          spans.push({ start: match.index, end, item });
        }
      }
    }
  };

  runGrouped(csItems, csMap, 'gu', (v) => v);
  runGrouped(ciItems, ciMap, 'giu', (v) => v.toLowerCase());

  spans.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return Number(b.item.caseSensitive) - Number(a.item.caseSensitive);
  });

  const nonOverlapping: MatchedSpan<T>[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) continue;
    nonOverlapping.push(span);
    cursor = span.end;
  }
  return nonOverlapping;
}

function collectDictionaryCanonicals(dictionary?: DictionaryEntry[]): string[] {
  const hints: string[] = [];
  for (const entry of dictionary ?? []) {
    if (entry.enabled === false) continue;
    const canonical = (entry.phrase ?? entry.replacement ?? '').trim();
    if (canonical.length > 0) hints.push(canonical);
  }
  return Array.from(new Set(hints));
}

function buildWhisperVocabularyPrompt(
  explicitPrompt?: string,
  dictionary?: DictionaryEntry[],
): string | undefined {
  const uniqueHints = collectDictionaryCanonicals(dictionary).slice(0, 30);
  const parts: string[] = [];
  if (explicitPrompt && explicitPrompt.trim().length > 0) {
    parts.push(explicitPrompt.trim());
  }
  if (uniqueHints.length > 0) {
    parts.push(`Vocabulary: ${uniqueHints.join(', ')}`);
  }
  if (parts.length === 0) return undefined;
  return parts.join(' ').slice(0, 800);
}

function createTimeoutController(
  timeoutMs: number,
  externalSignal?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = (): void => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  if (signal?.aborted) {
    throw new TranscriberError('ABORTED', 'Operation aborted', { cause: signal.reason });
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new TranscriberError('ABORTED', 'Operation aborted', { cause: signal?.reason }));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
  }
  const timestamp = Date.parse(headerValue);
  if (Number.isFinite(timestamp)) {
    return Math.max(0, Math.min(timestamp - Date.now(), MAX_RETRY_DELAY_MS));
  }
  return null;
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Remove hesitation fillers (e.g. "um", "uh", "erm", ", you know,") and immediate
 * accidental word stutters while preserving genuine lexical usage.
 */
export function removeFillerWords(text: string): {
  text: string;
  count: number;
  stuttersRemoved: number;
} {
  if (!text.trim()) {
    return { text: '', count: 0, stuttersRemoved: 0 };
  }

  let result = text;
  let count = 0;
  let stuttersRemoved = 0;

  // 1. Standalone vocalized hesitation fillers (e.g. "um", "uh", "uhh", "er", "erm", "hmm").
  // Consume an immediately following comma/ellipsis/dash so we don't leave orphaned punctuation.
  const vocalFillerPattern =
    /(?<![A-Za-z0-9_'-])(?:u+h+(?:-h+u+h*|u+h*)?|u+m+|e+r+m+|e+r(?!r)|h+m+|a+h+|m+h+m)(?![A-Za-z0-9_'-])(?:\s*(?:,|\.{2,}|—|-))?/gi;
  result = result.replace(vocalFillerPattern, () => {
    count += 1;
    return ' ';
  });

  // 2. Comma-delimited or sentence-initial hesitation phrases ("I mean,", ", you know,").
  const clauseFillerStart =
    /(^|[.!?]|\n)(?:\s*(?:you know|i mean)[ \t]*,)+[ \t]*/gi;
  result = result.replace(clauseFillerStart, (full, prefix: string) => {
    const matches = full.match(/(?:you know|i mean)/gi);
    count += matches ? matches.length : 1;
    return prefix === '.' || prefix === '!' || prefix === '?' ? `${prefix} ` : prefix;
  });

  const clauseFillerMid =
    /(?:\s*,\s*(?:you know|i mean|sort of|kind of))+\s*,/gi;
  result = result.replace(clauseFillerMid, (full) => {
    const matches = full.match(/(?:you know|i mean|sort of|kind of)/gi);
    count += matches ? matches.length : 1;
    return ' ';
  });

  // 3. Clean up doubled or dangling punctuation introduced by filler removal.
  result = result
    .replace(/\s+,/g, ',')
    .replace(/,(?:\s*,)+/g, ',')
    .replace(/(^|[.!?]\s+|\n\s*),\s*/g, '$1')
    .replace(/[ \t]+/g, ' ');

  // 4. Collapse accidental consecutive duplicate function words ("I I think", "the the file").
  result = result.replace(/\b([A-Za-z']+)\s+\1\b/gi, (match, word: string) => {
    if (STUTTER_WORDS.has(word.toLowerCase())) {
      stuttersRemoved += 1;
      return word;
    }
    return match;
  });

  result = normalizeWhitespace(result);
  return { text: result, count, stuttersRemoved };
}

/**
 * Convert spoken formatting commands (e.g. "new line", "new paragraph", "question mark")
 * into written punctuation/formatting.
 */
export function applySpokenFormatting(
  text: string,
  mode: SpokenPunctuationMode = 'safe',
): string {
  if (!text.trim() || mode === 'off') return text;

  let result = text;

  const safeReplacements: Array<[RegExp, string]> = [
    [/\b(?:new|next)\s+paragraph\b[.,]?/gi, '\n\n'],
    [/\b(?:new|next)\s+line\b[.,]?/gi, '\n'],
    [/\bquestion\s+mark\b/gi, '?'],
    [/\bexclamation\s+(?:mark|point)\b/gi, '!'],
    [/\bopen\s+parenthes(?:is|es)\b/gi, '('],
    [/\bclose\s+parenthes(?:is|es)\b/gi, ')'],
    [/\bopen\s+quote\b/gi, '"'],
    [/\bclose\s+quote\b/gi, '"'],
  ];

  for (const [regex, replacement] of safeReplacements) {
    result = result.replace(regex, replacement);
  }

  if (mode === 'aggressive') {
    const aggressiveReplacements: Array<[RegExp, string]> = [
      [/\bfull\s+stop\b/gi, '.'],
      [/\bperiod\b(?=\s|$)/gi, '.'],
      [/\bcomma\b(?=\s|$)/gi, ','],
      [/\bsemicolon\b(?=\s|$)/gi, ';'],
      [/\bcolon\b(?=\s|$)/gi, ':'],
    ];
    for (const [regex, replacement] of aggressiveReplacements) {
      result = result.replace(regex, replacement);
    }
  }

  return normalizeWhitespace(result);
}

/**
 * Apply custom dictionary replacements in a single pass (longest match first) so
 * replacement strings are never re-matched by subsequent dictionary entries.
 * Supports both `{ spoken, replacement }` and `shared/types.ts` `{ phrase, replacement, aliases }`.
 */
export function applyDictionary(
  text: string,
  entries: DictionaryEntry[] = [],
): { text: string; count: number; appliedIds: string[] } {
  const expanded: Array<{
    id?: string;
    pattern: string;
    replacement: string;
    caseSensitive: boolean;
    wholeWord: boolean;
  }> = [];

  for (const entry of entries) {
    if (entry.enabled === false) continue;
    const caseSensitive = entry.caseSensitive ?? false;
    const wholeWord = entry.wholeWord ?? true;

    if (entry.phrase !== undefined) {
      const canonical = entry.phrase.trim();
      if (!canonical) continue;
      const variants = [
        canonical,
        ...(entry.replacement ? [entry.replacement] : []),
        ...(entry.aliases ?? []),
      ];
      for (const variant of variants) {
        const trimmed = variant.trim();
        if (trimmed) {
          expanded.push({
            id: entry.id,
            pattern: trimmed,
            replacement: canonical,
            caseSensitive,
            wholeWord,
          });
        }
      }
    } else if (entry.spoken !== undefined) {
      const spoken = entry.spoken.trim();
      if (!spoken) continue;
      const replacement = entry.replacement ?? spoken;
      expanded.push({
        id: entry.id,
        pattern: spoken,
        replacement,
        caseSensitive,
        wholeWord,
      });
    }
  }

  expanded.sort(
    (a, b) => b.pattern.length - a.pattern.length || Number(b.caseSensitive) - Number(a.caseSensitive),
  );

  if (expanded.length === 0 || !text) {
    return { text, count: 0, appliedIds: [] };
  }

  const spans = collectBoundaryMatches(text, expanded);
  if (spans.length === 0) {
    return { text, count: 0, appliedIds: [] };
  }

  const parts: string[] = [];
  const appliedIds = new Set<string>();
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      parts.push(text.slice(cursor, span.start));
    }
    parts.push(span.item.replacement);
    if (span.item.id) {
      appliedIds.add(span.item.id);
    }
    cursor = span.end;
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return { text: parts.join(''), count: spans.length, appliedIds: Array.from(appliedIds) };
}

function createUniqueSentinelPrefix(text: string, snippets: SnippetEntry[]): string {
  const excludedTexts = [
    text,
    ...snippets.map((s) => s.content ?? s.expansion ?? ''),
  ];
  while (true) {
    const candidate = `${SNIPPET_SENTINEL_PREFIX}${randomUUID().replace(/-/g, '')}_`;
    if (excludedTexts.every((value) => !value.includes(candidate))) {
      return candidate;
    }
  }
}

const SENTINEL_TOKEN_PATTERN = new RegExp(
  `${escapeRegExp(SNIPPET_SENTINEL_PREFIX)}[0-9a-f]{32}_\\d+${escapeRegExp(SNIPPET_SENTINEL_SUFFIX)}`,
  'g',
);

/**
 * Expand spoken snippets in a single pass (longest trigger first).
 * Supports 'phrase', 'contains', 'prefix', 'exact', and 'command' match modes,
 * plus both `content` and `expansion` fields and optional `aliases`.
 */
export function applySnippets(
  text: string,
  snippets: SnippetEntry[] = [],
): { text: string; count: number; tokens: Map<string, string>; appliedIds: string[] } {
  const tokens = new Map<string, string>();
  const appliedIds = new Set<string>();
  const active = snippets.filter(
    (s) => s.enabled !== false && s.trigger.trim().length > 0,
  );
  if (active.length === 0 || !text.trim()) {
    return { text, count: 0, tokens, appliedIds: [] };
  }

  const sentinelPrefix = createUniqueSentinelPrefix(text, active);
  let working = text;
  let count = 0;
  let tokenIndex = 0;

  const getSnippetContent = (s: SnippetEntry): string => s.content ?? s.expansion ?? '';

  const nextToken = (content: string, id?: string): string => {
    const token = `${sentinelPrefix}${tokenIndex}${SNIPPET_SENTINEL_SUFFIX}`;
    tokenIndex += 1;
    tokens.set(token, content);
    count += 1;
    if (id) appliedIds.add(id);
    return token;
  };

  // Handle 'exact' snippets first (whole utterance matches trigger or alias, ignoring trailing punctuation).
  const exactVariants: Array<{ id?: string; trigger: string; content: string; caseSensitive: boolean }> = [];
  for (const s of active) {
    if (s.matchMode !== 'exact') continue;
    const content = getSnippetContent(s);
    const caseSensitive = s.caseSensitive ?? false;
    for (const rawTrig of [s.trigger, ...(s.aliases ?? [])]) {
      const trig = rawTrig.trim();
      if (trig) exactVariants.push({ id: s.id, trigger: trig, content, caseSensitive });
    }
  }
  exactVariants.sort(
    (a, b) => b.trigger.length - a.trigger.length || Number(b.caseSensitive) - Number(a.caseSensitive),
  );

  const strippedForExact = working.trim().replace(/[.!?,;:]+$/, '').trim();
  for (const variant of exactVariants) {
    const matched = variant.caseSensitive
      ? strippedForExact === variant.trigger
      : strippedForExact.toLowerCase() === variant.trigger.toLowerCase();
    if (matched) {
      return {
        text: nextToken(variant.content, variant.id),
        count,
        tokens,
        appliedIds: Array.from(appliedIds),
      };
    }
  }

  // Handle 'prefix' snippets next (utterance starts with trigger at a word boundary).
  const prefixVariants: Array<{ id?: string; trigger: string; content: string; caseSensitive: boolean }> = [];
  for (const s of active) {
    if (s.matchMode !== 'prefix') continue;
    const content = getSnippetContent(s);
    const caseSensitive = s.caseSensitive ?? false;
    for (const rawTrig of [s.trigger, ...(s.aliases ?? [])]) {
      const trig = rawTrig.trim();
      if (trig) prefixVariants.push({ id: s.id, trigger: trig, content, caseSensitive });
    }
  }
  prefixVariants.sort(
    (a, b) => b.trigger.length - a.trigger.length || Number(b.caseSensitive) - Number(a.caseSensitive),
  );
  let prefixToken = '';
  for (const variant of prefixVariants) {
    const prefixRegex = new RegExp(
      `^${buildBoundaryRegex(variant.trigger, { wholeWord: true, flags: 'u' }).source}`,
      variant.caseSensitive ? 'u' : 'iu',
    );
    const match = prefixRegex.exec(working);
    if (match) {
      prefixToken = nextToken(variant.content, variant.id);
      working = working.slice(match[0].length);
      break;
    }
  }

  // Handle 'phrase', 'contains', and 'command' snippets in a single pass (longest pattern first).
  const candidates: Array<{
    id?: string;
    pattern: string;
    caseSensitive: boolean;
    content: string;
    wholeWord: boolean;
  }> = [];

  for (const s of active) {
    if (s.matchMode === 'exact' || s.matchMode === 'prefix') continue;
    const content = getSnippetContent(s);
    const caseSensitive = s.caseSensitive ?? false;

    for (const rawTrig of [s.trigger, ...(s.aliases ?? [])]) {
      const trigger = rawTrig.trim();
      if (!trigger) continue;
      if (s.matchMode === 'command') {
        candidates.push({
          id: s.id,
          pattern: `insert ${trigger}`,
          caseSensitive,
          content,
          wholeWord: true,
        });
        if (!trigger.startsWith('/')) {
          candidates.push({
            id: s.id,
            pattern: `/${trigger}`,
            caseSensitive,
            content,
            wholeWord: true,
          });
        }
      }
      candidates.push({
        id: s.id,
        pattern: trigger,
        caseSensitive,
        content,
        wholeWord: true,
      });
    }
  }

  if (candidates.length === 0) {
    return { text: `${prefixToken}${working}`, count, tokens, appliedIds: Array.from(appliedIds) };
  }

  candidates.sort(
    (a, b) => b.pattern.length - a.pattern.length || Number(b.caseSensitive) - Number(a.caseSensitive),
  );

  const spans = collectBoundaryMatches(working, candidates);
  if (spans.length === 0) {
    return { text: `${prefixToken}${working}`, count, tokens, appliedIds: Array.from(appliedIds) };
  }

  const parts: string[] = [];
  if (prefixToken) {
    parts.push(prefixToken);
  }
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      parts.push(working.slice(cursor, span.start));
    }
    parts.push(nextToken(span.item.content, span.item.id));
    cursor = span.end;
  }
  if (cursor < working.length) {
    parts.push(working.slice(cursor));
  }

  return { text: parts.join(''), count, tokens, appliedIds: Array.from(appliedIds) };
}

function restoreSnippetTokens(text: string, tokens: Map<string, string>): string {
  if (tokens.size === 0) return text;
  return text.replace(SENTINEL_TOKEN_PATTERN, (match) => tokens.get(match) ?? match);
}

function endsWithProtectedTokenOrUrl(text: string): boolean {
  const trimmed = text.trimEnd();
  if (!trimmed) return false;
  if (trimmed.endsWith(SNIPPET_SENTINEL_SUFFIX)) return true;
  const lastWs = Math.max(
    trimmed.lastIndexOf(' '),
    trimmed.lastIndexOf('\n'),
    trimmed.lastIndexOf('\t'),
  );
  const lastToken = trimmed.slice(lastWs + 1);
  if (/^(?:https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.-]+)$/i.test(lastToken)) return true;
  return false;
}

/**
 * Fix punctuation spacing, pronoun casing, sentence capitalization, and optional trailing period.
 * Avoids mutating URLs, email addresses, decimals, abbreviations, and protected snippet tokens.
 */
export function fixTextPunctuation(
  text: string,
  options?: { appendTrailingPeriod?: boolean; autoCapitalization?: boolean },
): { text: string; changed: boolean } {
  const original = text;
  if (!text.trim()) {
    return { text: '', changed: original !== '' };
  }

  const autoCapitalization = options?.autoCapitalization ?? true;
  let result = normalizeWhitespace(text);

  // Remove space before punctuation.
  result = result.replace(/\s+([,.;:!?])/g, '$1');

  // Ensure a single space after sentence/clause punctuation when followed by a letter,
  // while preserving decimals (3.14), times (10:30), domains/files (foo.ts), and ellipses (...).
  result = result.replace(/([,!?;:])(?=[A-Za-z])/g, '$1 ');
  result = result.replace(/(^|\s)([A-Za-z]+)\.([A-Za-z]{2,})(?=\s|$)/g, (m, pre: string, left: string, right: string) => {
    // Keep common domain/file extensions intact (e.g. app.ts, google.com, v1.json)
    if (
      /^(?:com|org|net|io|ai|ch|de|uk|dev|app|ts|tsx|js|jsx|json|md|py|go|rs|css|html|pdf|png|jpg|wav|mp3)$/i.test(
        right,
      )
    ) {
      return m;
    }
    return `${pre}${left}. ${right}`;
  });

  if (autoCapitalization) {
    // Capitalize standalone "i" pronouns ("i", "i'm", "i've", "i'll", "i'd").
    result = result.replace(/(?<![A-Za-z0-9_/.@-])\bi(?=(?:'(?:m|ve|ll|d))?\b)/g, 'I');

    // Capitalize start of text and start of lines (unless it starts with a protected snippet sentinel, URL, or email).
    result = result.replace(/(^|\n)([a-z])(\S*)/g, (full, prefix: string, first: string, rest: string) => {
      const word = first + rest;
      if (
        word.startsWith(SNIPPET_SENTINEL_PREFIX) ||
        /^https?:\/\//i.test(word) ||
        /^[\w.+-]+@[\w.-]+/.test(word)
      ) {
        return full;
      }
      return `${prefix}${first.toUpperCase()}${rest}`;
    });

    // Capitalize after sentence-ending punctuation (. ! ?), skipping known abbreviations.
    result = result.replace(
      /([.!?])(\s+)([a-z])/g,
      (full, punct: string, space: string, nextFirst: string, offset: number) => {
        if (punct === '.') {
          let wordStart = offset;
          while (wordStart > 0 && !/\s/.test(result[wordStart - 1])) {
            wordStart -= 1;
          }
          const prevWord = result.slice(wordStart, offset);
          if (ABBREVIATIONS.has(prevWord.toLowerCase())) {
            return full;
          }
        }

        const tokenStart = offset + punct.length + space.length;
        let tokenEnd = tokenStart;
        while (tokenEnd < result.length && !/\s/.test(result[tokenEnd])) {
          tokenEnd += 1;
        }
        const nextToken = result.slice(tokenStart, tokenEnd);
        if (
          nextToken.startsWith(SNIPPET_SENTINEL_PREFIX) ||
          /^https?:\/\//i.test(nextToken) ||
          /^[\w.+-]+@[\w.-]+/.test(nextToken)
        ) {
          return full;
        }
        return `${punct}${space}${nextFirst.toUpperCase()}`;
      },
    );
  }

  // Append trailing period for multi-word prose unless already terminated or ending in snippet/URL/email.
  const shouldAppendPeriod = options?.appendTrailingPeriod ?? true;
  if (
    shouldAppendPeriod &&
    /[A-Za-z0-9]$/.test(result) &&
    !endsWithProtectedTokenOrUrl(result)
  ) {
    const wordCount = result.trim().split(/\s+/).length;
    if (wordCount >= 3) {
      result = `${result}.`;
    }
  }

  return {
    text: result,
    changed: result !== original,
  };
}

/**
 * Deterministic rule-based cleanup pipeline:
 * spoken formatting -> filler/stutter removal -> dictionary -> snippets -> punctuation -> restore snippets.
 */
export function cleanupTranscript(rawText: string, options?: CleanupOptions): CleanupResult {
  const removeFillers = options?.removeFillers ?? true;
  const fixPunctuation = options?.fixPunctuation ?? true;
  const autoCapitalization = options?.autoCapitalization ?? true;
  const smartFormatting = options?.smartFormatting ?? true;
  const spokenPunctuation: SpokenPunctuationMode =
    options?.spokenPunctuation ?? (smartFormatting ? 'safe' : 'off');
  const appendTrailingPeriod = options?.appendTrailingPeriod ?? true;

  let working = normalizeWhitespace(rawText);
  if (!working) {
    return {
      rawText,
      text: '',
      stats: {
        mode: 'rules',
        fillersRemoved: 0,
        stuttersRemoved: 0,
        dictionaryReplacements: 0,
        snippetExpansions: 0,
        punctuationFixed: false,
        appliedDictionaryIds: [],
        appliedSnippetIds: [],
      },
    };
  }

  if (smartFormatting && spokenPunctuation !== 'off') {
    working = applySpokenFormatting(working, spokenPunctuation);
  }

  let fillersRemoved = 0;
  let stuttersRemoved = 0;
  if (removeFillers) {
    const fillerRes = removeFillerWords(working);
    working = fillerRes.text;
    fillersRemoved = fillerRes.count;
    stuttersRemoved = fillerRes.stuttersRemoved;
  }

  const dictRes = applyDictionary(working, options?.dictionary);
  working = dictRes.text;

  const snippetRes = applySnippets(working, options?.snippets);
  working = snippetRes.text;

  let punctuationFixed = false;
  if ((fixPunctuation || autoCapitalization) && working) {
    // If the entire text is a single standalone snippet token, preserve it verbatim.
    const trimmed = working.trim();
    const isSingleSnippet =
      snippetRes.tokens.size === 1 && snippetRes.tokens.has(trimmed);
    if (!isSingleSnippet) {
      const punctRes = fixTextPunctuation(working, {
        appendTrailingPeriod: fixPunctuation ? appendTrailingPeriod : false,
        autoCapitalization,
      });
      working = punctRes.text;
      punctuationFixed = punctRes.changed;
    }
  }

  const finalText = restoreSnippetTokens(working, snippetRes.tokens);

  return {
    rawText,
    text: finalText,
    stats: {
      mode: 'rules',
      fillersRemoved,
      stuttersRemoved,
      dictionaryReplacements: dictRes.count,
      snippetExpansions: snippetRes.count,
      punctuationFixed,
      appliedDictionaryIds: dictRes.appliedIds,
      appliedSnippetIds: snippetRes.appliedIds,
    },
  };
}

export class Transcriber {
  private config: TranscriberConfig;
  private readonly fetchFn: typeof fetch;

  constructor(config: TranscriberConfig = {}) {
    this.config = { ...config };
    this.fetchFn = config.fetchFn ?? globalThis.fetch;
  }

  public updateConfig(patch: Partial<TranscriberConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  public getConfig(): Readonly<TranscriberConfig> {
    return { ...this.config };
  }

  public getCapabilities(): TranscriberCapabilities {
    const openaiConfigured = Boolean(this.config.openaiApiKey?.trim());
    const groqConfigured = Boolean(this.config.groqApiKey?.trim());
    const localConfigured = Boolean(
      this.config.localEndpoint?.trim() ||
        (this.config.localCommand?.trim() && this.config.localModelPath?.trim()),
    );
    const effectiveProvider = this.resolvePrimaryProvider(this.config.provider ?? 'auto');
    return {
      openaiConfigured,
      groqConfigured,
      localConfigured,
      mockAvailable: true,
      llmCleanupAvailable: openaiConfigured || groqConfigured,
      effectiveProvider,
    };
  }

  /**
   * Transcribe audio and run the configured cleanup pipeline.
   */
  public async transcribe(
    audio: AudioInput,
    options: TranscribeOptions = {},
  ): Promise<TranscriptionResult> {
    const startedAt = Date.now();
    const bytes = toUint8Array(audio.buffer);

    if (bytes.byteLength === 0) {
      throw new TranscriberError('EMPTY_AUDIO', 'Audio input buffer is empty.');
    }

    const mimeType = detectMimeType(bytes, audio.mimeType, audio.fileName);
    const fileName = resolveFileName(mimeType, audio.fileName);
    const normalizedPreference = this.normalizeProviderPreference(
      options.provider ?? this.config.provider ?? 'auto',
    );
    const allowFallback =
      options.allowFallback ??
      this.config.allowFallback ??
      (normalizedPreference === 'auto' || normalizedPreference === 'local');

    const dictionary = options.dictionary ?? this.config.dictionary ?? [];
    const snippets = options.snippets ?? this.config.snippets ?? [];
    const language = options.language ?? this.config.language;
    const whisperPrompt = buildWhisperVocabularyPrompt(
      options.prompt ?? this.config.prompt,
      dictionary,
    );

    const providerChain = this.buildProviderChain(normalizedPreference, allowFallback);
    const warnings: string[] = [];

    let sttOutput: {
      rawText: string;
      providerUsed: TranscriptionProvider;
      modelUsed: string;
      language?: string;
      segments?: TranscriptionSegment[];
      audioDurationMs?: number;
    } | null = null;

    let lastError: unknown;

    for (const candidate of providerChain) {
      if (options.signal?.aborted) {
        throw new TranscriberError('ABORTED', 'Transcription aborted', {
          cause: options.signal.reason,
        });
      }

      try {
        if (candidate === 'openai') {
          sttOutput = await this.transcribeOpenAICompatible(
            'openai',
            bytes,
            mimeType,
            fileName,
            {
              apiKey: this.config.openaiApiKey,
              baseUrl: this.config.openaiBaseUrl ?? DEFAULT_OPENAI_BASE_URL,
              model: this.config.openaiWhisperModel ?? DEFAULT_OPENAI_WHISPER_MODEL,
              language,
              prompt: whisperPrompt,
              signal: options.signal,
            },
          );
          break;
        }

        if (candidate === 'groq') {
          sttOutput = await this.transcribeOpenAICompatible(
            'groq',
            bytes,
            mimeType,
            fileName,
            {
              apiKey: this.config.groqApiKey,
              baseUrl: this.config.groqBaseUrl ?? DEFAULT_GROQ_BASE_URL,
              model: this.config.groqWhisperModel ?? DEFAULT_GROQ_WHISPER_MODEL,
              language,
              prompt: whisperPrompt,
              signal: options.signal,
            },
          );
          break;
        }

        if (candidate === 'local') {
          sttOutput = await this.transcribeLocal(
            bytes,
            mimeType,
            fileName,
            language,
            whisperPrompt,
            options.signal,
          );
          break;
        }

        if (candidate === 'mock') {
          sttOutput = this.transcribeMock(audio, mimeType, bytes.byteLength, language);
          break;
        }
      } catch (err) {
        if (err instanceof TranscriberError && err.code === 'ABORTED') {
          throw err;
        }
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`Provider "${candidate}" failed: ${msg}`);
        if (!allowFallback) {
          throw err;
        }
      }
    }

    if (!sttOutput) {
      if (lastError instanceof Error) {
        throw lastError;
      }
      throw new TranscriberError(
        'PROVIDER_ERROR',
        'All configured transcription providers failed.',
      );
    }

    const cleanupResult = await this.cleanupText(sttOutput.rawText, {
      cleanupMode: options.cleanupMode,
      writingStyle: options.writingStyle,
      removeFillers: options.removeFillers,
      fixPunctuation: options.fixPunctuation,
      autoCapitalization: options.autoCapitalization,
      smartFormatting: options.smartFormatting,
      spokenPunctuation: options.spokenPunctuation,
      appendTrailingPeriod: options.appendTrailingPeriod,
      customPrompt: options.customPrompt,
      dictionary,
      snippets,
      appContext: options.appContext,
      signal: options.signal,
      preferredProvider: sttOutput.providerUsed,
      warnings,
    });

    return {
      rawText: sttOutput.rawText,
      text: cleanupResult.text,
      providerUsed: sttOutput.providerUsed,
      modelUsed: sttOutput.modelUsed,
      cleanupApplied: cleanupResult.stats,
      durationMs: Date.now() - startedAt,
      audioDurationMs: audio.durationMs ?? sttOutput.audioDurationMs,
      language: sttOutput.language ?? language,
      segments: sttOutput.segments,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  /**
   * Run LLM and/or rule-based cleanup, dictionary replacement, and snippet expansion
   * on raw transcript text.
   */
  public async cleanupText(
    rawText: string,
    options: {
      cleanupMode?: CleanupMode;
      writingStyle?: WritingStyle;
      removeFillers?: boolean;
      fixPunctuation?: boolean;
      autoCapitalization?: boolean;
      smartFormatting?: boolean;
      spokenPunctuation?: SpokenPunctuationMode;
      appendTrailingPeriod?: boolean;
      customPrompt?: string;
      dictionary?: DictionaryEntry[];
      snippets?: SnippetEntry[];
      appContext?: AppContext;
      signal?: AbortSignal;
      preferredProvider?: TranscriptionProvider;
      warnings?: string[];
    } = {},
  ): Promise<CleanupResult> {
    const mode = options.cleanupMode ?? this.config.cleanupMode ?? 'hybrid';
    const dictionary = options.dictionary ?? this.config.dictionary ?? [];
    const snippets = options.snippets ?? this.config.snippets ?? [];
    const removeFillers = options.removeFillers ?? this.config.removeFillers ?? true;
    const fixPunctuation = options.fixPunctuation ?? this.config.fixPunctuation ?? true;
    const autoCapitalization =
      options.autoCapitalization ?? this.config.autoCapitalization ?? true;
    const smartFormatting = options.smartFormatting ?? this.config.smartFormatting ?? true;
    const writingStyle = options.writingStyle ?? this.config.writingStyle;
    const customPrompt = options.customPrompt ?? this.config.customPrompt;
    const spokenPunctuation =
      options.spokenPunctuation ??
      this.config.spokenPunctuation ??
      (smartFormatting ? 'safe' : 'off');
    const appendTrailingPeriod =
      options.appendTrailingPeriod ?? this.config.appendTrailingPeriod ?? true;

    const normalizedRaw = normalizeWhitespace(rawText);
    if (!normalizedRaw) {
      return {
        rawText,
        text: '',
        stats: {
          mode: mode === 'off' ? 'off' : 'rules',
          fillersRemoved: 0,
          stuttersRemoved: 0,
          dictionaryReplacements: 0,
          snippetExpansions: 0,
          punctuationFixed: false,
          appliedDictionaryIds: [],
          appliedSnippetIds: [],
        },
      };
    }

    if (mode === 'off') {
      const dictRes = applyDictionary(normalizedRaw, dictionary);
      const snippetRes = applySnippets(dictRes.text, snippets);
      return {
        rawText,
        text: restoreSnippetTokens(snippetRes.text, snippetRes.tokens),
        stats: {
          mode: 'off',
          fillersRemoved: 0,
          stuttersRemoved: 0,
          dictionaryReplacements: dictRes.count,
          snippetExpansions: snippetRes.count,
          punctuationFixed: false,
          appliedDictionaryIds: dictRes.appliedIds,
          appliedSnippetIds: snippetRes.appliedIds,
        },
      };
    }

    // Fast path: if the filler-cleaned utterance is an exact snippet trigger, expand immediately
    // without paying an LLM round-trip.
    const preFillerRes = removeFillers
      ? removeFillerWords(normalizedRaw)
      : { text: normalizedRaw, count: 0, stuttersRemoved: 0 };
    const exactMatchCheck = applySnippets(
      preFillerRes.text,
      snippets.filter((s) => s.matchMode === 'exact'),
    );
    if (exactMatchCheck.count > 0 && exactMatchCheck.tokens.has(exactMatchCheck.text.trim())) {
      return {
        rawText,
        text: restoreSnippetTokens(exactMatchCheck.text, exactMatchCheck.tokens),
        stats: {
          mode: 'rules',
          fillersRemoved: preFillerRes.count,
          stuttersRemoved: preFillerRes.stuttersRemoved,
          dictionaryReplacements: 0,
          snippetExpansions: exactMatchCheck.count,
          punctuationFixed: false,
          appliedDictionaryIds: [],
          appliedSnippetIds: exactMatchCheck.appliedIds,
        },
      };
    }

    const llmTarget = this.resolveLlmCleanupTarget(options.preferredProvider);
    const shouldAttemptLlm = (mode === 'llm' || mode === 'hybrid') && llmTarget !== null;

    if (shouldAttemptLlm && llmTarget) {
      try {
        const llmCleaned = await this.runLlmCleanup(normalizedRaw, {
          target: llmTarget,
          removeFillers,
          fixPunctuation,
          autoCapitalization,
          smartFormatting,
          writingStyle,
          customPrompt,
          dictionary,
          appContext: options.appContext,
          signal: options.signal,
        });

        // Apply deterministic dictionary and snippet replacements after LLM cleanup so
        // exact casing, technical names, and snippet contents are guaranteed.
        const dictRes = applyDictionary(llmCleaned, dictionary);
        const snippetRes = applySnippets(dictRes.text, snippets);

        // If the entire output reduced to a single snippet with an LLM-added trailing period,
        // strip that stray period so emails/URLs/signatures stay clean.
        let finalText = snippetRes.text.trim();
        if (snippetRes.tokens.size === 1) {
          const onlyToken = Array.from(snippetRes.tokens.keys())[0];
          if (finalText === `${onlyToken}.` && !normalizedRaw.endsWith('.')) {
            finalText = onlyToken;
          }
        }
        finalText = restoreSnippetTokens(finalText, snippetRes.tokens);

        return {
          rawText,
          text: finalText,
          stats: {
            mode: 'llm',
            fillersRemoved: 0,
            stuttersRemoved: 0,
            dictionaryReplacements: dictRes.count,
            snippetExpansions: snippetRes.count,
            punctuationFixed: fixPunctuation,
            appliedDictionaryIds: dictRes.appliedIds,
            appliedSnippetIds: snippetRes.appliedIds,
          },
        };
      } catch (err) {
        if (err instanceof TranscriberError && err.code === 'ABORTED') {
          throw err;
        }
        const msg = err instanceof Error ? err.message : String(err);
        options.warnings?.push(`LLM cleanup fell back to rule-based cleanup: ${msg}`);
      }
    }

    return cleanupTranscript(rawText, {
      removeFillers,
      fixPunctuation,
      autoCapitalization,
      smartFormatting,
      spokenPunctuation,
      appendTrailingPeriod,
      dictionary,
      snippets,
    });
  }

  private normalizeProviderPreference(preference: ProviderPreference): TranscriptionProvider | 'auto' {
    if (preference === 'whisper-local' || preference === 'custom') {
      return 'local';
    }
    return preference;
  }

  private resolvePrimaryProvider(preference: ProviderPreference): TranscriptionProvider {
    const normalized = this.normalizeProviderPreference(preference);
    if (normalized !== 'auto') return normalized;
    if (this.config.openaiApiKey?.trim()) return 'openai';
    if (this.config.groqApiKey?.trim()) return 'groq';
    if (
      this.config.localEndpoint?.trim() ||
      (this.config.localCommand?.trim() && this.config.localModelPath?.trim())
    ) {
      return 'local';
    }
    return 'mock';
  }

  private buildProviderChain(
    preference: TranscriptionProvider | 'auto',
    allowFallback: boolean,
  ): TranscriptionProvider[] {
    if (preference === 'auto') {
      const chain: TranscriptionProvider[] = [];
      if (this.config.openaiApiKey?.trim()) chain.push('openai');
      if (this.config.groqApiKey?.trim()) chain.push('groq');
      if (
        this.config.localEndpoint?.trim() ||
        (this.config.localCommand?.trim() && this.config.localModelPath?.trim())
      ) {
        chain.push('local');
      }
      if (allowFallback || chain.length === 0) {
        chain.push('mock');
      }
      return chain;
    }

    if (!allowFallback) {
      return [preference];
    }

    const chain: TranscriptionProvider[] = [preference];
    if (preference !== 'openai' && this.config.openaiApiKey?.trim()) chain.push('openai');
    if (preference !== 'groq' && this.config.groqApiKey?.trim()) chain.push('groq');
    if (
      preference !== 'local' &&
      (this.config.localEndpoint?.trim() ||
        (this.config.localCommand?.trim() && this.config.localModelPath?.trim()))
    ) {
      chain.push('local');
    }
    if (preference !== 'mock') chain.push('mock');
    return chain;
  }

  private resolveLlmCleanupTarget(
    preferredProvider?: TranscriptionProvider,
  ): { provider: 'openai' | 'groq'; apiKey: string; baseUrl: string; model: string } | null {
    const pref = this.config.cleanupProvider ?? 'auto';
    const openaiKey = this.config.openaiApiKey?.trim();
    const groqKey = this.config.groqApiKey?.trim();

    const makeOpenAi = (): {
      provider: 'openai';
      apiKey: string;
      baseUrl: string;
      model: string;
    } | null =>
      openaiKey
        ? {
            provider: 'openai',
            apiKey: openaiKey,
            baseUrl: normalizeBaseUrl(this.config.openaiBaseUrl ?? DEFAULT_OPENAI_BASE_URL),
            model: this.config.openaiCleanupModel ?? DEFAULT_OPENAI_CLEANUP_MODEL,
          }
        : null;

    const makeGroq = (): {
      provider: 'groq';
      apiKey: string;
      baseUrl: string;
      model: string;
    } | null =>
      groqKey
        ? {
            provider: 'groq',
            apiKey: groqKey,
            baseUrl: normalizeBaseUrl(this.config.groqBaseUrl ?? DEFAULT_GROQ_BASE_URL),
            model: this.config.groqCleanupModel ?? DEFAULT_GROQ_CLEANUP_MODEL,
          }
        : null;

    if (pref === 'openai') return makeOpenAi();
    if (pref === 'groq') return makeGroq();

    if (preferredProvider === 'groq') {
      return makeGroq() ?? makeOpenAi();
    }
    return makeOpenAi() ?? makeGroq();
  }

  private async transcribeOpenAICompatible(
    provider: 'openai' | 'groq',
    bytes: Uint8Array,
    mimeType: string,
    fileName: string,
    params: {
      apiKey?: string;
      baseUrl: string;
      model: string;
      language?: string;
      prompt?: string;
      signal?: AbortSignal;
    },
  ): Promise<{
    rawText: string;
    providerUsed: 'openai' | 'groq';
    modelUsed: string;
    language?: string;
    segments?: TranscriptionSegment[];
    audioDurationMs?: number;
  }> {
    const apiKey = params.apiKey?.trim();
    if (!apiKey) {
      throw new TranscriberError(
        'MISSING_API_KEY',
        `Missing API key for ${provider} transcription provider.`,
        { provider },
      );
    }

    const endpoint = `${normalizeBaseUrl(params.baseUrl)}/audio/transcriptions`;
    const responseFormat = params.model.startsWith('gpt-4o') ? 'json' : 'verbose_json';

    const json = await this.fetchJsonWithRetry<Record<string, unknown>>(
      provider,
      endpoint,
      () => ({
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: createAudioFormData(bytes, mimeType, fileName, {
          model: params.model,
          response_format: responseFormat,
          temperature: String(this.config.temperature ?? 0),
          language: params.language,
          prompt: params.prompt,
        }),
      }),
      params.signal,
    );

    const text = typeof json.text === 'string' ? json.text : '';
    const segmentsRaw = Array.isArray(json.segments) ? json.segments : undefined;
    const segments: TranscriptionSegment[] | undefined = segmentsRaw
      ?.map((seg): TranscriptionSegment | null => {
        if (!seg || typeof seg !== 'object') return null;
        const record = seg as Record<string, unknown>;
        return {
          start: typeof record.start === 'number' ? record.start : undefined,
          end: typeof record.end === 'number' ? record.end : undefined,
          text: typeof record.text === 'string' ? record.text : '',
        };
      })
      .filter((s): s is TranscriptionSegment => s !== null && s.text.length > 0);

    const durationSec = typeof json.duration === 'number' ? json.duration : undefined;

    return {
      rawText: text,
      providerUsed: provider,
      modelUsed: params.model,
      language: typeof json.language === 'string' ? json.language : undefined,
      segments,
      audioDurationMs: durationSec !== undefined ? Math.round(durationSec * 1000) : undefined,
    };
  }

  private async transcribeLocal(
    bytes: Uint8Array,
    mimeType: string,
    fileName: string,
    language?: string,
    prompt?: string,
    signal?: AbortSignal,
  ): Promise<{
    rawText: string;
    providerUsed: 'local';
    modelUsed: string;
    language?: string;
    segments?: TranscriptionSegment[];
  }> {
    const endpoint = this.config.localEndpoint?.trim();
    if (endpoint) {
      const localModel = this.config.localModelPath?.trim() || 'whisper-1';
      const json = await this.fetchJsonWithRetry<Record<string, unknown>>(
        'local',
        endpoint,
        () => ({
          method: 'POST',
          body: createAudioFormData(bytes, mimeType, fileName, {
            model: localModel,
            response_format: 'json',
            language,
            prompt,
          }),
        }),
        signal,
      );

      if (typeof json.text !== 'string') {
        throw new TranscriberError(
          'INVALID_RESPONSE',
          'Local Whisper endpoint returned a response without a "text" field.',
          { provider: 'local' },
        );
      }

      return {
        rawText: json.text,
        providerUsed: 'local',
        modelUsed: 'local-http-whisper',
        language: typeof json.language === 'string' ? json.language : language,
      };
    }

    const command = this.config.localCommand?.trim();
    const modelPath = this.config.localModelPath?.trim();
    if (command && modelPath) {
      const tempDir = await mkdtemp(join(tmpdir(), 'openflow-whisper-'));
      const safeBaseName = basename(fileName).replace(/[^A-Za-z0-9._-]/g, '_') || 'recording.webm';
      const audioPath = join(tempDir, `${randomUUID()}-${safeBaseName}`);
      try {
        await writeFile(audioPath, bytes);
        const args = ['-m', modelPath, '-f', audioPath, '-nt'];
        if (language?.trim()) {
          args.push('-l', language.trim());
        }
        if (prompt?.trim()) {
          args.push('--prompt', prompt.trim());
        }

        const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        const { stdout } = await execFileAsync(command, args, {
          timeout: timeoutMs,
          maxBuffer: 10 * 1024 * 1024,
          signal,
        });

        return {
          rawText: stdout.trim(),
          providerUsed: 'local',
          modelUsed: modelPath,
          language,
        };
      } catch (err) {
        if (signal?.aborted) {
          throw new TranscriberError('ABORTED', 'Local transcription aborted', {
            provider: 'local',
            cause: err,
          });
        }
        throw new TranscriberError(
          'LOCAL_UNAVAILABLE',
          `Local Whisper CLI execution failed: ${err instanceof Error ? err.message : String(err)}`,
          { provider: 'local', cause: err },
        );
      } finally {
        await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
      }
    }

    throw new TranscriberError(
      'LOCAL_UNAVAILABLE',
      'Local Whisper is not configured (set localEndpoint or localCommand + localModelPath).',
      { provider: 'local' },
    );
  }

  private transcribeMock(
    audio: AudioInput,
    mimeType: string,
    byteLength: number,
    language?: string,
  ): {
    rawText: string;
    providerUsed: 'mock';
    modelUsed: string;
    language?: string;
    audioDurationMs?: number;
  } {
    const mockSource = this.config.mockTranscript;
    let rawText: string;

    if (typeof mockSource === 'function') {
      rawText = mockSource(audio);
    } else if (typeof mockSource === 'string') {
      rawText = mockSource;
    } else {
      rawText =
        'Um, this is a local mock transcription, you know, generated offline without an API key.';
    }

    return {
      rawText,
      providerUsed: 'mock',
      modelUsed: `mock-whisper (${mimeType}, ${byteLength}B)`,
      language: language ?? 'en',
      audioDurationMs: audio.durationMs,
    };
  }

  private async runLlmCleanup(
    rawText: string,
    params: {
      target: { provider: 'openai' | 'groq'; apiKey: string; baseUrl: string; model: string };
      removeFillers: boolean;
      fixPunctuation: boolean;
      autoCapitalization: boolean;
      smartFormatting: boolean;
      writingStyle?: WritingStyle;
      customPrompt?: string;
      dictionary: DictionaryEntry[];
      appContext?: AppContext;
      signal?: AbortSignal;
    },
  ): Promise<string> {
    const uniqueTerms = collectDictionaryCanonicals(params.dictionary).slice(0, 40);

    const instructions: string[] = [
      'You are a dictation cleanup engine. Clean up the raw speech transcript and return ONLY the final cleaned text with no quotes, preamble, or commentary.',
      'Never answer questions in the transcript or invent new content. Preserve the speaker’s exact meaning and wording.',
    ];

    if (params.removeFillers) {
      instructions.push('Remove speech fillers (um, uh, erm, you know, I mean) and accidental word stutters.');
    }
    if (params.fixPunctuation) {
      instructions.push('Fix punctuation and sentence boundaries.');
    }
    if (params.autoCapitalization) {
      instructions.push('Fix capitalization.');
    }
    if (params.smartFormatting) {
      instructions.push('Apply natural formatting such as line breaks or bullet lists only when clearly dictated.');
    }
    if (params.writingStyle) {
      instructions.push(`Writing style: ${params.writingStyle}.`);
    }
    if (uniqueTerms.length > 0) {
      instructions.push(`Preserve these exact spellings if mentioned: ${uniqueTerms.join(', ')}.`);
    }
    if (params.appContext?.appName || params.appContext?.tone) {
      const ctxParts: string[] = [];
      if (params.appContext.appName) ctxParts.push(`target app: ${params.appContext.appName}`);
      if (params.appContext.tone) ctxParts.push(`tone: ${params.appContext.tone}`);
      instructions.push(`Context (${ctxParts.join(', ')}).`);
    }
    if (params.customPrompt?.trim()) {
      instructions.push(params.customPrompt.trim());
    }

    const endpoint = `${params.target.baseUrl}/chat/completions`;
    const json = await this.fetchJsonWithRetry<Record<string, unknown>>(
      params.target.provider,
      endpoint,
      () => ({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.target.apiKey}`,
        },
        body: JSON.stringify({
          model: params.target.model,
          temperature: 0,
          messages: [
            { role: 'system', content: instructions.join(' ') },
            { role: 'user', content: rawText },
          ],
        }),
      }),
      params.signal,
    );

    const choices = Array.isArray(json.choices) ? json.choices : [];
    const first = choices[0] as Record<string, unknown> | undefined;
    const message = first?.message as Record<string, unknown> | undefined;
    const content = typeof message?.content === 'string' ? message.content.trim() : '';

    if (!content) {
      throw new TranscriberError(
        'INVALID_RESPONSE',
        `LLM cleanup (${params.target.provider}) returned empty content.`,
        { provider: params.target.provider },
      );
    }

    // Guard against LLM hallucination / answering the prompt instead of cleaning dictation.
    if (content.length > Math.max(rawText.length * 3, rawText.length + 250)) {
      throw new TranscriberError(
        'INVALID_RESPONSE',
        `LLM cleanup (${params.target.provider}) output exceeded safety length ratio.`,
        { provider: params.target.provider },
      );
    }

    return content;
  }

  private async fetchJsonWithRetry<T>(
    provider: TranscriptionProvider,
    url: string,
    initFactory: () => RequestInit,
    externalSignal?: AbortSignal,
  ): Promise<T> {
    const maxRetries = Math.max(0, this.config.maxRetries ?? DEFAULT_MAX_RETRIES);
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    let attempt = 0;
    while (true) {
      const timeoutCtrl = createTimeoutController(timeoutMs, externalSignal);
      try {
        const response = await this.fetchFn(url, {
          ...initFactory(),
          signal: timeoutCtrl.signal,
        });

        if (!response.ok) {
          const errorBody = await response.text().catch(() => '');
          const retryable = response.status === 429 || response.status >= 500;
          const err = new TranscriberError(
            'PROVIDER_ERROR',
            `${provider} API returned HTTP ${response.status}: ${errorBody.slice(0, 300) || response.statusText}`,
            {
              provider,
              statusCode: response.status,
              retryable,
            },
          );

          if (retryable && attempt < maxRetries) {
            const retryAfterMs =
              parseRetryAfterMs(response.headers.get('retry-after')) ??
              Math.min(400 * 2 ** attempt, MAX_RETRY_DELAY_MS);
            attempt += 1;
            await sleepWithAbort(retryAfterMs, externalSignal);
            continue;
          }
          throw err;
        }

        let parsed: T;
        try {
          parsed = (await response.json()) as T;
        } catch (parseErr) {
          throw new TranscriberError(
            'INVALID_RESPONSE',
            `${provider} API returned invalid JSON payload.`,
            { provider, cause: parseErr },
          );
        }
        if (!parsed || typeof parsed !== 'object') {
          throw new TranscriberError(
            'INVALID_RESPONSE',
            `${provider} API returned non-object JSON payload.`,
            { provider },
          );
        }
        return parsed;
      } catch (err) {
        if (err instanceof TranscriberError) {
          throw err;
        }
        if (externalSignal?.aborted) {
          throw new TranscriberError('ABORTED', 'Request aborted by caller.', {
            provider,
            cause: err,
          });
        }
        if (timeoutCtrl.didTimeout()) {
          const timeoutErr = new TranscriberError(
            'TIMEOUT',
            `${provider} request timed out after ${timeoutMs}ms.`,
            { provider, retryable: true, cause: err },
          );
          if (attempt < maxRetries) {
            attempt += 1;
            await sleepWithAbort(Math.min(400 * 2 ** attempt, MAX_RETRY_DELAY_MS), externalSignal);
            continue;
          }
          throw timeoutErr;
        }

        const netErr = new TranscriberError(
          'NETWORK_ERROR',
          `Network error calling ${provider}: ${err instanceof Error ? err.message : String(err)}`,
          { provider, retryable: true, cause: err },
        );
        if (attempt < maxRetries) {
          attempt += 1;
          await sleepWithAbort(Math.min(400 * 2 ** attempt, MAX_RETRY_DELAY_MS), externalSignal);
          continue;
        }
        throw netErr;
      } finally {
        timeoutCtrl.cleanup();
      }
    }
  }
}

export function createTranscriber(config?: TranscriberConfig): Transcriber {
  return new Transcriber(config);
}

/**
 * Convenience adapter mapping persisted `Settings` (`shared/types.ts`) into a configured `Transcriber`.
 */
export function createTranscriberFromSettings(settings: {
  transcription: {
    sttProvider: string;
    sttModel?: string;
    language?: string;
    openaiApiKey?: string;
    groqApiKey?: string;
    localWhisperModelPath?: string;
    customEndpointUrl?: string;
  };
  formatting: {
    enablePostProcessing?: boolean;
    llmProvider?: string;
    llmModel?: string;
    defaultStyle?: WritingStyle;
    removeFillerWords?: boolean;
    autoPunctuation?: boolean;
    autoCapitalization?: boolean;
    smartFormatting?: boolean;
    customPrompt?: string;
  };
  dictionary?: DictionaryEntry[];
  snippets?: SnippetEntry[];
}): Transcriber {
  const { transcription, formatting } = settings;

  let provider: ProviderPreference = 'auto';
  if (transcription.sttProvider === 'openai') provider = 'openai';
  else if (transcription.sttProvider === 'groq') provider = 'groq';
  else if (transcription.sttProvider === 'whisper-local' || transcription.sttProvider === 'custom') {
    provider = 'local';
  }

  let cleanupMode: CleanupMode = 'hybrid';
  if (formatting.enablePostProcessing === false) {
    cleanupMode = 'off';
  } else if (formatting.llmProvider === 'none') {
    cleanupMode = 'rules';
  }

  const cleanupProvider: 'auto' | 'openai' | 'groq' =
    formatting.llmProvider === 'openai'
      ? 'openai'
      : formatting.llmProvider === 'groq'
        ? 'groq'
        : 'auto';

  return new Transcriber({
    provider,
    allowFallback: true,
    openaiApiKey: transcription.openaiApiKey,
    groqApiKey: transcription.groqApiKey,
    openaiWhisperModel:
      transcription.sttProvider === 'openai' && transcription.sttModel
        ? transcription.sttModel
        : undefined,
    groqWhisperModel:
      transcription.sttProvider === 'groq' && transcription.sttModel
        ? transcription.sttModel
        : undefined,
    openaiCleanupModel:
      formatting.llmProvider === 'openai' && formatting.llmModel ? formatting.llmModel : undefined,
    groqCleanupModel:
      formatting.llmProvider === 'groq' && formatting.llmModel ? formatting.llmModel : undefined,
    localEndpoint: transcription.customEndpointUrl || undefined,
    localModelPath: transcription.localWhisperModelPath || undefined,
    language:
      transcription.language && transcription.language !== 'auto'
        ? transcription.language
        : undefined,
    cleanupMode,
    cleanupProvider,
    writingStyle: formatting.defaultStyle,
    removeFillers: formatting.removeFillerWords ?? true,
    fixPunctuation: formatting.autoPunctuation ?? true,
    autoCapitalization: formatting.autoCapitalization ?? true,
    smartFormatting: formatting.smartFormatting ?? true,
    customPrompt: formatting.customPrompt,
    dictionary: settings.dictionary,
    snippets: settings.snippets,
  });
}
