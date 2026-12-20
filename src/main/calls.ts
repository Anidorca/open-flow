import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import fsp, { type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { App } from 'electron';
import type {
  ActiveAppContext,
  AudioChunk,
  AudioSampleFormat,
  CallAudioSource as SharedCallAudioSource,
  CallParticipant,
  CallPlatform as SharedCallPlatform,
  CallRecording,
  CallRecordingStatus,
  CallTranscript,
  LlmProvider,
  Settings,
} from '../shared/types';
import type { AppSettings } from './store';
import {
  cleanupTranscript,
  createTranscriberFromSettings,
  resolveCloudWhisperModel,
  Transcriber,
  type AudioInput,
  type DictionaryEntry,
  type ProviderPreference,
  type SnippetEntry,
  type TranscribeOptions,
  type TranscriberConfig,
  type TranscriptionResult,
} from './transcriber';

const execFileAsync = promisify(execFile);

// ---------------------------------------------------------------------------
// Public Domain Types
// ---------------------------------------------------------------------------

export const CALLS_STORE_SCHEMA_VERSION = 1;

export type CallSessionStatus =
  | 'recording'
  | 'paused'
  | 'processing'
  | 'completed'
  | 'cancelled'
  | 'error';

export type CallAudioSource = 'mic' | 'system' | 'mixed' | 'manual';

export type CallNoteKind = 'auto-summary' | 'user-note' | 'bookmark';

export type CallNoteTemplate =
  | 'executive'
  | 'detailed'
  | 'bullet-points'
  | 'standup'
  | 'sales'
  | 'interview'
  | 'custom';

export type CallSummaryProvider =
  | 'auto'
  | 'openai'
  | 'groq'
  | 'anthropic'
  | 'ollama'
  | 'custom'
  | 'heuristic';

export type CallExportFormat = 'markdown' | 'json' | 'txt' | 'srt' | 'vtt';

export type CallErrorCode =
  | 'CALL_NOT_FOUND'
  | 'CALL_ALREADY_ACTIVE'
  | 'INVALID_STATE'
  | 'INVALID_INPUT'
  | 'TRANSCRIPTION_FAILED'
  | 'SUMMARY_FAILED'
  | 'STORE_CLOSED';

export class CallError extends Error {
  public readonly code: CallErrorCode;

  constructor(code: CallErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'CallError';
    this.code = code;
  }
}

export interface CallSpeaker {
  id: string;
  label: string;
  isLocalUser: boolean;
  channel?: number;
  wordCount: number;
  talkTimeMs: number;
  segmentCount: number;
}

export interface CallSegment {
  id: string;
  speakerId: string;
  speakerLabel: string;
  startMs: number;
  endMs: number;
  text: string;
  rawText: string;
  confidence?: number;
  language?: string;
  isFinal: boolean;
  source: CallAudioSource;
  createdAt: number;
}

export interface CallActionItem {
  id: string;
  text: string;
  assignee: string | null;
  dueDate: string | null;
  completed: boolean;
  sourceSegmentId?: string;
}

export interface CallSummary {
  title: string;
  overview: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: CallActionItem[];
  followUps: string[];
  topics: string[];
  participants: string[];
  markdown: string;
  generatedAt: number;
  generator: 'llm' | 'heuristic';
  provider?: string;
  model?: string;
  template: CallNoteTemplate;
}

export interface CallNote {
  id: string;
  kind: CallNoteKind;
  title: string;
  content: string;
  timestampMs?: number;
  createdAt: number;
  updatedAt: number;
}

export interface CallAudioMeta {
  sampleRate: number;
  channels: number;
  chunkCount: number;
  totalBytes: number;
}

export interface CallSession {
  id: string;
  title: string;
  status: CallSessionStatus;
  startedAt: number;
  pausedAt: number | null;
  endedAt: number | null;
  totalPausedMs: number;
  durationMs: number;
  language: string;
  platform: string | null;
  appContext: ActiveAppContext | null;
  participants: string[];
  speakers: CallSpeaker[];
  segments: CallSegment[];
  fullTranscript: string;
  wordCount: number;
  summary: CallSummary | null;
  notes: CallNote[];
  tags: string[];
  starred: boolean;
  autoDetected?: boolean;
  audioMeta: CallAudioMeta;
  error: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface StartCallOptions {
  id?: string;
  title?: string;
  platform?: string | null;
  appContext?: ActiveAppContext | null;
  language?: string;
  participants?: string[];
  tags?: string[];
  autoDetected?: boolean;
  localSpeakerLabel?: string;
  remoteSpeakerLabel?: string;
  /** If true and another call is currently active, stops the existing call first. */
  replaceActive?: boolean;
}

export interface StopCallOptions {
  autoGenerateSummary?: boolean;
  summaryTemplate?: CallNoteTemplate;
  customSummaryPrompt?: string;
  discardIfEmpty?: boolean;
}

export interface CallAudioChunkInput {
  data: AudioChunk['data'];
  sampleRate?: number;
  channels?: number;
  format?: AudioSampleFormat;
  sequence?: number;
  timestamp?: number;
  durationMs?: number;
  rmsLevel?: number;
  isSpeech?: boolean;
  isFinal?: boolean;
  speakerId?: string;
  speakerLabel?: string;
  source?: CallAudioSource;
}

export interface IngestAudioResult {
  bufferedChunks: number;
  flushedSegments: CallSegment[];
}

export interface AddSegmentInput {
  id?: string;
  speakerId?: string;
  speakerLabel?: string;
  isLocalUser?: boolean;
  startMs?: number;
  endMs?: number;
  text: string;
  rawText?: string;
  confidence?: number;
  language?: string;
  isFinal?: boolean;
  source?: CallAudioSource;
  /** Apply rule cleanup / dictionary / snippets before storing. Default: false. */
  applyCleanup?: boolean;
}

export interface AppendTranscriptSegmentInput extends Omit<AddSegmentInput, 'text'> {
  speaker?: string;
  text: string;
  durationMs?: number;
}

export interface UpdateSegmentInput {
  text?: string;
  rawText?: string;
  speakerId?: string;
  speakerLabel?: string;
  startMs?: number;
  endMs?: number;
  isFinal?: boolean;
}

export interface AddNoteInput {
  id?: string;
  kind?: Exclude<CallNoteKind, 'auto-summary'>;
  title?: string;
  content: string;
  timestampMs?: number;
}

export interface UpdateNoteInput {
  title?: string;
  content?: string;
  timestampMs?: number;
}

export interface UpdateCallInput {
  title?: string;
  platform?: string | null;
  participants?: string[];
  tags?: string[];
  starred?: boolean;
  language?: string;
}

export interface GenerateSummaryOptions {
  template?: CallNoteTemplate;
  provider?: CallSummaryProvider;
  model?: string;
  customPrompt?: string;
  allowHeuristicFallback?: boolean;
  /** Override auto-note creation/update on the call session. Default: true. */
  upsertAutoNote?: boolean;
  signal?: AbortSignal;
}

export interface CallsQueryOptions {
  query?: string;
  status?: CallSessionStatus;
  platform?: string;
  starredOnly?: boolean;
  tag?: string;
  fromTimestamp?: number;
  toTimestamp?: number;
  limit?: number;
  offset?: number;
}

export interface CallsListResult {
  items: CallSession[];
  total: number;
  hasMore: boolean;
}

export interface CallsStats {
  totalCalls: number;
  completedCalls: number;
  totalDurationMs: number;
  totalWords: number;
  totalSegments: number;
  totalActionItems: number;
  topPlatforms: Array<{ platform: string; count: number }>;
}

export interface CallsSummarizerConfig {
  provider?: CallSummaryProvider;
  model?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  groqApiKey?: string;
  groqBaseUrl?: string;
  anthropicApiKey?: string;
  anthropicBaseUrl?: string;
  ollamaBaseUrl?: string;
  customEndpointUrl?: string;
  customApiKey?: string;
  defaultTemplate?: CallNoteTemplate;
  customPrompt?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export interface CallsManagerOptions {
  userDataDir?: string;
  subDir?: string;
  electronApp?: Pick<App, 'getPath'>;
  logger?: Pick<Console, 'warn' | 'error'>;
  transcriber?: Transcriber;
  transcriberConfig?: TranscriberConfig;
  /** Optional custom transcription hook (useful for custom pipelines or tests). */
  transcribeFn?: (
    audio: AudioInput,
    options?: TranscribeOptions,
  ) => Promise<TranscriptionResult>;
  /** Optional custom summary hook (useful for custom LLM routers or tests). */
  summarizeFn?: (
    call: CallSession,
    options: GenerateSummaryOptions,
  ) => Promise<CallSummary>;
  summarizer?: CallsSummarizerConfig;
  dictionary?: DictionaryEntry[];
  snippets?: SnippetEntry[];
  /** Maximum buffered audio duration before auto-flushing a segment. Default: 15_000 ms. */
  segmentMaxDurationMs?: number;
  /** Silence duration after speech before auto-flushing an utterance. Default: 1_200 ms. */
  silenceFlushMs?: number;
  /** Minimum RMS amplitude treated as speech when `isSpeech` is false. Default: 0.015. */
  speechRmsThreshold?: number;
  /** Whether auto-flush skips buffers containing zero speech. Default: true. */
  requireSpeechForAutoFlush?: boolean;
  /** Automatically merge consecutive segments from the same speaker when stopping. Default: true. */
  mergeAdjacentOnStop?: boolean;
  /** Maximum gap in ms between same-speaker segments eligible for merging. Default: 2_000 ms. */
  mergeGapMs?: number;
  /** Maximum retained calls on disk. Default: 1000. */
  maxCalls?: number;
  /** Retention period in days; 0 keeps forever. Default: 0. */
  retentionDays?: number;
  /** Default local speaker label. Default: 'You'. */
  defaultLocalSpeakerLabel?: string;
  /** Default remote speaker label. Default: 'Participant'. */
  defaultRemoteSpeakerLabel?: string;
}

export interface CallsEventMap {
  'call:started': { call: CallSession };
  'call:paused': { call: CallSession };
  'call:resumed': { call: CallSession };
  'call:stopped': { call: CallSession };
  'call:cancelled': { call: CallSession };
  'call:segment': { callId: string; segment: CallSegment; call: CallSession };
  'call:summary': { callId: string; summary: CallSummary; call: CallSession };
  'call:updated': { call: CallSession };
  'call:deleted': { callId: string };
  'call:error': { callId: string; error: Error };
}

export type CallsEventName = keyof CallsEventMap;

// ---------------------------------------------------------------------------
// Constants & Internal State Structures
// ---------------------------------------------------------------------------

const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_ANTHROPIC_BASE_URL = 'https://api.anthropic.com/v1';
const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';

const DEFAULT_OPENAI_SUMMARY_MODEL = 'gpt-4o-mini';
const DEFAULT_GROQ_SUMMARY_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_ANTHROPIC_SUMMARY_MODEL = 'claude-3-5-haiku-latest';
const DEFAULT_OLLAMA_SUMMARY_MODEL = 'llama3.2';

const DEFAULT_SEGMENT_MAX_DURATION_MS = 15_000;
const DEFAULT_SILENCE_FLUSH_MS = 1_200;
const DEFAULT_SPEECH_RMS_THRESHOLD = 0.015;
const DEFAULT_MERGE_GAP_MS = 2_000;
const DEFAULT_SUMMARY_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_CALLS = 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const RENAME_RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const RENAME_MAX_ATTEMPTS = 4;
const RENAME_BASE_DELAY_MS = 15;

const VALID_CALL_STATUSES = new Set<CallSessionStatus>([
  'recording',
  'paused',
  'processing',
  'completed',
  'cancelled',
  'error',
]);

const VALID_NOTE_KINDS = new Set<CallNoteKind>(['auto-summary', 'user-note', 'bookmark']);

const VALID_NOTE_TEMPLATES = new Set<CallNoteTemplate>([
  'executive',
  'detailed',
  'bullet-points',
  'standup',
  'sales',
  'interview',
  'custom',
]);

const VALID_AUDIO_SOURCES = new Set<CallAudioSource>(['mic', 'system', 'mixed', 'manual']);

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'have', 'from', 'they', 'will',
  'would', 'there', 'their', 'what', 'about', 'which', 'when', 'make', 'like',
  'time', 'just', 'know', 'take', 'into', 'year', 'your', 'good', 'some', 'could',
  'them', 'than', 'then', 'look', 'only', 'come', 'over', 'think', 'also', 'back',
  'after', 'work', 'first', 'well', 'even', 'want', 'because', 'these', 'give',
  'most', 'need', 'been', 'were', 'being', 'more', 'very', 'much', 'should',
  'yeah', 'okay', 'sure', 'right', 'going', 'really', 'actually', 'thing', 'things',
]);

interface BufferedAudioChunk {
  buffer: Buffer;
  sampleRate: number;
  channels: number;
  format: AudioSampleFormat;
  durationMs: number;
  rmsLevel: number;
  isSpeech: boolean;
  timestamp: number;
  speakerId: string;
  speakerLabel: string;
  source: CallAudioSource;
}

interface StreamBufferState {
  key: string;
  speakerId: string;
  speakerLabel: string;
  source: CallAudioSource;
  chunks: BufferedAudioChunk[];
  totalDurationMs: number;
  hasSpeech: boolean;
  lastSpeechTimestamp: number | null;
  startedOffsetMs: number;
}

interface ActiveCallRuntime {
  callId: string;
  localSpeakerLabel: string;
  remoteSpeakerLabel: string;
  streams: Map<string, StreamBufferState>;
  queue: Promise<void>;
}

interface PersistedCallsEnvelope {
  version: number;
  updatedAt: number;
  data: CallSession[];
}

// ---------------------------------------------------------------------------
// Generic Utilities
// ---------------------------------------------------------------------------

function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function normalizeOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

export function normalizeSpeakerId(labelOrId: string): string {
  const normalized = labelOrId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'speaker';
}

// ---------------------------------------------------------------------------
// Platform Detection & Formatting Helpers
// ---------------------------------------------------------------------------

export function detectCallPlatform(context?: ActiveAppContext | null): string | null {
  if (!context) {
    return null;
  }

  const combined = [
    context.appName ?? '',
    context.bundleId ?? '',
    context.processName ?? '',
    context.windowTitle ?? '',
    context.url ?? '',
  ]
    .join(' ')
    .toLowerCase();

  if (!combined.trim()) {
    return null;
  }

  if (combined.includes('us.zoom.xos') || combined.includes('zoom.us') || /\bzoom\b/.test(combined)) {
    return 'Zoom';
  }
  if (combined.includes('meet.google.com') || combined.includes('google meet')) {
    return 'Google Meet';
  }
  if (combined.includes('com.microsoft.teams') || combined.includes('microsoft teams') || /\bteams\b/.test(combined)) {
    return 'Microsoft Teams';
  }
  if (combined.includes('com.tinyspeck.slackmacgap') || combined.includes('slack') || combined.includes('huddle')) {
    return 'Slack Huddle';
  }
  if (combined.includes('com.apple.facetime') || combined.includes('facetime')) {
    return 'FaceTime';
  }
  if (combined.includes('com.hnc.discord') || combined.includes('discord')) {
    return 'Discord';
  }
  if (combined.includes('net.whatsapp.whatsapp') || combined.includes('whatsapp')) {
    return 'WhatsApp';
  }
  if (combined.includes('webex')) {
    return 'Webex';
  }
  if (combined.includes('tuple')) {
    return 'Tuple';
  }
  if (combined.includes('whereby')) {
    return 'Whereby';
  }
  if (combined.includes('gather')) {
    return 'Gather';
  }

  return normalizeOptionalString(context.appName);
}

export function formatTimestampMs(ms: number): string {
  const safeMs = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

function formatSubtitleTimestamp(ms: number, decimalSeparator: ',' | '.'): string {
  const safeMs = Math.max(0, Math.floor(ms));
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1000);
  const millis = safeMs % 1000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}${decimalSeparator}${String(millis).padStart(3, '0')}`;
}

export function formatTranscript(
  segments: ReadonlyArray<Pick<CallSegment, 'speakerLabel' | 'startMs' | 'text'>>,
  options: { includeTimestamps?: boolean; separator?: string } = {},
): string {
  const includeTimestamps = options.includeTimestamps ?? true;
  const separator = options.separator ?? '\n';

  return segments
    .filter((segment) => segment.text.trim().length > 0)
    .map((segment) => {
      const text = segment.text.trim();
      const prefix = includeTimestamps
        ? `[${formatTimestampMs(segment.startMs)}] ${segment.speakerLabel}: `
        : `${segment.speakerLabel}: `;
      return `${prefix}${text}`;
    })
    .join(separator);
}

// ---------------------------------------------------------------------------
// Audio Conversion & WAV Encoding
// ---------------------------------------------------------------------------

function chunkDataToBuffer(data: AudioChunk['data']): Buffer {
  if (Buffer.isBuffer(data)) {
    return data;
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data);
  }
  return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
}

function isWavBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  );
}

function extractWavPcmPayload(buf: Buffer): Buffer | null {
  if (!isWavBuffer(buf)) {
    return null;
  }
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    if (chunkId === 'data') {
      const dataEnd = Math.min(buf.length, dataStart + chunkSize);
      return buf.subarray(dataStart, dataEnd);
    }
    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return buf.length > 44 ? buf.subarray(44) : Buffer.alloc(0);
}

function convertPcmF32LeToS16Le(buf: Buffer): Buffer {
  const sampleCount = Math.floor(buf.byteLength / 4);
  const out = Buffer.alloc(sampleCount * 2);
  for (let i = 0; i < sampleCount; i += 1) {
    const sample = buf.readFloatLE(i * 4);
    const clamped = Number.isFinite(sample) ? Math.max(-1, Math.min(1, sample)) : 0;
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, int16)), i * 2);
  }
  return out;
}

function encodePcmS16LeToWav(pcm: Buffer, sampleRate: number, channels: number): Buffer {
  const safeSampleRate = Math.max(8000, Math.round(sampleRate || 16000));
  const safeChannels = Math.max(1, Math.min(8, Math.round(channels || 1)));
  const bitsPerSample = 16;
  const byteRate = safeSampleRate * safeChannels * (bitsPerSample / 8);
  const blockAlign = safeChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(safeChannels, 22);
  header.writeUInt32LE(safeSampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function buildAudioInputFromChunks(chunks: BufferedAudioChunk[]): AudioInput | null {
  if (chunks.length === 0) {
    return null;
  }

  const first = chunks[0];
  const sampleRate = first.sampleRate || 16000;
  const channels = first.channels || 1;
  const durationMs = chunks.reduce((sum, item) => sum + Math.max(0, item.durationMs), 0);

  if (first.format === 'opus') {
    const combined = Buffer.concat(chunks.map((c) => c.buffer));
    if (combined.length === 0) {
      return null;
    }
    return {
      buffer: combined,
      mimeType: 'audio/ogg',
      fileName: 'call-segment.ogg',
      durationMs,
      sampleRate,
      channels,
    };
  }

  if (chunks.length === 1 && first.format === 'wav' && isWavBuffer(first.buffer)) {
    return {
      buffer: first.buffer,
      mimeType: 'audio/wav',
      fileName: 'call-segment.wav',
      durationMs,
      sampleRate,
      channels,
    };
  }

  const pcmParts: Buffer[] = [];
  for (const chunk of chunks) {
    if (chunk.buffer.length === 0) {
      continue;
    }
    if (chunk.format === 'pcm_f32le') {
      pcmParts.push(convertPcmF32LeToS16Le(chunk.buffer));
    } else if (chunk.format === 'wav' || isWavBuffer(chunk.buffer)) {
      const payload = extractWavPcmPayload(chunk.buffer);
      if (payload && payload.length > 0) {
        pcmParts.push(payload);
      }
    } else {
      pcmParts.push(chunk.buffer);
    }
  }

  const combinedPcm = Buffer.concat(pcmParts);
  if (combinedPcm.length === 0) {
    return null;
  }

  return {
    buffer: encodePcmS16LeToWav(combinedPcm, sampleRate, channels),
    mimeType: 'audio/wav',
    fileName: 'call-segment.wav',
    durationMs,
    sampleRate,
    channels,
  };
}

// ---------------------------------------------------------------------------
// Segment & Speaker Metrics Helpers
// ---------------------------------------------------------------------------

function mergeAdjacentSegmentsList(
  segments: CallSegment[],
  gapThresholdMs: number,
): CallSegment[] {
  if (segments.length <= 1) {
    return segments;
  }

  const sorted = [...segments].sort((a, b) => a.startMs - b.startMs || a.createdAt - b.createdAt);
  const merged: CallSegment[] = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i += 1) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    const gap = curr.startMs - prev.endMs;

    if (
      prev.speakerId === curr.speakerId &&
      prev.isFinal &&
      curr.isFinal &&
      gap <= gapThresholdMs
    ) {
      merged[merged.length - 1] = {
        ...prev,
        endMs: Math.max(prev.endMs, curr.endMs),
        text: `${prev.text.trim()} ${curr.text.trim()}`.trim(),
        rawText: `${prev.rawText.trim()} ${curr.rawText.trim()}`.trim(),
      };
    } else {
      merged.push({ ...curr });
    }
  }

  return merged;
}

function recomputeCallMetrics(
  call: CallSession,
  options: { now?: number; preserveCustomParticipants?: boolean } = {},
): void {
  call.segments.sort((a, b) => a.startMs - b.startMs || a.createdAt - b.createdAt);

  const existingSpeakersById = new Map<string, CallSpeaker>();
  for (const speaker of call.speakers) {
    existingSpeakersById.set(speaker.id, speaker);
  }

  const speakerMap = new Map<string, CallSpeaker>();
  for (const segment of call.segments) {
    const existing = speakerMap.get(segment.speakerId) ?? existingSpeakersById.get(segment.speakerId);
    const words = countWords(segment.text);
    const segDuration = Math.max(0, segment.endMs - segment.startMs);

    if (speakerMap.has(segment.speakerId)) {
      const target = speakerMap.get(segment.speakerId)!;
      target.wordCount += words;
      target.talkTimeMs += segDuration;
      target.segmentCount += 1;
      if (segment.speakerLabel.trim()) {
        target.label = segment.speakerLabel.trim();
      }
    } else {
      speakerMap.set(segment.speakerId, {
        id: segment.speakerId,
        label: segment.speakerLabel.trim() || existing?.label || segment.speakerId,
        isLocalUser: existing?.isLocalUser ?? segment.source === 'mic',
        channel: existing?.channel,
        wordCount: words,
        talkTimeMs: segDuration,
        segmentCount: 1,
      });
    }
  }

  call.speakers = Array.from(speakerMap.values());
  call.fullTranscript = formatTranscript(call.segments, { includeTimestamps: true });
  call.wordCount = call.segments.reduce((sum, seg) => sum + countWords(seg.text), 0);

  if (!options.preserveCustomParticipants) {
    const mergedParticipants = new Set<string>(call.participants);
    for (const speaker of call.speakers) {
      if (speaker.label.trim()) {
        mergedParticipants.add(speaker.label.trim());
      }
    }
    call.participants = Array.from(mergedParticipants);
  }

  const maxSegmentEndMs = call.segments.reduce((max, seg) => Math.max(max, seg.endMs), 0);
  if (call.status === 'completed' || call.status === 'cancelled') {
    const wallDuration =
      call.endedAt !== null
        ? Math.max(0, call.endedAt - call.startedAt - call.totalPausedMs)
        : 0;
    call.durationMs = Math.max(wallDuration, maxSegmentEndMs);
  } else if (call.status === 'paused' && call.pausedAt !== null) {
    call.durationMs = Math.max(
      0,
      call.pausedAt - call.startedAt - call.totalPausedMs,
      maxSegmentEndMs,
    );
  } else {
    const now = options.now ?? Date.now();
    call.durationMs = Math.max(0, now - call.startedAt - call.totalPausedMs, maxSegmentEndMs);
  }
}

// ---------------------------------------------------------------------------
// Note & Summary Generation (LLM + Heuristic Fallback)
// ---------------------------------------------------------------------------

function splitIntoSentences(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function extractDueDatePhrase(text: string): string | null {
  const match = text.match(
    /\bby\s+(?:end of (?:day|week|month)|eod|eow|tomorrow|today|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+(?:week|month|monday|tuesday|wednesday|thursday|friday)|[a-z]+\s+\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/i,
  );
  return match ? match[0].replace(/^by\s+/i, '').trim() : null;
}

function extractAssigneeFromSentence(text: string, speakerLabel: string, participants: string[]): string | null {
  const firstPerson = /^\s*(?:i'll|i will|i need to|i have to|i should|i'm going to|let me)\b/i;
  if (firstPerson.test(text)) {
    return speakerLabel || null;
  }

  for (const participant of participants) {
    const escaped = participant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const namedPattern = new RegExp(`\\b${escaped}\\s+(?:will|to|needs to|should|can)\\b`, 'i');
    if (namedPattern.test(text)) {
      return participant;
    }
  }

  const wePattern = /^\s*(?:we'll|we will|we need to|we should|let's)\b/i;
  if (wePattern.test(text)) {
    return 'Team';
  }

  return speakerLabel || null;
}

function extractActionItemsFromSegments(
  segments: CallSegment[],
  participants: string[],
): CallActionItem[] {
  const actionCue =
    /\b(?:action item|todo|to-do|follow up|follow-up|i'll|i will|we'll|we will|need to|needs to|have to|make sure to|please send|let's schedule|let's send|assign|deliverable|deadline|by tomorrow|by friday|by monday|by eod|by next week)\b/i;
  const seen = new Set<string>();
  const items: CallActionItem[] = [];

  for (const segment of segments) {
    const sentences = splitIntoSentences(segment.text);
    for (const sentence of sentences) {
      if (!actionCue.test(sentence)) {
        continue;
      }
      const cleaned = sentence.replace(/^(?:action item\s*[:-]\s*|todo\s*[:-]\s*)/i, '').trim();
      if (cleaned.length < 6) {
        continue;
      }
      const dedupeKey = cleaned.toLowerCase();
      if (seen.has(dedupeKey)) {
        continue;
      }
      seen.add(dedupeKey);
      items.push({
        id: crypto.randomUUID(),
        text: cleaned,
        assignee: extractAssigneeFromSentence(cleaned, segment.speakerLabel, participants),
        dueDate: extractDueDatePhrase(cleaned),
        completed: false,
        sourceSegmentId: segment.id,
      });
      if (items.length >= 12) {
        return items;
      }
    }
  }

  return items;
}

function extractDecisionsFromSegments(segments: CallSegment[]): string[] {
  const decisionCue =
    /\b(?:decided|decision|agreed|approved|confirmed|finalized|concluded|settled on|we're going with|we will go with|let's go with|aligned on)\b/i;
  const seen = new Set<string>();
  const decisions: string[] = [];

  for (const segment of segments) {
    for (const sentence of splitIntoSentences(segment.text)) {
      if (!decisionCue.test(sentence)) {
        continue;
      }
      const normalized = sentence.trim();
      const key = normalized.toLowerCase();
      if (normalized.length >= 8 && !seen.has(key)) {
        seen.add(key);
        decisions.push(normalized);
      }
      if (decisions.length >= 10) {
        return decisions;
      }
    }
  }

  return decisions;
}

function extractFollowUpsFromSegments(segments: CallSegment[]): string[] {
  const followUpCue =
    /\b(?:circle back|revisit|check back|next meeting|next sync|follow-up meeting|open question|tbd|to be decided|pending|clarify)\b|\?$/i;
  const seen = new Set<string>();
  const followUps: string[] = [];

  for (const segment of segments) {
    for (const sentence of splitIntoSentences(segment.text)) {
      if (!followUpCue.test(sentence)) {
        continue;
      }
      const normalized = sentence.trim();
      const key = normalized.toLowerCase();
      if (normalized.length >= 8 && !seen.has(key)) {
        seen.add(key);
        followUps.push(normalized);
      }
      if (followUps.length >= 8) {
        return followUps;
      }
    }
  }

  return followUps;
}

function extractTopicsFromText(text: string): string[] {
  const counts = new Map<string, number>();
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 4 && !STOP_WORDS.has(token) && !/^\d+$/.test(token));

  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([word]) => word);
}

function extractKeyPointsFromSegments(
  segments: CallSegment[],
  excludedTexts: Set<string>,
): string[] {
  const candidates: Array<{ sentence: string; score: number; order: number }> = [];
  let order = 0;

  for (const segment of segments) {
    for (const sentence of splitIntoSentences(segment.text)) {
      order += 1;
      const trimmed = sentence.trim();
      if (trimmed.length < 18 || excludedTexts.has(trimmed.toLowerCase())) {
        continue;
      }
      const words = countWords(trimmed);
      let score = Math.min(words, 25);
      if (/\b(?:important|priority|critical|main|key|issue|blocker|plan|launch|goal|budget|timeline|risk)\b/i.test(trimmed)) {
        score += 12;
      }
      if (/\d/.test(trimmed)) {
        score += 4;
      }
      candidates.push({ sentence: trimmed, score, order });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.order - b.order);
  const picked = candidates.slice(0, 6).sort((a, b) => a.order - b.order);
  if (picked.length > 0) {
    return picked.map((item) => item.sentence);
  }

  // Fallback for very short transcripts: include whatever non-empty segment text exists
  return segments
    .map((seg) => seg.text.trim())
    .filter((text) => text.length > 0)
    .slice(0, 5);
}

export function renderSummaryMarkdown(
  summary: Omit<CallSummary, 'markdown'>,
  callMeta?: { durationMs?: number; platform?: string | null; startedAt?: number },
): string {
  const lines: string[] = [];
  lines.push(`# ${summary.title}`);
  lines.push('');

  const metaParts: string[] = [];
  if (callMeta?.startedAt) {
    metaParts.push(`**Date:** ${new Date(callMeta.startedAt).toISOString()}`);
  }
  if (typeof callMeta?.durationMs === 'number') {
    metaParts.push(`**Duration:** ${formatTimestampMs(callMeta.durationMs)}`);
  }
  if (callMeta?.platform) {
    metaParts.push(`**Platform:** ${callMeta.platform}`);
  }
  if (summary.participants.length > 0) {
    metaParts.push(`**Participants:** ${summary.participants.join(', ')}`);
  }
  if (metaParts.length > 0) {
    lines.push(metaParts.join(' | '));
    lines.push('');
  }

  lines.push('## Overview');
  lines.push(summary.overview || 'No summary overview available.');
  lines.push('');

  if (summary.keyPoints.length > 0) {
    lines.push('## Key Points');
    for (const point of summary.keyPoints) {
      lines.push(`- ${point}`);
    }
    lines.push('');
  }

  if (summary.decisions.length > 0) {
    lines.push('## Decisions');
    for (const decision of summary.decisions) {
      lines.push(`- ${decision}`);
    }
    lines.push('');
  }

  if (summary.actionItems.length > 0) {
    lines.push('## Action Items');
    for (const item of summary.actionItems) {
      const box = item.completed ? '[x]' : '[ ]';
      const meta: string[] = [];
      if (item.assignee) meta.push(`@${item.assignee}`);
      if (item.dueDate) meta.push(`due: ${item.dueDate}`);
      const suffix = meta.length > 0 ? ` (${meta.join(', ')})` : '';
      lines.push(`- ${box} ${item.text}${suffix}`);
    }
    lines.push('');
  }

  if (summary.followUps.length > 0) {
    lines.push('## Follow-ups & Open Questions');
    for (const followUp of summary.followUps) {
      lines.push(`- ${followUp}`);
    }
    lines.push('');
  }

  if (summary.topics.length > 0) {
    lines.push(`**Topics:** ${summary.topics.join(', ')}`);
    lines.push('');
  }

  return lines.join('\n').trim();
}

