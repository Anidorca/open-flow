import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IPC_CHANNELS,
  type CallRecording,
  type PartialSettings,
  type Settings,
} from '../../../shared/types';

/* ==========================================================================
   Public Types & Contracts (preserved for full compatibility)
   ========================================================================== */

export type CallSource = 'live' | 'upload';

export type CallStatus =
  | 'idle'
  | 'recording'
  | 'paused'
  | 'transcribing'
  | 'ready'
  | 'error';

export type CallNoteCategory = 'note' | 'action' | 'decision' | 'question';

export type CallsFilterTab = 'all' | 'live' | 'upload' | 'noted';

export type CallWorkspaceLayout = 'split' | 'transcript' | 'notes';

export type CallExportFormat = 'md' | 'txt' | 'json';

export interface CallSpeaker {
  id: string;
  name: string;
  role?: string;
  color: string;
}

export interface CallTranscriptSegment {
  id: string;
  speakerId: string;
  speakerName: string;
  startMs: number;
  endMs: number;
  text: string;
  note?: string;
  confidence?: number;
  edited?: boolean;
}

export interface CallSpeakerNote {
  id: string;
  speakerId: string | null;
  speakerName: string;
  category: CallNoteCategory;
  content: string;
  timestampMs?: number;
  completed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CallRecord {
  id: string;
  title: string;
  source: CallSource;
  status: CallStatus;
  createdAt: number;
  updatedAt: number;
  durationMs: number;
  audioUrl: string | null;
  audioMimeType: string | null;
  fileName: string | null;
  fileSizeBytes: number | null;
  waveform: number[];
  language: string;
  sttProvider: string | null;
  sttModel: string | null;
  speakers: CallSpeaker[];
  segments: CallTranscriptSegment[];
  speakerNotes: CallSpeakerNote[];
  summaryNotes: string;
  error: string | null;
}

export interface TranscribeCallSegmentInput {
  speakerName?: string;
  startMs?: number;
  endMs?: number;
  text: string;
  confidence?: number;
}

export interface TranscribeCallResult {
  text?: string;
  segments?: TranscribeCallSegmentInput[];
  language?: string;
  provider?: string;
  model?: string;
  speakers?: Array<{ id?: string; name: string; role?: string }>;
}

export interface CallsViewProps {
  calls?: ReadonlyArray<Partial<CallRecord> & { id: string }>;
  initialCalls?: ReadonlyArray<Partial<CallRecord> & { id: string }>;
  initialSelectedId?: string | null;
  autoTranscribeOnStop?: boolean;
  autoTranscribeOnUpload?: boolean;
  onStartCall?: (context: {
    callId: string;
    title: string;
    deviceId?: string;
  }) => Promise<void> | void;
  onStopCall?: (context: {
    callId: string;
    blob: Blob | null;
    durationMs: number;
  }) => Promise<void> | void;
  onUploadAudio?: (
    file: File,
    call: CallRecord,
  ) => Promise<Partial<CallRecord> | void> | Partial<CallRecord> | void;
  onTranscribe?: (input: {
    call: CallRecord;
    audioBlob: Blob | null;
    fileName: string;
    mimeType: string;
    language: string;
  }) => Promise<TranscribeCallResult | null | void> | TranscribeCallResult | null | void;
  onGenerateNotes?: (
    call: CallRecord,
  ) => Promise<string | CallSpeakerNote[] | void> | string | CallSpeakerNote[] | void;
  onSaveCall?: (call: CallRecord) => Promise<void> | void;
  onDeleteCall?: (id: string) => Promise<boolean | void> | boolean | void;
  onExportCall?: (format: CallExportFormat, call: CallRecord) => Promise<void> | void;
  className?: string;
}

/* ==========================================================================
   Internal Bridge & Speech Types
   ========================================================================== */

interface TranscribeChunkPayload {
  callId: string;
  audioBase64: string;
  mimeType?: string;
  speaker?: string;
  durationMs?: number;
}

interface TranscribeChunkResponse {
  text?: string;
  call?: CallRecording | null;
}

interface CallsBridge {
  isWebShim?: boolean;
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, cb: (payload: unknown) => void) => (() => void) | void;
  settings?: {
    get?: () => Promise<Settings>;
    update?: (patch: PartialSettings) => Promise<Settings>;
  };
  audio?: {
    listDevices?: () => Promise<Array<{ deviceId: string; label: string; isDefault?: boolean }>>;
  };
  calls?: {
    list?: () => Promise<CallRecording[]>;
    start?: (options?: Record<string, unknown>) => Promise<CallRecording>;
    stop?: (id?: string) => Promise<CallRecording | null>;
    delete?: (id: string) => Promise<boolean>;
    summarize?: (callId: string) => Promise<{ summary?: string | null } | null>;
    transcribeChunk?: (input: TranscribeChunkPayload) => Promise<TranscribeChunkResponse>;
  };
  events?: {
    onSettingsChanged?: (cb: (settings: Settings) => void) => (() => void) | void;
    onCallUpdated?: (cb: (call: CallRecording) => void) => (() => void) | void;
    onAudioLevel?: (cb: (update: { level?: number }) => void) => (() => void) | void;
  };
}

interface SpeechRecognitionAltLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAltLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface WindowWithBridge {
  openflow?: CallsBridge;
  openFlow?: CallsBridge;
  electronAPI?: CallsBridge;
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

/* ==========================================================================
   Constants & Pure Helpers
   ========================================================================== */

const STORAGE_KEY = 'open-flow:calls:v1';
const CHUNK_INTERVAL_MS = 8000;
const TARGET_SAMPLE_RATE = 16000;
const DEFAULT_WAVEFORM_BARS = 36;

const SPEAKER_PALETTE = [
  '#c2eae0',
  '#2ce890',
  '#a5b4fc',
  '#f5b961',
  '#f472b6',
  '#38bdf8',
] as const;

const NOTE_CATEGORY_META: Record<
  CallNoteCategory,
  { label: string; shortLabel: string }
> = {
  note: { label: 'Note', shortLabel: 'Note' },
  action: { label: 'Action item', shortLabel: 'Action' },
  decision: { label: 'Decision', shortLabel: 'Decision' },
  question: { label: 'Question', shortLabel: 'Question' },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getBridgeWindow(): (Window & WindowWithBridge) | undefined {
  if (typeof window === 'undefined') return undefined;
  return window as unknown as Window & WindowWithBridge;
}

function getBridge(): CallsBridge | undefined {
  const win = getBridgeWindow();
  return win?.openflow ?? win?.openFlow ?? win?.electronAPI;
}

function isElectronDesktopBridge(bridge: CallsBridge | undefined): boolean {
  return Boolean(bridge && bridge.isWebShim !== true);
}

function cleanMicLabel(raw: string): string {
  return raw
    .replace(/^Default\s*-\s*/i, '')
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '')
    .trim();
}

function generateId(prefix = 'call'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function pickSpeakerColor(index: number): string {
  return SPEAKER_PALETTE[Math.abs(index) % SPEAKER_PALETTE.length];
}

function createDefaultSpeakers(): CallSpeaker[] {
  return [
    { id: 'spk-1', name: 'You', role: 'Host', color: SPEAKER_PALETTE[0] },
    { id: 'spk-2', name: 'Speaker 2', role: 'Participant', color: SPEAKER_PALETTE[1] },
  ];
}

function createFallbackWaveform(seedString: string, bars = DEFAULT_WAVEFORM_BARS): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedString.length; i += 1) {
    hash ^= seedString.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const out: number[] = [];
  for (let i = 0; i < bars; i += 1) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const norm = ((hash >>> 0) % 1000) / 1000;
    const envelope = 0.35 + 0.65 * Math.sin((Math.PI * (i + 0.5)) / bars);
    out.push(Number((0.18 + norm * 0.72 * envelope).toFixed(3)));
  }
  return out;
}