function generateHeuristicSummary(
  call: CallSession,
  template: CallNoteTemplate,
): CallSummary {
  const participants = normalizeStringArray([
    ...call.participants,
    ...call.speakers.map((s) => s.label),
  ]);

  if (call.segments.length === 0) {
    const emptyBase: Omit<CallSummary, 'markdown'> = {
      title: call.title,
      overview: 'No speech transcript was recorded during this call.',
      keyPoints: [],
      decisions: [],
      actionItems: [],
      followUps: [],
      topics: [],
      participants,
      generatedAt: Date.now(),
      generator: 'heuristic',
      template,
    };
    return {
      ...emptyBase,
      markdown: renderSummaryMarkdown(emptyBase, {
        durationMs: call.durationMs,
        platform: call.platform,
        startedAt: call.startedAt,
      }),
    };
  }

  const allText = call.segments.map((s) => s.text).join(' ');
  const topics = extractTopicsFromText(allText);
  const actionItems = extractActionItemsFromSegments(call.segments, participants);
  const decisions = extractDecisionsFromSegments(call.segments);
  const followUps = extractFollowUpsFromSegments(call.segments);

  const excluded = new Set<string>();
  for (const item of actionItems) excluded.add(item.text.toLowerCase());
  for (const dec of decisions) excluded.add(dec.toLowerCase());

  const keyPoints = extractKeyPointsFromSegments(call.segments, excluded);

  const durationLabel = formatTimestampMs(call.durationMs);
  const participantSummary =
    participants.length > 0 ? `with ${participants.join(', ')}` : '';
  const platformPrefix = call.platform ? `${call.platform} call` : 'Call';
  const leadPoint = keyPoints[0] ?? decisions[0] ?? actionItems[0]?.text ?? '';

  const overviewParts = [
    `${platformPrefix} ${participantSummary} (${durationLabel}, ${call.wordCount} words across ${call.segments.length} segment${call.segments.length === 1 ? '' : 's'}).`
      .replace(/\s+/g, ' ')
      .trim(),
  ];
  if (leadPoint) {
    overviewParts.push(leadPoint);
  }

  const generatedTitle =
    call.title && !/^Call\s+\d{4}-\d{2}-\d{2}/i.test(call.title)
      ? call.title
      : topics.length >= 2
        ? `${platformPrefix}: ${topics.slice(0, 3).join(', ')}`
        : call.title;

  const base: Omit<CallSummary, 'markdown'> = {
    title: generatedTitle,
    overview: overviewParts.join(' '),
    keyPoints,
    decisions,
    actionItems,
    followUps,
    topics,
    participants,
    generatedAt: Date.now(),
    generator: 'heuristic',
    template,
  };

  return {
    ...base,
    markdown: renderSummaryMarkdown(base, {
      durationMs: call.durationMs,
      platform: call.platform,
      startedAt: call.startedAt,
    }),
  };
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function parseLlmSummaryJson(
  rawContent: string,
  call: CallSession,
  meta: { provider: string; model: string; template: CallNoteTemplate },
): CallSummary {
  const cleaned = stripJsonCodeFences(rawContent);
  const parsed = JSON.parse(cleaned) as unknown;
  if (!isRecord(parsed)) {
    throw new Error('LLM summary response was not a JSON object.');
  }

  const participants = normalizeStringArray([
    ...normalizeStringArray(parsed.participants),
    ...call.participants,
    ...call.speakers.map((s) => s.label),
  ]);

  const title = normalizeOptionalString(parsed.title) ?? call.title;
  const overview =
    normalizeOptionalString(parsed.overview) ??
    normalizeOptionalString(parsed.summary) ??
    'Call summary generated.';

  const keyPoints = normalizeStringArray(parsed.keyPoints ?? parsed.key_points);
  const decisions = normalizeStringArray(parsed.decisions);
  const followUps = normalizeStringArray(parsed.followUps ?? parsed.follow_ups);
  const topics = normalizeStringArray(parsed.topics);

  const rawActions = Array.isArray(parsed.actionItems ?? parsed.action_items)
    ? ((parsed.actionItems ?? parsed.action_items) as unknown[])
    : [];
  const actionItems: CallActionItem[] = [];
  for (const item of rawActions) {
    if (typeof item === 'string' && item.trim()) {
      actionItems.push({
        id: crypto.randomUUID(),
        text: item.trim(),
        assignee: null,
        dueDate: null,
        completed: false,
      });
    } else if (isRecord(item) && typeof item.text === 'string' && item.text.trim()) {
      actionItems.push({
        id: crypto.randomUUID(),
        text: item.text.trim(),
        assignee: normalizeOptionalString(item.assignee),
        dueDate: normalizeOptionalString(item.dueDate ?? item.due_date),
        completed: Boolean(item.completed),
      });
    }
  }

  const base: Omit<CallSummary, 'markdown'> = {
    title,
    overview,
    keyPoints,
    decisions,
    actionItems,
    followUps,
    topics,
    participants,
    generatedAt: Date.now(),
    generator: 'llm',
    provider: meta.provider,
    model: meta.model,
    template: meta.template,
  };

  return {
    ...base,
    markdown: renderSummaryMarkdown(base, {
      durationMs: call.durationMs,
      platform: call.platform,
      startedAt: call.startedAt,
    }),
  };
}

function buildSummaryPrompts(
  call: CallSession,
  template: CallNoteTemplate,
  customPrompt?: string,
): { systemPrompt: string; userPrompt: string } {
  const templateGuidance: Record<CallNoteTemplate, string> = {
    executive: 'Focus on concise executive overview, key decisions, and high-priority action items.',
    detailed: 'Provide thorough key points, all decisions, detailed action items with owners, and open follow-ups.',
    'bullet-points': 'Keep overview brief and capture crisp bullet points across keyPoints, decisions, and actionItems.',
    standup: 'Organize highlights around progress updates, blockers, decisions, and next steps.',
    sales: 'Highlight customer pain points, requirements, objections, agreed next steps, and action items.',
    interview: 'Summarize candidate/interviewee responses, strengths, concerns, and follow-up questions.',
    custom: 'Follow the custom instructions carefully while returning the exact JSON schema.',
  };

  const systemParts = [
    'You are an accurate meeting and call note-taker.',
    'Return ONLY a valid JSON object (no markdown commentary) with keys:',
    '{"title": string, "overview": string, "keyPoints": string[], "decisions": string[], "actionItems": [{"text": string, "assignee": string | null, "dueDate": string | null}], "followUps": string[], "topics": string[], "participants": string[]}.',
    'Never invent facts not grounded in the transcript.',
    templateGuidance[template],
  ];
  if (customPrompt?.trim()) {
    systemParts.push(customPrompt.trim());
  }

  const userNotes = call.notes
    .filter((n) => n.kind !== 'auto-summary')
    .map((n) => `- [${n.kind}] ${n.title ? `${n.title}: ` : ''}${n.content}`);

  const userLines = [
    `Call Title: ${call.title}`,
    `Platform: ${call.platform ?? 'Unknown'}`,
    `Duration: ${formatTimestampMs(call.durationMs)}`,
    `Participants: ${call.participants.join(', ') || 'Unknown'}`,
  ];
  if (userNotes.length > 0) {
    userLines.push('', 'User Notes / Bookmarks:', ...userNotes);
  }
  userLines.push('', 'Transcript:', call.fullTranscript || '(empty transcript)');

  return {
    systemPrompt: systemParts.join(' '),
    userPrompt: userLines.join('\n'),
  };
}

function resolveLlmSummaryTarget(
  config: CallsSummarizerConfig,
  overrideProvider?: CallSummaryProvider,
  overrideModel?: string,
): {
  provider: 'openai' | 'groq' | 'anthropic' | 'ollama' | 'custom';
  apiKey: string;
  baseUrl: string;
  model: string;
} | null {
  const pref = overrideProvider ?? config.provider ?? 'auto';
  if (pref === 'heuristic') {
    return null;
  }

  const makeOpenAi = () =>
    config.openaiApiKey?.trim()
      ? {
          provider: 'openai' as const,
          apiKey: config.openaiApiKey.trim(),
          baseUrl: (config.openaiBaseUrl || DEFAULT_OPENAI_BASE_URL).replace(/\/+$/, ''),
          model: overrideModel || config.model || DEFAULT_OPENAI_SUMMARY_MODEL,
        }
      : null;

  const makeGroq = () =>
    config.groqApiKey?.trim()
      ? {
          provider: 'groq' as const,
          apiKey: config.groqApiKey.trim(),
          baseUrl: (config.groqBaseUrl || DEFAULT_GROQ_BASE_URL).replace(/\/+$/, ''),
          model: overrideModel || config.model || DEFAULT_GROQ_SUMMARY_MODEL,
        }
      : null;

  const makeAnthropic = () =>
    config.anthropicApiKey?.trim()
      ? {
          provider: 'anthropic' as const,
          apiKey: config.anthropicApiKey.trim(),
          baseUrl: (config.anthropicBaseUrl || DEFAULT_ANTHROPIC_BASE_URL).replace(/\/+$/, ''),
          model: overrideModel || config.model || DEFAULT_ANTHROPIC_SUMMARY_MODEL,
        }
      : null;

  const makeOllama = () =>
    config.ollamaBaseUrl?.trim()
      ? {
          provider: 'ollama' as const,
          apiKey: '',
          baseUrl: config.ollamaBaseUrl.trim().replace(/\/+$/, ''),
          model: overrideModel || config.model || DEFAULT_OLLAMA_SUMMARY_MODEL,
        }
      : null;

  const makeCustom = () =>
    config.customEndpointUrl?.trim()
      ? {
          provider: 'custom' as const,
          apiKey: config.customApiKey?.trim() ?? '',
          baseUrl: config.customEndpointUrl.trim().replace(/\/+$/, ''),
          model: overrideModel || config.model || DEFAULT_OPENAI_SUMMARY_MODEL,
        }
      : null;

  if (pref === 'openai') return makeOpenAi();
  if (pref === 'groq') return makeGroq();
  if (pref === 'anthropic') return makeAnthropic();
  if (pref === 'ollama') return makeOllama();
  if (pref === 'custom') return makeCustom();

  return makeOpenAi() ?? makeGroq() ?? makeAnthropic() ?? makeCustom();
}

async function callLlmSummaryProvider(
  call: CallSession,
  target: NonNullable<ReturnType<typeof resolveLlmSummaryTarget>>,
  template: CallNoteTemplate,
  customPrompt: string | undefined,
  timeoutMs: number,
  fetchFn: typeof fetch,
  externalSignal?: AbortSignal,
): Promise<CallSummary> {
  const { systemPrompt, userPrompt } = buildSummaryPrompts(call, template, customPrompt);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(new Error('Summary request timed out.')), timeoutMs);

  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    let rawContent = '';

    if (target.provider === 'anthropic') {
      const response = await fetchFn(`${target.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': target.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: target.model,
          max_tokens: 1500,
          temperature: 0.2,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Anthropic HTTP ${response.status}: ${body.slice(0, 200)}`);
      }
      const json = (await response.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      rawContent =
        json.content?.find((part) => part.type === 'text' && typeof part.text === 'string')?.text ?? '';
    } else if (target.provider === 'ollama') {
      const response = await fetchFn(`${target.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: target.model,
          stream: false,
          format: 'json',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Ollama HTTP ${response.status}: ${body.slice(0, 200)}`);
      }
      const json = (await response.json()) as { message?: { content?: string } };
      rawContent = json.message?.content ?? '';
    } else {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (target.apiKey) {
        headers.Authorization = `Bearer ${target.apiKey}`;
      }
      const endpoint = target.baseUrl.endsWith('/chat/completions')
        ? target.baseUrl
        : `${target.baseUrl}/chat/completions`;

      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: target.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`${target.provider} HTTP ${response.status}: ${body.slice(0, 200)}`);
      }
      const json = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawContent = json.choices?.[0]?.message?.content ?? '';
    }

    if (!rawContent.trim()) {
      throw new Error(`Summary provider "${target.provider}" returned empty content.`);
    }

    return parseLlmSummaryJson(rawContent, call, {
      provider: target.provider,
      model: target.model,
      template,
    });
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

// ---------------------------------------------------------------------------
// Export Helpers
// ---------------------------------------------------------------------------

export function exportCallToFormat(call: CallSession, format: CallExportFormat): string {
  if (format === 'json') {
    return JSON.stringify(call, null, 2);
  }

  if (format === 'txt') {
    const header = [
      call.title,
      `Date: ${new Date(call.startedAt).toISOString()}`,
      `Duration: ${formatTimestampMs(call.durationMs)}`,
      call.platform ? `Platform: ${call.platform}` : '',
      call.participants.length > 0 ? `Participants: ${call.participants.join(', ')}` : '',
      '',
    ]
      .filter((line, idx, arr) => line !== '' || (idx === arr.length - 1))
      .join('\n');

    return `${header}${call.fullTranscript}`.trim();
  }

  if (format === 'srt') {
    return call.segments
      .filter((seg) => seg.text.trim().length > 0)
      .map((seg, index) => {
        const start = formatSubtitleTimestamp(seg.startMs, ',');
        const end = formatSubtitleTimestamp(Math.max(seg.endMs, seg.startMs + 500), ',');
        return `${index + 1}\n${start} --> ${end}\n${seg.speakerLabel}: ${seg.text.trim()}`;
      })
      .join('\n\n');
  }

  if (format === 'vtt') {
    const cues = call.segments
      .filter((seg) => seg.text.trim().length > 0)
      .map((seg) => {
        const start = formatSubtitleTimestamp(seg.startMs, '.');
        const end = formatSubtitleTimestamp(Math.max(seg.endMs, seg.startMs + 500), '.');
        return `${start} --> ${end}\n<v ${seg.speakerLabel}>${seg.text.trim()}`;
      })
      .join('\n\n');
    return cues ? `WEBVTT\n\n${cues}` : 'WEBVTT';
  }

  // markdown
  const sections: string[] = [];
  if (call.summary) {
    sections.push(call.summary.markdown);
  } else {
    sections.push(`# ${call.title}`);
    sections.push(
      `**Date:** ${new Date(call.startedAt).toISOString()} | **Duration:** ${formatTimestampMs(call.durationMs)}`,
    );
  }

  const userNotes = call.notes.filter((n) => n.kind !== 'auto-summary');
  if (userNotes.length > 0) {
    sections.push('## Notes & Bookmarks');
    for (const note of userNotes) {
      const ts =
        typeof note.timestampMs === 'number' ? `[${formatTimestampMs(note.timestampMs)}] ` : '';
      const titlePart = note.title ? `**${note.title}:** ` : '';
      sections.push(`- ${ts}${titlePart}${note.content}`);
    }
  }

  sections.push('## Transcript');
  if (call.fullTranscript) {
    sections.push(call.fullTranscript);
  } else {
    sections.push('_No transcript segments recorded._');
  }

  return sections.join('\n\n').trim();
}

// ---------------------------------------------------------------------------
// Atomic Persistence & Sanitization
// ---------------------------------------------------------------------------

async function syncParentDirectory(dirPath: string): Promise<void> {
  if (process.platform === 'win32') {
    return;
  }
  let dirHandle: FileHandle | undefined;
  try {
    dirHandle = await fsp.open(dirPath, fs.constants.O_RDONLY);
    await dirHandle.sync();
  } catch (error) {
    const code = getErrorCode(error);
    if (code !== 'EINVAL' && code !== 'EPERM' && code !== 'EISDIR' && code !== 'EBADF') {
      throw error;
    }
  } finally {
    await dirHandle?.close().catch(() => undefined);
  }
}

async function renameWithRetry(srcPath: string, destPath: string): Promise<void> {
  for (let attempt = 1; attempt <= RENAME_MAX_ATTEMPTS; attempt += 1) {
    try {
      await fsp.rename(srcPath, destPath);
      return;
    } catch (error) {
      const code = getErrorCode(error);
      if (!code || !RENAME_RETRY_CODES.has(code) || attempt === RENAME_MAX_ATTEMPTS) {
        throw error;
      }
      await sleep(RENAME_BASE_DELAY_MS * attempt);
    }
  }
}