export function formatCallDuration(durationMs: number): string {
  const safeMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatCallTimestamp(epochMs: number): string {
  if (!Number.isFinite(epochMs) || epochMs <= 0) return 'Just now';
  try {
    const date = new Date(epochMs);
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    if (sameDay) {
      return `Today, ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    }
    return date.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

function parseTimestampTokenToMs(token: string): number | null {
  const cleaned = token.trim().replace(/,/g, '.');
  const parts = cleaned.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => Number.parseFloat(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    return Math.round((nums[0]! * 60 + nums[1]!) * 1000);
  }
  return Math.round((nums[0]! * 3600 + nums[1]! * 60 + nums[2]!) * 1000);
}

export function parseSpeakerTranscriptText(
  rawText: string,
  existingSpeakers: ReadonlyArray<CallSpeaker> = [],
): { speakers: CallSpeaker[]; segments: CallTranscriptSegment[] } {
  const speakers: CallSpeaker[] = existingSpeakers.map((s) => ({ ...s }));
  const speakerByName = new Map<string, CallSpeaker>();
  for (const spk of speakers) speakerByName.set(spk.name.toLowerCase(), spk);

  const ensureSpeaker = (nameRaw: string): CallSpeaker => {
    const cleaned = nameRaw.trim() || 'You';
    const key = cleaned.toLowerCase();
    const existing = speakerByName.get(key);
    if (existing) return existing;
    const created: CallSpeaker = {
      id: generateId('spk'),
      name: cleaned,
      color: pickSpeakerColor(speakers.length),
    };
    speakers.push(created);
    speakerByName.set(key, created);
    return created;
  };

  if (speakers.length === 0) {
    for (const def of createDefaultSpeakers()) {
      speakers.push(def);
      speakerByName.set(def.name.toLowerCase(), def);
    }
  }

  const normalized = rawText.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return { speakers, segments: [] };

  const lines = normalized.split('\n');
  const segments: CallTranscriptSegment[] = [];
  let cursorMs = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === 'WEBVTT' || /^\d+$/.test(line)) continue;
    let working = line;
    let parsedStart: number | null = null;
    const tsPrefix = working.match(
      /^(?:\[(\d{1,2}:\d{2}(?::\d{2})?)\]|\((\d{1,2}:\d{2}(?::\d{2})?)\))\s+(.+)$/,
    );
    if (tsPrefix) {
      const maybeMs = parseTimestampTokenToMs(tsPrefix[1] ?? tsPrefix[2] ?? '');
      if (maybeMs !== null) {
        parsedStart = maybeMs;
        working = tsPrefix[3]!.trim();
      }
    }
    const speakerPrefix = working.match(/^([A-Za-z0-9][A-Za-z0-9 ._-]{0,36}):\s+(.+)$/);
    const speaker = speakerPrefix ? ensureSpeaker(speakerPrefix[1]!) : speakers[0]!;
    const text = speakerPrefix ? speakerPrefix[2]!.trim() : working;
    if (!text) continue;
    const startMs = parsedStart ?? cursorMs;
    const endMs = startMs + Math.max(2500, text.split(/\s+/).length * 400);
    cursorMs = endMs;
    segments.push({
      id: generateId('seg'),
      speakerId: speaker.id,
      speakerName: speaker.name,
      startMs,
      endMs,
      text,
    });
  }

  return { speakers, segments };
}

export function buildSpeakerNotesSummary(call: CallRecord): string {
  const lines: string[] = [];
  lines.push(`# ${call.title}`);
  lines.push(
    `${formatCallTimestamp(call.createdAt)} · Duration: ${formatCallDuration(call.durationMs)}`,
  );

  if (call.segments.length > 0) {
    lines.push('');
    lines.push('## Key Notes');
    const highlights = call.segments.slice(0, 6);
    for (const seg of highlights) {
      lines.push(`- ${seg.speakerName}: ${seg.text}`);
    }
  } else if (call.summaryNotes.trim()) {
    lines.push('', call.summaryNotes.trim());
  }

  return lines.join('\n');
}

export function formatCallAsMarkdown(call: CallRecord): string {
  const sections: string[] = [
    `# ${call.title}`,
    '',
    `- **Recorded:** ${formatCallTimestamp(call.createdAt)}`,
    `- **Duration:** ${formatCallDuration(call.durationMs)}`,
  ];
  if (call.summaryNotes.trim()) {
    sections.push('', '## Summary', '', call.summaryNotes.trim());
  }
  if (call.segments.length > 0) {
    sections.push('', '## Transcript');
    for (const seg of call.segments) {
      sections.push(`- **[${formatCallDuration(seg.startMs)}] ${seg.speakerName}:** ${seg.text}`);
    }
  }
  return sections.join('\n');
}

export function formatCallAsText(call: CallRecord): string {
  const lines: string[] = [
    call.title,
    `${formatCallTimestamp(call.createdAt)} | ${formatCallDuration(call.durationMs)}`,
    '',
  ];
  if (call.summaryNotes.trim()) {
    lines.push('SUMMARY:', call.summaryNotes.trim(), '');
  }
  if (call.segments.length > 0) {
    lines.push('TRANSCRIPT:');
    for (const seg of call.segments) {
      lines.push(`[${formatCallDuration(seg.startMs)}] ${seg.speakerName}: ${seg.text}`);
    }
  }
  return lines.join('\n');
}

export function normalizeCallRecord(raw: unknown): CallRecord | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id);
  if (!id) return null;

  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : typeof raw.startedAt === 'number' && Number.isFinite(raw.startedAt)
        ? raw.startedAt
        : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : createdAt;

  const rawSpeakers = Array.isArray(raw.speakers) ? raw.speakers : [];
  const speakers: CallSpeaker[] = [];
  for (let i = 0; i < rawSpeakers.length; i += 1) {
    const item = rawSpeakers[i];
    if (!isRecord(item)) continue;
    speakers.push({
      id: cleanText(item.id) || `spk-${i + 1}`,
      name: cleanText(item.name) || `Speaker ${i + 1}`,
      role: cleanText(item.role) || undefined,
      color: cleanText(item.color) || pickSpeakerColor(i),
    });
  }
  const normalizedSpeakers = speakers.length > 0 ? speakers : createDefaultSpeakers();

  // Support both renderer CallRecord.segments AND main CallRecording.transcript.segments
  const nestedTranscript = isRecord(raw.transcript) ? raw.transcript : null;
  const rawSegments = Array.isArray(raw.segments)
    ? raw.segments
    : nestedTranscript && Array.isArray(nestedTranscript.segments)
      ? nestedTranscript.segments
      : [];

  const segments: CallTranscriptSegment[] = [];
  for (const item of rawSegments) {
    if (!isRecord(item)) continue;
    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (!text) continue;
    const startMs =
      typeof item.startMs === 'number' && Number.isFinite(item.startMs) && item.startMs >= 0
        ? item.startMs
        : 0;
    const endMs =
      typeof item.endMs === 'number' && Number.isFinite(item.endMs) && item.endMs >= startMs
        ? item.endMs
        : startMs + 2000;
    segments.push({
      id: cleanText(item.id) || generateId('seg'),
      speakerId: cleanText(item.speakerId) || normalizedSpeakers[0]!.id,
      speakerName: cleanText(item.speakerName) || cleanText(item.speakerLabel) || 'You',
      startMs,
      endMs,
      text,
      note: typeof item.note === 'string' && item.note.trim() ? item.note.trim() : undefined,
      confidence:
        typeof item.confidence === 'number' && Number.isFinite(item.confidence)
          ? clamp01(item.confidence)
          : undefined,
      edited: Boolean(item.edited),
    });
  }

  const rawNotes = Array.isArray(raw.speakerNotes) ? raw.speakerNotes : [];
  const speakerNotes: CallSpeakerNote[] = [];
  for (const item of rawNotes) {
    if (!isRecord(item)) continue;
    const content = typeof item.content === 'string' ? item.content.trim() : '';
    if (!content) continue;
    const cat = cleanText(item.category);
    const category: CallNoteCategory =
      cat === 'action' || cat === 'decision' || cat === 'question' || cat === 'note' ? cat : 'note';
    speakerNotes.push({
      id: cleanText(item.id) || generateId('note'),
      speakerId: cleanText(item.speakerId) || null,
      speakerName: cleanText(item.speakerName) || 'You',
      category,
      content,
      timestampMs:
        typeof item.timestampMs === 'number' && Number.isFinite(item.timestampMs)
          ? item.timestampMs
          : undefined,
      completed: Boolean(item.completed),
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : createdAt,
      updatedAt:
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : updatedAt,
    });
  }

  const statusRaw = cleanText(raw.status);
  const status: CallStatus =
    statusRaw === 'recording'
      ? 'recording'
      : statusRaw === 'paused'
        ? 'paused'
        : statusRaw === 'processing' || statusRaw === 'transcribing'
          ? 'transcribing'
          : statusRaw === 'completed' || statusRaw === 'ready'
            ? 'ready'
            : statusRaw === 'failed' || statusRaw === 'error'
              ? 'error'
              : segments.length > 0
                ? 'ready'
                : 'idle';

  const durationMs =
    typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs) && raw.durationMs >= 0
      ? raw.durationMs
      : segments.length > 0
        ? Math.max(...segments.map((s) => s.endMs))
        : 0;

  const summaryNotes =
    typeof raw.summaryNotes === 'string' && raw.summaryNotes.trim()
      ? raw.summaryNotes
      : nestedTranscript && typeof nestedTranscript.summary === 'string' && nestedTranscript.summary.trim()
        ? nestedTranscript.summary
        : typeof raw.notes === 'string'
          ? raw.notes
          : '';

  return {
    id,
    title: cleanText(raw.title) || 'Voice Call',
    source: raw.source === 'upload' ? 'upload' : 'live',
    status,
    createdAt,
    updatedAt,
    durationMs,
    audioUrl: cleanText(raw.audioUrl) || null,
    audioMimeType: cleanText(raw.audioMimeType) || null,
    fileName: cleanText(raw.fileName) || null,
    fileSizeBytes:
      typeof raw.fileSizeBytes === 'number' && Number.isFinite(raw.fileSizeBytes)
        ? raw.fileSizeBytes
        : null,
    waveform: Array.isArray(raw.waveform)
      ? raw.waveform.map((n) => clamp01(typeof n === 'number' ? n : 0.2)).slice(0, 64)
      : createFallbackWaveform(id),
    language: cleanText(raw.language) || 'auto',
    sttProvider: cleanText(raw.sttProvider) || null,
    sttModel: cleanText(raw.sttModel) || null,
    speakers: normalizedSpeakers,
    segments,
    speakerNotes,
    summaryNotes,
    error: cleanText(raw.error) || null,
  };
}

export function computeWaveformFromAudioBuffer(
  buffer: AudioBuffer,
  bars = DEFAULT_WAVEFORM_BARS,
): number[] {
  const channelData = buffer.getChannelData(0);
  if (!channelData || channelData.length === 0 || bars <= 0) {
    return createFallbackWaveform('audio', bars);
  }
  const blockSize = Math.max(1, Math.floor(channelData.length / bars));
  const peaks: number[] = [];
  let maxPeak = 0;
  for (let i = 0; i < bars; i += 1) {
    const start = i * blockSize;
    const end = Math.min(channelData.length, start + blockSize);
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 64));
    for (let j = start; j < end; j += step) {
      const abs = Math.abs(channelData[j] ?? 0);
      if (abs > peak) peak = abs;
    }
    if (peak > maxPeak) maxPeak = peak;
    peaks.push(peak);
  }
  const divisor = maxPeak > 0.01 ? maxPeak : 1;
  return peaks.map((p) => Number(Math.max(0.08, clamp01(p / divisor)).toFixed(3)));
}

/* ==========================================================================
   WAV Encoding Helpers for 8-Second Automatic Mic Chunk Transcription
   ========================================================================== */

function downsampleMonoPcm(
  chunks: Float32Array[],
  inputRate: number,
  targetRate: number,
): Float32Array {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  if (totalLen === 0) return new Float32Array(0);

  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  if (!Number.isFinite(inputRate) || inputRate <= 0 || inputRate === targetRate) {
    return merged;
  }

  const ratio = inputRate / targetRate;
  const outLen = Math.max(1, Math.round(totalLen / ratio));
  const resampled = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(totalLen - 1, low + 1);
    const frac = srcIdx - low;
    resampled[i] = merged[low]! * (1 - frac) + merged[high]! * frac;
  }
  return resampled;
}

function encodeWavBytes(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeAscii = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  let writeOffset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]!));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(writeOffset, int16, true);
    writeOffset += 2;
  }
  return new Uint8Array(buffer);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const sliceSize = 8192;
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + sliceSize));
    binary += String.fromCharCode(...slice);
  }
  return typeof btoa === 'function' ? btoa(binary) : '';
}

function readStoredCalls(): CallRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeCallRecord)
      .filter((item): item is CallRecord => item !== null)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