async function writeJsonAtomic(filePath: string, calls: CallSession[]): Promise<void> {
  const dirPath = path.dirname(filePath);
  await fsp.mkdir(dirPath, { recursive: true });

  const envelope: PersistedCallsEnvelope = {
    version: CALLS_STORE_SCHEMA_VERSION,
    updatedAt: Date.now(),
    data: calls,
  };

  const serialized = `${JSON.stringify(envelope, null, 2)}\n`;
  const tempPath = path.join(
    dirPath,
    `${path.basename(filePath)}.${process.pid}.${crypto.randomUUID()}.tmp`,
  );
  const backupPath = `${filePath}.bak`;

  let fileHandle: FileHandle | undefined;
  try {
    fileHandle = await fsp.open(tempPath, 'w', 0o600);
    await fileHandle.writeFile(serialized, 'utf8');
    await fileHandle.sync();
    await fileHandle.close();
    fileHandle = undefined;

    try {
      await fsp.copyFile(filePath, backupPath);
    } catch (backupError) {
      if (getErrorCode(backupError) !== 'ENOENT') {
        throw backupError;
      }
    }

    await renameWithRetry(tempPath, filePath);
    await syncParentDirectory(dirPath);
  } catch (error) {
    await fileHandle?.close().catch(() => undefined);
    await fsp.unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

function sanitizeSegment(raw: unknown): CallSegment | null {
  if (!isRecord(raw) || typeof raw.text !== 'string') {
    return null;
  }
  const startMs = clampInt(raw.startMs, 0, 0, Number.MAX_SAFE_INTEGER);
  const endMs = clampInt(raw.endMs, startMs, startMs, Number.MAX_SAFE_INTEGER);
  const speakerLabel = normalizeOptionalString(raw.speakerLabel) ?? 'Speaker';
  const speakerId = normalizeOptionalString(raw.speakerId) ?? normalizeSpeakerId(speakerLabel);

  return {
    id: normalizeOptionalString(raw.id) ?? crypto.randomUUID(),
    speakerId,
    speakerLabel,
    startMs,
    endMs,
    text: raw.text,
    rawText: typeof raw.rawText === 'string' ? raw.rawText : raw.text,
    confidence:
      typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
        ? Math.min(1, Math.max(0, raw.confidence))
        : undefined,
    language: normalizeOptionalString(raw.language) ?? undefined,
    isFinal: typeof raw.isFinal === 'boolean' ? raw.isFinal : true,
    source: VALID_AUDIO_SOURCES.has(raw.source as CallAudioSource)
      ? (raw.source as CallAudioSource)
      : 'mixed',
    createdAt: clampInt(raw.createdAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
  };
}

function sanitizeSpeaker(raw: unknown): CallSpeaker | null {
  if (!isRecord(raw)) {
    return null;
  }
  const label = normalizeOptionalString(raw.label);
  const id = normalizeOptionalString(raw.id) ?? (label ? normalizeSpeakerId(label) : null);
  if (!id || !label) {
    return null;
  }
  return {
    id,
    label,
    isLocalUser: Boolean(raw.isLocalUser),
    channel: typeof raw.channel === 'number' && Number.isFinite(raw.channel) ? raw.channel : undefined,
    wordCount: clampInt(raw.wordCount, 0, 0, Number.MAX_SAFE_INTEGER),
    talkTimeMs: clampInt(raw.talkTimeMs, 0, 0, Number.MAX_SAFE_INTEGER),
    segmentCount: clampInt(raw.segmentCount, 0, 0, Number.MAX_SAFE_INTEGER),
  };
}

function sanitizeSummary(raw: unknown): CallSummary | null {
  if (!isRecord(raw) || typeof raw.overview !== 'string') {
    return null;
  }
  const rawActions = Array.isArray(raw.actionItems) ? raw.actionItems : [];
  const actionItems: CallActionItem[] = [];
  for (const item of rawActions) {
    if (!isRecord(item) || typeof item.text !== 'string' || !item.text.trim()) {
      continue;
    }
    actionItems.push({
      id: normalizeOptionalString(item.id) ?? crypto.randomUUID(),
      text: item.text.trim(),
      assignee: normalizeOptionalString(item.assignee),
      dueDate: normalizeOptionalString(item.dueDate),
      completed: Boolean(item.completed),
      sourceSegmentId: normalizeOptionalString(item.sourceSegmentId) ?? undefined,
    });
  }

  const template = VALID_NOTE_TEMPLATES.has(raw.template as CallNoteTemplate)
    ? (raw.template as CallNoteTemplate)
    : 'executive';

  const base: Omit<CallSummary, 'markdown'> = {
    title: normalizeOptionalString(raw.title) ?? 'Call Summary',
    overview: raw.overview,
    keyPoints: normalizeStringArray(raw.keyPoints),
    decisions: normalizeStringArray(raw.decisions),
    actionItems,
    followUps: normalizeStringArray(raw.followUps),
    topics: normalizeStringArray(raw.topics),
    participants: normalizeStringArray(raw.participants),
    generatedAt: clampInt(raw.generatedAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    generator: raw.generator === 'llm' ? 'llm' : 'heuristic',
    provider: normalizeOptionalString(raw.provider) ?? undefined,
    model: normalizeOptionalString(raw.model) ?? undefined,
    template,
  };

  return {
    ...base,
    markdown: normalizeOptionalString(raw.markdown) ?? renderSummaryMarkdown(base),
  };
}

function sanitizeNote(raw: unknown): CallNote | null {
  if (!isRecord(raw) || typeof raw.content !== 'string') {
    return null;
  }
  const createdAt = clampInt(raw.createdAt, Date.now(), 0, Number.MAX_SAFE_INTEGER);
  return {
    id: normalizeOptionalString(raw.id) ?? crypto.randomUUID(),
    kind: VALID_NOTE_KINDS.has(raw.kind as CallNoteKind) ? (raw.kind as CallNoteKind) : 'user-note',
    title: normalizeString(raw.title, ''),
    content: raw.content,
    timestampMs:
      typeof raw.timestampMs === 'number' && Number.isFinite(raw.timestampMs) && raw.timestampMs >= 0
        ? Math.round(raw.timestampMs)
        : undefined,
    createdAt,
    updatedAt: clampInt(raw.updatedAt, createdAt, 0, Number.MAX_SAFE_INTEGER),
  };
}

function sanitizeCallSession(raw: unknown): CallSession | null {
  if (!isRecord(raw)) {
    return null;
  }

  const now = Date.now();
  const startedAt = clampInt(raw.startedAt, now, 0, Number.MAX_SAFE_INTEGER);
  let status: CallSessionStatus = VALID_CALL_STATUSES.has(raw.status as CallSessionStatus)
    ? (raw.status as CallSessionStatus)
    : 'completed';

  // Recover sessions that were still recording/processing when the app crashed.
  const recoveredFromCrash = status === 'recording' || status === 'paused' || status === 'processing';
  if (recoveredFromCrash) {
    status = 'completed';
  }

  const segments = (Array.isArray(raw.segments) ? raw.segments : [])
    .map(sanitizeSegment)
    .filter((s): s is CallSegment => s !== null);

  const speakers = (Array.isArray(raw.speakers) ? raw.speakers : [])
    .map(sanitizeSpeaker)
    .filter((s): s is CallSpeaker => s !== null);

  const notes = (Array.isArray(raw.notes) ? raw.notes : [])
    .map(sanitizeNote)
    .filter((n): n is CallNote => n !== null);

  const audioMetaRaw = isRecord(raw.audioMeta) ? raw.audioMeta : {};
  const endedAt =
    typeof raw.endedAt === 'number' && Number.isFinite(raw.endedAt)
      ? Math.max(startedAt, Math.round(raw.endedAt))
      : recoveredFromCrash
        ? clampInt(raw.updatedAt, startedAt, startedAt, Number.MAX_SAFE_INTEGER)
        : null;

  const session: CallSession = {
    id: normalizeOptionalString(raw.id) ?? crypto.randomUUID(),
    title: normalizeOptionalString(raw.title) ?? 'Untitled Call',
    status,
    startedAt,
    pausedAt: null,
    endedAt,
    totalPausedMs: clampInt(raw.totalPausedMs, 0, 0, Number.MAX_SAFE_INTEGER),
    durationMs: clampInt(raw.durationMs, 0, 0, Number.MAX_SAFE_INTEGER),
    language: normalizeString(raw.language, 'en').trim() || 'en',
    platform: normalizeOptionalString(raw.platform),
    appContext: isRecord(raw.appContext)
      ? {
          appName: normalizeString(raw.appContext.appName, 'Unknown'),
          bundleId: normalizeOptionalString(raw.appContext.bundleId),
          processName: normalizeOptionalString(raw.appContext.processName),
          windowTitle: normalizeOptionalString(raw.appContext.windowTitle),
          url: normalizeOptionalString(raw.appContext.url),
        }
      : null,
    participants: normalizeStringArray(raw.participants),
    speakers,
    segments,
    fullTranscript: typeof raw.fullTranscript === 'string' ? raw.fullTranscript : '',
    wordCount: clampInt(raw.wordCount, 0, 0, Number.MAX_SAFE_INTEGER),
    summary: sanitizeSummary(raw.summary),
    notes,
    tags: normalizeStringArray(raw.tags),
    starred: Boolean(raw.starred),
    ...(raw.autoDetected ? { autoDetected: true } : {}),
    audioMeta: {
      sampleRate: clampInt(audioMetaRaw.sampleRate, 16000, 8000, 192000),
      channels: clampInt(audioMetaRaw.channels, 1, 1, 8),
      chunkCount: clampInt(audioMetaRaw.chunkCount, 0, 0, Number.MAX_SAFE_INTEGER),
      totalBytes: clampInt(audioMetaRaw.totalBytes, 0, 0, Number.MAX_SAFE_INTEGER),
    },
    error: normalizeOptionalString(raw.error),
    createdAt: clampInt(raw.createdAt, startedAt, 0, Number.MAX_SAFE_INTEGER),
    updatedAt: clampInt(raw.updatedAt, startedAt, 0, Number.MAX_SAFE_INTEGER),
  };

  recomputeCallMetrics(session);
  return session;
}

function sanitizeCallsList(raw: unknown): CallSession[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const list: CallSession[] = [];
  for (const item of raw) {
    const call = sanitizeCallSession(item);
    if (call && !seen.has(call.id)) {
      seen.add(call.id);
      list.push(call);
    }
  }
  list.sort((a, b) => b.startedAt - a.startedAt);
  return list;
}

function unwrapCallsEnvelope(parsed: unknown): CallSession[] {
  if (isRecord(parsed) && 'version' in parsed && 'data' in parsed) {
    return sanitizeCallsList(parsed.data);
  }
  return sanitizeCallsList(parsed);
}

// ---------------------------------------------------------------------------
// CallsManager
// ---------------------------------------------------------------------------

/**
 * Manages call recording sessions, live/post-call speaker & segment transcripts,
 * audio chunk buffering/transcription, and automatic note & summary generation.
 */
export class CallsManager {
  private readonly options: CallsManagerOptions;
  private readonly emitter = new EventEmitter();
  private readonly fileQueues = new Map<string, Promise<void>>();
  private readonly activeRuntimes = new Map<string, ActiveCallRuntime>();

  private transcriber: Transcriber;
  private summarizerConfig: CallsSummarizerConfig;
  private dictionary: DictionaryEntry[];
  private snippets: SnippetEntry[];

  private baseDir: string | null = null;
  private initPromise: Promise<void> | null = null;
  private initialized = false;
  private closed = false;
  private calls: CallSession[] = [];

  constructor(options: CallsManagerOptions = {}) {
    this.options = options;
    this.emitter.setMaxListeners(50);
    this.transcriber =
      options.transcriber ??
      new Transcriber(
        options.transcriberConfig ?? {
          provider: 'auto',
          allowFallback: true,
        },
      );
    this.summarizerConfig = { ...(options.summarizer ?? {}) };
    this.dictionary = options.dictionary ? [...options.dictionary] : [];
    this.snippets = options.snippets ? [...options.snippets] : [];
  }

  public async init(): Promise<void> {
    if (this.initialized) {
      return;
    }
    if (this.closed) {
      throw new CallError('STORE_CLOSED', 'CallsManager has been closed.');
    }
    if (!this.initPromise) {
      this.initPromise = this.performInit().catch((error) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  private async ensureInitialized(): Promise<void> {
    if (this.closed) {
      throw new CallError('STORE_CLOSED', 'CallsManager has been closed.');
    }
    if (!this.initialized) {
      await this.init();
    }
  }

  private async resolveBaseDir(): Promise<string> {
    if (this.baseDir) {
      return this.baseDir;
    }

    let rootDir: string;
    let defaultSubDir = 'store';

    if (this.options.userDataDir) {
      rootDir = path.resolve(this.options.userDataDir);
      defaultSubDir = '';
    } else if (this.options.electronApp) {
      rootDir = path.resolve(this.options.electronApp.getPath('userData'));
    } else {
      const electronModule = (await import('electron')) as {
        app?: Pick<App, 'getPath'>;
        default?: { app?: Pick<App, 'getPath'> };
      };
      const electronApp = electronModule.app ?? electronModule.default?.app;
      if (!electronApp || typeof electronApp.getPath !== 'function') {
        throw new Error(
          'Electron app.getPath("userData") is unavailable. Pass userDataDir when using CallsManager outside Electron.',
        );
      }
      rootDir = path.resolve(electronApp.getPath('userData'));
    }

    const subDir = this.options.subDir !== undefined ? this.options.subDir : defaultSubDir;
    this.baseDir = subDir ? path.join(rootDir, subDir) : rootDir;
    return this.baseDir;
  }

  public async getCallsFilePath(): Promise<string> {
    if (this.closed) {
      throw new CallError('STORE_CLOSED', 'CallsManager has been closed.');
    }
    const baseDir = await this.resolveBaseDir();
    return path.join(baseDir, 'calls.json');
  }

  private async performInit(): Promise<void> {
    const baseDir = await this.resolveBaseDir();
    await fsp.mkdir(baseDir, { recursive: true });
    await this.cleanupStaleTempFiles(baseDir);

    const callsPath = path.join(baseDir, 'calls.json');
    this.calls = this.applyRetentionLimits(await this.loadCallsFile(callsPath));
    this.initialized = true;
  }

  private async cleanupStaleTempFiles(dirPath: string): Promise<void> {
    try {
      const entries = await fsp.readdir(dirPath, { withFileTypes: true });
      await Promise.all(
        entries
          .filter((entry) => entry.isFile() && entry.name.startsWith('calls.json') && entry.name.endsWith('.tmp'))
          .map((entry) => fsp.unlink(path.join(dirPath, entry.name)).catch(() => undefined)),
      );
    } catch {
      // Ignore cleanup errors.
    }
  }

  private async loadCallsFile(filePath: string): Promise<CallSession[]> {
    const primary = await this.tryReadJson(filePath);
    if (primary.status === 'ok') {
      return unwrapCallsEnvelope(primary.value);
    }

    if (primary.status === 'corrupt') {
      await this.quarantineCorruptFile(filePath, primary.error);
      const backup = await this.tryReadJson(`${filePath}.bak`);
      if (backup.status === 'ok') {
        const recovered = unwrapCallsEnvelope(backup.value);
        await writeJsonAtomic(filePath, recovered);
        return recovered;
      }
      await writeJsonAtomic(filePath, []);
      return [];
    }

    const backup = await this.tryReadJson(`${filePath}.bak`);
    if (backup.status === 'ok') {
      const recovered = unwrapCallsEnvelope(backup.value);
      await writeJsonAtomic(filePath, recovered);
      return recovered;
    }

    return [];
  }

  private async tryReadJson(
    filePath: string,
  ): Promise<{ status: 'ok'; value: unknown } | { status: 'missing' } | { status: 'corrupt'; error: unknown }> {
    try {
      const content = await fsp.readFile(filePath, 'utf8');
      if (!content.trim()) {
        return { status: 'corrupt', error: new SyntaxError('Empty calls JSON file') };
      }
      return { status: 'ok', value: JSON.parse(content) as unknown };
    } catch (error) {
      if (getErrorCode(error) === 'ENOENT') {
        return { status: 'missing' };
      }
      return { status: 'corrupt', error };
    }
  }

  private async quarantineCorruptFile(filePath: string, error: unknown): Promise<void> {
    const quarantinePath = `${filePath}.corrupt.${Date.now()}`;
    try {
      await renameWithRetry(filePath, quarantinePath);
      this.options.logger?.warn?.(
        `[CallsManager] Quarantined corrupted file "${filePath}" to "${quarantinePath}":`,
        error,
      );
    } catch (renameError) {
      this.options.logger?.error?.(
        `[CallsManager] Failed to quarantine corrupted file "${filePath}":`,
        renameError,
      );
    }
  }

  private enqueueFileTask<R>(filePath: string, task: () => Promise<R>): Promise<R> {
    const previous = this.fileQueues.get(filePath) ?? Promise.resolve();
    const resultPromise = previous.catch(() => undefined).then(task);
    const tail = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    this.fileQueues.set(filePath, tail);
    void tail.finally(() => {
      if (this.fileQueues.get(filePath) === tail) {
        this.fileQueues.delete(filePath);
      }
    });
    return resultPromise;
  }

  private enqueueCallRuntimeTask<R>(runtime: ActiveCallRuntime, task: () => Promise<R>): Promise<R> {
    const next = runtime.queue.catch(() => undefined).then(task);
    runtime.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private async persistCalls(): Promise<void> {
    const filePath = await this.getCallsFilePath();
    await this.enqueueFileTask(filePath, async () => {
      const pruned = this.applyRetentionLimits(this.calls);
      this.calls = pruned;
      await writeJsonAtomic(filePath, pruned);
    });
  }

  private applyRetentionLimits(entries: CallSession[]): CallSession[] {
    const sorted = [...entries].sort((a, b) => b.startedAt - a.startedAt);
    const retentionDays = this.options.retentionDays ?? 0;
    const maxCalls = Math.max(1, this.options.maxCalls ?? DEFAULT_MAX_CALLS);

    const cutoff = retentionDays > 0 ? Date.now() - retentionDays * MS_PER_DAY : null;
    const withinRetention = sorted.filter((entry) => {
      if (entry.status === 'recording' || entry.status === 'paused' || entry.status === 'processing') {
        return true;
      }
      if (cutoff !== null && entry.startedAt < cutoff) {
        return false;
      }
      return true;
    });

    return withinRetention.slice(0, maxCalls);
  }

  private emitEvent<K extends CallsEventName>(event: K, payload: CallsEventMap[K]): void {
    this.emitter.emit(event, payload);
  }

  public on<K extends CallsEventName>(
    event: K,
    listener: (payload: CallsEventMap[K]) => void,
  ): () => void {
    this.emitter.on(event, listener);
    return () => {
      this.emitter.off(event, listener);
    };
  }

  // ---------------------------------------------------------------------------
  // Configuration Sync
  // ---------------------------------------------------------------------------

  public syncFromSettings(
    settings: Settings | AppSettings,
    extras?: {
      dictionary?: DictionaryEntry[];
      snippets?: SnippetEntry[];
      /** When true, only syncs summarizer/vocabulary without mutating an externally owned Transcriber. */
      skipTranscriberSync?: boolean;
    },
  ): void {
    if (extras?.dictionary) {
      this.dictionary = [...extras.dictionary];
    }
    if (extras?.snippets) {
      this.snippets = [...extras.snippets];
    }

    if ('transcription' in settings) {
      if (!extras?.skipTranscriberSync) {
        this.transcriber = createTranscriberFromSettings({
          transcription: settings.transcription,
          formatting: settings.formatting,
          dictionary: this.dictionary,
          snippets: this.snippets,
        });
      }

      const llmProvider = settings.formatting.llmProvider;
      const summaryProvider: CallSummaryProvider =
        llmProvider === 'none'
          ? 'heuristic'
          : llmProvider === 'openai' ||
              llmProvider === 'groq' ||
              llmProvider === 'anthropic' ||
              llmProvider === 'ollama' ||
              llmProvider === 'custom'
            ? llmProvider
            : 'auto';

      this.summarizerConfig = {
        ...this.summarizerConfig,
        provider: summaryProvider,
        model: settings.formatting.llmModel || undefined,
        openaiApiKey: settings.transcription.openaiApiKey || undefined,
        groqApiKey: settings.transcription.groqApiKey || undefined,
        anthropicApiKey: settings.formatting.anthropicApiKey || undefined,
        ollamaBaseUrl: settings.formatting.ollamaBaseUrl || undefined,
        customEndpointUrl: settings.formatting.customLlmEndpointUrl || undefined,
      };
      return;
    }

    const apiKeys = settings.apiKeys ?? {};
    if (!extras?.skipTranscriberSync) {
      const sttProvider: ProviderPreference =
        settings.transcriptionProvider === 'local-whisper'
          ? 'whisper-local'
          : settings.transcriptionProvider === 'deepgram'
            ? 'auto'
            : settings.transcriptionProvider;

      this.transcriber.updateConfig({
        provider: sttProvider,
        openaiApiKey: apiKeys.openai || undefined,
        groqApiKey: apiKeys.groq || undefined,
        openaiWhisperModel:
          settings.transcriptionProvider === 'openai'
            ? resolveCloudWhisperModel('openai', settings.transcriptionModel)
            : undefined,
        groqWhisperModel:
          settings.transcriptionProvider === 'groq'
            ? resolveCloudWhisperModel('groq', settings.transcriptionModel)
            : undefined,
        localEndpoint: settings.customEndpointUrl || undefined,
        language: settings.language || undefined,
        cleanupMode: settings.postProcessingEnabled ? 'hybrid' : 'off',
        removeFillers: settings.removeFillerWords,
        fixPunctuation: settings.autoPunctuation,
        autoCapitalization: settings.autoCapitalization,
        customPrompt: settings.customPrompt || undefined,
        dictionary: this.dictionary,
        snippets: this.snippets,
      });
    }

    this.summarizerConfig = {
      ...this.summarizerConfig,
      provider:
        settings.postProcessingProvider === 'none' ||
        settings.postProcessingProvider === 'local'
          ? 'heuristic'
          : settings.postProcessingProvider,
      model: settings.postProcessingModel || undefined,
      openaiApiKey: apiKeys.openai || undefined,
      groqApiKey: apiKeys.groq || undefined,
      anthropicApiKey: apiKeys.anthropic || undefined,
      customEndpointUrl: settings.customEndpointUrl || undefined,
    };
  }

  public updateSummarizerConfig(patch: Partial<CallsSummarizerConfig>): void {
    this.summarizerConfig = {
      ...this.summarizerConfig,
      ...patch,
    };
  }

  public updateVocabulary(params: {
    dictionary?: DictionaryEntry[];
    snippets?: SnippetEntry[];
  }): void {
    if (params.dictionary) {
      this.dictionary = [...params.dictionary];
    }
    if (params.snippets) {
      this.snippets = [...params.snippets];
    }
    this.transcriber.updateConfig({
      dictionary: this.dictionary,
      snippets: this.snippets,
    });
  }

  // ---------------------------------------------------------------------------
  // Call Session Lifecycle
  // ---------------------------------------------------------------------------

  private findCallOrThrow(callId: string): CallSession {
    const call = this.calls.find((c) => c.id === callId);
    if (!call) {
      throw new CallError('CALL_NOT_FOUND', `Call session "${callId}" was not found.`);
    }
    return call;
  }

  private resolveTargetCall(callId?: string): CallSession {
    if (callId) {
      return this.findCallOrThrow(callId);
    }
    const active = this.calls.find(
      (c) => c.status === 'recording' || c.status === 'paused',
    );
    if (!active) {
      throw new CallError('INVALID_STATE', 'No active call recording session.');
    }
    return active;
  }

  public getActiveCall(): CallSession | null {
    const active = this.calls.find(
      (c) => c.status === 'recording' || c.status === 'paused' || c.status === 'processing',
    );
    if (!active) {
      return null;
    }
    const snapshot = cloneValue(active);
    recomputeCallMetrics(snapshot);
    return snapshot;
  }

  public async startCall(options: StartCallOptions = {}): Promise<CallSession> {
    await this.ensureInitialized();

    const existingActive = this.calls.find(
      (c) => c.status === 'recording' || c.status === 'paused' || c.status === 'processing',
    );
    if (existingActive) {
      if (options.replaceActive && existingActive.status !== 'processing') {
        await this.stopCall(existingActive.id);
      } else {
        throw new CallError(
          'CALL_ALREADY_ACTIVE',
          `Call "${existingActive.id}" is already ${existingActive.status}.`,
        );
      }
    }

    const now = Date.now();
    const id = normalizeOptionalString(options.id) ?? crypto.randomUUID();
    if (this.calls.some((c) => c.id === id)) {
      throw new CallError('INVALID_INPUT', `Call session "${id}" already exists.`);
    }

    const platform =
      options.platform !== undefined
        ? normalizeOptionalString(options.platform)
        : detectCallPlatform(options.appContext);

    const dateLabel = new Date(now).toISOString().slice(0, 16).replace('T', ' ');
    const defaultTitle = platform ? `${platform} Call (${dateLabel})` : `Call ${dateLabel}`;
    const title = normalizeOptionalString(options.title) ?? defaultTitle;
    const localSpeakerLabel =
      normalizeOptionalString(options.localSpeakerLabel) ??
      this.options.defaultLocalSpeakerLabel ??
      'You';
    const remoteSpeakerLabel =
      normalizeOptionalString(options.remoteSpeakerLabel) ??
      this.options.defaultRemoteSpeakerLabel ??
      'Participant';

    const session: CallSession = {
      id,
      title,
      status: 'recording',
      startedAt: now,
      pausedAt: null,
      endedAt: null,
      totalPausedMs: 0,
      durationMs: 0,
      language: normalizeString(options.language, 'en').trim() || 'en',
      platform,
      appContext: options.appContext ? cloneValue(options.appContext) : null,
      participants: normalizeStringArray(options.participants),
      speakers: [],
      segments: [],
      fullTranscript: '',
      wordCount: 0,
      summary: null,
      notes: [],
      tags: normalizeStringArray(options.tags),
      starred: false,
      ...(options.autoDetected ? { autoDetected: true } : {}),
      audioMeta: {
        sampleRate: 16000,
        channels: 1,
        chunkCount: 0,
        totalBytes: 0,
      },
      error: null,
      createdAt: now,
      updatedAt: now,
    };

    this.calls = [session, ...this.calls];
    this.activeRuntimes.set(id, {
      callId: id,
      localSpeakerLabel,
      remoteSpeakerLabel,
      streams: new Map(),
      queue: Promise.resolve(),
    });

    await this.persistCalls();
    const snapshot = cloneValue(session);
    this.emitEvent('call:started', { call: snapshot });
    return snapshot;
  }

  public async pauseCall(callId?: string): Promise<CallSession> {
    await this.ensureInitialized();
    const call = this.resolveTargetCall(callId);
    if (call.status !== 'recording') {
      throw new CallError(
        'INVALID_STATE',
        `Cannot pause call "${call.id}" while status is "${call.status}".`,
      );
    }

    // Flush any buffered speech before pausing so timing remains accurate.
    await this.flushAudio(call.id);

    const now = Date.now();
    call.status = 'paused';
    call.pausedAt = now;
    call.updatedAt = now;
    recomputeCallMetrics(call, { now });

    await this.persistCalls();
    const snapshot = cloneValue(call);
    this.emitEvent('call:paused', { call: snapshot });
    this.emitEvent('call:updated', { call: snapshot });
    return snapshot;
  }

  public async resumeCall(callId?: string): Promise<CallSession> {
    await this.ensureInitialized();
    const call = this.resolveTargetCall(callId);
    if (call.status !== 'paused') {
      throw new CallError(
        'INVALID_STATE',
        `Cannot resume call "${call.id}" while status is "${call.status}".`,
      );
    }

    const now = Date.now();
    if (call.pausedAt !== null) {
      call.totalPausedMs += Math.max(0, now - call.pausedAt);
    }
    call.pausedAt = null;
    call.status = 'recording';
    call.updatedAt = now;
    recomputeCallMetrics(call, { now });

    await this.persistCalls();
    const snapshot = cloneValue(call);
    this.emitEvent('call:resumed', { call: snapshot });
    this.emitEvent('call:updated', { call: snapshot });
    return snapshot;
  }

  public async cancelCall(
    callId?: string,
    options: { discard?: boolean } = {},
  ): Promise<CallSession | null> {
    await this.ensureInitialized();
    const call = this.resolveTargetCall(callId);
    if (call.status !== 'recording' && call.status !== 'paused') {
      throw new CallError(
        'INVALID_STATE',
        `Cannot cancel call "${call.id}" while status is "${call.status}".`,
      );
    }

    const runtime = this.activeRuntimes.get(call.id);
    if (runtime) {
      runtime.streams.clear();
      await runtime.queue.catch(() => undefined);
      this.activeRuntimes.delete(call.id);
    }

    if (options.discard) {
      this.calls = this.calls.filter((c) => c.id !== call.id);
      await this.persistCalls();
      this.emitEvent('call:deleted', { callId: call.id });
      return null;
    }

    const now = Date.now();
    if (call.status === 'paused' && call.pausedAt !== null) {
      call.totalPausedMs += Math.max(0, now - call.pausedAt);
      call.pausedAt = null;
    }
    call.status = 'cancelled';
    call.endedAt = now;
    call.updatedAt = now;
    recomputeCallMetrics(call, { now });

    await this.persistCalls();
    const snapshot = cloneValue(call);
    this.emitEvent('call:cancelled', { call: snapshot });
    return snapshot;
  }

  public async stopCall(callId?: string, options: StopCallOptions = {}): Promise<CallSession> {
    await this.ensureInitialized();
    const call = this.resolveTargetCall(callId);
    if (call.status !== 'recording' && call.status !== 'paused') {
      throw new CallError(
        'INVALID_STATE',
        `Cannot stop call "${call.id}" while status is "${call.status}".`,
      );
    }

    const now = Date.now();
    if (call.status === 'paused' && call.pausedAt !== null) {
      call.totalPausedMs += Math.max(0, now - call.pausedAt);
      call.pausedAt = null;
    }

    call.status = 'processing';
    call.endedAt = now;
    call.updatedAt = now;

    try {
      await this.flushAudio(call.id);

      const runtime = this.activeRuntimes.get(call.id);
      if (runtime) {
        await runtime.queue;
        this.activeRuntimes.delete(call.id);
      }

      if (this.options.mergeAdjacentOnStop ?? true) {
        const gapMs = this.options.mergeGapMs ?? DEFAULT_MERGE_GAP_MS;
        call.segments = mergeAdjacentSegmentsList(call.segments, gapMs);
      }

      if (options.discardIfEmpty && call.segments.length === 0 && call.notes.length === 0) {
        this.calls = this.calls.filter((c) => c.id !== call.id);
        await this.persistCalls();
        this.emitEvent('call:deleted', { callId: call.id });
        return cloneValue(call);
      }

      call.status = 'completed';
      call.updatedAt = Date.now();
      recomputeCallMetrics(call);

      if (options.autoGenerateSummary ?? true) {
        const summary = await this.computeSummary(call, {
          template: options.summaryTemplate,
          customPrompt: options.customSummaryPrompt,
        });
        call.summary = summary;
        this.upsertAutoSummaryNote(call, summary);
      }

      await this.persistCalls();
      const snapshot = cloneValue(call);
      this.emitEvent('call:stopped', { call: snapshot });
      return snapshot;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      call.status = 'error';
      call.error = message;
      call.updatedAt = Date.now();
      recomputeCallMetrics(call);
      this.activeRuntimes.delete(call.id);
      await this.persistCalls();
      const errObj = error instanceof Error ? error : new Error(message);
      this.emitEvent('call:error', { callId: call.id, error: errObj });
      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // Audio Chunk Ingestion & Live Utterance Segmentation
  // ---------------------------------------------------------------------------

  private getCallElapsedMs(call: CallSession, atTimestamp?: number): number {
    const refTime =
      call.status === 'paused' && call.pausedAt !== null
        ? call.pausedAt
        : atTimestamp ?? Date.now();
    return Math.max(0, refTime - call.startedAt - call.totalPausedMs);
  }

  private resolveChunkSpeaker(
    runtime: ActiveCallRuntime,
    chunk: CallAudioChunkInput,
  ): { speakerId: string; speakerLabel: string; source: CallAudioSource } {
    const source: CallAudioSource =
      chunk.source && VALID_AUDIO_SOURCES.has(chunk.source) ? chunk.source : 'mic';

    let defaultLabel = runtime.localSpeakerLabel;
    if (source === 'system') {
      defaultLabel = runtime.remoteSpeakerLabel;
    } else if (source === 'mixed') {
      defaultLabel = 'Speaker';
    }

    const speakerLabel = normalizeOptionalString(chunk.speakerLabel) ?? defaultLabel;
    const speakerId =
      normalizeOptionalString(chunk.speakerId) ??
      (source === 'mic' && speakerLabel === runtime.localSpeakerLabel
        ? 'you'
        : source === 'system' && speakerLabel === runtime.remoteSpeakerLabel
          ? 'participant'
          : normalizeSpeakerId(speakerLabel));

    return { speakerId, speakerLabel, source };
  }

  public async ingestAudioChunk(
    chunk: CallAudioChunkInput,
    callId?: string,
  ): Promise<IngestAudioResult> {
    await this.ensureInitialized();
    const call = this.resolveTargetCall(callId);
    if (call.status !== 'recording') {
      throw new CallError(
        'INVALID_STATE',
        `Cannot ingest audio chunk for call "${call.id}" while status is "${call.status}".`,
      );
    }

    const runtime = this.activeRuntimes.get(call.id);
    if (!runtime) {
      throw new CallError('INVALID_STATE', `Runtime state missing for active call "${call.id}".`);
    }

    const buffer = chunkDataToBuffer(chunk.data);
    const timestamp =
      typeof chunk.timestamp === 'number' && Number.isFinite(chunk.timestamp)
        ? chunk.timestamp
        : Date.now();
    const sampleRate = clampInt(chunk.sampleRate, call.audioMeta.sampleRate || 16000, 8000, 192000);
    const channels = clampInt(chunk.channels, call.audioMeta.channels || 1, 1, 8);
    const format: AudioSampleFormat = chunk.format ?? 'pcm_s16le';
    const durationMs = Math.max(0, Number.isFinite(chunk.durationMs) ? chunk.durationMs ?? 0 : 0);
    const rmsLevel =
      typeof chunk.rmsLevel === 'number' && Number.isFinite(chunk.rmsLevel)
        ? Math.max(0, Math.min(1, chunk.rmsLevel))
        : 0;
    const speechThreshold = this.options.speechRmsThreshold ?? DEFAULT_SPEECH_RMS_THRESHOLD;
    const isSpeech = Boolean(chunk.isSpeech) || rmsLevel >= speechThreshold;

    call.audioMeta.sampleRate = sampleRate;
    call.audioMeta.channels = channels;
    call.audioMeta.chunkCount += 1;
    call.audioMeta.totalBytes += buffer.byteLength;

    const { speakerId, speakerLabel, source } = this.resolveChunkSpeaker(runtime, chunk);
    const streamKey = `${source}:${speakerId}`;

    let stream = runtime.streams.get(streamKey);
    if (!stream) {
      stream = {
        key: streamKey,
        speakerId,
        speakerLabel,
        source,
        chunks: [],
        totalDurationMs: 0,
        hasSpeech: false,
        lastSpeechTimestamp: null,
        startedOffsetMs: this.getCallElapsedMs(call, timestamp),
      };
      runtime.streams.set(streamKey, stream);
    } else if (stream.chunks.length === 0) {
      stream.startedOffsetMs = this.getCallElapsedMs(call, timestamp);
    }

    if (buffer.byteLength > 0) {
      stream.chunks.push({
        buffer,
        sampleRate,
        channels,
        format,
        durationMs,
        rmsLevel,
        isSpeech,
        timestamp,
        speakerId,
        speakerLabel,
        source,
      });
      stream.totalDurationMs += durationMs;
      if (isSpeech) {
        stream.hasSpeech = true;
        stream.lastSpeechTimestamp = timestamp;
      }
    }

    const maxDurationMs = this.options.segmentMaxDurationMs ?? DEFAULT_SEGMENT_MAX_DURATION_MS;
    const silenceFlushMs = this.options.silenceFlushMs ?? DEFAULT_SILENCE_FLUSH_MS;

    const reachedMaxDuration = stream.totalDurationMs >= maxDurationMs;
    const silenceAfterSpeech =
      stream.hasSpeech &&
      !isSpeech &&
      stream.lastSpeechTimestamp !== null &&
      timestamp - stream.lastSpeechTimestamp >= silenceFlushMs;
    const shouldFlush = Boolean(chunk.isFinal) || reachedMaxDuration || silenceAfterSpeech;

    if (!shouldFlush) {
      return {
        bufferedChunks: stream.chunks.length,
        flushedSegments: [],
      };
    }

    const flushedSegments = await this.flushStreamBuffer(call, runtime, stream, Boolean(chunk.isFinal));
    return {
      bufferedChunks: stream.chunks.length,
      flushedSegments,
    };
  }

  public async flushAudio(
    callId?: string,
    options: { force?: boolean } = {},
  ): Promise<CallSegment[]> {
    await this.ensureInitialized();
    const call = this.resolveTargetCall(callId);
    const runtime = this.activeRuntimes.get(call.id);
    if (!runtime) {
      return [];
    }

    const created: CallSegment[] = [];
    for (const stream of runtime.streams.values()) {
      if (stream.chunks.length === 0) {
        continue;
      }
      const segments = await this.flushStreamBuffer(call, runtime, stream, Boolean(options.force));
      created.push(...segments);
    }
    return created;
  }

  private async flushStreamBuffer(
    call: CallSession,
    runtime: ActiveCallRuntime,
    stream: StreamBufferState,
    force: boolean,
  ): Promise<CallSegment[]> {
    if (stream.chunks.length === 0) {
      return [];
    }

    const requireSpeech = this.options.requireSpeechForAutoFlush ?? true;
    const hasSpeech = stream.hasSpeech;
    const snapshotChunks = stream.chunks;
    const snapshotStartOffsetMs = stream.startedOffsetMs;
    const snapshotTotalDurationMs = stream.totalDurationMs;

    // Reset synchronously before awaiting async transcription.
    stream.chunks = [];
    stream.totalDurationMs = 0;
    stream.hasSpeech = false;
    stream.lastSpeechTimestamp = null;

    if (requireSpeech && !hasSpeech && !force) {
      return [];
    }

    const audioInput = buildAudioInputFromChunks(snapshotChunks);
    if (!audioInput) {
      return [];
    }

    return this.enqueueCallRuntimeTask(runtime, async () => {
      const transcribeOptions: TranscribeOptions = {
        language: call.language !== 'auto' ? call.language : undefined,
        appContext: call.appContext
          ? {
              appName: call.appContext.appName,
              windowTitle: call.appContext.windowTitle,
              bundleId: call.appContext.bundleId,
              processName: call.appContext.processName,
              url: call.appContext.url,
            }
          : undefined,
        dictionary: this.dictionary,
        snippets: this.snippets,
      };

      let result: TranscriptionResult;
      try {
        result = this.options.transcribeFn
          ? await this.options.transcribeFn(audioInput, transcribeOptions)
          : await this.transcriber.transcribe(audioInput, transcribeOptions);
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        this.emitEvent('call:error', { callId: call.id, error: err });
        throw new CallError('TRANSCRIPTION_FAILED', `Call transcription failed: ${err.message}`, {
          cause: err,
        });
      }

      const createdSegments: CallSegment[] = [];
      const fallbackEndMs = Math.max(
        snapshotStartOffsetMs,
        snapshotStartOffsetMs +
          Math.max(snapshotTotalDurationMs, result.audioDurationMs ?? 0),
      );

      if (result.segments && result.segments.length > 1) {
        for (const sub of result.segments) {
          const cleaned = cleanupTranscript(sub.text, {
            dictionary: this.dictionary,
            snippets: this.snippets,
          });
          const text = cleaned.text.trim();
          if (!text) continue;

          const startMs =
            typeof sub.start === 'number' && Number.isFinite(sub.start)
              ? snapshotStartOffsetMs + Math.max(0, Math.round(sub.start * 1000))
              : snapshotStartOffsetMs;
          const endMs =
            typeof sub.end === 'number' && Number.isFinite(sub.end)
              ? Math.max(startMs, snapshotStartOffsetMs + Math.round(sub.end * 1000))
              : fallbackEndMs;

          createdSegments.push({
            id: crypto.randomUUID(),
            speakerId: stream.speakerId,
            speakerLabel: stream.speakerLabel,
            startMs,
            endMs,
            text,
            rawText: sub.text.trim(),
            language: result.language ?? call.language,
            isFinal: true,
            source: stream.source,
            createdAt: Date.now(),
          });
        }
      } else {
        const text = result.text.trim();
        if (text) {
          createdSegments.push({
            id: crypto.randomUUID(),
            speakerId: stream.speakerId,
            speakerLabel: stream.speakerLabel,
            startMs: snapshotStartOffsetMs,
            endMs: fallbackEndMs,
            text,
            rawText: result.rawText.trim() || text,
            language: result.language ?? call.language,
            isFinal: true,
            source: stream.source,
            createdAt: Date.now(),
          });
        }
      }

      if (createdSegments.length === 0) {
        return [];
      }

      for (const seg of createdSegments) {
        this.ensureSpeakerRecord(
          call,
          seg.speakerId,
          seg.speakerLabel,
          seg.source === 'mic',
        );
        call.segments.push(seg);
      }

      call.updatedAt = Date.now();
      recomputeCallMetrics(call);
      await this.persistCalls();

      const callSnapshot = cloneValue(call);
      for (const seg of createdSegments) {
        this.emitEvent('call:segment', {
          callId: call.id,
          segment: cloneValue(seg),
          call: callSnapshot,
        });
      }

      return createdSegments.map((s) => cloneValue(s));
    });
  }

  // ---------------------------------------------------------------------------
  // Speaker & Segment Transcript Management
  // ---------------------------------------------------------------------------

  private ensureSpeakerRecord(
    call: CallSession,
    speakerId: string,
    speakerLabel: string,
    isLocalUser: boolean,
  ): void {
    const existing = call.speakers.find((s) => s.id === speakerId);
    if (!existing) {
      call.speakers.push({
        id: speakerId,
        label: speakerLabel,
        isLocalUser,
        wordCount: 0,
        talkTimeMs: 0,
        segmentCount: 0,
      });
    } else if (speakerLabel.trim()) {
      existing.label = speakerLabel.trim();
    }
  }

  public async addSegment(callId: string, input: AddSegmentInput): Promise<CallSegment> {
    if (!isRecord(input) || typeof input.text !== 'string') {
      throw new CallError('INVALID_INPUT', 'Segment requires a string text field.');
    }
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);

    const trimmedText = input.text.trim();
    if (!trimmedText) {
      throw new CallError('INVALID_INPUT', 'Segment text cannot be empty.');
    }

    const source: CallAudioSource =
      input.source && VALID_AUDIO_SOURCES.has(input.source) ? input.source : 'manual';
    const isLocalUser = input.isLocalUser ?? source === 'mic';
    const speakerLabel =
      normalizeOptionalString(input.speakerLabel) ??
      (isLocalUser ? 'You' : 'Participant');
    const speakerId =
      normalizeOptionalString(input.speakerId) ?? normalizeSpeakerId(speakerLabel);

    const defaultStartMs =
      call.segments.length > 0
        ? call.segments[call.segments.length - 1].endMs
        : call.status === 'recording' || call.status === 'paused'
          ? this.getCallElapsedMs(call)
          : call.durationMs;

    const startMs = clampInt(input.startMs, defaultStartMs, 0, Number.MAX_SAFE_INTEGER);
    const endMs = clampInt(input.endMs, startMs, startMs, Number.MAX_SAFE_INTEGER);

    const rawText = typeof input.rawText === 'string' ? input.rawText.trim() : trimmedText;
    const text = input.applyCleanup
      ? cleanupTranscript(trimmedText, {
          dictionary: this.dictionary,
          snippets: this.snippets,
        }).text.trim() || trimmedText
      : trimmedText;

    const segment: CallSegment = {
      id: normalizeOptionalString(input.id) ?? crypto.randomUUID(),
      speakerId,
      speakerLabel,
      startMs,
      endMs,
      text,
      rawText,
      confidence:
        typeof input.confidence === 'number' && Number.isFinite(input.confidence)
          ? Math.min(1, Math.max(0, input.confidence))
          : undefined,
      language: normalizeOptionalString(input.language) ?? call.language,
      isFinal: input.isFinal ?? true,
      source,
      createdAt: Date.now(),
    };

    this.ensureSpeakerRecord(call, speakerId, speakerLabel, isLocalUser);
    call.segments.push(segment);
    call.updatedAt = Date.now();
    recomputeCallMetrics(call);

    await this.persistCalls();
    const segmentSnapshot = cloneValue(segment);
    this.emitEvent('call:segment', {
      callId: call.id,
      segment: segmentSnapshot,
      call: cloneValue(call),
    });
    return segmentSnapshot;
  }

  /**
   * Appends a transcribed audio chunk segment to a call recording and returns both
   * the newly appended segment and the refreshed call session snapshot.
   */
  public async appendTranscriptSegment(
    callId: string,
    input: AppendTranscriptSegmentInput,
  ): Promise<{ segment: CallSegment; call: CallSession }> {
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const defaultStartMs =
      call.segments.length > 0
        ? call.segments[call.segments.length - 1].endMs
        : call.status === 'recording' || call.status === 'paused'
          ? this.getCallElapsedMs(call)
          : call.durationMs;
    const startMs =
      typeof input.startMs === 'number' && Number.isFinite(input.startMs)
        ? Math.max(0, Math.round(input.startMs))
        : defaultStartMs;
    const durationMs =
      typeof input.durationMs === 'number' && Number.isFinite(input.durationMs) && input.durationMs > 0
        ? Math.round(input.durationMs)
        : 0;
    const endMs =
      typeof input.endMs === 'number' && Number.isFinite(input.endMs)
        ? Math.max(startMs, Math.round(input.endMs))
        : startMs + durationMs;

    const speakerLabel =
      normalizeOptionalString(input.speakerLabel) ??
      normalizeOptionalString(input.speaker) ??
      'You';

    const segment = await this.addSegment(callId, {
      ...input,
      speakerLabel,
      source: input.source ?? 'mic',
      isLocalUser: input.isLocalUser ?? (input.source ?? 'mic') === 'mic',
      startMs,
      endMs,
    });

    const updatedCall = this.findCallOrThrow(callId);
    const callSnapshot = cloneValue(updatedCall);
    if (callSnapshot.status === 'recording') {
      recomputeCallMetrics(callSnapshot);
    }
    return { segment, call: callSnapshot };
  }

  public async updateSegment(
    callId: string,
    segmentId: string,
    patch: UpdateSegmentInput,
  ): Promise<CallSegment | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new CallError('INVALID_INPUT', 'Segment patch must be an object.');
    }
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const index = call.segments.findIndex((seg) => seg.id === segmentId);
    if (index === -1) {
      return null;
    }

    const current = call.segments[index];
    const nextText =
      patch.text !== undefined ? patch.text.trim() : current.text;
    if (!nextText) {
      throw new CallError('INVALID_INPUT', 'Segment text cannot be empty.');
    }

    const nextLabel =
      patch.speakerLabel !== undefined
        ? normalizeOptionalString(patch.speakerLabel) ?? current.speakerLabel
        : current.speakerLabel;
    const nextSpeakerId =
      patch.speakerId !== undefined
        ? normalizeOptionalString(patch.speakerId) ?? normalizeSpeakerId(nextLabel)
        : patch.speakerLabel !== undefined
          ? normalizeSpeakerId(nextLabel)
          : current.speakerId;

    const nextStart =
      patch.startMs !== undefined
        ? clampInt(patch.startMs, current.startMs, 0, Number.MAX_SAFE_INTEGER)
        : current.startMs;
    const nextEnd =
      patch.endMs !== undefined
        ? clampInt(patch.endMs, nextStart, nextStart, Number.MAX_SAFE_INTEGER)
        : Math.max(nextStart, current.endMs);

    const updated: CallSegment = {
      ...current,
      text: nextText,
      rawText: patch.rawText !== undefined ? patch.rawText : current.rawText,
      speakerId: nextSpeakerId,
      speakerLabel: nextLabel,
      startMs: nextStart,
      endMs: nextEnd,
      isFinal: patch.isFinal !== undefined ? Boolean(patch.isFinal) : current.isFinal,
    };

    call.segments[index] = updated;
    this.ensureSpeakerRecord(call, nextSpeakerId, nextLabel, current.source === 'mic');
    call.updatedAt = Date.now();
    recomputeCallMetrics(call);

    await this.persistCalls();
    const callSnapshot = cloneValue(call);
    this.emitEvent('call:updated', { call: callSnapshot });
    return cloneValue(updated);
  }

  public async deleteSegment(callId: string, segmentId: string): Promise<boolean> {
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const nextSegments = call.segments.filter((seg) => seg.id !== segmentId);
    if (nextSegments.length === call.segments.length) {
      return false;
    }

    call.segments = nextSegments;
    call.updatedAt = Date.now();
    recomputeCallMetrics(call);
    await this.persistCalls();
    this.emitEvent('call:updated', { call: cloneValue(call) });
    return true;
  }

  public async renameSpeaker(
    callId: string,
    speakerId: string,
    newLabel: string,
  ): Promise<CallSession> {
    const cleanedLabel = newLabel.trim();
    if (!cleanedLabel) {
      throw new CallError('INVALID_INPUT', 'Speaker label cannot be empty.');
    }

    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const targetSpeaker = call.speakers.find((s) => s.id === speakerId);
    if (!targetSpeaker && !call.segments.some((s) => s.speakerId === speakerId)) {
      throw new CallError('INVALID_INPUT', `Speaker "${speakerId}" not found in call "${callId}".`);
    }

    const oldLabel = targetSpeaker?.label;
    if (targetSpeaker) {
      targetSpeaker.label = cleanedLabel;
    }
    for (const seg of call.segments) {
      if (seg.speakerId === speakerId) {
        seg.speakerLabel = cleanedLabel;
      }
    }

    if (oldLabel && oldLabel !== cleanedLabel) {
      call.participants = call.participants.map((p) => (p === oldLabel ? cleanedLabel : p));
    }

    call.updatedAt = Date.now();
    recomputeCallMetrics(call, { preserveCustomParticipants: true });
    if (!call.participants.includes(cleanedLabel)) {
      call.participants.push(cleanedLabel);
    }

    await this.persistCalls();
    const snapshot = cloneValue(call);
    this.emitEvent('call:updated', { call: snapshot });
    return snapshot;
  }

  public async reassignSegmentSpeaker(
    callId: string,
    segmentId: string,
    targetSpeaker: { speakerId?: string; speakerLabel: string; isLocalUser?: boolean },
  ): Promise<CallSegment | null> {
    const label = targetSpeaker.speakerLabel.trim();
    if (!label) {
      throw new CallError('INVALID_INPUT', 'Target speaker label cannot be empty.');
    }
    const speakerId =
      normalizeOptionalString(targetSpeaker.speakerId) ?? normalizeSpeakerId(label);
    return this.updateSegment(callId, segmentId, {
      speakerId,
      speakerLabel: label,
    });
  }

  public async mergeAdjacentSegments(
    callId: string,
    options: { maxGapMs?: number } = {},
  ): Promise<CallSession> {
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const gapMs = clampInt(options.maxGapMs, DEFAULT_MERGE_GAP_MS, 0, 60_000);
    call.segments = mergeAdjacentSegmentsList(call.segments, gapMs);
    call.updatedAt = Date.now();
    recomputeCallMetrics(call);
    await this.persistCalls();
    const snapshot = cloneValue(call);
    this.emitEvent('call:updated', { call: snapshot });
    return snapshot;
  }

  // ---------------------------------------------------------------------------
  // Automatic Note & Summary Generation + User Notes
  // ---------------------------------------------------------------------------

  private upsertAutoSummaryNote(call: CallSession, summary: CallSummary): void {
    const now = Date.now();
    const existingIndex = call.notes.findIndex((n) => n.kind === 'auto-summary');
    const note: CallNote = {
      id: existingIndex >= 0 ? call.notes[existingIndex].id : crypto.randomUUID(),
      kind: 'auto-summary',
      title: summary.title,
      content: summary.markdown,
      createdAt: existingIndex >= 0 ? call.notes[existingIndex].createdAt : now,
      updatedAt: now,
    };
    if (existingIndex >= 0) {
      call.notes[existingIndex] = note;
    } else {
      call.notes.unshift(note);
    }
  }

  private async computeSummary(
    call: CallSession,
    options: GenerateSummaryOptions = {},
  ): Promise<CallSummary> {
    const template: CallNoteTemplate =
      options.template && VALID_NOTE_TEMPLATES.has(options.template)
        ? options.template
        : this.summarizerConfig.defaultTemplate ?? 'executive';

    if (this.options.summarizeFn) {
      return this.options.summarizeFn(cloneValue(call), { ...options, template });
    }

    const customPrompt = options.customPrompt ?? this.summarizerConfig.customPrompt;
    const allowFallback = options.allowHeuristicFallback ?? true;

    if (call.segments.length === 0) {
      return generateHeuristicSummary(call, template);
    }

    const target = resolveLlmSummaryTarget(
      this.summarizerConfig,
      options.provider,
      options.model,
    );

    if (!target) {
      return generateHeuristicSummary(call, template);
    }

    const timeoutMs = this.summarizerConfig.timeoutMs ?? DEFAULT_SUMMARY_TIMEOUT_MS;
    const fetchFn = this.summarizerConfig.fetchFn ?? globalThis.fetch;

    try {
      return await callLlmSummaryProvider(
        call,
        target,
        template,
        customPrompt,
        timeoutMs,
        fetchFn,
        options.signal,
      );
    } catch (error) {
      if (!allowFallback || options.signal?.aborted) {
        throw new CallError(
          'SUMMARY_FAILED',
          `Failed to generate LLM call summary: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
      this.options.logger?.warn?.(
        '[CallsManager] LLM summary failed, falling back to heuristic summary:',
        error,
      );
      return generateHeuristicSummary(call, template);
    }
  }

  public async generateSummary(
    callId: string,
    options: GenerateSummaryOptions = {},
  ): Promise<CallSummary> {
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    recomputeCallMetrics(call);

    const summary = await this.computeSummary(call, options);
    call.summary = summary;
    if (options.upsertAutoNote ?? true) {
      this.upsertAutoSummaryNote(call, summary);
    }
    if (summary.title && /^Call\s+\d{4}-\d{2}-\d{2}/i.test(call.title)) {
      call.title = summary.title;
    }
    call.updatedAt = Date.now();

    await this.persistCalls();
    const summarySnapshot = cloneValue(summary);
    this.emitEvent('call:summary', {
      callId: call.id,
      summary: summarySnapshot,
      call: cloneValue(call),
    });
    return summarySnapshot;
  }

  public async toggleActionItem(
    callId: string,
    actionItemId: string,
    completed?: boolean,
  ): Promise<CallActionItem | null> {
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    if (!call.summary) {
      return null;
    }

    const item = call.summary.actionItems.find((a) => a.id === actionItemId);
    if (!item) {
      return null;
    }

    item.completed = completed !== undefined ? completed : !item.completed;
    call.summary.markdown = renderSummaryMarkdown(call.summary, {
      durationMs: call.durationMs,
      platform: call.platform,
      startedAt: call.startedAt,
    });
    this.upsertAutoSummaryNote(call, call.summary);
    call.updatedAt = Date.now();

    await this.persistCalls();
    this.emitEvent('call:updated', { call: cloneValue(call) });
    return cloneValue(item);
  }

  public async addNote(callId: string, input: AddNoteInput): Promise<CallNote> {
    if (!isRecord(input) || typeof input.content !== 'string') {
      throw new CallError('INVALID_INPUT', 'Note requires string content.');
    }
    const content = input.content.trim();
    if (!content) {
      throw new CallError('INVALID_INPUT', 'Note content cannot be empty.');
    }

    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const now = Date.now();

    const kind: CallNoteKind = input.kind === 'bookmark' ? 'bookmark' : 'user-note';
    const timestampMs =
      typeof input.timestampMs === 'number' && Number.isFinite(input.timestampMs)
        ? Math.max(0, Math.round(input.timestampMs))
        : kind === 'bookmark' && (call.status === 'recording' || call.status === 'paused')
          ? this.getCallElapsedMs(call, now)
          : undefined;

    const note: CallNote = {
      id: normalizeOptionalString(input.id) ?? crypto.randomUUID(),
      kind,
      title: normalizeString(input.title, '').trim(),
      content,
      timestampMs,
      createdAt: now,
      updatedAt: now,
    };

    call.notes.push(note);
    call.updatedAt = now;
    await this.persistCalls();

    this.emitEvent('call:updated', { call: cloneValue(call) });
    return cloneValue(note);
  }

  public async updateNote(
    callId: string,
    noteId: string,
    patch: UpdateNoteInput,
  ): Promise<CallNote | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new CallError('INVALID_INPUT', 'Note patch must be an object.');
    }
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const index = call.notes.findIndex((n) => n.id === noteId);
    if (index === -1) {
      return null;
    }

    const current = call.notes[index];
    const nextContent =
      patch.content !== undefined ? patch.content.trim() : current.content;
    if (!nextContent) {
      throw new CallError('INVALID_INPUT', 'Note content cannot be empty.');
    }

    const now = Date.now();
    const updated: CallNote = {
      ...current,
      title: patch.title !== undefined ? patch.title.trim() : current.title,
      content: nextContent,
      timestampMs:
        patch.timestampMs !== undefined
          ? Math.max(0, Math.round(patch.timestampMs))
          : current.timestampMs,
      updatedAt: now,
    };

    call.notes[index] = updated;
    call.updatedAt = now;
    await this.persistCalls();

    this.emitEvent('call:updated', { call: cloneValue(call) });
    return cloneValue(updated);
  }

  public async deleteNote(callId: string, noteId: string): Promise<boolean> {
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const nextNotes = call.notes.filter((n) => n.id !== noteId);
    if (nextNotes.length === call.notes.length) {
      return false;
    }

    call.notes = nextNotes;
    call.updatedAt = Date.now();
    await this.persistCalls();
    this.emitEvent('call:updated', { call: cloneValue(call) });
    return true;
  }

  // ---------------------------------------------------------------------------
  // Call CRUD, Querying, Stats & Export
  // ---------------------------------------------------------------------------

  public async getCall(callId: string): Promise<CallSession | null> {
    await this.ensureInitialized();
    const found = this.calls.find((c) => c.id === callId);
    if (!found) {
      return null;
    }
    const snapshot = cloneValue(found);
    if (snapshot.status === 'recording') {
      recomputeCallMetrics(snapshot);
    }
    return snapshot;
  }

  public async listCalls(options: CallsQueryOptions = {}): Promise<CallsListResult> {
    await this.ensureInitialized();

    const query = options.query?.trim().toLowerCase() ?? '';
    const platform = options.platform?.trim().toLowerCase() ?? '';
    const tag = options.tag?.trim().toLowerCase() ?? '';

    const filtered = this.calls.filter((call) => {
      if (options.status && call.status !== options.status) {
        return false;
      }
      if (options.starredOnly && !call.starred) {
        return false;
      }
      if (platform && (call.platform ?? '').toLowerCase() !== platform) {
        return false;
      }
      if (tag && !call.tags.some((t) => t.toLowerCase() === tag)) {
        return false;
      }
      if (typeof options.fromTimestamp === 'number' && call.startedAt < options.fromTimestamp) {
        return false;
      }
      if (typeof options.toTimestamp === 'number' && call.startedAt > options.toTimestamp) {
        return false;
      }
      if (query) {
        const haystack = [
          call.title,
          call.platform ?? '',
          call.participants.join(' '),
          call.tags.join(' '),
          call.fullTranscript,
          call.summary?.overview ?? '',
          call.summary?.keyPoints.join('\n') ?? '',
          call.notes.map((n) => `${n.title} ${n.content}`).join('\n'),
        ]
          .join('\n')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });

    const offset = clampInt(options.offset, 0, 0, Number.MAX_SAFE_INTEGER);
    const limit =
      options.limit !== undefined
        ? clampInt(options.limit, 100, 0, 10_000)
        : filtered.length;

    const items = filtered.slice(offset, offset + limit).map((call) => {
      const snapshot = cloneValue(call);
      if (snapshot.status === 'recording') {
        recomputeCallMetrics(snapshot);
      }
      return snapshot;
    });

    return {
      items,
      total: filtered.length,
      hasMore: offset + items.length < filtered.length,
    };
  }

  public async updateCall(callId: string, patch: UpdateCallInput): Promise<CallSession | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new CallError('INVALID_INPUT', 'Call patch must be an object.');
    }
    await this.ensureInitialized();
    const call = this.calls.find((c) => c.id === callId);
    if (!call) {
      return null;
    }

    if (patch.title !== undefined) {
      const nextTitle = patch.title.trim();
      if (!nextTitle) {
        throw new CallError('INVALID_INPUT', 'Call title cannot be empty.');
      }
      call.title = nextTitle;
    }
    if (patch.platform !== undefined) {
      call.platform = normalizeOptionalString(patch.platform);
    }
    if (patch.participants !== undefined) {
      call.participants = normalizeStringArray(patch.participants);
    }
    if (patch.tags !== undefined) {
      call.tags = normalizeStringArray(patch.tags);
    }
    if (patch.starred !== undefined) {
      call.starred = Boolean(patch.starred);
    }
    if (patch.language !== undefined && patch.language.trim()) {
      call.language = patch.language.trim();
    }

    call.updatedAt = Date.now();
    await this.persistCalls();
    const snapshot = cloneValue(call);
    this.emitEvent('call:updated', { call: snapshot });
    return snapshot;
  }

  public async deleteCall(callId: string): Promise<boolean> {
    await this.ensureInitialized();
    const target = this.calls.find((c) => c.id === callId);
    if (!target) {
      return false;
    }

    const runtime = this.activeRuntimes.get(callId);
    if (runtime) {
      runtime.streams.clear();
      await runtime.queue.catch(() => undefined);
      this.activeRuntimes.delete(callId);
    }

    this.calls = this.calls.filter((c) => c.id !== callId);
    await this.persistCalls();
    this.emitEvent('call:deleted', { callId });
    return true;
  }

  public async clearCalls(): Promise<void> {
    await this.ensureInitialized();
    for (const runtime of this.activeRuntimes.values()) {
      runtime.streams.clear();
      await runtime.queue.catch(() => undefined);
    }
    this.activeRuntimes.clear();
    this.calls = [];
    await this.persistCalls();
  }

  public async exportCall(
    callId: string,
    format: CallExportFormat = 'markdown',
  ): Promise<string> {
    await this.ensureInitialized();
    const call = this.findCallOrThrow(callId);
    const snapshot = cloneValue(call);
    recomputeCallMetrics(snapshot);
    return exportCallToFormat(snapshot, format);
  }

  public async getStats(): Promise<CallsStats> {
    await this.ensureInitialized();
    const platformCounts = new Map<string, number>();
    let completedCalls = 0;
    let totalDurationMs = 0;
    let totalWords = 0;
    let totalSegments = 0;
    let totalActionItems = 0;

    for (const call of this.calls) {
      if (call.status === 'completed') {
        completedCalls += 1;
      }
      totalDurationMs += call.durationMs;
      totalWords += call.wordCount;
      totalSegments += call.segments.length;
      totalActionItems += call.summary?.actionItems.length ?? 0;
      if (call.platform) {
        platformCounts.set(call.platform, (platformCounts.get(call.platform) ?? 0) + 1);
      }
    }

    const topPlatforms = Array.from(platformCounts.entries())
      .map(([platform, count]) => ({ platform, count }))
      .sort((a, b) => b.count - a.count || a.platform.localeCompare(b.platform));

    return {
      totalCalls: this.calls.length,
      completedCalls,
      totalDurationMs,
      totalWords,
      totalSegments,
      totalActionItems,
      topPlatforms,
    };
  }

  public async flush(): Promise<void> {
    for (const runtime of this.activeRuntimes.values()) {
      await runtime.queue.catch(() => undefined);
    }
    while (this.fileQueues.size > 0) {
      await Promise.all([...this.fileQueues.values()]);
    }
  }

  public async close(): Promise<void> {
    await this.flush();
    this.activeRuntimes.clear();
    this.closed = true;
    this.emitter.removeAllListeners();
    if (defaultCallsManagerInstance === this) {
      defaultCallsManagerInstance = null;
    }
  }
}

let defaultCallsManagerInstance: CallsManager | null = null;

export function createCallsManager(options?: CallsManagerOptions): CallsManager {
  return new CallsManager(options);
}

export function getCallsManager(options?: CallsManagerOptions): CallsManager {
  if (!defaultCallsManagerInstance) {
    defaultCallsManagerInstance = new CallsManager(options);
  }
  return defaultCallsManagerInstance;
}

export function resetDefaultCallsManagerForTests(): void {
  defaultCallsManagerInstance = null;
}

function mapPlatformToShared(platform: string | null): SharedCallPlatform {
  const normalized = (platform ?? '').trim().toLowerCase();
  if (normalized.includes('zoom')) return 'zoom';
  if (normalized.includes('meet')) return 'meet';
  if (normalized.includes('teams')) return 'teams';
  if (normalized.includes('slack')) return 'slack';
  if (normalized.includes('facetime')) return 'facetime';
  if (normalized.includes('discord')) return 'discord';
  if (normalized.includes('system')) return 'system-audio';
  if (normalized.includes('mic')) return 'mic-only';
  return 'other';
}

function mapStatusToShared(status: CallSessionStatus): CallRecordingStatus {
  if (status === 'cancelled' || status === 'error') {
    return 'failed';
  }
  return status;
}

function mapAudioSourceToShared(call: CallSession): SharedCallAudioSource {
  const hasMic = call.segments.some((s) => s.source === 'mic');
  const hasSystem = call.segments.some((s) => s.source === 'system');
  if (hasMic && hasSystem) return 'both';
  if (hasSystem) return 'system';
  return 'microphone';
}

/**
 * Converts a `CallSession` into the shared IPC `CallTranscript` shape.
 */
export function toCallTranscript(call: CallSession): CallTranscript {
  const participants: CallParticipant[] = call.speakers.map((spk) => ({
    id: spk.id,
    name: spk.label,
    speakerLabel: spk.label,
    isSelf: spk.isLocalUser,
  }));

  const rawText = call.segments
    .map((seg) => `${seg.speakerLabel}: ${seg.rawText}`)
    .join('\n');

  const llmProvider = call.summary?.provider;
  const mappedLlmProvider: LlmProvider | null =
    llmProvider === 'openai' ||
    llmProvider === 'groq' ||
    llmProvider === 'anthropic' ||
    llmProvider === 'ollama' ||
    llmProvider === 'custom'
      ? llmProvider
      : null;

  return {
    id: `transcript-${call.id}`,
    recordingId: call.id,
    title: call.title,
    summary: call.summary?.overview ?? null,
    keyPoints: call.summary?.keyPoints,
    actionItems: call.summary?.actionItems.map((item) => ({
      id: item.id,
      text: item.text,
      assignee: item.assignee ?? undefined,
      dueDate: item.dueDate ?? undefined,
      completed: item.completed,
    })),
    decisions: call.summary?.decisions,
    participants,
    segments: call.segments.map((seg) => ({
      id: seg.id,
      speakerId: seg.speakerId,
      speakerLabel: seg.speakerLabel,
      text: seg.text,
      rawText: seg.rawText,
      startMs: seg.startMs,
      endMs: seg.endMs,
      confidence: seg.confidence,
      language: seg.language,
      isFinal: seg.isFinal,
    })),
    fullText: call.fullTranscript,
    rawText,
    language: call.language,
    wordCount: call.wordCount,
    durationMs: call.durationMs,
    llmProvider: mappedLlmProvider,
    llmModel: call.summary?.model ?? null,
    createdAt: call.createdAt,
    updatedAt: call.updatedAt,
  };
}

/**
 * Converts a `CallSession` into the shared IPC `CallRecording` shape.
 */
export function toCallRecording(call: CallSession): CallRecording {
  const transcript = toCallTranscript(call);
  const userNotes = call.notes
    .filter((n) => n.kind !== 'auto-summary')
    .map((n) => (n.title ? `${n.title}: ${n.content}` : n.content))
    .join('\n');

  const recording: CallRecording & { autoDetected?: boolean } = {
    id: call.id,
    title: call.title,
    platform: mapPlatformToShared(call.platform),
    status: mapStatusToShared(call.status),
    audioSource: mapAudioSourceToShared(call),
    startedAt: call.startedAt,
    endedAt: call.endedAt,
    durationMs: call.durationMs,
    audioFilePath: null,
    sampleRate: call.audioMeta.sampleRate,
    fileSizeBytes: call.audioMeta.totalBytes,
    participants: transcript.participants,
    transcriptId: transcript.id,
    transcript,
    notes: userNotes || undefined,
    tags: [...call.tags],
    starred: call.starred,
    ...(call.autoDetected ? { autoDetected: true } : {}),
    error: call.error,
    createdAt: call.createdAt,
    updatedAt: call.updatedAt,
  };
  return recording;
}

// ---------------------------------------------------------------------------
// macOS Automatic Call Detection (CallAutoDetector)
// ---------------------------------------------------------------------------

export interface DetectedCallInfo {
  platform: string;
  appName: string;
  windowTitle: string;
}

export interface MacWindowEntry {
  appName: string;
  windowTitle: string;
}

const MAC_CALL_DETECTION_APPLESCRIPT = `tell application "System Events"
  set runningList to name of every application process whose background only is false
  set output to {}
  repeat with p in runningList
    set pname to p as text
    if pname is "zoom.us" or pname is "MSTeams" or pname is "Microsoft Teams" or pname is "FaceTime" or pname is "Slack" or pname is "Discord" or pname is "WhatsApp" or pname is "Google Chrome" or pname is "Firefox" or pname is "firefox" or pname is "Safari" or pname is "Arc" or pname is "Brave Browser" or pname is "Microsoft Edge" then
      try
        set wnames to name of every window of application process pname
        if (count of wnames) is 0 then
          set end of output to (pname & "||")
        else
          repeat with wn in wnames
            set end of output to (pname & "||" & (wn as text))
          end repeat
        end if
      on error
        set end of output to (pname & "||")
      end try
    end if
  end repeat
  set AppleScript's text item delimiters to linefeed
  return output as text
end tell`;

const BROWSER_APP_NAMES = new Set([
  'google chrome',
  'firefox',
  'safari',
  'arc',
  'brave browser',
  'microsoft edge',
]);

function stripBidiControls(value: string): string {
  return value.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
}

export function parseMacWindowLines(stdout: string): MacWindowEntry[] {
  const entries: MacWindowEntry[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const sepIndex = line.indexOf('||');
    if (sepIndex === -1) continue;
    const appName = stripBidiControls(line.slice(0, sepIndex));
    const windowTitle = stripBidiControls(line.slice(sepIndex + 2));
    if (appName) {
      entries.push({ appName, windowTitle });
    }
  }
  return entries;
}

/**
 * Inspects open macOS windows to determine whether an active call/meeting is running
 * in Zoom, Microsoft Teams, FaceTime, Slack Huddle, Discord, WhatsApp, or Google Meet.
 */
export function detectActiveCallFromWindows(
  entries: ReadonlyArray<MacWindowEntry>,
): DetectedCallInfo | null {
  if (entries.length === 0) {
    return null;
  }

  let faceTimeWindowCount = 0;
  let whatsAppWindowCount = 0;
  let firstFaceTimeEntry: MacWindowEntry | null = null;
  let firstWhatsAppEntry: MacWindowEntry | null = null;

  for (const entry of entries) {
    const appLower = entry.appName.toLowerCase();
    const title = entry.windowTitle;
    const titleLower = title.toLowerCase();

    // 1. Zoom (zoom.us)
    if (appLower === 'zoom.us' || appLower === 'zoom') {
      if (/\b(?:zoom\s+meeting|zoom\s+webinar|zoom\s+share|meeting\s+id)\b/i.test(title)) {
        return { platform: 'Zoom', appName: entry.appName, windowTitle: title };
      }
      continue;
    }

    // 2. Microsoft Teams (MSTeams / Microsoft Teams)
    if (appLower === 'msteams' || appLower === 'microsoft teams') {
      if (/\b(?:meeting|call|huddle)\b/i.test(title) && !/\bcalendar\b/i.test(title)) {
        return { platform: 'Microsoft Teams', appName: entry.appName, windowTitle: title };
      }
      continue;
    }

    // 3. FaceTime
    if (appLower === 'facetime') {
      if (/\b(?:settings|preferences)\b/i.test(title)) {
        continue;
      }
      faceTimeWindowCount += 1;
      if (!firstFaceTimeEntry) firstFaceTimeEntry = entry;
      if (titleLower && titleLower !== 'facetime') {
        return { platform: 'FaceTime', appName: entry.appName, windowTitle: title };
      }
      continue;
    }

    // 4. Slack Huddle
    if (appLower === 'slack') {
      if (/\bhuddle\b/i.test(title)) {
        return { platform: 'Slack Huddle', appName: entry.appName, windowTitle: title };
      }
      continue;
    }

    // 5. Discord (active voice/call window)
    if (appLower === 'discord') {
      if (/\b(?:voice\s+connected|huddle|stage|call)\b/i.test(title) || /\|\s*voice\b/i.test(title)) {
        return { platform: 'Discord', appName: entry.appName, windowTitle: title };
      }
      continue;
    }

    // 6. WhatsApp (call window or second popout call window)
    if (appLower === 'whatsapp') {
      if (/\b(?:settings|preferences)\b/i.test(title)) {
        continue;
      }
      whatsAppWindowCount += 1;
      if (!firstWhatsAppEntry) firstWhatsAppEntry = entry;
      if (
        titleLower &&
        titleLower !== 'whatsapp' &&
        /\b(?:call|calling|video|voice|anruf)\b/i.test(title)
      ) {
        return { platform: 'WhatsApp', appName: entry.appName, windowTitle: title };
      }
      continue;
    }

    // 7. Google Meet in Chrome / Firefox / Safari / Arc / Brave / Edge
    if (BROWSER_APP_NAMES.has(appLower)) {
      if (
        /google\s+meet/i.test(title) ||
        /\bmeet\s*[-–—]\s*[a-z]{3}-[a-z]{4}-[a-z]{3}\b/i.test(title)
      ) {
        return { platform: 'Google Meet', appName: entry.appName, windowTitle: title };
      }
    }
  }

  // FaceTime and WhatsApp open a dedicated second window during an active call.
  if (faceTimeWindowCount >= 2 && firstFaceTimeEntry) {
    return {
      platform: 'FaceTime',
      appName: firstFaceTimeEntry.appName,
      windowTitle: firstFaceTimeEntry.windowTitle || 'FaceTime Call',
    };
  }
  if (whatsAppWindowCount >= 2 && firstWhatsAppEntry) {
    return {
      platform: 'WhatsApp',
      appName: firstWhatsAppEntry.appName,
      windowTitle: firstWhatsAppEntry.windowTitle || 'WhatsApp Call',
    };
  }

  return null;
}

export async function probeMacActiveCall(): Promise<DetectedCallInfo | null> {
  if (process.platform !== 'darwin') {
    return null;
  }
  try {
    const { stdout } = await execFileAsync(
      '/usr/bin/osascript',
      ['-e', MAC_CALL_DETECTION_APPLESCRIPT],
      { timeout: 3000, maxBuffer: 512 * 1024 },
    );
    return detectActiveCallFromWindows(parseMacWindowLines(stdout));
  } catch {
    return null;
  }
}

export interface CallAutoDetectorOptions {
  callsManager: CallsManager;
  /** Enable automatic call detection. Default: true. */
  enabled?: boolean;
  /** Polling interval in milliseconds. Default: 5000ms. */
  pollIntervalMs?: number;
  /** Number of consecutive missed checks (~10s at 5s interval) before auto-stopping. Default: 2. */
  disappearChecksRequired?: number;
  platform?: NodeJS.Platform;
  /** Optional custom detector hook (used for tests). */
  detectFn?: () => Promise<DetectedCallInfo | null>;
  logger?: Pick<Console, 'warn' | 'error'>;
}

function formatCallTimeLabel(date: Date): string {
  try {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

/**
 * Lightweight macOS meeting/call auto-detector that polls every 5 seconds via safe
 * `execFile('/usr/bin/osascript', ...)` to auto-start and auto-stop call recordings.
 * Automatically skipped under `VITEST` unless driven directly via `pollOnce()` / custom `detectFn`.
 */
export class CallAutoDetector extends EventEmitter {
  private readonly callsManager: CallsManager;
  private readonly pollIntervalMs: number;
  private readonly disappearChecksRequired: number;
  private readonly platform: NodeJS.Platform;
  private readonly detectFn: () => Promise<DetectedCallInfo | null>;
  private readonly logger?: Pick<Console, 'warn' | 'error'>;

  private enabled: boolean;
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling = false;
  private autoStartedCallId: string | null = null;
  private missedChecks = 0;
  private lastDetectedSignature: string | null = null;
  private dismissedSignature: string | null = null;
  private stoppingAutoCallId: string | null = null;
  private readonly callsManagerUnsubs: Array<() => void> = [];

  constructor(options: CallAutoDetectorOptions) {
    super();
    this.callsManager = options.callsManager;
    this.enabled = options.enabled ?? true;
    this.pollIntervalMs = Math.max(1000, Math.round(options.pollIntervalMs ?? 5000));
    this.disappearChecksRequired = Math.max(1, Math.round(options.disappearChecksRequired ?? 2));
    this.platform = options.platform ?? process.platform;
    this.detectFn = options.detectFn ?? probeMacActiveCall;
    this.logger = options.logger;

    if (typeof this.callsManager?.on === 'function') {
      const handleManualStop = ({ call }: { call?: { id?: string } } = {}): void => {
        const stoppedId = call?.id ?? null;
        if (stoppedId && this.stoppingAutoCallId === stoppedId) {
          return;
        }
        if (this.lastDetectedSignature) {
          this.dismissedSignature = this.lastDetectedSignature;
        }
        if (!stoppedId || this.autoStartedCallId === stoppedId) {
          this.autoStartedCallId = null;
          this.missedChecks = 0;
        }
      };
      this.callsManagerUnsubs.push(
        this.callsManager.on('call:stopped', handleManualStop),
        this.callsManager.on('call:cancelled', handleManualStop),
      );
    }
  }

  public getDismissedSignature(): string | null {
    return this.dismissedSignature;
  }

  public markCurrentCallDismissed(): void {
    if (this.lastDetectedSignature) {
      this.dismissedSignature = this.lastDetectedSignature;
    }
    this.autoStartedCallId = null;
    this.missedChecks = 0;
  }

  public dispose(): void {
    this.stop();
    for (const unsub of this.callsManagerUnsubs) {
      try {
        unsub();
      } catch {
        // Ignore unsubscribe errors during teardown.
      }
    }
    this.callsManagerUnsubs.length = 0;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isRunning(): boolean {
    return this.timer !== null;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.stop();
    } else if (!this.timer && this.platform === 'darwin' && !process.env.VITEST) {
      this.start();
    }
  }

  public start(): void {
    if (!this.enabled || this.timer !== null) {
      return;
    }
    if (this.platform !== 'darwin') {
      return;
    }
    if (process.env.VITEST && this.detectFn === probeMacActiveCall) {
      return;
    }

    this.timer = setInterval(() => {
      void this.pollOnce();
    }, this.pollIntervalMs);
    this.timer.unref?.();
    void this.pollOnce();
  }

  public stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.missedChecks = 0;
  }

  public async pollOnce(): Promise<void> {
    if (!this.enabled || this.polling) {
      return;
    }
    this.polling = true;
    try {
      const detected = await this.detectFn();

      if (detected) {
        const signature = `${detected.platform}|${detected.windowTitle}`;
        this.lastDetectedSignature = signature;
        this.missedChecks = 0;
        const active = this.callsManager.getActiveCall();
        if (!active) {
          if (this.autoStartedCallId !== null) {
            // The previously auto-started call ended externally (e.g. manually stopped).
            this.autoStartedCallId = null;
            this.dismissedSignature = signature;
            return;
          }
          if (this.dismissedSignature === signature) {
            return;
          }
          this.dismissedSignature = null;
          const timeLabel = formatCallTimeLabel(new Date());
          const started = await this.callsManager.startCall({
            platform: detected.platform,
            title: `${detected.platform} Call — ${timeLabel}`,
            autoDetected: true,
            tags: ['auto-detected'],
            appContext: {
              appName: detected.appName,
              bundleId: null,
              processName: detected.appName,
              windowTitle: detected.windowTitle || null,
              url: null,
            },
          });
          this.autoStartedCallId = started.id;
          this.emit('call-updated', toCallRecording(started));
        }
        return;
      }

      this.lastDetectedSignature = null;
      this.dismissedSignature = null;

      if (!this.autoStartedCallId) {
        return;
      }

      const active = this.callsManager.getActiveCall();
      if (!active || active.id !== this.autoStartedCallId) {
        // User manually stopped or replaced the auto-detected call.
        this.autoStartedCallId = null;
        this.missedChecks = 0;
        return;
      }

      this.missedChecks += 1;
      if (this.missedChecks >= this.disappearChecksRequired) {
        const callIdToStop = this.autoStartedCallId;
        this.stoppingAutoCallId = callIdToStop;
        this.autoStartedCallId = null;
        this.missedChecks = 0;
        try {
          const stopped = await this.callsManager.stopCall(callIdToStop, {
            autoGenerateSummary: true,
          });
          this.emit('call-updated', toCallRecording(stopped));
        } finally {
          if (this.stoppingAutoCallId === callIdToStop) {
            this.stoppingAutoCallId = null;
          }
        }
      }
    } catch (error) {
      this.logger?.warn?.('[CallAutoDetector] Poll error:', error);
    } finally {
      this.polling = false;
    }
  }
}