function writeStoredCalls(calls: readonly CallRecord[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(calls.slice(0, 60)));
  } catch {
    // Ignore storage errors.
  }
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through.
    }
  }
  if (typeof document !== 'undefined' && document.body) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      document.body.removeChild(ta);
    }
  }
  return false;
}

/* ==========================================================================
   Main CallsView Component
   ========================================================================== */

export function CallsView({
  calls: controlledCalls,
  initialCalls,
  initialSelectedId,
  onStartCall,
  onStopCall,
  onSaveCall,
  onDeleteCall,
  className,
}: CallsViewProps = {}): React.ReactElement {
  const [internalCalls, setInternalCalls] = useState<CallRecord[]>(() => {
    if (initialCalls && initialCalls.length > 0) {
      return initialCalls
        .map(normalizeCallRecord)
        .filter((c): c is CallRecord => c !== null);
    }
    return readStoredCalls();
  });

  const calls = useMemo<CallRecord[]>(() => {
    if (controlledCalls) {
      return controlledCalls
        .map(normalizeCallRecord)
        .filter((c): c is CallRecord => c !== null);
    }
    return internalCalls;
  }, [controlledCalls, internalCalls]);

  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialSelectedId ?? calls[0]?.id ?? null,
  );
  const [autoDetectCalls, setAutoDetectCalls] = useState<boolean>(true);
  const [selectedMicId, setSelectedMicId] = useState<string>('default');
  const [micName, setMicName] = useState<string>('Default Microphone');
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [liveMicLevel, setLiveMicLevel] = useState<number>(0);
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Refs for real-time 8-second WAV microphone capture loop
  const activeCallIdRef = useRef<string | null>(null);
  const captureCallIdRef = useRef<string | null>(null);
  const callStartedAtRef = useRef<number>(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(48000);
  const chunkIntervalRef = useRef<number | null>(null);
  const durationIntervalRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const selectedMicIdRef = useRef<string>('default');

  useEffect(() => {
    selectedMicIdRef.current = selectedMicId;
  }, [selectedMicId]);

  const upsertCall = useCallback(
    (incoming: CallRecord) => {
      setInternalCalls((prev) => {
        const idx = prev.findIndex((c) => c.id === incoming.id);
        const next =
          idx >= 0
            ? prev.map((c) => {
                if (c.id !== incoming.id) return c;
                // Keep already-rendered live segments if a status-only ping arrives with empty segments
                const segments =
                  incoming.segments.length === 0 &&
                  c.segments.length > 0 &&
                  incoming.status === 'recording'
                    ? c.segments
                    : incoming.segments;
                return { ...c, ...incoming, segments };
              })
            : [incoming, ...prev];
        writeStoredCalls(next);
        return next;
      });
      void onSaveCall?.(incoming);
    },
    [onSaveCall],
  );

  const appendSegmentToCall = useCallback(
    (callId: string, text: string, speakerName = 'You', durationMs = 4000) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      setInternalCalls((prev) => {
        const next = prev.map((call) => {
          if (call.id !== callId) return call;
          // Avoid duplicating identical consecutive chunk text
          const last = call.segments[call.segments.length - 1];
          if (last && last.text.trim().toLowerCase() === cleaned.toLowerCase()) {
            return call;
          }
          const startMs = Math.max(0, Date.now() - call.createdAt - durationMs);
          const endMs = Math.max(startMs + 1000, Date.now() - call.createdAt);
          const newSeg: CallTranscriptSegment = {
            id: generateId('seg'),
            speakerId: call.speakers[0]?.id ?? 'spk-1',
            speakerName,
            startMs,
            endMs,
            text: cleaned,
          };
          const updated: CallRecord = {
            ...call,
            segments: [...call.segments, newSeg],
            durationMs: Math.max(call.durationMs, endMs),
            updatedAt: Date.now(),
          };
          return updated;
        });
        writeStoredCalls(next);
        return next;
      });
    },
    [],
  );

  const sendWavChunkForTranscription = useCallback(
    async (callId: string, wavBytes: Uint8Array, durationMs: number) => {
      if (wavBytes.byteLength <= 44) return;
      const audioBase64 = uint8ToBase64(wavBytes);
      if (!audioBase64) return;

      const bridge = getBridge();
      const payload: TranscribeChunkPayload = {
        callId,
        audioBase64,
        mimeType: 'audio/wav',
        speaker: 'You',
        durationMs,
      };

      try {
        let res: TranscribeChunkResponse | undefined;
        if (typeof bridge?.calls?.transcribeChunk === 'function') {
          res = await bridge.calls.transcribeChunk(payload);
        } else if (typeof bridge?.invoke === 'function' && !bridge.isWebShim) {
          res = (await bridge.invoke(
            IPC_CHANNELS.CALLS_TRANSCRIBE_CHUNK,
            payload,
          )) as TranscribeChunkResponse;
        }

        if (res?.call) {
          const normalized = normalizeCallRecord(res.call);
          if (normalized) upsertCall(normalized);
        } else if (res?.text && res.text.trim()) {
          appendSegmentToCall(callId, res.text.trim(), 'You', durationMs);
        }
      } catch {
        // Non-fatal: continue recording subsequent chunks cleanly.
      }
    },
    [appendSegmentToCall, upsertCall],
  );

  const flushBufferedAudioChunk = useCallback(
    async (callId: string, minDurationMs = 600) => {
      const captured = pcmChunksRef.current;
      if (captured.length === 0) return;
      pcmChunksRef.current = [];

      const resampled = downsampleMonoPcm(captured, sampleRateRef.current, TARGET_SAMPLE_RATE);
      const durationMs = Math.round((resampled.length / TARGET_SAMPLE_RATE) * 1000);
      if (durationMs < minDurationMs) return;

      // Skip totally silent chunks so we don't transcribe empty room noise
      // (preserve quiet mics like RODE NT-USB by checking BOTH peak and RMS)
      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < resampled.length; i += 1) {
        const sample = resampled[i]!;
        const abs = Math.abs(sample);
        if (abs > peak) peak = abs;
        sumSq += sample * sample;
      }
      const rms = Math.sqrt(sumSq / resampled.length);
      if (peak < 0.004 && rms < 0.0012) return;

      const wavBytes = encodeWavBytes(resampled, TARGET_SAMPLE_RATE);
      await sendWavChunkForTranscription(callId, wavBytes, durationMs);
    },
    [sendWavChunkForTranscription],
  );

  const stopActiveCallTracking = useCallback(() => {
    if (durationIntervalRef.current !== null) {
      window.clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
    activeCallIdRef.current = null;
    setActiveCallId(null);
    setLiveMicLevel(0);
  }, []);

  const startActiveCallTracking = useCallback((callId: string, startedAtMs?: number) => {
    const alreadySame = activeCallIdRef.current === callId && durationIntervalRef.current !== null;
    activeCallIdRef.current = callId;
    setActiveCallId(callId);
    setSelectedId(callId);

    const anchor =
      typeof startedAtMs === 'number' && Number.isFinite(startedAtMs) && startedAtMs > 0
        ? startedAtMs
        : Date.now();
    if (!alreadySame) {
      callStartedAtRef.current = anchor;
      setRecordingSeconds(Math.max(0, Math.floor((Date.now() - anchor) / 1000)));
      if (durationIntervalRef.current !== null) {
        window.clearInterval(durationIntervalRef.current);
      }
      durationIntervalRef.current = window.setInterval(() => {
        const elapsedSec = Math.max(0, Math.floor((Date.now() - callStartedAtRef.current) / 1000));
        setRecordingSeconds(elapsedSec);
      }, 500);
    }
  }, []);

  const stopWebMicCaptureLoop = useCallback(
    async (flushFinal = false, preserveLockForCallId?: string) => {
      const prevCallId =
        preserveLockForCallId === undefined ? captureCallIdRef.current : null;
      if (preserveLockForCallId === undefined) {
        captureCallIdRef.current = null;
      }

      if (chunkIntervalRef.current !== null) {
        window.clearInterval(chunkIntervalRef.current);
        chunkIntervalRef.current = null;
      }
      if (speechRecRef.current) {
        try {
          speechRecRef.current.onresult = null;
          speechRecRef.current.onerror = null;
          speechRecRef.current.onend = null;
          speechRecRef.current.stop();
        } catch {
          // Ignore.
        }
        speechRecRef.current = null;
      }
      if (flushFinal && prevCallId) {
        await flushBufferedAudioChunk(prevCallId, 400);
      } else {
        pcmChunksRef.current = [];
      }
      if (processorRef.current) {
        try {
          processorRef.current.onaudioprocess = null;
          processorRef.current.disconnect();
        } catch {
          // Ignore.
        }
        processorRef.current = null;
      }
      if (micStreamRef.current) {
        for (const track of micStreamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore.
          }
        }
        micStreamRef.current = null;
      }
      if (audioCtxRef.current) {
        const ctx = audioCtxRef.current;
        audioCtxRef.current = null;
        if (ctx.state !== 'closed') {
          void ctx.close().catch(() => undefined);
        }
      }
      setLiveMicLevel(0);
    },
    [flushBufferedAudioChunk],
  );

  // Browser-only mic capture loop (ONLY active in Web Staging / webShim mode;
  // in Electron desktop mode, OverlayApp owns the single persistent background mic stream!)
  const startWebMicCaptureLoop = useCallback(
    async (callId: string) => {
      const bridge = getBridge();
      if (isElectronDesktopBridge(bridge)) return;
      if (captureCallIdRef.current === callId) return;

      // Acquire synchronous lock BEFORE any await so concurrent updates never open duplicate streams
      const hadPreviousCapture = captureCallIdRef.current !== null;
      captureCallIdRef.current = callId;
      pcmChunksRef.current = [];

      if (hadPreviousCapture) {
        await stopWebMicCaptureLoop(false, callId);
      }
      if (captureCallIdRef.current !== callId) return;

      // Guard cleanly for jsdom / browsers without mic APIs
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        return;
      }

      try {
        const chosenId = selectedMicIdRef.current;
        let stream: MediaStream;
        if (chosenId && chosenId !== 'default') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: {
                deviceId: { exact: chosenId },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          }
        } else {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }

        if (captureCallIdRef.current !== callId) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        micStreamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          sampleRateRef.current = ctx.sampleRate || 48000;
          const source = ctx.createMediaStreamSource(stream);
          const processor = ctx.createScriptProcessor(4096, 1, 1);
          const silentGain = ctx.createGain();
          silentGain.gain.value = 0;

          processor.onaudioprocess = (ev) => {
            if (captureCallIdRef.current !== callId) return;
            const input = ev.inputBuffer.getChannelData(0);
            const copy = new Float32Array(input.length);
            copy.set(input);
            pcmChunksRef.current.push(copy);

            let sumSq = 0;
            for (let i = 0; i < input.length; i += 8) {
              sumSq += input[i]! * input[i]!;
            }
            const rms = Math.sqrt(sumSq / Math.max(1, Math.ceil(input.length / 8)));
            setLiveMicLevel(Math.min(1, rms * 4.5));
          };

          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(ctx.destination);
          processorRef.current = processor;

          // Flush an 8-second WAV chunk continuously for live line-by-line transcription in Web mode
          chunkIntervalRef.current = window.setInterval(() => {
            if (captureCallIdRef.current === callId) {
              void flushBufferedAudioChunk(callId, 600);
            }
          }, CHUNK_INTERVAL_MS);
        }

        // In browser web preview where no native transcribeChunk exists, also support Web Speech
        const hasChunkApi = Boolean(bridge?.calls?.transcribeChunk);
        const win = getBridgeWindow();
        const SpeechCtor = win?.SpeechRecognition ?? win?.webkitSpeechRecognition;
        if (!hasChunkApi && SpeechCtor) {
          try {
            const rec = new SpeechCtor();
            rec.continuous = true;
            rec.interimResults = false;
            rec.lang = 'en-US';
            rec.onresult = (event) => {
              for (let i = event.resultIndex; i < event.results.length; i += 1) {
                const res = event.results[i];
                if (res?.isFinal) {
                  const line = (res[0]?.transcript ?? '').trim();
                  if (line) appendSegmentToCall(callId, line, 'You', 3000);
                }
              }
            };
            rec.start();
            speechRecRef.current = rec;
          } catch {
            // Optional fallback.
          }
        }
      } catch {
        captureCallIdRef.current = null;
        setStatusNotice('Could not open microphone — check Mic permissions in Settings.');
      }
    },
    [appendSegmentToCall, flushBufferedAudioChunk, stopWebMicCaptureLoop],
  );

  // Hydrate settings (autoDetectCalls + chosen mic), mic name, existing calls, and onCallUpdated subscription!
  useEffect(() => {
    let cancelled = false;
    const bridge = getBridge();
    const isDesktop = isElectronDesktopBridge(bridge);

    const resolveMicLabel = async (deviceId: string, savedLabel?: string) => {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const audioInputs = devices.filter((d) => d.kind === 'audioinput');
          const match =
            deviceId && deviceId !== 'default'
              ? audioInputs.find((d) => d.deviceId === deviceId) ??
                (savedLabel
                  ? audioInputs.find(
                      (d) =>
                        cleanMicLabel(d.label).toLowerCase() ===
                        cleanMicLabel(savedLabel).toLowerCase(),
                    )
                  : undefined)
              : audioInputs.find((d) => d.deviceId === 'default') ?? audioInputs[0];
          const cleaned = match?.label ? cleanMicLabel(match.label) : '';
          if (!cancelled && cleaned) {
            setMicName(cleaned);
            return;
          }
        } catch {
          // Ignore.
        }
      }
      if (!cancelled) {
        const fallbackLabel = savedLabel ? cleanMicLabel(savedLabel) : '';
        setMicName(
          fallbackLabel || (deviceId && deviceId !== 'default' ? deviceId : 'Default Microphone'),
        );
      }
    };

    const hydrate = async () => {
      try {
        const settings = await bridge?.settings?.get?.();
        if (!cancelled && settings) {
          const autoDetect = settings.calls?.autoDetectCalls ?? true;
          setAutoDetectCalls(autoDetect);
          const micId = settings.audio?.inputDeviceId || 'default';
          const savedLabel = settings.audio?.inputDeviceLabel || '';
          setSelectedMicId(micId);
          await resolveMicLabel(micId, savedLabel);
        } else {
          await resolveMicLabel('default');
        }
      } catch {
        await resolveMicLabel('default');
      }

      try {
        const remoteCalls = await bridge?.calls?.list?.();
        if (!cancelled && Array.isArray(remoteCalls) && remoteCalls.length > 0) {
          const normalized = remoteCalls
            .map(normalizeCallRecord)
            .filter((c): c is CallRecord => c !== null)
            .sort((a, b) => b.createdAt - a.createdAt);
          if (normalized.length > 0) {
            setInternalCalls((prev) => {
              const map = new Map<string, CallRecord>();
              for (const c of prev) map.set(c.id, c);
              for (const c of normalized) map.set(c.id, c);
              return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
            });
            setSelectedId((prev) => prev ?? normalized[0]!.id);
            const active = normalized.find((c) => c.status === 'recording');
            if (active) {
              startActiveCallTracking(active.id, active.createdAt);
              if (!isDesktop) {
                void startWebMicCaptureLoop(active.id);
              }
            }
          }
        }
      } catch {
        // Non-fatal in web preview.
      }
    };

    void hydrate();

    // Subscribe to settings changes so mic name & auto-detect toggle stay in sync
    const unsubSettings = bridge?.events?.onSettingsChanged?.((settings) => {
      if (cancelled || !settings) return;
      if (typeof settings.calls?.autoDetectCalls === 'boolean') {
        setAutoDetectCalls(settings.calls.autoDetectCalls);
      }
      if (
        typeof settings.audio?.inputDeviceId === 'string' ||
        typeof settings.audio?.inputDeviceLabel === 'string'
      ) {
        const nextId = settings.audio?.inputDeviceId || 'default';
        setSelectedMicId(nextId);
        void resolveMicLabel(nextId, settings.audio?.inputDeviceLabel);
      }
    });

    // Optional read-only audio level mirror in Electron mode while a call is recording
    const unsubLevel = isDesktop
      ? bridge?.events?.onAudioLevel?.((update) => {
          if (cancelled || !activeCallIdRef.current) return;
          if (typeof update?.level === 'number' && Number.isFinite(update.level)) {
            setLiveMicLevel(clamp01(update.level));
          }
        })
      : undefined;

    // Subscribe to main process call lifecycle updates (AUTO-DETECTED or manual calls!)
    // In Electron desktop mode, OverlayApp handles the live mic capture so tab switches never interrupt it.
    const handleCallUpdated = (rawCall: unknown) => {
      if (cancelled) return;
      const normalized = normalizeCallRecord(rawCall);
      if (!normalized) return;
      upsertCall(normalized);

      if (normalized.status === 'recording') {
        setStatusNotice('');
        startActiveCallTracking(normalized.id, normalized.createdAt);
        if (!isDesktop && captureCallIdRef.current !== normalized.id) {
          void startWebMicCaptureLoop(normalized.id);
        }
      } else if (
        activeCallIdRef.current === normalized.id &&
        (normalized.status === 'ready' ||
          normalized.status === 'error' ||
          normalized.status === 'idle')
      ) {
        stopActiveCallTracking();
        if (!isDesktop) {
          void stopWebMicCaptureLoop(false);
        }
      }
    };

    let unsubCall: (() => void) | void;
    if (typeof bridge?.events?.onCallUpdated === 'function') {
      unsubCall = bridge.events.onCallUpdated(handleCallUpdated);
    } else if (typeof bridge?.on === 'function') {
      unsubCall = bridge.on(IPC_CHANNELS.EVENT_CALL_UPDATED, handleCallUpdated);
    }

    return () => {
      cancelled = true;
      if (typeof unsubSettings === 'function') unsubSettings();
      if (typeof unsubLevel === 'function') unsubLevel();
      if (typeof unsubCall === 'function') unsubCall();
    };
  }, [
    startActiveCallTracking,
    startWebMicCaptureLoop,
    stopActiveCallTracking,
    stopWebMicCaptureLoop,
    upsertCall,
  ]);

  useEffect(() => {
    return () => {
      if (durationIntervalRef.current !== null) {
        window.clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }
      if (!isElectronDesktopBridge(getBridge())) {
        void stopWebMicCaptureLoop(false);
      }
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, [stopWebMicCaptureLoop]);

  const handleToggleAutoDetect = useCallback(() => {
    const next = !autoDetectCalls;
    setAutoDetectCalls(next);
    const bridge = getBridge();
    if (bridge?.settings?.update) {
      const patch = {
        calls: {
          autoDetectCalls: next,
        },
      } as unknown as PartialSettings;
      void Promise.resolve(bridge.settings.update(patch)).catch(() => undefined);
    }
  }, [autoDetectCalls]);

  const handleStartManualCall = useCallback(async () => {
    setStatusNotice('');
    const now = Date.now();
    const defaultTitle = `Call · ${new Date(now).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })}`;
    const bridge = getBridge();

    let created: CallRecord | null = null;
    if (bridge?.calls?.start && !bridge.isWebShim) {
      try {
        const remote = await bridge.calls.start({
          title: defaultTitle,
          audioSource: 'microphone',
        });
        created = normalizeCallRecord(remote);
      } catch {
        // Fall through to local record.
      }
    }

    if (!created) {
      created = {
        id: generateId('call'),
        title: defaultTitle,
        source: 'live',
        status: 'recording',
        createdAt: now,
        updatedAt: now,
        durationMs: 0,
        audioUrl: null,
        audioMimeType: 'audio/wav',
        fileName: null,
        fileSizeBytes: null,
        waveform: createFallbackWaveform(String(now)),
        language: 'auto',
        sttProvider: null,
        sttModel: null,
        speakers: createDefaultSpeakers(),
        segments: [],
        speakerNotes: [],
        summaryNotes: '',
        error: null,
      };
    }

    upsertCall(created);
    await onStartCall?.({
      callId: created.id,
      title: created.title,
      deviceId: selectedMicId,
    });
    startActiveCallTracking(created.id, created.createdAt);
    if (!isElectronDesktopBridge(bridge)) {
      await startWebMicCaptureLoop(created.id);
    }
  }, [
    onStartCall,
    selectedMicId,
    startActiveCallTracking,
    startWebMicCaptureLoop,
    upsertCall,
  ]);

  const handleStopActiveCall = useCallback(async () => {
    const currentId = activeCallIdRef.current;
    if (!currentId) return;

    const elapsedMs = Math.max(1000, Date.now() - callStartedAtRef.current);
    const bridge = getBridge();
    if (!isElectronDesktopBridge(bridge)) {
      await stopWebMicCaptureLoop(true);
    }
    stopActiveCallTracking();

    let finalCall: CallRecord | null = null;
    if (bridge?.calls?.stop && !bridge.isWebShim) {
      try {
        const stopped = await bridge.calls.stop(currentId);
        finalCall = normalizeCallRecord(stopped);
      } catch {
        // Ignore.
      }
    }

    if (finalCall) {
      if (!finalCall.summaryNotes.trim() && finalCall.segments.length > 0) {
        finalCall = {
          ...finalCall,
          summaryNotes: buildSpeakerNotesSummary(finalCall),
        };
      }
      upsertCall(finalCall);
    } else {
      setInternalCalls((prev) => {
        const next = prev.map((call) => {
          if (call.id !== currentId) return call;
          const updated: CallRecord = {
            ...call,
            status: 'ready',
            durationMs: Math.max(call.durationMs, elapsedMs),
            updatedAt: Date.now(),
          };
          if (!updated.summaryNotes.trim() && updated.segments.length > 0) {
            updated.summaryNotes = buildSpeakerNotesSummary(updated);
          }
          return updated;
        });
        writeStoredCalls(next);
        return next;
      });
    }

    await onStopCall?.({
      callId: currentId,
      blob: null,
      durationMs: elapsedMs,
    });
  }, [onStopCall, stopActiveCallTracking, stopWebMicCaptureLoop, upsertCall]);

  const handleDelete = useCallback(
    async (id: string) => {
      if (activeCallIdRef.current === id) {
        if (!isElectronDesktopBridge(getBridge())) {
          await stopWebMicCaptureLoop(false);
        }
        stopActiveCallTracking();
      }
      setInternalCalls((prev) => {
        const next = prev.filter((c) => c.id !== id);
        writeStoredCalls(next);
        if (selectedId === id) {
          setSelectedId(next[0]?.id ?? null);
        }
        return next;
      });
      await onDeleteCall?.(id);
      const bridge = getBridge();
      try {
        await bridge?.calls?.delete?.(id);
      } catch {
        // Ignore.
      }
    },
    [onDeleteCall, selectedId, stopActiveCallTracking, stopWebMicCaptureLoop],
  );

  const selectedCall = useMemo(
    () => calls.find((c) => c.id === selectedId) ?? calls[0] ?? null,
    [calls, selectedId],
  );

  const handleCopyNotes = useCallback(async (call: CallRecord) => {
    const content = formatCallAsMarkdown(call);
    await copyText(content);
    setCopiedId(call.id);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
  }, []);

  const isRecordingNow = Boolean(activeCallId);

  return (
    <div className={`akai-calls-root${className ? ` ${className}` : ''}`} data-testid="calls-view">
      <style>{CALLS_AKAI_STYLES}</style>

      {/* Top Hero Control Card */}
      <section className="akai-calls-hero" aria-label="Call recording controls">
        <div className="akai-calls-hero-top">
          <div className="akai-calls-hero-copy">
            <p className="akai-calls-subtitle">
              Open Flow listens on <strong>{micName}</strong> and writes down call notes
              automatically.
            </p>
          </div>

          <button
            type="button"
            className={`akai-calls-main-btn${isRecordingNow ? ' is-stop' : ''}`}
            onClick={() =>
              void (isRecordingNow ? handleStopActiveCall() : handleStartManualCall())
            }
          >
            <span>{isRecordingNow ? 'Stop & Save Notes' : 'Start Recording Call'}</span>
          </button>
        </div>

        {/* Auto-Record Switch + Live Status Pill */}
        <div className="akai-calls-controls-row">
          <div className="akai-calls-switch-wrap">
            <button
              type="button"
              role="switch"
              aria-label="Auto-record calls over my microphone"
              aria-checked={autoDetectCalls}
              className={`akai-calls-switch${autoDetectCalls ? ' is-on' : ''}`}
              onClick={handleToggleAutoDetect}
            >
              <span className="akai-calls-switch-thumb" />
            </button>
            <span className="akai-calls-switch-label">
              Auto-record calls over my microphone
            </span>
          </div>

          <div
            className={`akai-calls-status-pill${isRecordingNow ? ' is-live' : ''}`}
            role="status"
            aria-live="polite"
          >
            <span
              className={`akai-calls-status-dot${
                isRecordingNow ? ' is-live' : autoDetectCalls ? ' is-armed' : ''
              }`}
              aria-hidden="true"
            />
            {isRecordingNow ? (
              <span>
                ● Recording Call on {micName} · {formatCallDuration(recordingSeconds * 1000)}
              </span>
            ) : autoDetectCalls ? (
              <span>Listening for Zoom, Meet, Teams, Slack, FaceTime… · Mic: {micName}</span>
            ) : (
              <span>Auto-record paused · Mic: {micName}</span>
            )}
          </div>
        </div>

        {/* Subtle Live Green Voice Meter while Recording */}
        {isRecordingNow ? (
          <div className="akai-calls-meter" aria-hidden="true">
            <div
              className="akai-calls-meter-fill"
              style={{ width: `${Math.max(5, Math.round(liveMicLevel * 100))}%` }}
            />
          </div>
        ) : null}

        {statusNotice ? (
          <p className="akai-calls-notice" role="alert">
            {statusNotice}
          </p>
        ) : null}
      </section>

      {/* Clean Call List + Readable Transcript & Summary Card */}
      {calls.length === 0 ? (
        <section className="akai-calls-empty">
          <p className="akai-calls-empty-title">No recorded calls yet</p>
          <p className="akai-calls-empty-sub">
            Join a call on Zoom, Meet, Teams, Slack, or FaceTime — or click{' '}
            <strong>Start Recording Call</strong> above to transcribe over {micName}.
          </p>
        </section>
      ) : (
        <div className="akai-calls-layout">
          {/* Left: Clean Call List */}
          <aside className="akai-calls-list" aria-label="Recorded calls">
            {calls.map((call) => {
              const isSelected = selectedCall?.id === call.id;
              const isLive = call.status === 'recording' || activeCallId === call.id;
              return (
                <div
                  key={call.id}
                  className={`akai-calls-item${isSelected ? ' is-selected' : ''}`}
                >
                  <button
                    type="button"
                    className="akai-calls-item-btn"
                    onClick={() => setSelectedId(call.id)}
                  >
                    <div className="akai-calls-item-head">
                      <span className="akai-calls-item-title">
                        {isLive ? <span className="akai-calls-live-dot" aria-hidden="true" /> : null}
                        {call.title}
                      </span>
                      <span className="akai-calls-item-dur">
                        {isLive
                          ? formatCallDuration(recordingSeconds * 1000)
                          : formatCallDuration(call.durationMs)}
                      </span>
                    </div>
                    <span className="akai-calls-item-meta">
                      {formatCallTimestamp(call.createdAt)} · {call.segments.length}{' '}
                      {call.segments.length === 1 ? 'line' : 'lines'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="akai-calls-del-btn"
                    aria-label={`Delete ${call.title}`}
                    onClick={() => void handleDelete(call.id)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </aside>

          {/* Right: Readable Transcript & Summary Card */}
          {selectedCall ? (
            <section className="akai-calls-detail" aria-label="Call transcript and notes">
              <div className="akai-calls-detail-head">
                <div>
                  <h3 className="akai-calls-detail-title">{selectedCall.title}</h3>
                  <span className="akai-calls-detail-meta">
                    {formatCallTimestamp(selectedCall.createdAt)} ·{' '}
                    {formatCallDuration(
                      activeCallId === selectedCall.id
                        ? recordingSeconds * 1000
                        : selectedCall.durationMs,
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  className="akai-calls-copy-btn"
                  onClick={() => void handleCopyNotes(selectedCall)}
                >
                  {copiedId === selectedCall.id ? 'Copied ✓' : 'Copy Notes'}
                </button>
              </div>

              {/* Summary Block */}
              {selectedCall.summaryNotes.trim() ? (
                <div className="akai-calls-block">
                  <span className="akai-calls-block-label">Summary &amp; Notes</span>
                  <pre className="akai-calls-summary-text">{selectedCall.summaryNotes}</pre>
                </div>
              ) : null}

              {/* Live Transcript Block */}
              <div className="akai-calls-block is-transcript">
                <span className="akai-calls-block-label">Transcript</span>
                {selectedCall.segments.length === 0 ? (
                  <p className="akai-calls-waiting">
                    {activeCallId === selectedCall.id
                      ? `Listening on ${micName}… spoken lines will appear here automatically every few seconds.`
                      : 'No spoken lines were saved for this call yet.'}
                  </p>
                ) : (
                  <ul className="akai-calls-seg-list">
                    {selectedCall.segments.map((seg) => (
                      <li key={seg.id} className="akai-calls-seg-row">
                        <span className="akai-calls-seg-time">
                          {formatCallDuration(seg.startMs)}
                        </span>
                        <div className="akai-calls-seg-body">
                          <span className="akai-calls-seg-speaker">{seg.speakerName}</span>
                          <p className="akai-calls-seg-text">{seg.text}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

const CALLS_AKAI_STYLES = `
.akai-calls-root {
  display: flex;
  flex-direction: column;
  gap: 18px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-calls-hero {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-calls-hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.akai-calls-hero-copy {
  min-width: 0;
  flex: 1 1 280px;
}

.akai-calls-subtitle {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  color: rgba(244, 244, 242, 0.72);
}

.akai-calls-subtitle strong {
  color: #c2eae0;
  font-weight: 600;
}

.akai-calls-main-btn {
  height: 42px;
  padding: 0 20px;
  border-radius: 10px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 0.15s ease, transform 0.12s ease;
}

.akai-calls-main-btn:hover {
  filter: brightness(1.06);
}

.akai-calls-main-btn.is-stop {
  background: #2ce890;
  color: #090802;
  box-shadow: 0 0 24px rgba(44, 232, 144, 0.3);
}

.akai-calls-controls-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-calls-switch-wrap {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.akai-calls-switch {
  position: relative;
  width: 42px;
  height: 24px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.akai-calls-switch.is-on {
  background: #c2eae0;
  border-color: #c2eae0;
}

.akai-calls-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.16s ease, background-color 0.16s ease;
}

.akai-calls-switch.is-on .akai-calls-switch-thumb {
  transform: translateX(18px);
  background: #090802;
}

.akai-calls-switch-label {
  font-size: 13.5px;
  font-weight: 500;
  color: #f4f4f2;
}

.akai-calls-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(255, 255, 255, 0.09);
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.72);
}

.akai-calls-status-pill.is-live {
  background: rgba(44, 232, 144, 0.14);
  border-color: rgba(44, 232, 144, 0.42);
  color: #2ce890;
  font-weight: 600;
}

.akai-calls-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: rgba(244, 244, 242, 0.35);
}

.akai-calls-status-dot.is-armed {
  background: #c2eae0;
}

.akai-calls-status-dot.is-live {
  background: #2ce890;
  box-shadow: 0 0 10px #2ce890;
}

.akai-calls-meter {
  height: 6px;
  width: 100%;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  overflow: hidden;
}

.akai-calls-meter-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #2ce890 0%, #c2eae0 100%);
  transition: width 80ms linear;
}

.akai-calls-notice {
  margin: 0;
  font-size: 12.5px;
  color: #f5b961;
}

.akai-calls-empty {
  padding: 40px 24px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  text-align: center;
}

.akai-calls-empty-title {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  color: #ffffff;
}

.akai-calls-empty-sub {
  margin: 8px auto 0;
  max-width: 460px;
  font-size: 13.5px;
  line-height: 1.5;
  color: rgba(244, 244, 242, 0.56);
}

.akai-calls-layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

@media (max-width: 780px) {
  .akai-calls-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-calls-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.akai-calls-item {
  display: flex;
  align-items: center;
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.akai-calls-item.is-selected {
  border-color: rgba(194, 234, 224, 0.42);
  background: rgba(194, 234, 224, 0.07);
}

.akai-calls-item-btn {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 12px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.akai-calls-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.akai-calls-item-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 500;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.akai-calls-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #2ce890;
  flex-shrink: 0;
}

.akai-calls-item-dur {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: #c2eae0;
  flex-shrink: 0;
}

.akai-calls-item-meta {
  font-size: 12px;
  color: rgba(244, 244, 242, 0.48);
}

.akai-calls-del-btn {
  width: 28px;
  height: 28px;
  margin-right: 6px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: rgba(244, 244, 242, 0.35);
  font-size: 16px;
  cursor: pointer;
}

.akai-calls-del-btn:hover {
  color: #ff6b6b;
  background: rgba(255, 107, 107, 0.12);
}

.akai-calls-detail {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-calls-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-calls-detail-title {
  margin: 0;
  font-size: 17px;
  font-weight: 550;
  color: #ffffff;
}

.akai-calls-detail-meta {
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.5);
}

.akai-calls-copy-btn {
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid rgba(194, 234, 224, 0.38);
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.akai-calls-copy-btn:hover {
  background: #c2eae0;
  color: #090802;
}

.akai-calls-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 12px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-calls-block-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #c2eae0;
}

.akai-calls-summary-text {
  margin: 0;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.55;
  color: #f4f4f2;
  white-space: pre-wrap;
}

.akai-calls-waiting {
  margin: 4px 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.5);
}

.akai-calls-seg-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.akai-calls-seg-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.akai-calls-seg-time {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: rgba(244, 244, 242, 0.42);
  padding-top: 2px;
  flex-shrink: 0;
}

.akai-calls-seg-body {
  min-width: 0;
  flex: 1;
}

.akai-calls-seg-speaker {
  font-size: 12px;
  font-weight: 600;
  color: #c2eae0;
}

.akai-calls-seg-text {
  margin: 2px 0 0;
  font-size: 14px;
  line-height: 1.5;
  color: #f4f4f2;
}
`;

export default CallsView;
