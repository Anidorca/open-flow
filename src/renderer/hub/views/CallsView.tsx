import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Settings } from '../../../shared/types';
import {
  AudioRecorder,
  AudioRecorderError,
  createAudioRecorder,
  listAudioInputDevices,
  type AudioInputDevice,
  type AudioRecordingResult,
  type WaveformLevel,
} from '../../shared/audioRecorder';

/* ==========================================================================
   Public Types & Contracts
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
  /** Controlled list of calls. When omitted, CallsView manages state via localStorage + props. */
  calls?: ReadonlyArray<Partial<CallRecord> & { id: string }>;
  /** Initial calls used in uncontrolled mode when storage is empty. */
  initialCalls?: ReadonlyArray<Partial<CallRecord> & { id: string }>;
  /** Initially selected call ID. */
  initialSelectedId?: string | null;
  /** Automatically transcribe live recordings once stopped (default: true). */
  autoTranscribeOnStop?: boolean;
  /** Automatically transcribe uploaded audio files (default: true). */
  autoTranscribeOnUpload?: boolean;
  /** Optional callback when a live call starts recording. */
  onStartCall?: (context: {
    callId: string;
    title: string;
    deviceId?: string;
  }) => Promise<void> | void;
  /** Optional callback when a live call stops recording. */
  onStopCall?: (context: {
    callId: string;
    blob: Blob | null;
    durationMs: number;
  }) => Promise<void> | void;
  /** Optional hook when an audio file is uploaded. */
  onUploadAudio?: (
    file: File,
    call: CallRecord,
  ) => Promise<Partial<CallRecord> | void> | Partial<CallRecord> | void;
  /** Custom transcription handler (overrides built-in provider HTTP / SpeechRecognition pipeline). */
  onTranscribe?: (input: {
    call: CallRecord;
    audioBlob: Blob | null;
    fileName: string;
    mimeType: string;
    language: string;
  }) => Promise<TranscribeCallResult | null | void> | TranscribeCallResult | null | void;
  /** Custom note generator handler. */
  onGenerateNotes?: (
    call: CallRecord,
  ) => Promise<string | CallSpeakerNote[] | void> | string | CallSpeakerNote[] | void;
  /** Optional persistence callback whenever a call is created or updated. */
  onSaveCall?: (call: CallRecord) => Promise<void> | void;
  /** Optional deletion callback. */
  onDeleteCall?: (id: string) => Promise<boolean | void> | boolean | void;
  /** Optional export override. */
  onExportCall?: (format: CallExportFormat, call: CallRecord) => Promise<void> | void;
  /** Optional extra CSS class on root container. */
  className?: string;
}

/* ==========================================================================
   Internal Bridge & Speech Recognition Types
   ========================================================================== */

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
  message?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface CallsBridge {
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  settings?: {
    get?: () => Promise<unknown>;
  };
  audio?: {
    listDevices?: () => Promise<Array<{ deviceId: string; label: string; isDefault?: boolean }>>;
  };
  events?: {
    onSettingsChanged?: (cb: (settings: unknown) => void) => (() => void) | void;
  };
}

interface WindowWithBridge {
  openflow?: CallsBridge;
  openFlow?: CallsBridge;
  electronAPI?: CallsBridge;
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

interface ToastState {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface RuntimeTranscriptionConfig {
  sttProvider: string;
  sttModel: string;
  language: string;
  openaiApiKey: string;
  groqApiKey: string;
  deepgramApiKey: string;
  customEndpointUrl: string;
  llmProvider: string;
  llmModel: string;
  anthropicApiKey: string;
  ollamaBaseUrl: string;
  customLlmEndpointUrl: string;
}

/* ==========================================================================
   Constants & Pure Helpers
   ========================================================================== */

const STORAGE_KEY = 'open-flow:calls:v1';
const SETTINGS_STORAGE_KEY = 'open-flow:settings:v1';
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB safety ceiling
const WHISPER_CLOUD_LIMIT_BYTES = 25 * 1024 * 1024; // 25 MB OpenAI/Groq limit
const DEFAULT_WAVEFORM_BARS = 36;
const PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;

const SPEAKER_PALETTE = [
  '#007aff',
  '#8b5cf6',
  '#059669',
  '#d97706',
  '#e11d48',
  '#0891b2',
  '#4f46e5',
  '#65a30d',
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

const LANGUAGE_OPTIONS = [
  { value: 'auto', label: 'Auto-detect' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'it', label: 'Italian' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'nl', label: 'Dutch' },
  { value: 'ja', label: 'Japanese' },
  { value: 'zh', label: 'Chinese' },
] as const;

const ACCEPTED_AUDIO_EXTENSIONS = new Set([
  'wav',
  'mp3',
  'm4a',
  'aac',
  'ogg',
  'opus',
  'flac',
  'webm',
  'mp4',
  'mpeg',
]);

const DEFAULT_RUNTIME_CONFIG: RuntimeTranscriptionConfig = {
  sttProvider: 'openai',
  sttModel: 'whisper-1',
  language: 'auto',
  openaiApiKey: '',
  groqApiKey: '',
  deepgramApiKey: '',
  customEndpointUrl: '',
  llmProvider: 'none',
  llmModel: '',
  anthropicApiKey: '',
  ollamaBaseUrl: 'http://127.0.0.1:11434',
  customLlmEndpointUrl: '',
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

/**
 * Formats milliseconds into `MM:SS` or `HH:MM:SS`.
 */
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

/**
 * Formats a call creation epoch timestamp into a concise display label.
 */
export function formatCallTimestamp(epochMs: number): string {
  if (!Number.isFinite(epochMs) || epochMs <= 0) {
    return 'Just now';
  }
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
    return 'Unknown time';
  }
}

function formatFileSize(bytes: number | null): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseTimestampTokenToMs(token: string): number | null {
  const cleaned = token.trim().replace(/,/g, '.');
  const parts = cleaned.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => Number.parseFloat(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    const [mins, secs] = nums;
    return Math.round((mins * 60 + secs) * 1000);
  }
  const [hours, mins, secs] = nums;
  return Math.round((hours * 3600 + mins * 60 + secs) * 1000);
}

/**
 * Parses pasted or raw text (plain text, `Speaker: line`, `[MM:SS] Speaker: line`, or SRT/VTT)
 * into structured speakers and timestamped transcript segments.
 */
export function parseSpeakerTranscriptText(
  rawText: string,
  existingSpeakers: ReadonlyArray<CallSpeaker> = [],
): { speakers: CallSpeaker[]; segments: CallTranscriptSegment[] } {
  const speakers: CallSpeaker[] = existingSpeakers.map((s) => ({ ...s }));
  const speakerByName = new Map<string, CallSpeaker>();
  for (const spk of speakers) {
    speakerByName.set(spk.name.toLowerCase(), spk);
  }

  const ensureSpeaker = (nameRaw: string): CallSpeaker => {
    const cleaned = nameRaw.trim() || 'Speaker 1';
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
  if (!normalized) {
    return { speakers, segments: [] };
  }

  const lines = normalized.split('\n');
  const segments: CallTranscriptSegment[] = [];
  let cursorMs = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line === 'WEBVTT' || /^\d+$/.test(line)) continue;

    // SRT / VTT timestamp cue line: 00:00:01.000 --> 00:00:04.500
    const srtMatch = line.match(
      /^(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)/,
    );
    if (srtMatch) {
      const startParsed = parseTimestampTokenToMs(srtMatch[1]);
      const endParsed = parseTimestampTokenToMs(srtMatch[2]);
      const nextLines: string[] = [];
      let j = i + 1;
      while (j < lines.length && lines[j].trim() !== '') {
        nextLines.push(lines[j].trim());
        j += 1;
      }
      i = j;
      const body = nextLines.join(' ').trim();
      if (!body) continue;

      const spkMatch = body.match(/^([A-Za-z0-9][A-Za-z0-9 ._-]{0,36}):\s+(.+)$/);
      const speaker = spkMatch ? ensureSpeaker(spkMatch[1]) : speakers[0];
      const text = spkMatch ? spkMatch[2].trim() : body;
      const startMs = startParsed ?? cursorMs;
      const endMs = endParsed ?? startMs + Math.max(2000, text.split(/\s+/).length * 420);
      cursorMs = endMs;
      segments.push({
        id: generateId('seg'),
        speakerId: speaker.id,
        speakerName: speaker.name,
        startMs,
        endMs,
        text,
      });
      continue;
    }

    // Optional leading timestamp: [00:15] or (00:15) or 00:15 -
    let working = line;
    let parsedStart: number | null = null;
    const tsPrefix = working.match(
      /^(?:\[(\d{1,2}:\d{2}(?::\d{2})?)\]|\((\d{1,2}:\d{2}(?::\d{2})?)\)|(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—]?)\s+(.+)$/,
    );
    if (tsPrefix) {
      const token = tsPrefix[1] ?? tsPrefix[2] ?? tsPrefix[3] ?? '';
      const maybeMs = parseTimestampTokenToMs(token);
      if (maybeMs !== null) {
        parsedStart = maybeMs;
        working = tsPrefix[4].trim();
      }
    }

    // Optional speaker prefix: "Alice: Hello team"
    const speakerPrefix = working.match(/^([A-Za-z0-9][A-Za-z0-9 ._-]{0,36}):\s+(.+)$/);
    const speaker = speakerPrefix ? ensureSpeaker(speakerPrefix[1]) : speakers[0];
    const text = speakerPrefix ? speakerPrefix[2].trim() : working;
    if (!text) continue;

    const startMs = parsedStart ?? cursorMs;
    const estDuration = Math.max(2500, text.split(/\s+/).length * 400);
    const endMs = startMs + estDuration;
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

/**
 * Generates structured speaker notes & key points deterministically from a call's transcript and notes.
 */
export function buildSpeakerNotesSummary(call: CallRecord): string {
  const lines: string[] = [];
  lines.push(`# ${call.title}`);
  lines.push(
    `Date: ${formatCallTimestamp(call.createdAt)} • Duration: ${formatCallDuration(call.durationMs)} • Speakers: ${call.speakers.map((s) => s.name).join(', ') || 'None'}`,
  );

  const actionNotes = call.speakerNotes.filter((n) => n.category === 'action');
  const decisionNotes = call.speakerNotes.filter((n) => n.category === 'decision');
  const otherNotes = call.speakerNotes.filter(
    (n) => n.category !== 'action' && n.category !== 'decision',
  );

  if (decisionNotes.length > 0) {
    lines.push('');
    lines.push('## Key Decisions');
    for (const note of decisionNotes) {
      const ts = note.timestampMs !== undefined ? `[${formatCallDuration(note.timestampMs)}] ` : '';
      lines.push(`- ${ts}**${note.speakerName}**: ${note.content}`);
    }
  }

  if (actionNotes.length > 0) {
    lines.push('');
    lines.push('## Action Items');
    for (const note of actionNotes) {
      const check = note.completed ? '[x]' : '[ ]';
      const ts = note.timestampMs !== undefined ? ` (${formatCallDuration(note.timestampMs)})` : '';
      lines.push(`- ${check} **${note.speakerName}**${ts}: ${note.content}`);
    }
  }

  if (otherNotes.length > 0) {
    lines.push('');
    lines.push('## Speaker Notes');
    for (const note of otherNotes) {
      const ts = note.timestampMs !== undefined ? `[${formatCallDuration(note.timestampMs)}] ` : '';
      lines.push(`- ${ts}**${note.speakerName}** (${NOTE_CATEGORY_META[note.category].shortLabel}): ${note.content}`);
    }
  }

  if (call.segments.length > 0) {
    lines.push('');
    lines.push('## Speaker Summary');
    const bySpeaker = new Map<string, string[]>();
    for (const seg of call.segments) {
      const existing = bySpeaker.get(seg.speakerName) ?? [];
      existing.push(seg.text.trim());
      bySpeaker.set(seg.speakerName, existing);
    }
    for (const [speakerName, texts] of bySpeaker.entries()) {
      const wordCount = texts.join(' ').split(/\s+/).filter(Boolean).length;
      const preview = texts.slice(0, 2).join(' ');
      const clipped = preview.length > 220 ? `${preview.slice(0, 217)}...` : preview;
      lines.push(`- **${speakerName}** (${texts.length} turns, ${wordCount} words): ${clipped}`);
    }
  }

  return lines.join('\n');
}

/**
 * Formats an entire call record (metadata, speaker notes, summary, and timestamped transcript) as Markdown.
 */
export function formatCallAsMarkdown(call: CallRecord): string {
  const sections: string[] = [];
  sections.push(`# ${call.title}`);
  sections.push('');
  sections.push(`- **Source:** ${call.source === 'live' ? 'Live recording' : 'Uploaded audio'}`);
  sections.push(`- **Recorded:** ${formatCallTimestamp(call.createdAt)}`);
  sections.push(`- **Duration:** ${formatCallDuration(call.durationMs)}`);
  sections.push(
    `- **Speakers:** ${call.speakers.map((s) => (s.role ? `${s.name} (${s.role})` : s.name)).join(', ')}`,
  );

  if (call.summaryNotes.trim()) {
    sections.push('', '## Call Summary & Scratchpad', '', call.summaryNotes.trim());
  }

  if (call.speakerNotes.length > 0) {
    sections.push('', '## Speaker Notes');
    for (const note of call.speakerNotes) {
      const ts =
        note.timestampMs !== undefined ? ` \`${formatCallDuration(note.timestampMs)}\`` : '';
      const prefix =
        note.category === 'action' ? (note.completed ? '- [x]' : '- [ ]') : '-';
      sections.push(
        `${prefix} **[${NOTE_CATEGORY_META[note.category].shortLabel}] ${note.speakerName}**${ts}: ${note.content}`,
      );
    }
  }

  if (call.segments.length > 0) {
    sections.push('', '## Transcript');
    for (const seg of call.segments) {
      sections.push(
        `- **[${formatCallDuration(seg.startMs)}] ${seg.speakerName}:** ${seg.text}`,
      );
      if (seg.note && seg.note.trim()) {
        sections.push(`  - _Note:_ ${seg.note.trim()}`);
      }
    }
  }

  return sections.join('\n');
}

/**
 * Formats a call record as plain text.
 */
export function formatCallAsText(call: CallRecord): string {
  const lines: string[] = [];
  lines.push(call.title);
  lines.push(
    `${formatCallTimestamp(call.createdAt)} | Duration: ${formatCallDuration(call.durationMs)}`,
  );
  lines.push('');

  if (call.summaryNotes.trim()) {
    lines.push('SUMMARY NOTES:');
    lines.push(call.summaryNotes.trim());
    lines.push('');
  }

  if (call.speakerNotes.length > 0) {
    lines.push('SPEAKER NOTES:');
    for (const note of call.speakerNotes) {
      const ts = note.timestampMs !== undefined ? `[${formatCallDuration(note.timestampMs)}] ` : '';
      const done = note.category === 'action' ? (note.completed ? '[DONE] ' : '[TODO] ') : '';
      lines.push(
        `- ${done}${ts}${note.speakerName} (${NOTE_CATEGORY_META[note.category].shortLabel}): ${note.content}`,
      );
    }
    lines.push('');
  }

  if (call.segments.length > 0) {
    lines.push('TRANSCRIPT:');
    for (const seg of call.segments) {
      lines.push(`[${formatCallDuration(seg.startMs)}] ${seg.speakerName}: ${seg.text}`);
      if (seg.note && seg.note.trim()) {
        lines.push(`   Note: ${seg.note.trim()}`);
      }
    }
  }

  return lines.join('\n');
}

/**
 * Normalizes any partial or persisted call object into a complete {@link CallRecord}.
 */
export function normalizeCallRecord(raw: unknown): CallRecord | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id);
  if (!id) return null;

  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : createdAt;

  const rawSpeakers = Array.isArray(raw.speakers) ? raw.speakers : [];
  const speakers: CallSpeaker[] = [];
  const seenSpeakerIds = new Set<string>();
  for (let i = 0; i < rawSpeakers.length; i += 1) {
    const item = rawSpeakers[i];
    if (!isRecord(item)) continue;
    const spkId = cleanText(item.id) || `spk-${i + 1}`;
    if (seenSpeakerIds.has(spkId)) continue;
    seenSpeakerIds.add(spkId);
    speakers.push({
      id: spkId,
      name: cleanText(item.name) || `Speaker ${speakers.length + 1}`,
      role: cleanText(item.role) || undefined,
      color: cleanText(item.color) || pickSpeakerColor(speakers.length),
    });
  }
  const normalizedSpeakers = speakers.length > 0 ? speakers : createDefaultSpeakers();

  const speakerMap = new Map(normalizedSpeakers.map((s) => [s.id, s]));
  const rawSegments = Array.isArray(raw.segments) ? raw.segments : [];
  const segments: CallTranscriptSegment[] = [];
  for (const item of rawSegments) {
    if (!isRecord(item)) continue;
    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (!text) continue;
    const speakerId = cleanText(item.speakerId) || normalizedSpeakers[0].id;
    const matchedSpeaker = speakerMap.get(speakerId);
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
      speakerId: matchedSpeaker ? matchedSpeaker.id : speakerId,
      speakerName: matchedSpeaker?.name || cleanText(item.speakerName) || 'Speaker 1',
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
    const categoryRaw = cleanText(item.category);
    const category: CallNoteCategory =
      categoryRaw === 'action' ||
      categoryRaw === 'decision' ||
      categoryRaw === 'question' ||
      categoryRaw === 'note'
        ? categoryRaw
        : 'note';
    const speakerId = cleanText(item.speakerId) || null;
    const matched = speakerId ? speakerMap.get(speakerId) : undefined;
    speakerNotes.push({
      id: cleanText(item.id) || generateId('note'),
      speakerId: matched ? matched.id : speakerId,
      speakerName: matched?.name || cleanText(item.speakerName) || 'General',
      category,
      content,
      timestampMs:
        typeof item.timestampMs === 'number' &&
        Number.isFinite(item.timestampMs) &&
        item.timestampMs >= 0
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
    statusRaw === 'recording' ||
    statusRaw === 'paused' ||
    statusRaw === 'transcribing' ||
    statusRaw === 'ready' ||
    statusRaw === 'error' ||
    statusRaw === 'idle'
      ? statusRaw
      : segments.length > 0
        ? 'ready'
        : 'idle';

  const durationMs =
    typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs) && raw.durationMs >= 0
      ? raw.durationMs
      : segments.length > 0
        ? Math.max(...segments.map((s) => s.endMs))
        : 0;

  const waveform = Array.isArray(raw.waveform)
    ? raw.waveform.map((n) => clamp01(typeof n === 'number' ? n : 0.2)).slice(0, 64)
    : createFallbackWaveform(id);

  const audioUrlRaw = cleanText(raw.audioUrl);
  const safeAudioUrl =
    audioUrlRaw &&
    (audioUrlRaw.startsWith('blob:') ||
      audioUrlRaw.startsWith('data:audio/') ||
      audioUrlRaw.startsWith('https://') ||
      audioUrlRaw.startsWith('http://') ||
      audioUrlRaw.startsWith('file://'))
      ? audioUrlRaw
      : null;

  return {
    id,
    title: cleanText(raw.title) || 'Untitled Call',
    source: raw.source === 'upload' ? 'upload' : 'live',
    status,
    createdAt,
    updatedAt,
    durationMs,
    audioUrl: safeAudioUrl,
    audioMimeType: cleanText(raw.audioMimeType) || null,
    fileName: cleanText(raw.fileName) || null,
    fileSizeBytes:
      typeof raw.fileSizeBytes === 'number' && Number.isFinite(raw.fileSizeBytes)
        ? raw.fileSizeBytes
        : null,
    waveform: waveform.length > 0 ? waveform : createFallbackWaveform(id),
    language: cleanText(raw.language) || 'auto',
    sttProvider: cleanText(raw.sttProvider) || null,
    sttModel: cleanText(raw.sttModel) || null,
    speakers: normalizedSpeakers,
    segments,
    speakerNotes,
    summaryNotes: typeof raw.summaryNotes === 'string' ? raw.summaryNotes : '',
    error: cleanText(raw.error) || null,
  };
}

/**
 * Downsamples an AudioBuffer into normalized waveform bar amplitudes in [0, 1].
 */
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

function isSupportedAudioFile(file: File): boolean {
  if (file.type && (file.type.startsWith('audio/') || file.type === 'video/webm' || file.type === 'video/mp4')) {
    return true;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ACCEPTED_AUDIO_EXTENSIONS.has(ext);
}

async function probeAudioFileMetadata(
  blob: Blob,
  objectUrl: string,
): Promise<{ durationMs: number; waveform: number[] }> {
  const fallbackWave = createFallbackWaveform(String(blob.size));

  // Attempt WebAudio decode first for accurate duration & real waveform
  const globalAudioCtx = (
    globalThis as typeof globalThis & {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    }
  ).AudioContext ??
    (
      globalThis as typeof globalThis & {
        webkitAudioContext?: typeof AudioContext;
      }
    ).webkitAudioContext;

  if (globalAudioCtx && typeof blob.arrayBuffer === 'function' && blob.size <= 35 * 1024 * 1024) {
    let ctx: AudioContext | null = null;
    try {
      ctx = new globalAudioCtx();
      if (typeof ctx.decodeAudioData === 'function') {
        const arrayBuf = await blob.arrayBuffer();
        const decoded = await Promise.race([
          ctx.decodeAudioData(arrayBuf.slice(0)),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
        ]);
        if (decoded && Number.isFinite(decoded.duration)) {
          return {
            durationMs: Math.round(decoded.duration * 1000),
            waveform: computeWaveformFromAudioBuffer(decoded),
          };
        }
      }
    } catch {
      // Fallback to HTMLAudioElement metadata probing below.
    } finally {
      if (ctx && typeof ctx.close === 'function') {
        await ctx.close().catch(() => undefined);
      }
    }
  }

  // Fallback: HTMLAudioElement metadata
  if (typeof Audio !== 'undefined' && objectUrl) {
    try {
      const durationMs = await new Promise<number>((resolve) => {
        const el = new Audio();
        let settled = false;
        const finish = (ms: number) => {
          if (settled) return;
          settled = true;
          el.onloadedmetadata = null;
          el.onerror = null;
          el.src = '';
          resolve(ms);
        };
        const timer = setTimeout(() => finish(0), 1500);
        el.preload = 'metadata';
        el.onloadedmetadata = () => {
          clearTimeout(timer);
          const dur = Number.isFinite(el.duration) && el.duration > 0 ? Math.round(el.duration * 1000) : 0;
          finish(dur);
        };
        el.onerror = () => {
          clearTimeout(timer);
          finish(0);
        };
        el.src = objectUrl;
      });
      return { durationMs, waveform: fallbackWave };
    } catch {
      return { durationMs: 0, waveform: fallbackWave };
    }
  }

  return { durationMs: 0, waveform: fallbackWave };
}

function extractRuntimeConfigFromRaw(raw: unknown): Partial<RuntimeTranscriptionConfig> {
  if (!isRecord(raw)) return {};
  const result: Partial<RuntimeTranscriptionConfig> = {};

  // Nested Settings format (src/shared/types.ts)
  if (isRecord(raw.transcription)) {
    const t = raw.transcription;
    if (typeof t.sttProvider === 'string' && t.sttProvider.trim()) {
      result.sttProvider = t.sttProvider.trim();
    }
    if (typeof t.sttModel === 'string' && t.sttModel.trim()) {
      result.sttModel = t.sttModel.trim();
    }
    if (typeof t.language === 'string' && t.language.trim()) {
      result.language = t.language.trim();
    }
    if (typeof t.openaiApiKey === 'string') result.openaiApiKey = t.openaiApiKey.trim();
    if (typeof t.groqApiKey === 'string') result.groqApiKey = t.groqApiKey.trim();
    if (typeof t.deepgramApiKey === 'string') result.deepgramApiKey = t.deepgramApiKey.trim();
    if (typeof t.customEndpointUrl === 'string') {
      result.customEndpointUrl = t.customEndpointUrl.trim();
    }
  }

  if (isRecord(raw.formatting)) {
    const f = raw.formatting;
    if (typeof f.llmProvider === 'string' && f.llmProvider.trim()) {
      result.llmProvider = f.llmProvider.trim();
    }
    if (typeof f.llmModel === 'string' && f.llmModel.trim()) {
      result.llmModel = f.llmModel.trim();
    }
    if (typeof f.anthropicApiKey === 'string') result.anthropicApiKey = f.anthropicApiKey.trim();
    if (typeof f.ollamaBaseUrl === 'string' && f.ollamaBaseUrl.trim()) {
      result.ollamaBaseUrl = f.ollamaBaseUrl.trim();
    }
    if (typeof f.customLlmEndpointUrl === 'string') {
      result.customLlmEndpointUrl = f.customLlmEndpointUrl.trim();
    }
  }

  // Flat SettingsView format
  if (typeof raw.provider === 'string' && !result.sttProvider) {
    result.sttProvider = raw.provider.trim();
  }
  if (typeof raw.openaiApiKey === 'string' && !result.openaiApiKey) {
    result.openaiApiKey = raw.openaiApiKey.trim();
  }
  if (typeof raw.groqApiKey === 'string' && !result.groqApiKey) {
    result.groqApiKey = raw.groqApiKey.trim();
  }

  return result;
}

async function loadRuntimeConfig(): Promise<RuntimeTranscriptionConfig> {
  const merged: RuntimeTranscriptionConfig = { ...DEFAULT_RUNTIME_CONFIG };

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (stored) {
        Object.assign(merged, extractRuntimeConfigFromRaw(JSON.parse(stored)));
      }
    }
  } catch {
    // Ignore localStorage parse errors.
  }

  try {
    const bridge = getBridge();
    const rawSettings = bridge?.settings?.get
      ? await bridge.settings.get()
      : bridge?.invoke
        ? await bridge.invoke('settings:get')
        : null;
    if (rawSettings) {
      Object.assign(merged, extractRuntimeConfigFromRaw(rawSettings as Settings));
    }
  } catch {
    // Keep local/default config if IPC settings are unavailable.
  }

  return merged;
}

function readCallsFromStorage(): CallRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeCallRecord(item))
      .filter((item): item is CallRecord => item !== null)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

function persistCallsToStorage(calls: ReadonlyArray<CallRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    const serializable = calls.slice(0, 60).map((call) => ({
      ...call,
      // Transient blob URLs are invalid across page reloads; omit them on disk.
      audioUrl: call.audioUrl && call.audioUrl.startsWith('blob:') ? null : call.audioUrl,
      status: call.status === 'recording' || call.status === 'paused' || call.status === 'transcribing'
        ? call.segments.length > 0
          ? 'ready'
          : 'idle'
        : call.status,
    }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota / private mode errors cleanly.
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to execCommand below.
    }
  }
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      document.body.removeChild(textarea);
    }
  }
  return false;
}

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function sanitizeFileSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'call-notes';
}

/* ==========================================================================
   Cloud / Endpoint Transcription Pipeline
   ========================================================================== */

function parseOpenAiCompatibleTranscription(
  payload: unknown,
  provider: string,
  model: string,
): TranscribeCallResult {
  if (!isRecord(payload)) {
    return { text: '', provider, model };
  }

  const rawSegments = Array.isArray(payload.segments) ? payload.segments : [];
  const segments: TranscribeCallSegmentInput[] = [];
  for (const seg of rawSegments) {
    if (!isRecord(seg)) continue;
    const text = typeof seg.text === 'string' ? seg.text.trim() : '';
    if (!text) continue;
    const startSec = typeof seg.start === 'number' && Number.isFinite(seg.start) ? seg.start : 0;
    const endSec =
      typeof seg.end === 'number' && Number.isFinite(seg.end) ? seg.end : startSec + 2;
    segments.push({
      speakerName: typeof seg.speaker === 'string' ? seg.speaker : undefined,
      startMs: Math.max(0, Math.round(startSec * 1000)),
      endMs: Math.max(0, Math.round(endSec * 1000)),
      text,
    });
  }

  return {
    text: typeof payload.text === 'string' ? payload.text.trim() : undefined,
    segments: segments.length > 0 ? segments : undefined,
    language: typeof payload.language === 'string' ? payload.language : undefined,
    provider,
    model,
  };
}

function parseDeepgramTranscription(
  payload: unknown,
  model: string,
): TranscribeCallResult {
  if (!isRecord(payload)) {
    return { text: '', provider: 'deepgram', model };
  }
  const results = isRecord(payload.results) ? payload.results : null;
  if (!results) {
    return { text: '', provider: 'deepgram', model };
  }

  const utterances = Array.isArray(results.utterances) ? results.utterances : [];
  if (utterances.length > 0) {
    const segments: TranscribeCallSegmentInput[] = [];
    for (const utt of utterances) {
      if (!isRecord(utt)) continue;
      const text = typeof utt.transcript === 'string' ? utt.transcript.trim() : '';
      if (!text) continue;
      const startSec = typeof utt.start === 'number' && Number.isFinite(utt.start) ? utt.start : 0;
      const endSec =
        typeof utt.end === 'number' && Number.isFinite(utt.end) ? utt.end : startSec + 2;
      const speakerIndex =
        typeof utt.speaker === 'number' && Number.isFinite(utt.speaker) ? utt.speaker : 0;
      segments.push({
        speakerName: `Speaker ${speakerIndex + 1}`,
        startMs: Math.max(0, Math.round(startSec * 1000)),
        endMs: Math.max(0, Math.round(endSec * 1000)),
        text,
        confidence: typeof utt.confidence === 'number' ? utt.confidence : undefined,
      });
    }
    if (segments.length > 0) {
      return { segments, provider: 'deepgram', model };
    }
  }

  const channels = Array.isArray(results.channels) ? results.channels : [];
  const firstAlt =
    isRecord(channels[0]) && Array.isArray(channels[0].alternatives)
      ? channels[0].alternatives[0]
      : null;
  const transcript =
    isRecord(firstAlt) && typeof firstAlt.transcript === 'string'
      ? firstAlt.transcript.trim()
      : '';

  return { text: transcript, provider: 'deepgram', model };
}

async function transcribeWithConfiguredProvider(params: {
  blob: Blob;
  fileName: string;
  mimeType: string;
  language: string;
  config: RuntimeTranscriptionConfig;
}): Promise<TranscribeCallResult> {
  const { blob, fileName, mimeType, language, config } = params;

  if (blob.size === 0) {
    throw new Error('Audio recording is empty.');
  }

  const preferred = config.sttProvider;

  // 1. Deepgram (supports native speaker diarization)
  if (
    (preferred === 'deepgram' && config.deepgramApiKey) ||
    (!config.openaiApiKey && !config.groqApiKey && !config.customEndpointUrl && config.deepgramApiKey)
  ) {
    const model = config.sttModel || 'nova-2';
    const query = new URLSearchParams({
      model,
      smart_format: 'true',
      diarize: 'true',
      utterances: 'true',
    });
    if (language && language !== 'auto') {
      query.set('language', language);
    } else {
      query.set('detect_language', 'true');
    }

    const res = await fetch(`https://api.deepgram.com/v1/listen?${query.toString()}`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${config.deepgramApiKey}`,
        'Content-Type': mimeType || 'audio/wav',
      },
      body: blob,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Deepgram transcription failed (${res.status}): ${errText.slice(0, 160)}`);
    }
    const json = (await res.json()) as unknown;
    return parseDeepgramTranscription(json, model);
  }

  // 2. Custom HTTP endpoint (e.g. local Whisper / Open Flow server)
  if (preferred === 'custom' && config.customEndpointUrl) {
    const form = new FormData();
    form.append('file', blob, fileName || 'call.wav');
    if (config.sttModel) form.append('model', config.sttModel);
    if (language && language !== 'auto') form.append('language', language);

    const res = await fetch(config.customEndpointUrl, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Custom STT endpoint failed (${res.status}): ${errText.slice(0, 160)}`);
    }
    const json = (await res.json()) as unknown;
    return parseOpenAiCompatibleTranscription(json, 'custom', config.sttModel || 'custom');
  }

  // 3. Groq Whisper
  if (
    (preferred === 'groq' && config.groqApiKey) ||
    (!config.openaiApiKey && config.groqApiKey)
  ) {
    if (blob.size > WHISPER_CLOUD_LIMIT_BYTES) {
      throw new Error('Audio exceeds Groq 25 MB upload limit. Split or compress the file first.');
    }
    const model =
      config.sttModel && config.sttModel.includes('whisper')
        ? config.sttModel
        : 'whisper-large-v3-turbo';
    const form = new FormData();
    form.append('file', blob, fileName || 'call.wav');
    form.append('model', model);
    form.append('response_format', 'verbose_json');
    if (language && language !== 'auto') form.append('language', language);

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.groqApiKey}`,
      },
      body: form,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Groq transcription failed (${res.status}): ${errText.slice(0, 160)}`);
    }
    const json = (await res.json()) as unknown;
    return parseOpenAiCompatibleTranscription(json, 'groq', model);
  }

  // 4. OpenAI Whisper / gpt-4o-transcribe
  if (config.openaiApiKey) {
    if (blob.size > WHISPER_CLOUD_LIMIT_BYTES) {
      throw new Error('Audio exceeds OpenAI 25 MB upload limit. Split or compress the file first.');
    }
    const model = config.sttModel || 'whisper-1';
    const supportsVerbose = model === 'whisper-1';
    const form = new FormData();
    form.append('file', blob, fileName || 'call.wav');
    form.append('model', model);
    form.append('response_format', supportsVerbose ? 'verbose_json' : 'json');
    if (language && language !== 'auto') form.append('language', language);

    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.openaiApiKey}`,
      },
      body: form,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OpenAI transcription failed (${res.status}): ${errText.slice(0, 160)}`);
    }
    const json = (await res.json()) as unknown;
    return parseOpenAiCompatibleTranscription(json, 'openai', model);
  }

  throw new Error(
    'No transcription API key or custom STT endpoint configured. Add an OpenAI, Groq, or Deepgram key in Settings, or use live mic dictation & speaker notes.',
  );
}

function mergeTranscribedResultIntoCall(
  call: CallRecord,
  result: TranscribeCallResult,
): CallRecord {
  const speakers = [...call.speakers];
  const byName = new Map(speakers.map((s) => [s.name.toLowerCase(), s]));

  const ensureSpeaker = (nameRaw?: string): CallSpeaker => {
    const clean = cleanText(nameRaw);
    if (!clean) return speakers[0];
    const existing = byName.get(clean.toLowerCase());
    if (existing) return existing;
    const created: CallSpeaker = {
      id: generateId('spk'),
      name: clean,
      color: pickSpeakerColor(speakers.length),
    };
    speakers.push(created);
    byName.set(clean.toLowerCase(), created);
    return created;
  };

  if (Array.isArray(result.speakers)) {
    for (const spk of result.speakers) {
      const created = ensureSpeaker(spk.name);
      if (spk.role && !created.role) {
        created.role = spk.role;
      }
    }
  }

  let nextSegments: CallTranscriptSegment[] = [];
  if (Array.isArray(result.segments) && result.segments.length > 0) {
    nextSegments = result.segments
      .map((seg, idx): CallTranscriptSegment | null => {
        const text = seg.text.trim();
        if (!text) return null;
        const speaker = ensureSpeaker(seg.speakerName);
        const startMs =
          typeof seg.startMs === 'number' && Number.isFinite(seg.startMs) && seg.startMs >= 0
            ? seg.startMs
            : idx * 3000;
        const endMs =
          typeof seg.endMs === 'number' && Number.isFinite(seg.endMs) && seg.endMs >= startMs
            ? seg.endMs
            : startMs + 2500;
        return {
          id: generateId('seg'),
          speakerId: speaker.id,
          speakerName: speaker.name,
          startMs,
          endMs,
          text,
          confidence: seg.confidence,
        };
      })
      .filter((s): s is CallTranscriptSegment => s !== null);
  } else if (typeof result.text === 'string' && result.text.trim()) {
    const parsed = parseSpeakerTranscriptText(result.text, speakers);
    speakers.splice(0, speakers.length, ...parsed.speakers);
    nextSegments = parsed.segments;
  }

  const maxSegmentEnd =
    nextSegments.length > 0 ? Math.max(...nextSegments.map((s) => s.endMs)) : 0;

  return {
    ...call,
    status: 'ready',
    updatedAt: Date.now(),
    durationMs: Math.max(call.durationMs, maxSegmentEnd),
    language: result.language || call.language,
    sttProvider: result.provider || call.sttProvider,
    sttModel: result.model || call.sttModel,
    speakers,
    segments: nextSegments.length > 0 ? nextSegments : call.segments,
    error: null,
  };
}

/* ==========================================================================
   Inline SF-Symbols-style SVG Icons (zero external icon dependency)
   ========================================================================== */

function PhoneIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.2 3.5h2.6a1 1 0 01.98.8l.55 2.75a1 1 0 01-.28.9L6.7 9.3a11.2 11.2 0 004 4l1.35-1.35a1 1 0 01.9-.28l2.75.55a1 1 0 01.8.98v2.6a1.2 1.2 0 01-1.2 1.2C8.9 17 3 11.1 3 4.7a1.2 1.2 0 011.2-1.2z"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MicIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="7.25" y="2.75" width="5.5" height="9.25" rx="2.75" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M4.5 9.75a5.5 5.5 0 0011 0M10 15.25v2.25M7.25 17.5h5.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function StopIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="3.5" y="3.5" width="9" height="9" rx="1.8" />
    </svg>
  );
}

function PlayIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M4.5 3.15a.65.65 0 01.98-.56l7.5 4.85a.65.65 0 010 1.12l-7.5 4.85a.65.65 0 01-.98-.56V3.15z" />
    </svg>
  );
}

function PauseIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="4" y="3" width="2.75" height="10" rx="0.9" />
      <rect x="9.25" y="3" width="2.75" height="10" rx="0.9" />
    </svg>
  );
}

function UploadIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 10.75V3m0 0L5.25 5.75M8 3l2.75 2.75M3 12.75h10"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DownloadIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2.5v7.25m0 0L5.25 7m2.75 2.75L10.75 7M3 12.75h10"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CopyIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8.5" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10.5 5.5V3.6A1.6 1.6 0 008.9 2H3.6A1.6 1.6 0 002 3.6v6.3a1.6 1.6 0 001.6 1.6h1.9"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.2 8.4l3.1 3.1 6.5-6.8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.75 4.25h10.5M6 4.25V2.9c0-.5.4-.9.9-.9h2.2c.5 0 .9.4.9.9v1.35M4.25 4.25l.65 8.5c.05.7.63 1.25 1.34 1.25h3.52c.71 0 1.29-.55 1.34-1.25l.65-8.5"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SearchIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.65" />
      <path d="M13.2 13.2L17 17" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

function SparkleIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2l1.25 3.25L12.5 6.5 9.25 7.75 8 11 6.75 7.75 3.5 6.5l3.25-1.25L8 2z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 11.25v2.5M11.25 12.5h2.5"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlusIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

function UsersIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="6" cy="5.2" r="2.2" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M2.2 13c.4-2.1 1.9-3.2 3.8-3.2s3.4 1.1 3.8 3.2"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <circle cx="11.4" cy="5.8" r="1.7" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M10.8 10.1c1.3.2 2.4 1.1 2.8 2.9"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function NoteIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2.75" y="2.25" width="10.5" height="11.5" rx="1.8" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M5.25 5.5h5.5M5.25 8h5.5M5.25 10.5h3.5"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* ==========================================================================
   Main CallsView Component
   ========================================================================== */

export function CallsView({
  calls: controlledCalls,
  initialCalls,
  initialSelectedId = null,
  autoTranscribeOnStop = true,
  autoTranscribeOnUpload = true,
  onStartCall,
  onStopCall,
  onUploadAudio,
  onTranscribe,
  onGenerateNotes,
  onSaveCall,
  onDeleteCall,
  onExportCall,
  className,
}: CallsViewProps): React.ReactElement {
  const isControlled = controlledCalls !== undefined;
  const uploadInputId = useId();
  const titleInputId = useId();

  const [internalCalls, setInternalCalls] = useState<CallRecord[]>(() => {
    if (controlledCalls !== undefined) return [];
    const stored = readCallsFromStorage();
    if (stored.length > 0) return stored;
    if (initialCalls && initialCalls.length > 0) {
      return initialCalls
        .map((c) => normalizeCallRecord(c))
        .filter((c): c is CallRecord => c !== null)
        .sort((a, b) => b.createdAt - a.createdAt);
    }
    return [];
  });

  const normalizedControlledCalls = useMemo(() => {
    if (!controlledCalls) return [];
    return controlledCalls
      .map((c) => normalizeCallRecord(c))
      .filter((c): c is CallRecord => c !== null);
  }, [controlledCalls]);

  const calls = isControlled ? normalizedControlledCalls : internalCalls;

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialSelectedId) return initialSelectedId;
    return calls[0]?.id ?? null;
  });

  // Filters & workspace UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<CallsFilterTab>('all');
  const [layoutMode, setLayoutMode] = useState<CallWorkspaceLayout>('split');
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [speakerFilterId, setSpeakerFilterId] = useState<string>('all');
  const [noteFilterSpeakerId, setNoteFilterSpeakerId] = useState<string>('all');
  const [noteFilterCategory, setNoteFilterCategory] = useState<CallNoteCategory | 'all'>('all');

  // Audio device & transcription language
  const [devices, setDevices] = useState<AudioInputDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('auto');
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimeTranscriptionConfig>(
    DEFAULT_RUNTIME_CONFIG,
  );

  // Live call recording state
  const [activeRecordingCallId, setActiveRecordingCallId] = useState<string | null>(null);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);
  const [liveWaveform, setLiveWaveform] = useState<number[]>(() =>
    new Array(24).fill(0.12),
  );
  const [liveSpeakerId, setLiveSpeakerId] = useState<string>('spk-1');
  const [interimTranscript, setInterimTranscript] = useState('');

  // Upload & Drag state
  const [isDragOver, setIsDragOver] = useState(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackCurrentMs, setPlaybackCurrentMs] = useState(0);
  const [playbackDurationMs, setPlaybackDurationMs] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  // Inline editing & composer state
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [editingSegmentText, setEditingSegmentText] = useState('');
  const [editingSegmentNote, setEditingSegmentNote] = useState('');
  const [newLineSpeakerId, setNewLineSpeakerId] = useState<string>('spk-1');
  const [newLineText, setNewLineText] = useState('');

  const [newSpeakerName, setNewSpeakerName] = useState('');
  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);
  const [editingSpeakerName, setEditingSpeakerName] = useState('');

  const [noteSpeakerId, setNoteSpeakerId] = useState<string>('general');
  const [noteCategory, setNoteCategory] = useState<CallNoteCategory>('note');
  const [noteContent, setNoteContent] = useState('');
  const [stampCurrentTime, setStampCurrentTime] = useState(true);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importRawText, setImportRawText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Mutable refs for async safety & cleanup
  const isMountedRef = useRef(true);
  const callsRef = useRef(calls);
  callsRef.current = calls;

  const recorderRef = useRef<AudioRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const blobByCallIdRef = useRef<Map<string, Blob>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const activeRecordingIdRef = useRef<string | null>(null);
  const liveSpeakerIdRef = useRef<string>(liveSpeakerId);
  liveSpeakerIdRef.current = liveSpeakerId;
  const recordingStartEpochRef = useRef<number | null>(null);
  const accumulatedElapsedRef = useRef<number>(0);
  const isRecordingPausedRef = useRef<boolean>(false);
  isRecordingPausedRef.current = isRecordingPaused;
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const showToast = useCallback((kind: ToastState['kind'], text: string) => {
    if (!isMountedRef.current) return;
    const id = Date.now();
    setToast({ id, kind, text });
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) {
          setToast((curr) => (curr?.id === id ? null : curr));
        }
      }, 4500);
    }
  }, []);

  const commitCalls = useCallback(
    (updater: (prev: CallRecord[]) => CallRecord[], changedCall?: CallRecord) => {
      if (!isControlled) {
        const next = updater(callsRef.current);
        callsRef.current = next;
        setInternalCalls(next);
        persistCallsToStorage(next);
      }
      if (changedCall && onSaveCall) {
        void Promise.resolve(onSaveCall(changedCall)).catch(() => undefined);
      }
    },
    [isControlled, onSaveCall],
  );

  const updateSingleCall = useCallback(
    (callId: string, transform: (call: CallRecord) => CallRecord) => {
      let updatedRecord: CallRecord | undefined;
      if (isControlled) {
        const current = callsRef.current.find((c) => c.id === callId);
        if (current) {
          updatedRecord = transform(current);
          if (onSaveCall) {
            void Promise.resolve(onSaveCall(updatedRecord)).catch(() => undefined);
          }
        }
        return updatedRecord;
      }

      const next = callsRef.current.map((c) => {
        if (c.id !== callId) return c;
        updatedRecord = transform(c);
        return updatedRecord;
      });
      callsRef.current = next;
      setInternalCalls(next);
      persistCallsToStorage(next);
      if (updatedRecord && onSaveCall) {
        void Promise.resolve(onSaveCall(updatedRecord)).catch(() => undefined);
      }
      return updatedRecord;
    },
    [isControlled, onSaveCall],
  );

  // Initial load: runtime settings & audio devices
  useEffect(() => {
    isMountedRef.current = true;
    void loadRuntimeConfig().then((cfg) => {
      if (!isMountedRef.current) return;
      setRuntimeConfig(cfg);
      if (cfg.language) setSelectedLanguage(cfg.language);
    });

    const loadDevices = async () => {
      try {
        const bridge = getBridge();
        if (bridge?.audio?.listDevices) {
          const bridgeDevs = await bridge.audio.listDevices();
          if (isMountedRef.current && Array.isArray(bridgeDevs) && bridgeDevs.length > 0) {
            setDevices(
              bridgeDevs.map((d) => ({
                deviceId: d.deviceId,
                label: d.label,
                groupId: '',
                isDefault: Boolean(d.isDefault),
              })),
            );
            return;
          }
        }
        const mediaDevs = await listAudioInputDevices().catch(() => []);
        if (isMountedRef.current && mediaDevs.length > 0) {
          setDevices(mediaDevs);
        }
      } catch {
        // Safe fallback when mediaDevices is unavailable.
      }
    };
    void loadDevices();

    const bridge = getBridge();
    const unsubSettings = bridge?.events?.onSettingsChanged?.((raw) => {
      const patch = extractRuntimeConfigFromRaw(raw);
      if (isMountedRef.current) {
        setRuntimeConfig((prev) => ({ ...prev, ...patch }));
      }
    });

    return () => {
      isMountedRef.current = false;
      if (typeof unsubSettings === 'function') {
        unsubSettings();
      }
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
      if (copyTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(copyTimerRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors.
        }
        recognitionRef.current = null;
      }
      if (recorderRef.current) {
        void recorderRef.current.cancel().catch(() => undefined);
        recorderRef.current = null;
      }
      for (const url of objectUrlsRef.current) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore revoke errors.
        }
      }
      objectUrlsRef.current.clear();
    };
  }, []);

  // Keep selectedId valid when calls list changes
  useEffect(() => {
    if (calls.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !calls.some((c) => c.id === selectedId)) {
      setSelectedId(calls[0].id);
    }
  }, [calls, selectedId]);

  const selectedCall = useMemo(
    () => calls.find((c) => c.id === selectedId) ?? null,
    [calls, selectedId],
  );

  // Reset per-call UI state when switching calls
  useEffect(() => {
    setIsPlaying(false);
    setPlaybackCurrentMs(0);
    setPlaybackDurationMs(selectedCall?.durationMs ?? 0);
    setEditingSegmentId(null);
    setTranscriptSearch('');
    setSpeakerFilterId('all');
    setNoteFilterSpeakerId('all');
    setNoteFilterCategory('all');
    setConfirmDeleteId(null);
    if (selectedCall && selectedCall.speakers.length > 0) {
      setNewLineSpeakerId(selectedCall.speakers[0].id);
      if (activeRecordingIdRef.current !== selectedCall.id) {
        setLiveSpeakerId(selectedCall.speakers[0].id);
      }
    }
  }, [selectedCall?.id]);

  // Live recording timer ticker
  useEffect(() => {
    if (!activeRecordingCallId || isRecordingPaused) {
      return;
    }
    const interval = window.setInterval(() => {
      if (recordingStartEpochRef.current !== null) {
        const elapsed =
          accumulatedElapsedRef.current + (Date.now() - recordingStartEpochRef.current);
        setRecordingElapsedMs(elapsed);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [activeRecordingCallId, isRecordingPaused]);

  /* ========================================================================
     Transcription Runner (Shared for Live Stop, Upload, & Manual Retry)
     ======================================================================== */

  const runTranscriptionForCall = useCallback(
    async (callId: string, explicitBlob?: Blob | null, fallbackCall?: CallRecord) => {
      const target = callsRef.current.find((c) => c.id === callId) ?? fallbackCall;
      if (!target) return;

      const audioBlob = explicitBlob ?? blobByCallIdRef.current.get(callId) ?? null;

      updateSingleCall(callId, (curr) => ({
        ...curr,
        status: 'transcribing',
        error: null,
        updatedAt: Date.now(),
      }));

      try {
        let result: TranscribeCallResult | null | void = null;

        if (onTranscribe) {
          result = await onTranscribe({
            call: target,
            audioBlob,
            fileName: target.fileName || `${sanitizeFileSlug(target.title)}.wav`,
            mimeType: target.audioMimeType || audioBlob?.type || 'audio/wav',
            language: target.language || selectedLanguage,
          });
        } else if (audioBlob) {
          const latestCfg = await loadRuntimeConfig();
          if (isMountedRef.current) {
            setRuntimeConfig(latestCfg);
          }
          result = await transcribeWithConfiguredProvider({
            blob: audioBlob,
            fileName: target.fileName || `${sanitizeFileSlug(target.title)}.wav`,
            mimeType: target.audioMimeType || audioBlob.type || 'audio/wav',
            language: target.language || selectedLanguage,
            config: latestCfg,
          });
        } else {
          throw new Error(
            'Audio buffer is no longer in memory (re-upload the file or record a new call to re-transcribe).',
          );
        }

        if (!isMountedRef.current) return;

        if (result && (result.text || (result.segments && result.segments.length > 0))) {
          updateSingleCall(callId, (curr) => mergeTranscribedResultIntoCall(curr, result));
          showToast('success', 'Call transcribed cleanly.');
        } else {
          updateSingleCall(callId, (curr) => ({
            ...curr,
            status: 'ready',
            updatedAt: Date.now(),
            error: null,
          }));
          showToast('info', 'Transcription finished with no new speech segments.');
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        const message = err instanceof Error ? err.message : 'Transcription failed.';
        const currentCall = callsRef.current.find((c) => c.id === callId);
        const hasLiveSegments = Boolean(currentCall && currentCall.segments.length > 0);
        updateSingleCall(callId, (curr) => ({
          ...curr,
          status: hasLiveSegments ? 'ready' : 'error',
          error: message,
          updatedAt: Date.now(),
        }));
        showToast(hasLiveSegments ? 'info' : 'error', message);
      }
    },
    [onTranscribe, selectedLanguage, showToast, updateSingleCall],
  );

  /* ========================================================================
     Live Speech Recognition Helper (Best-effort live captions during call)
     ======================================================================== */

  const startLiveSpeechRecognition = useCallback(
    (callId: string, language: string) => {
      const win = getBridgeWindow();
      const SpeechRec = win?.SpeechRecognition ?? win?.webkitSpeechRecognition;
      if (!SpeechRec) return;

      try {
        const recognition = new SpeechRec();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang =
          language && language !== 'auto' ? language : navigator.language || 'en-US';

        recognition.onresult = (event) => {
          if (!isMountedRef.current || activeRecordingIdRef.current !== callId) return;
          let interim = '';
          const finalized: Array<{ text: string; confidence?: number }> = [];

          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const res = event.results[i];
            const alt = res[0];
            const text = alt?.transcript ?? '';
            if (!text.trim()) continue;
            if (res.isFinal) {
              finalized.push({ text: text.trim(), confidence: alt?.confidence });
            } else {
              interim += text;
            }
          }

          setInterimTranscript(interim.trim());

          if (finalized.length > 0) {
            const elapsedNow =
              recordingStartEpochRef.current !== null
                ? accumulatedElapsedRef.current + (Date.now() - recordingStartEpochRef.current)
                : accumulatedElapsedRef.current;

            updateSingleCall(callId, (curr) => {
              const activeSpk =
                curr.speakers.find((s) => s.id === liveSpeakerIdRef.current) ?? curr.speakers[0];
              const added: CallTranscriptSegment[] = finalized.map((item, idx) => {
                const approxDur = Math.max(1200, item.text.split(/\s+/).length * 360);
                const startMs = Math.max(0, elapsedNow - approxDur + idx * 200);
                return {
                  id: generateId('seg'),
                  speakerId: activeSpk.id,
                  speakerName: activeSpk.name,
                  startMs,
                  endMs: Math.max(startMs + 600, elapsedNow),
                  text: item.text,
                  confidence: item.confidence,
                };
              });
              return {
                ...curr,
                segments: [...curr.segments, ...added],
                updatedAt: Date.now(),
              };
            });
          }
        };

        recognition.onerror = () => {
          // SpeechRecognition may fail offline; AudioRecorder still captures WAV cleanly.
        };

        recognition.onend = () => {
          if (
            isMountedRef.current &&
            activeRecordingIdRef.current === callId &&
            !isRecordingPausedRef.current
          ) {
            setInterimTranscript('');
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        recognitionRef.current = null;
      }
    },
    [updateSingleCall],
  );

  /* ========================================================================
     Start / Pause / Resume / Stop Live Call Recording
     ======================================================================== */

  const handleStartCall = useCallback(async () => {
    if (activeRecordingCallId) return;

    const now = Date.now();
    const callId = generateId('call');
    const defaultTitle = `Call — ${new Date(now).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })}`;
    const speakers = createDefaultSpeakers();

    const newCall: CallRecord = {
      id: callId,
      title: defaultTitle,
      source: 'live',
      status: 'recording',
      createdAt: now,
      updatedAt: now,
      durationMs: 0,
      audioUrl: null,
      audioMimeType: 'audio/wav',
      fileName: `${sanitizeFileSlug(defaultTitle)}.wav`,
      fileSizeBytes: null,
      waveform: new Array(DEFAULT_WAVEFORM_BARS).fill(0.14),
      language: selectedLanguage,
      sttProvider: null,
      sttModel: null,
      speakers,
      segments: [],
      speakerNotes: [],
      summaryNotes: '',
      error: null,
    };

    activeRecordingIdRef.current = callId;
    recordingStartEpochRef.current = now;
    accumulatedElapsedRef.current = 0;
    setActiveRecordingCallId(callId);
    setIsRecordingPaused(false);
    setRecordingElapsedMs(0);
    setLiveSpeakerId(speakers[0].id);
    setInterimTranscript('');
    setSelectedId(callId);

    commitCalls((prev) => [newCall, ...prev], newCall);

    if (onStartCall) {
      try {
        await onStartCall({
          callId,
          title: defaultTitle,
          deviceId: selectedDeviceId || undefined,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start call.';
        updateSingleCall(callId, (curr) => ({ ...curr, status: 'error', error: msg }));
        activeRecordingIdRef.current = null;
        setActiveRecordingCallId(null);
        showToast('error', msg);
        return;
      }
    }

    // Start AudioRecorder when mediaDevices is available
    const hasMediaRecorderEnv =
      typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

    if (hasMediaRecorderEnv) {
      try {
        const recorder = createAudioRecorder({
          format: 'wav',
          sampleRate: 16000,
          channelCount: 1,
          deviceId: selectedDeviceId || undefined,
          waveformBars: 24,
          onLevel: (level: WaveformLevel) => {
            if (!isMountedRef.current || activeRecordingIdRef.current !== callId) return;
            setLiveWaveform(level.bars);
          },
          onError: (recErr: AudioRecorderError) => {
            if (!isMountedRef.current) return;
            showToast('error', recErr.message);
          },
          onTrackEnded: () => {
            if (!isMountedRef.current) return;
            showToast('info', 'Microphone input disconnected.');
          },
        });
        recorderRef.current = recorder;
        await recorder.start();
      } catch (err) {
        recorderRef.current = null;
        const msg =
          err instanceof Error
            ? err.message
            : 'Microphone unavailable — you can still take live speaker notes.';
        if (!onStartCall) {
          showToast('info', `${msg} Recording timer & speaker notes remain active.`);
        }
      }
    } else if (!onStartCall) {
      showToast(
        'info',
        'Microphone capture unavailable in this environment — speaker notes & timer remain active.',
      );
    }

    startLiveSpeechRecognition(callId, selectedLanguage);
  }, [
    activeRecordingCallId,
    commitCalls,
    onStartCall,
    selectedDeviceId,
    selectedLanguage,
    showToast,
    startLiveSpeechRecognition,
    updateSingleCall,
  ]);

  const handleTogglePauseCall = useCallback(async () => {
    const callId = activeRecordingIdRef.current;
    if (!callId) return;

    if (!isRecordingPaused) {
      if (recordingStartEpochRef.current !== null) {
        accumulatedElapsedRef.current += Date.now() - recordingStartEpochRef.current;
        recordingStartEpochRef.current = null;
      }
      setIsRecordingPaused(true);
      setRecordingElapsedMs(accumulatedElapsedRef.current);
      if (recorderRef.current && recorderRef.current.getState() === 'recording') {
        try {
          recorderRef.current.pause();
        } catch {
          // Ignore pause errors if recorder already transitioned.
        }
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors.
        }
        recognitionRef.current = null;
      }
      updateSingleCall(callId, (curr) => ({
        ...curr,
        status: 'paused',
        durationMs: accumulatedElapsedRef.current,
        updatedAt: Date.now(),
      }));
    } else {
      recordingStartEpochRef.current = Date.now();
      setIsRecordingPaused(false);
      if (recorderRef.current && recorderRef.current.getState() === 'paused') {
        try {
          recorderRef.current.resume();
        } catch {
          // Ignore resume errors if recorder already transitioned.
        }
      }
      const current = callsRef.current.find((c) => c.id === callId);
      startLiveSpeechRecognition(callId, current?.language || selectedLanguage);
      updateSingleCall(callId, (curr) => ({
        ...curr,
        status: 'recording',
        updatedAt: Date.now(),
      }));
    }
  }, [isRecordingPaused, selectedLanguage, startLiveSpeechRecognition, updateSingleCall]);

  const handleStopCall = useCallback(async () => {
    const callId = activeRecordingIdRef.current;
    if (!callId) return;

    if (recordingStartEpochRef.current !== null) {
      accumulatedElapsedRef.current += Date.now() - recordingStartEpochRef.current;
      recordingStartEpochRef.current = null;
    }
    const finalElapsedMs = Math.max(accumulatedElapsedRef.current, recordingElapsedMs);

    activeRecordingIdRef.current = null;
    setActiveRecordingCallId(null);
    setIsRecordingPaused(false);
    setInterimTranscript('');

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors.
      }
      recognitionRef.current = null;
    }

    let recordedResult: AudioRecordingResult | null = null;
    if (recorderRef.current) {
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (rec.getState() === 'recording' || rec.getState() === 'paused') {
        recordedResult = await rec.stop().catch(() => null);
      } else {
        await rec.cancel().catch(() => undefined);
      }
    }

    const audioBlob = recordedResult?.blob ?? null;
    const totalDurationMs = Math.max(finalElapsedMs, recordedResult?.durationMs ?? 0);
    let nextAudioUrl: string | null = null;
    let nextWaveform = createFallbackWaveform(callId);

    if (audioBlob && audioBlob.size > 0 && typeof URL !== 'undefined') {
      blobByCallIdRef.current.set(callId, audioBlob);
      nextAudioUrl = URL.createObjectURL(audioBlob);
      objectUrlsRef.current.add(nextAudioUrl);
      const probed = await probeAudioFileMetadata(audioBlob, nextAudioUrl).catch(() => null);
      if (probed && probed.waveform.length > 0) {
        nextWaveform = probed.waveform;
      }
    }

    if (onStopCall) {
      await Promise.resolve(
        onStopCall({ callId, blob: audioBlob, durationMs: totalDurationMs }),
      ).catch(() => undefined);
    }

    if (!isMountedRef.current) return;

    updateSingleCall(callId, (curr) => ({
      ...curr,
      status: 'ready',
      durationMs: totalDurationMs,
      audioUrl: nextAudioUrl ?? curr.audioUrl,
      audioMimeType: recordedResult?.mimeType ?? curr.audioMimeType,
      fileSizeBytes: audioBlob ? audioBlob.size : curr.fileSizeBytes,
      waveform: nextWaveform,
      updatedAt: Date.now(),
    }));

    if (autoTranscribeOnStop && (audioBlob || onTranscribe)) {
      const current = callsRef.current.find((c) => c.id === callId);
      const hasAnyAudioOrHook = Boolean((audioBlob && audioBlob.size > 0) || onTranscribe);
      if (hasAnyAudioOrHook && current) {
        const cfg = await loadRuntimeConfig();
        const hasCloudCreds = Boolean(
          cfg.openaiApiKey || cfg.groqApiKey || cfg.deepgramApiKey || cfg.customEndpointUrl,
        );
        // Only auto-trigger HTTP transcription when custom hook or credentials exist,
        // so offline live-dictated calls stay clean without spurious error banners.
        if (onTranscribe || hasCloudCreds) {
          await runTranscriptionForCall(callId, audioBlob);
        }
      }
    }
  }, [
    autoTranscribeOnStop,
    onStopCall,
    onTranscribe,
    recordingElapsedMs,
    runTranscriptionForCall,
    updateSingleCall,
  ]);

  /* ========================================================================
     Upload Audio Files
     ======================================================================== */

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      for (const file of files) {
        if (!isSupportedAudioFile(file)) {
          showToast(
            'error',
            `Unsupported file "${file.name}". Please upload WAV, MP3, M4A, OGG, FLAC, or WebM audio.`,
          );
          continue;
        }
        if (file.size === 0) {
          showToast('error', `"${file.name}" is empty (0 bytes).`);
          continue;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
          showToast('error', `"${file.name}" exceeds the 100 MB upload limit.`);
          continue;
        }

        const callId = generateId('call');
        const now = Date.now();
        const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Call';
        const objectUrl =
          typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
            ? URL.createObjectURL(file)
            : null;
        if (objectUrl) {
          objectUrlsRef.current.add(objectUrl);
        }
        blobByCallIdRef.current.set(callId, file);

        const baseCall: CallRecord = {
          id: callId,
          title: cleanTitle,
          source: 'upload',
          status: autoTranscribeOnUpload ? 'transcribing' : 'ready',
          createdAt: now,
          updatedAt: now,
          durationMs: 0,
          audioUrl: objectUrl,
          audioMimeType: file.type || 'audio/mpeg',
          fileName: file.name,
          fileSizeBytes: file.size,
          waveform: createFallbackWaveform(file.name),
          language: selectedLanguage,
          sttProvider: null,
          sttModel: null,
          speakers: createDefaultSpeakers(),
          segments: [],
          speakerNotes: [],
          summaryNotes: '',
          error: null,
        };

        let finalInitial = baseCall;
        if (onUploadAudio) {
          try {
            const patch = await onUploadAudio(file, baseCall);
            if (patch && isRecord(patch)) {
              const merged = normalizeCallRecord({ ...baseCall, ...patch, id: callId });
              if (merged) finalInitial = merged;
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Upload processing failed.';
            finalInitial = { ...baseCall, status: 'error', error: msg };
          }
        }

        commitCalls((prev) => [finalInitial, ...prev], finalInitial);
        setSelectedId(callId);

        // Probe real audio duration and waveform peaks asynchronously without blocking UI/transcription.
        void probeAudioFileMetadata(file, objectUrl ?? '')
          .then((meta) => {
            if (!isMountedRef.current) return;
            if (meta.durationMs > 0 || meta.waveform.length > 0) {
              updateSingleCall(callId, (curr) => ({
                ...curr,
                durationMs: Math.max(curr.durationMs, meta.durationMs),
                waveform: meta.waveform.length > 0 ? meta.waveform : curr.waveform,
              }));
            }
          })
          .catch(() => undefined);

        if (autoTranscribeOnUpload && finalInitial.status !== 'error') {
          await runTranscriptionForCall(callId, file, finalInitial);
        }
      }
    },
    [
      autoTranscribeOnUpload,
      commitCalls,
      onUploadAudio,
      runTranscriptionForCall,
      selectedLanguage,
      showToast,
      updateSingleCall,
    ],
  );

  const handleFileInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      if (event.target.files && event.target.files.length > 0) {
        void handleUploadFiles(event.target.files);
      }
      event.target.value = '';
    },
    [handleUploadFiles],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragOver(false);
      if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
        void handleUploadFiles(event.dataTransfer.files);
      }
    },
    [handleUploadFiles],
  );

  /* ========================================================================
     Audio Playback Controls
     ======================================================================== */

  const seekAudioTo = useCallback(
    (targetMs: number) => {
      const clamped = Math.max(0, targetMs);
      setPlaybackCurrentMs(clamped);
      const el = audioElRef.current;
      if (el) {
        try {
          el.currentTime = clamped / 1000;
          if (!isPlaying && selectedCall?.audioUrl) {
            void el.play().then(() => setIsPlaying(true)).catch(() => undefined);
          }
        } catch {
          // Ignore seek errors on unloaded media.
        }
      }
    },
    [isPlaying, selectedCall?.audioUrl],
  );

  const togglePlayback = useCallback(() => {
    const el = audioElRef.current;
    if (!el || !selectedCall?.audioUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.playbackRate = playbackRate;
      void el
        .play()
        .then(() => {
          if (isMountedRef.current) setIsPlaying(true);
        })
        .catch(() => {
          showToast('error', 'Unable to play this audio format in the current window.');
        });
    }
  }, [isPlaying, playbackRate, selectedCall?.audioUrl, showToast]);

  const cyclePlaybackRate = useCallback(() => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate as (typeof PLAYBACK_RATES)[number]);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
    if (audioElRef.current) {
      audioElRef.current.playbackRate = next;
    }
  }, [playbackRate]);

  /* ========================================================================
     Speakers, Transcript Segments & Speaker Notes Actions
     ======================================================================== */

  const handleAddSpeaker = useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault();
      if (!selectedCall) return;
      const trimmed = newSpeakerName.trim();
      const name = trimmed || `Speaker ${selectedCall.speakers.length + 1}`;
      if (selectedCall.speakers.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
        showToast('info', `Speaker "${name}" is already in this call.`);
        return;
      }
      const created: CallSpeaker = {
        id: generateId('spk'),
        name,
        color: pickSpeakerColor(selectedCall.speakers.length),
      };
      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        speakers: [...curr.speakers, created],
        updatedAt: Date.now(),
      }));
      setNewSpeakerName('');
      if (activeRecordingCallId === selectedCall.id) {
        setLiveSpeakerId(created.id);
      }
    },
    [activeRecordingCallId, newSpeakerName, selectedCall, showToast, updateSingleCall],
  );

  const handleSaveSpeakerRename = useCallback(
    (speakerId: string) => {
      if (!selectedCall) return;
      const trimmed = editingSpeakerName.trim();
      setEditingSpeakerId(null);
      if (!trimmed) return;

      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        speakers: curr.speakers.map((s) => (s.id === speakerId ? { ...s, name: trimmed } : s)),
        segments: curr.segments.map((seg) =>
          seg.speakerId === speakerId ? { ...seg, speakerName: trimmed } : seg,
        ),
        speakerNotes: curr.speakerNotes.map((note) =>
          note.speakerId === speakerId ? { ...note, speakerName: trimmed } : note,
        ),
        updatedAt: Date.now(),
      }));
    },
    [editingSpeakerName, selectedCall, updateSingleCall],
  );

  const handleChangeSegmentSpeaker = useCallback(
    (segmentId: string, nextSpeakerId: string) => {
      if (!selectedCall) return;
      const targetSpeaker = selectedCall.speakers.find((s) => s.id === nextSpeakerId);
      if (!targetSpeaker) return;
      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        segments: curr.segments.map((seg) =>
          seg.id === segmentId
            ? { ...seg, speakerId: targetSpeaker.id, speakerName: targetSpeaker.name, edited: true }
            : seg,
        ),
        updatedAt: Date.now(),
      }));
    },
    [selectedCall, updateSingleCall],
  );

  const handleSaveSegmentEdit = useCallback(
    (segmentId: string) => {
      if (!selectedCall) return;
      const text = editingSegmentText.trim();
      const note = editingSegmentNote.trim();
      setEditingSegmentId(null);
      if (!text) return;

      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        segments: curr.segments.map((seg) =>
          seg.id === segmentId
            ? { ...seg, text, note: note || undefined, edited: true }
            : seg,
        ),
        updatedAt: Date.now(),
      }));
    },
    [editingSegmentNote, editingSegmentText, selectedCall, updateSingleCall],
  );

  const handleDeleteSegment = useCallback(
    (segmentId: string) => {
      if (!selectedCall) return;
      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        segments: curr.segments.filter((seg) => seg.id !== segmentId),
        updatedAt: Date.now(),
      }));
    },
    [selectedCall, updateSingleCall],
  );

  const handleAddManualSegment = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!selectedCall) return;
      const text = newLineText.trim();
      if (!text) return;

      const spk =
        selectedCall.speakers.find((s) => s.id === newLineSpeakerId) ?? selectedCall.speakers[0];
      const lastEnd =
        selectedCall.segments.length > 0
          ? selectedCall.segments[selectedCall.segments.length - 1].endMs
          : 0;
      const startMs =
        activeRecordingCallId === selectedCall.id
          ? recordingElapsedMs
          : playbackCurrentMs > 0
            ? playbackCurrentMs
            : lastEnd;
      const endMs = startMs + Math.max(2000, text.split(/\s+/).length * 380);

      const segment: CallTranscriptSegment = {
        id: generateId('seg'),
        speakerId: spk.id,
        speakerName: spk.name,
        startMs,
        endMs,
        text,
        edited: true,
      };

      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        status: curr.status === 'idle' ? 'ready' : curr.status,
        segments: [...curr.segments, segment],
        durationMs: Math.max(curr.durationMs, endMs),
        updatedAt: Date.now(),
      }));
      setNewLineText('');
    },
    [
      activeRecordingCallId,
      newLineSpeakerId,
      newLineText,
      playbackCurrentMs,
      recordingElapsedMs,
      selectedCall,
      updateSingleCall,
    ],
  );

  const handleAddSpeakerNote = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!selectedCall) return;
      const content = noteContent.trim();
      if (!content) return;

      const speaker =
        noteSpeakerId === 'general'
          ? null
          : selectedCall.speakers.find((s) => s.id === noteSpeakerId) ?? null;

      let timestampMs: number | undefined;
      if (stampCurrentTime) {
        if (activeRecordingCallId === selectedCall.id) {
          timestampMs = recordingElapsedMs;
        } else if (playbackCurrentMs > 0) {
          timestampMs = playbackCurrentMs;
        }
      }

      const now = Date.now();
      const created: CallSpeakerNote = {
        id: generateId('note'),
        speakerId: speaker ? speaker.id : null,
        speakerName: speaker ? speaker.name : 'General',
        category: noteCategory,
        content,
        timestampMs,
        completed: noteCategory === 'action' ? false : undefined,
        createdAt: now,
        updatedAt: now,
      };

      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        speakerNotes: [created, ...curr.speakerNotes],
        updatedAt: now,
      }));
      setNoteContent('');
    },
    [
      activeRecordingCallId,
      noteCategory,
      noteContent,
      noteSpeakerId,
      playbackCurrentMs,
      recordingElapsedMs,
      selectedCall,
      stampCurrentTime,
      updateSingleCall,
    ],
  );

  const handleToggleNoteComplete = useCallback(
    (noteId: string) => {
      if (!selectedCall) return;
      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        speakerNotes: curr.speakerNotes.map((n) =>
          n.id === noteId ? { ...n, completed: !n.completed, updatedAt: Date.now() } : n,
        ),
        updatedAt: Date.now(),
      }));
    },
    [selectedCall, updateSingleCall],
  );

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      if (!selectedCall) return;
      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        speakerNotes: curr.speakerNotes.filter((n) => n.id !== noteId),
        updatedAt: Date.now(),
      }));
    },
    [selectedCall, updateSingleCall],
  );

  const handleGenerateNotesSummary = useCallback(async () => {
    if (!selectedCall) return;
    try {
      if (onGenerateNotes) {
        const res = await onGenerateNotes(selectedCall);
        if (typeof res === 'string' && res.trim()) {
          updateSingleCall(selectedCall.id, (curr) => ({
            ...curr,
            summaryNotes: res.trim(),
            updatedAt: Date.now(),
          }));
          showToast('success', 'Speaker notes summary generated.');
          return;
        }
        if (Array.isArray(res) && res.length > 0) {
          updateSingleCall(selectedCall.id, (curr) => ({
            ...curr,
            speakerNotes: [...res, ...curr.speakerNotes],
            updatedAt: Date.now(),
          }));
          showToast('success', `Added ${res.length} generated speaker notes.`);
          return;
        }
      }

      const generated = buildSpeakerNotesSummary(selectedCall);
      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        summaryNotes: generated,
        updatedAt: Date.now(),
      }));
      showToast('success', 'Compiled speaker notes summary from transcript & notes.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to generate summary.');
    }
  }, [onGenerateNotes, selectedCall, showToast, updateSingleCall]);

  const handleImportTranscriptSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!selectedCall) return;
      const trimmed = importRawText.trim();
      if (!trimmed) return;

      const parsed = parseSpeakerTranscriptText(trimmed, selectedCall.speakers);
      if (parsed.segments.length === 0) {
        showToast('error', 'No transcript lines detected.');
        return;
      }

      const maxEnd = Math.max(...parsed.segments.map((s) => s.endMs));
      updateSingleCall(selectedCall.id, (curr) => ({
        ...curr,
        status: 'ready',
        speakers: parsed.speakers,
        segments: [...curr.segments, ...parsed.segments],
        durationMs: Math.max(curr.durationMs, maxEnd),
        error: null,
        updatedAt: Date.now(),
      }));
      setImportRawText('');
      setImportModalOpen(false);
      showToast('success', `Imported ${parsed.segments.length} transcript segments.`);
    },
    [importRawText, selectedCall, showToast, updateSingleCall],
  );

  const handleDeleteCall = useCallback(
    async (callId: string) => {
      const target = callsRef.current.find((c) => c.id === callId);
      if (target?.audioUrl && objectUrlsRef.current.has(target.audioUrl)) {
        URL.revokeObjectURL(target.audioUrl);
        objectUrlsRef.current.delete(target.audioUrl);
      }
      blobByCallIdRef.current.delete(callId);

      if (onDeleteCall) {
        await Promise.resolve(onDeleteCall(callId)).catch(() => undefined);
      }

      commitCalls((prev) => prev.filter((c) => c.id !== callId));
      setConfirmDeleteId(null);
      showToast('info', 'Call deleted.');
    },
    [commitCalls, onDeleteCall, showToast],
  );

  const handleCopyCall = useCallback(async () => {
    if (!selectedCall) return;
    const ok = await copyTextToClipboard(formatCallAsMarkdown(selectedCall));
    if (ok) {
      setCopiedState(true);
      if (copyTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(copyTimerRef.current);
      }
      if (typeof window !== 'undefined') {
        copyTimerRef.current = window.setTimeout(() => {
          if (isMountedRef.current) setCopiedState(false);
        }, 1600);
      }
      showToast('success', 'Copied transcript and speaker notes to clipboard.');
    }
  }, [selectedCall, showToast]);

  const handleExportCall = useCallback(
    async (format: CallExportFormat) => {
      if (!selectedCall) return;
      if (onExportCall) {
        await Promise.resolve(onExportCall(format, selectedCall)).catch(() => undefined);
        return;
      }
      const slug = sanitizeFileSlug(selectedCall.title);
      if (format === 'json') {
        triggerFileDownload(
          `${slug}.json`,
          JSON.stringify(selectedCall, null, 2),
          'application/json;charset=utf-8',
        );
      } else if (format === 'txt') {
        triggerFileDownload(
          `${slug}.txt`,
          formatCallAsText(selectedCall),
          'text/plain;charset=utf-8',
        );
      } else {
        triggerFileDownload(
          `${slug}.md`,
          formatCallAsMarkdown(selectedCall),
          'text/markdown;charset=utf-8',
        );
      }
      showToast('success', `Exported ${selectedCall.title} (.${format}).`);
    },
    [onExportCall, selectedCall, showToast],
  );

  /* ========================================================================
     Derived Lists & Filtering
     ======================================================================== */

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calls.filter((call) => {
      if (filterTab === 'live' && call.source !== 'live') return false;
      if (filterTab === 'upload' && call.source !== 'upload') return false;
      if (
        filterTab === 'noted' &&
        call.speakerNotes.length === 0 &&
        !call.summaryNotes.trim()
      ) {
        return false;
      }
      if (!q) return true;
      if (call.title.toLowerCase().includes(q)) return true;
      if (call.summaryNotes.toLowerCase().includes(q)) return true;
      if (call.speakers.some((s) => s.name.toLowerCase().includes(q))) return true;
      if (call.speakerNotes.some((n) => n.content.toLowerCase().includes(q))) return true;
      return call.segments.some((s) => s.text.toLowerCase().includes(q));
    });
  }, [calls, filterTab, searchQuery]);

  const filteredSegments = useMemo(() => {
    if (!selectedCall) return [];
    const q = transcriptSearch.trim().toLowerCase();
    return selectedCall.segments.filter((seg) => {
      if (speakerFilterId !== 'all' && seg.speakerId !== speakerFilterId) return false;
      if (!q) return true;
      return (
        seg.text.toLowerCase().includes(q) ||
        seg.speakerName.toLowerCase().includes(q) ||
        (seg.note && seg.note.toLowerCase().includes(q))
      );
    });
  }, [selectedCall, speakerFilterId, transcriptSearch]);

  const filteredNotes = useMemo(() => {
    if (!selectedCall) return [];
    return selectedCall.speakerNotes.filter((note) => {
      if (noteFilterSpeakerId === 'general' && note.speakerId !== null) return false;
      if (
        noteFilterSpeakerId !== 'all' &&
        noteFilterSpeakerId !== 'general' &&
        note.speakerId !== noteFilterSpeakerId
      ) {
        return false;
      }
      if (noteFilterCategory !== 'all' && note.category !== noteFilterCategory) return false;
      return true;
    });
  }, [noteFilterCategory, noteFilterSpeakerId, selectedCall]);

  const speakerColorMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!selectedCall) return map;
    for (const spk of selectedCall.speakers) {
      map.set(spk.id, spk.color);
    }
    return map;
  }, [selectedCall]);

  const activeCallBeingRecorded = useMemo(
    () => (activeRecordingCallId ? calls.find((c) => c.id === activeRecordingCallId) ?? null : null),
    [activeRecordingCallId, calls],
  );

  const hasConfiguredStt = Boolean(
    onTranscribe ||
      runtimeConfig.openaiApiKey ||
      runtimeConfig.groqApiKey ||
      runtimeConfig.deepgramApiKey ||
      runtimeConfig.customEndpointUrl,
  );

  const activePlayingSegmentId = useMemo(() => {
    if (!selectedCall || !isPlaying) return null;
    const found = selectedCall.segments.find(
      (s) => playbackCurrentMs >= s.startMs && playbackCurrentMs <= s.endMs,
    );
    return found?.id ?? null;
  }, [isPlaying, playbackCurrentMs, selectedCall]);

  const effectiveTotalPlaybackMs = Math.max(
    playbackDurationMs,
    selectedCall?.durationMs ?? 0,
  );

  /* ========================================================================
     Render
     ======================================================================== */

  return (
    <section
      className={className ? `of-calls-root ${className}` : 'of-calls-root'}
      aria-label="Calls and Speaker Notes"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragOver(false);
      }}
      onDrop={handleDrop}
    >
      <style data-openflow-calls-styles="true">{CALLS_STYLES}</style>

      {/* Hidden File Input for Audio Uploads */}
      <input
        ref={fileInputRef}
        id={uploadInputId}
        type="file"
        accept="audio/*,video/mp4,video/webm,.wav,.mp3,.m4a,.ogg,.flac,.aac,.opus,.webm"
        multiple
        className="of-calls-sr-only"
        onChange={handleFileInputChange}
        aria-label="Upload call audio file"
      />

      {/* Header */}
      <header className="of-calls-header">
        <div className="of-calls-header-left">
          <div className="of-calls-title-row">
            <h1 className="of-calls-title">Calls</h1>
            <span className="of-calls-count-pill">
              {calls.length} {calls.length === 1 ? 'call' : 'calls'}
            </span>
          </div>
          <p className="of-calls-subtitle">
            Start or upload calls, auto-transcribe conversations, and capture structured speaker notes.
          </p>
        </div>

        <div className="of-calls-header-actions">
          {devices.length > 0 && (
            <select
              className="of-calls-select"
              aria-label="Microphone input device"
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              disabled={Boolean(activeRecordingCallId)}
            >
              <option value="">System Default Mic</option>
              {devices.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.label}
                </option>
              ))}
            </select>
          )}

          <select
            className="of-calls-select"
            aria-label="Call transcription language"
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            disabled={Boolean(activeRecordingCallId)}
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="of-calls-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadIcon />
            <span>Upload Audio</span>
          </button>

          {activeRecordingCallId ? (
            <button
              type="button"
              className="of-calls-btn of-calls-btn-danger"
              onClick={() => void handleStopCall()}
              data-testid="calls-stop-button"
            >
              <StopIcon />
              <span>Stop Call</span>
            </button>
          ) : (
            <button
              type="button"
              className="of-calls-btn of-calls-btn-primary"
              onClick={() => void handleStartCall()}
              data-testid="calls-start-button"
            >
              <MicIcon />
              <span>Start Call</span>
            </button>
          )}
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div role="status" aria-live="polite" className={`of-calls-toast is-${toast.kind}`}>
          <span>{toast.text}</span>
          <button
            type="button"
            className="of-calls-icon-btn"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <CloseIcon />
          </button>
        </div>
      )}

      {/* Live Recording Bar */}
      {activeCallBeingRecorded && (
        <section
          className={`of-calls-live-banner ${isRecordingPaused ? 'is-paused' : ''}`}
          aria-label="Active call recording"
        >
          <div className="of-calls-live-top">
            <div className="of-calls-live-status">
              <span
                className={`of-calls-live-dot ${isRecordingPaused ? 'is-paused' : ''}`}
                aria-hidden="true"
              />
              <span className="of-calls-live-label">
                {isRecordingPaused ? 'Call Paused' : 'Recording Live Call'}
              </span>
              <span className="of-calls-live-timer" data-testid="calls-live-timer">
                {formatCallDuration(recordingElapsedMs)}
              </span>
            </div>

            <div className="of-calls-live-waveform" aria-hidden="true">
              {liveWaveform.map((bar, idx) => (
                <span
                  key={idx}
                  className="of-calls-live-bar"
                  style={{
                    height: `${Math.max(18, Math.round((isRecordingPaused ? 0.14 : bar) * 100))}%`,
                  }}
                />
              ))}
            </div>

            <div className="of-calls-live-controls">
              <button
                type="button"
                className="of-calls-btn of-calls-btn-sm"
                onClick={() => void handleTogglePauseCall()}
              >
                {isRecordingPaused ? <PlayIcon size={12} /> : <PauseIcon size={12} />}
                <span>{isRecordingPaused ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                type="button"
                className="of-calls-btn of-calls-btn-sm of-calls-btn-danger"
                onClick={() => void handleStopCall()}
              >
                <StopIcon size={12} />
                <span>Stop &amp; Transcribe</span>
              </button>
            </div>
          </div>

          <div className="of-calls-live-speakers">
            <span className="of-calls-live-spk-label">Active speaker:</span>
            {activeCallBeingRecorded.speakers.map((spk) => {
              const active = liveSpeakerId === spk.id;
              return (
                <button
                  key={spk.id}
                  type="button"
                  className={`of-calls-speaker-chip ${active ? 'is-selected' : ''}`}
                  onClick={() => setLiveSpeakerId(spk.id)}
                >
                  <span
                    className="of-calls-speaker-dot"
                    style={{ backgroundColor: spk.color }}
                    aria-hidden="true"
                  />
                  <span>{spk.name}</span>
                </button>
              );
            })}
            {interimTranscript && (
              <span className="of-calls-live-interim" aria-live="polite">
                “{interimTranscript}”
              </span>
            )}
          </div>
        </section>
      )}

      {/* Main Split Workspace */}
      <div className="of-calls-workspace">
        {/* Left Sidebar: Call List + Dropzone */}
        <aside className="of-calls-list-pane" aria-label="Recorded and uploaded calls">
          <div className="of-calls-list-controls">
            <div className="of-calls-search-wrap">
              <span className="of-calls-search-icon">
                <SearchIcon />
              </span>
              <input
                type="search"
                className="of-calls-input has-icon"
                placeholder="Search calls, speakers, notes..."
                aria-label="Search calls"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="of-calls-filter-tabs" role="tablist" aria-label="Filter calls">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'live', label: 'Live' },
                  { id: 'upload', label: 'Uploaded' },
                  { id: 'noted', label: 'Noted' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filterTab === tab.id}
                  className={`of-calls-filter-tab ${filterTab === tab.id ? 'is-active' : ''}`}
                  onClick={() => setFilterTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className={`of-calls-dropzone ${isDragOver ? 'is-drag-over' : ''}`}
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadIcon size={14} />
            <span>Drop audio file here or click to upload</span>
          </button>

          <div className="of-calls-list-scroll">
            {filteredCalls.length === 0 ? (
              <div className="of-calls-empty-list">
                <PhoneIcon size={24} />
                <p className="of-calls-empty-title">
                  {calls.length === 0 ? 'No calls yet' : 'No matching calls'}
                </p>
                <p className="of-calls-empty-desc">
                  {calls.length === 0
                    ? 'Click Start Call to record live or upload a meeting recording to auto-transcribe.'
                    : 'Try clearing your search or switching filter tabs.'}
                </p>
              </div>
            ) : (
              filteredCalls.map((call) => {
                const isSelected = call.id === selectedCall?.id;
                const actionCount = call.speakerNotes.filter(
                  (n) => n.category === 'action' && !n.completed,
                ).length;

                return (
                  <button
                    key={call.id}
                    type="button"
                    className={`of-calls-list-item ${isSelected ? 'is-active' : ''}`}
                    onClick={() => setSelectedId(call.id)}
                  >
                    <div className="of-calls-item-top">
                      <span className="of-calls-item-title">{call.title}</span>
                      <span className={`of-calls-status-badge is-${call.status}`}>
                        {call.status === 'recording'
                          ? 'Live'
                          : call.status === 'paused'
                            ? 'Paused'
                            : call.status === 'transcribing'
                              ? 'Transcribing…'
                              : call.status === 'error'
                                ? 'Attention'
                                : call.source === 'upload'
                                  ? 'Upload'
                                  : 'Call'}
                      </span>
                    </div>
                    <div className="of-calls-item-meta">
                      <span>{formatCallTimestamp(call.createdAt)}</span>
                      <span>•</span>
                      <span>{formatCallDuration(call.durationMs)}</span>
                      <span>•</span>
                      <span>{call.segments.length} lines</span>
                      {call.speakerNotes.length > 0 && (
                        <>
                          <span>•</span>
                          <span>{call.speakerNotes.length} notes</span>
                        </>
                      )}
                      {actionCount > 0 && (
                        <span className="of-calls-item-action-pill">
                          {actionCount} open
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Detail Workspace */}
        <main className="of-calls-detail-pane" aria-label="Selected call details">
          {!selectedCall ? (
            <div className="of-calls-detail-empty">
              <div className="of-calls-detail-empty-icon">
                <PhoneIcon size={28} />
              </div>
              <h2 className="of-calls-detail-empty-title">
                Record, Upload, and Write Down Call Notes
              </h2>
              <p className="of-calls-detail-empty-desc">
                Start a live call recording with real-time speaker switching, or upload a WAV, MP3,
                M4A, or WebM recording to auto-transcribe and organize speaker notes.
              </p>
              <div className="of-calls-detail-empty-actions">
                <button
                  type="button"
                  className="of-calls-btn of-calls-btn-primary"
                  onClick={() => void handleStartCall()}
                >
                  <MicIcon />
                  <span>Start Call</span>
                </button>
                <button
                  type="button"
                  className="of-calls-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadIcon />
                  <span>Upload Audio</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="of-calls-detail-inner">
              {/* Call Top Metadata & Actions */}
              <div className="of-calls-detail-header">
                <div className="of-calls-detail-title-block">
                  <label htmlFor={titleInputId} className="of-calls-sr-only">
                    Call title
                  </label>
                  <input
                    id={titleInputId}
                    type="text"
                    className="of-calls-title-input"
                    value={selectedCall.title}
                    onChange={(e) =>
                      updateSingleCall(selectedCall.id, (curr) => ({
                        ...curr,
                        title: e.target.value,
                        updatedAt: Date.now(),
                      }))
                    }
                    placeholder="Call title..."
                  />
                  <div className="of-calls-detail-meta">
                    <span>{formatCallTimestamp(selectedCall.createdAt)}</span>
                    <span>•</span>
                    <span>{formatCallDuration(selectedCall.durationMs)}</span>
                    {selectedCall.fileName && (
                      <>
                        <span>•</span>
                        <span>{selectedCall.fileName}</span>
                      </>
                    )}
                    {selectedCall.fileSizeBytes ? (
                      <>
                        <span>•</span>
                        <span>{formatFileSize(selectedCall.fileSizeBytes)}</span>
                      </>
                    ) : null}
                    {selectedCall.sttProvider && (
                      <>
                        <span>•</span>
                        <span>
                          {selectedCall.sttProvider}
                          {selectedCall.sttModel ? ` (${selectedCall.sttModel})` : ''}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="of-calls-detail-actions">
                  <button
                    type="button"
                    className="of-calls-btn of-calls-btn-sm"
                    disabled={
                      selectedCall.status === 'transcribing' ||
                      selectedCall.status === 'recording'
                    }
                    onClick={() => void runTranscriptionForCall(selectedCall.id)}
                    title={
                      hasConfiguredStt
                        ? 'Run auto-transcription on call audio'
                        : 'Configure OpenAI, Groq, or Deepgram API key in Settings to transcribe audio files'
                    }
                  >
                    <SparkleIcon />
                    <span>
                      {selectedCall.status === 'transcribing'
                        ? 'Transcribing…'
                        : selectedCall.segments.length > 0
                          ? 'Re-transcribe'
                          : 'Transcribe'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="of-calls-btn of-calls-btn-sm"
                    onClick={() => setImportModalOpen(true)}
                  >
                    <NoteIcon />
                    <span>Import Text</span>
                  </button>

                  <button
                    type="button"
                    className="of-calls-btn of-calls-btn-sm"
                    onClick={() => void handleCopyCall()}
                  >
                    {copiedState ? <CheckIcon /> : <CopyIcon />}
                    <span>{copiedState ? 'Copied' : 'Copy'}</span>
                  </button>

                  <button
                    type="button"
                    className="of-calls-btn of-calls-btn-sm"
                    onClick={() => void handleExportCall('md')}
                    title="Export call notes & transcript as Markdown"
                  >
                    <DownloadIcon />
                    <span>Export .md</span>
                  </button>

                  {confirmDeleteId === selectedCall.id ? (
                    <div className="of-calls-confirm-row">
                      <button
                        type="button"
                        className="of-calls-btn of-calls-btn-sm of-calls-btn-danger"
                        onClick={() => void handleDeleteCall(selectedCall.id)}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="of-calls-btn of-calls-btn-sm"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="of-calls-btn of-calls-btn-sm"
                      aria-label="Delete call"
                      onClick={() => setConfirmDeleteId(selectedCall.id)}
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              </div>

              {selectedCall.error && (
                <div className="of-calls-error-banner" role="alert">
                  <span>{selectedCall.error}</span>
                </div>
              )}

              {/* Audio Player Bar (when audioUrl exists) */}
              {selectedCall.audioUrl && (
                <div className="of-calls-player-card">
                  <audio
                    ref={audioElRef}
                    src={selectedCall.audioUrl}
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration;
                      if (Number.isFinite(dur) && dur > 0) {
                        const ms = Math.round(dur * 1000);
                        setPlaybackDurationMs(ms);
                        if (selectedCall.durationMs === 0) {
                          updateSingleCall(selectedCall.id, (curr) => ({
                            ...curr,
                            durationMs: ms,
                          }));
                        }
                      }
                    }}
                    onTimeUpdate={(e) => {
                      setPlaybackCurrentMs(Math.round(e.currentTarget.currentTime * 1000));
                    }}
                    onEnded={() => {
                      setIsPlaying(false);
                    }}
                  />

                  <button
                    type="button"
                    className="of-calls-play-btn"
                    aria-label={isPlaying ? 'Pause call audio' : 'Play call audio'}
                    onClick={togglePlayback}
                  >
                    {isPlaying ? <PauseIcon /> : <PlayIcon />}
                  </button>

                  <span className="of-calls-player-time">
                    {formatCallDuration(playbackCurrentMs)}
                  </span>

                  <div
                    className="of-calls-waveform-scrubber"
                    role="slider"
                    tabIndex={0}
                    aria-label="Call audio playback position"
                    aria-valuemin={0}
                    aria-valuemax={Math.max(1, effectiveTotalPlaybackMs)}
                    aria-valuenow={playbackCurrentMs}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio =
                        rect.width > 0
                          ? clamp01((e.clientX - rect.left) / rect.width)
                          : 0;
                      seekAudioTo(Math.round(ratio * effectiveTotalPlaybackMs));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        seekAudioTo(Math.min(effectiveTotalPlaybackMs, playbackCurrentMs + 5000));
                      } else if (e.key === 'ArrowLeft') {
                        e.preventDefault();
                        seekAudioTo(Math.max(0, playbackCurrentMs - 5000));
                      }
                    }}
                  >
                    {selectedCall.waveform.map((bar, idx) => {
                      const progress =
                        effectiveTotalPlaybackMs > 0
                          ? playbackCurrentMs / effectiveTotalPlaybackMs
                          : 0;
                      const barPos = (idx + 0.5) / selectedCall.waveform.length;
                      const isPlayed = barPos <= progress;
                      return (
                        <span
                          key={idx}
                          className={`of-calls-wave-bar ${isPlayed ? 'is-played' : ''}`}
                          style={{ height: `${Math.max(16, Math.round(bar * 100))}%` }}
                        />
                      );
                    })}
                  </div>

                  <span className="of-calls-player-time">
                    {formatCallDuration(effectiveTotalPlaybackMs)}
                  </span>

                  <button
                    type="button"
                    className="of-calls-rate-btn"
                    onClick={cyclePlaybackRate}
                    title="Cycle playback speed"
                  >
                    {playbackRate}×
                  </button>
                </div>
              )}

              {/* Speakers Roster & Layout Switcher */}
              <div className="of-calls-speakers-bar">
                <div className="of-calls-speakers-list">
                  <span className="of-calls-speakers-label">
                    <UsersIcon />
                    <span>Speakers</span>
                  </span>

                  {selectedCall.speakers.map((spk) => {
                    const isEditing = editingSpeakerId === spk.id;
                    if (isEditing) {
                      return (
                        <form
                          key={spk.id}
                          className="of-calls-speaker-edit-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveSpeakerRename(spk.id);
                          }}
                        >
                          <input
                            type="text"
                            className="of-calls-inline-input"
                            value={editingSpeakerName}
                            onChange={(e) => setEditingSpeakerName(e.target.value)}
                            onBlur={() => handleSaveSpeakerRename(spk.id)}
                            autoFocus
                            aria-label={`Rename ${spk.name}`}
                          />
                        </form>
                      );
                    }
                    return (
                      <button
                        key={spk.id}
                        type="button"
                        className={`of-calls-speaker-chip ${
                          activeRecordingCallId === selectedCall.id && liveSpeakerId === spk.id
                            ? 'is-selected'
                            : ''
                        }`}
                        title="Click to rename speaker (or set active speaker during live call)"
                        onClick={() => {
                          if (activeRecordingCallId === selectedCall.id) {
                            setLiveSpeakerId(spk.id);
                          } else {
                            setEditingSpeakerId(spk.id);
                            setEditingSpeakerName(spk.name);
                          }
                        }}
                        onDoubleClick={() => {
                          setEditingSpeakerId(spk.id);
                          setEditingSpeakerName(spk.name);
                        }}
                      >
                        <span
                          className="of-calls-speaker-dot"
                          style={{ backgroundColor: spk.color }}
                          aria-hidden="true"
                        />
                        <span>{spk.name}</span>
                      </button>
                    );
                  })}

                  <form className="of-calls-add-speaker-form" onSubmit={handleAddSpeaker}>
                    <input
                      type="text"
                      className="of-calls-inline-input"
                      placeholder="Add speaker..."
                      aria-label="New speaker name"
                      value={newSpeakerName}
                      onChange={(e) => setNewSpeakerName(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="of-calls-btn of-calls-btn-xs"
                      aria-label="Add speaker"
                    >
                      <PlusIcon size={12} />
                    </button>
                  </form>
                </div>

                <div
                  className="of-calls-layout-tabs"
                  role="tablist"
                  aria-label="Workspace view mode"
                >
                  {(
                    [
                      { id: 'split', label: 'Split' },
                      { id: 'transcript', label: 'Transcript' },
                      { id: 'notes', label: 'Speaker Notes' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      aria-selected={layoutMode === mode.id}
                      className={`of-calls-filter-tab ${layoutMode === mode.id ? 'is-active' : ''}`}
                      onClick={() => setLayoutMode(mode.id)}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dual-column / Tabbed Transcript + Speaker Notes Workspace */}
              <div
                className={`of-calls-columns ${
                  layoutMode !== 'split' ? 'is-single' : ''
                }`}
              >
                {/* Transcript Column */}
                {(layoutMode === 'split' || layoutMode === 'transcript') && (
                  <section
                    className="of-calls-panel"
                    aria-label="Call transcript"
                  >
                    <div className="of-calls-panel-header">
                      <div>
                        <h2 className="of-calls-panel-title">Transcript</h2>
                        <span className="of-calls-panel-sub">
                          {selectedCall.segments.length}{' '}
                          {selectedCall.segments.length === 1 ? 'segment' : 'segments'}
                        </span>
                      </div>
                      <div className="of-calls-panel-tools">
                        <input
                          type="search"
                          className="of-calls-input of-calls-input-sm"
                          placeholder="Filter lines..."
                          aria-label="Filter transcript lines"
                          value={transcriptSearch}
                          onChange={(e) => setTranscriptSearch(e.target.value)}
                        />
                        <select
                          className="of-calls-select of-calls-select-sm"
                          aria-label="Filter transcript by speaker"
                          value={speakerFilterId}
                          onChange={(e) => setSpeakerFilterId(e.target.value)}
                        >
                          <option value="all">All speakers</option>
                          {selectedCall.speakers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="of-calls-panel-scroll">
                      {selectedCall.status === 'transcribing' &&
                      selectedCall.segments.length === 0 ? (
                        <div className="of-calls-panel-empty">
                          <p>Transcribing audio…</p>
                          <span>
                            Segments will appear automatically as soon as transcription completes.
                          </span>
                        </div>
                      ) : filteredSegments.length === 0 ? (
                        <div className="of-calls-panel-empty">
                          <p>
                            {selectedCall.segments.length === 0
                              ? 'No transcript lines yet'
                              : 'No matching transcript lines'}
                          </p>
                          <span>
                            {selectedCall.segments.length === 0
                              ? 'Auto-transcribe recorded/uploaded audio, import text, or write lines manually below.'
                              : 'Adjust your search or speaker filter.'}
                          </span>
                        </div>
                      ) : (
                        <div className="of-calls-segments-list">
                          {filteredSegments.map((seg) => {
                            const spkColor =
                              speakerColorMap.get(seg.speakerId) ?? SPEAKER_PALETTE[0];
                            const isEditing = editingSegmentId === seg.id;
                            const isActivePlayback = activePlayingSegmentId === seg.id;

                            return (
                              <article
                                key={seg.id}
                                className={`of-calls-segment ${
                                  isActivePlayback ? 'is-playing' : ''
                                }`}
                              >
                                <div className="of-calls-segment-head">
                                  <div className="of-calls-segment-speaker-wrap">
                                    <span
                                      className="of-calls-speaker-dot"
                                      style={{ backgroundColor: spkColor }}
                                      aria-hidden="true"
                                    />
                                    <select
                                      className="of-calls-segment-speaker-select"
                                      aria-label={`Speaker for ${formatCallDuration(seg.startMs)}`}
                                      value={seg.speakerId}
                                      onChange={(e) =>
                                        handleChangeSegmentSpeaker(seg.id, e.target.value)
                                      }
                                    >
                                      {selectedCall.speakers.map((s) => (
                                        <option key={s.id} value={s.id}>
                                          {s.name}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      className="of-calls-timestamp-btn"
                                      onClick={() => seekAudioTo(seg.startMs)}
                                      title="Jump audio to this moment"
                                    >
                                      {formatCallDuration(seg.startMs)}
                                    </button>
                                  </div>

                                  <div className="of-calls-segment-actions">
                                    <button
                                      type="button"
                                      className="of-calls-text-btn"
                                      onClick={() => {
                                        setEditingSegmentId(seg.id);
                                        setEditingSegmentText(seg.text);
                                        setEditingSegmentNote(seg.note ?? '');
                                      }}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      className="of-calls-text-btn is-danger"
                                      aria-label="Delete transcript segment"
                                      onClick={() => handleDeleteSegment(seg.id)}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>

                                {isEditing ? (
                                  <form
                                    className="of-calls-segment-edit-form"
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      handleSaveSegmentEdit(seg.id);
                                    }}
                                  >
                                    <textarea
                                      className="of-calls-textarea"
                                      rows={2}
                                      value={editingSegmentText}
                                      onChange={(e) => setEditingSegmentText(e.target.value)}
                                      aria-label="Edit transcript segment text"
                                    />
                                    <input
                                      type="text"
                                      className="of-calls-input of-calls-input-sm"
                                      placeholder="Optional speaker note for this segment..."
                                      value={editingSegmentNote}
                                      onChange={(e) => setEditingSegmentNote(e.target.value)}
                                      aria-label="Edit segment note"
                                    />
                                    <div className="of-calls-edit-btns">
                                      <button
                                        type="submit"
                                        className="of-calls-btn of-calls-btn-xs of-calls-btn-primary"
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        className="of-calls-btn of-calls-btn-xs"
                                        onClick={() => setEditingSegmentId(null)}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <>
                                    <p className="of-calls-segment-text">{seg.text}</p>
                                    {seg.note && (
                                      <p className="of-calls-segment-note">
                                        <strong>Note:</strong> {seg.note}
                                      </p>
                                    )}
                                  </>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Add Manual Transcript Line */}
                    <form
                      className="of-calls-composer"
                      onSubmit={handleAddManualSegment}
                      aria-label="Add transcript line"
                    >
                      <select
                        className="of-calls-select of-calls-select-sm"
                        aria-label="Speaker for new transcript line"
                        value={newLineSpeakerId}
                        onChange={(e) => setNewLineSpeakerId(e.target.value)}
                      >
                        {selectedCall.speakers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        className="of-calls-input of-calls-input-sm"
                        placeholder="Write down a transcript line..."
                        aria-label="Transcript line text"
                        value={newLineText}
                        onChange={(e) => setNewLineText(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="of-calls-btn of-calls-btn-sm of-calls-btn-primary"
                        disabled={!newLineText.trim()}
                      >
                        Add Line
                      </button>
                    </form>
                  </section>
                )}

                {/* Speaker Notes Column */}
                {(layoutMode === 'split' || layoutMode === 'notes') && (
                  <section
                    className="of-calls-panel"
                    aria-label="Speaker notes"
                  >
                    <div className="of-calls-panel-header">
                      <div>
                        <h2 className="of-calls-panel-title">Speaker Notes</h2>
                        <span className="of-calls-panel-sub">
                          {selectedCall.speakerNotes.length}{' '}
                          {selectedCall.speakerNotes.length === 1 ? 'note' : 'notes'}
                        </span>
                      </div>
                      <div className="of-calls-panel-tools">
                        <button
                          type="button"
                          className="of-calls-btn of-calls-btn-xs"
                          onClick={() => void handleGenerateNotesSummary()}
                        >
                          <SparkleIcon size={12} />
                          <span>Summarize</span>
                        </button>
                      </div>
                    </div>

                    {/* Add Speaker Note Form */}
                    <form
                      className="of-calls-note-form"
                      onSubmit={handleAddSpeakerNote}
                      aria-label="Add speaker note"
                    >
                      <div className="of-calls-note-form-row">
                        <select
                          className="of-calls-select of-calls-select-sm"
                          aria-label="Note speaker"
                          value={noteSpeakerId}
                          onChange={(e) => setNoteSpeakerId(e.target.value)}
                        >
                          <option value="general">General (All)</option>
                          {selectedCall.speakers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>

                        <select
                          className="of-calls-select of-calls-select-sm"
                          aria-label="Note category"
                          value={noteCategory}
                          onChange={(e) => setNoteCategory(e.target.value as CallNoteCategory)}
                        >
                          {Object.entries(NOTE_CATEGORY_META).map(([key, meta]) => (
                            <option key={key} value={key}>
                              {meta.label}
                            </option>
                          ))}
                        </select>

                        <label className="of-calls-checkbox-label">
                          <input
                            type="checkbox"
                            checked={stampCurrentTime}
                            onChange={(e) => setStampCurrentTime(e.target.checked)}
                          />
                          <span>Timestamp</span>
                        </label>
                      </div>

                      <div className="of-calls-note-input-row">
                        <input
                          type="text"
                          className="of-calls-input of-calls-input-sm"
                          placeholder="Write a speaker note, decision, or action item..."
                          aria-label="Speaker note content"
                          value={noteContent}
                          onChange={(e) => setNoteContent(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="of-calls-btn of-calls-btn-sm of-calls-btn-primary"
                          disabled={!noteContent.trim()}
                        >
                          Add Note
                        </button>
                      </div>
                    </form>

                    {/* Note Filters */}
                    <div className="of-calls-note-filters">
                      <select
                        className="of-calls-select of-calls-select-xs"
                        aria-label="Filter notes by speaker"
                        value={noteFilterSpeakerId}
                        onChange={(e) => setNoteFilterSpeakerId(e.target.value)}
                      >
                        <option value="all">All speakers</option>
                        <option value="general">General</option>
                        {selectedCall.speakers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>

                      <select
                        className="of-calls-select of-calls-select-xs"
                        aria-label="Filter notes by category"
                        value={noteFilterCategory}
                        onChange={(e) =>
                          setNoteFilterCategory(e.target.value as CallNoteCategory | 'all')
                        }
                      >
                        <option value="all">All types</option>
                        {Object.entries(NOTE_CATEGORY_META).map(([key, meta]) => (
                          <option key={key} value={key}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="of-calls-panel-scroll">
                      {filteredNotes.length === 0 ? (
                        <div className="of-calls-panel-empty is-compact">
                          <p>No speaker notes yet</p>
                          <span>
                            Attribute takeaways, decisions, and follow-ups to individual speakers above.
                          </span>
                        </div>
                      ) : (
                        <div className="of-calls-notes-list">
                          {filteredNotes.map((note) => {
                            const spkColor = note.speakerId
                              ? speakerColorMap.get(note.speakerId) ?? SPEAKER_PALETTE[0]
                              : '#6b7280';

                            return (
                              <article
                                key={note.id}
                                className={`of-calls-note-card ${
                                  note.completed ? 'is-completed' : ''
                                }`}
                              >
                                <div className="of-calls-note-card-head">
                                  <div className="of-calls-note-badges">
                                    <span className={`of-calls-note-type is-${note.category}`}>
                                      {NOTE_CATEGORY_META[note.category].shortLabel}
                                    </span>
                                    <span className="of-calls-note-speaker">
                                      <span
                                        className="of-calls-speaker-dot"
                                        style={{ backgroundColor: spkColor }}
                                        aria-hidden="true"
                                      />
                                      {note.speakerName}
                                    </span>
                                    {note.timestampMs !== undefined && (
                                      <button
                                        type="button"
                                        className="of-calls-timestamp-btn"
                                        onClick={() => seekAudioTo(note.timestampMs!)}
                                      >
                                        {formatCallDuration(note.timestampMs)}
                                      </button>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    className="of-calls-icon-btn"
                                    aria-label="Delete speaker note"
                                    onClick={() => handleDeleteNote(note.id)}
                                  >
                                    <CloseIcon size={12} />
                                  </button>
                                </div>

                                <div className="of-calls-note-body">
                                  {note.category === 'action' && (
                                    <input
                                      type="checkbox"
                                      checked={Boolean(note.completed)}
                                      onChange={() => handleToggleNoteComplete(note.id)}
                                      aria-label={`Mark action item "${note.content}" complete`}
                                    />
                                  )}
                                  <span className="of-calls-note-text">{note.content}</span>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}

                      {/* Call Scratchpad / Summary Notes */}
                      <div className="of-calls-scratchpad-wrap">
                        <div className="of-calls-scratchpad-head">
                          <label
                            htmlFor={`scratchpad-${selectedCall.id}`}
                            className="of-calls-scratchpad-label"
                          >
                            Written Call Summary &amp; Scratchpad
                          </label>
                          <div className="of-calls-export-mini">
                            <button
                              type="button"
                              className="of-calls-text-btn"
                              onClick={() => void handleExportCall('txt')}
                            >
                              .txt
                            </button>
                            <button
                              type="button"
                              className="of-calls-text-btn"
                              onClick={() => void handleExportCall('json')}
                            >
                              .json
                            </button>
                          </div>
                        </div>
                        <textarea
                          id={`scratchpad-${selectedCall.id}`}
                          className="of-calls-textarea of-calls-scratchpad"
                          rows={5}
                          placeholder="Write free-form meeting notes, agenda items, or click Summarize to compile speaker notes..."
                          value={selectedCall.summaryNotes}
                          onChange={(e) =>
                            updateSingleCall(selectedCall.id, (curr) => ({
                              ...curr,
                              summaryNotes: e.target.value,
                              updatedAt: Date.now(),
                            }))
                          }
                        />
                      </div>
                    </div>
                  </section>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Import Transcript Modal */}
      {importModalOpen && selectedCall && (
        <div
          className="of-calls-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="calls-import-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setImportModalOpen(false);
          }}
        >
          <div className="of-calls-modal">
            <div className="of-calls-modal-header">
              <h2 id="calls-import-title" className="of-calls-modal-title">
                Import Transcript Text
              </h2>
              <button
                type="button"
                className="of-calls-icon-btn"
                aria-label="Close import modal"
                onClick={() => setImportModalOpen(false)}
              >
                <CloseIcon />
              </button>
            </div>
            <form onSubmit={handleImportTranscriptSubmit} className="of-calls-modal-body">
              <p className="of-calls-modal-hint">
                Paste plain text, SRT/VTT captions, or speaker-prefixed lines such as{' '}
                <code>[00:12] Alice: Let&apos;s ship Friday</code>.
              </p>
              <textarea
                className="of-calls-textarea"
                rows={8}
                placeholder={'[00:05] You: Welcome everyone!\n[00:14] Alex: Thanks for joining...'}
                value={importRawText}
                onChange={(e) => setImportRawText(e.target.value)}
                aria-label="Transcript text to import"
                autoFocus
              />
              <div className="of-calls-modal-footer">
                <button
                  type="button"
                  className="of-calls-btn"
                  onClick={() => setImportModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="of-calls-btn of-calls-btn-primary"
                  disabled={!importRawText.trim()}
                >
                  Import Segments
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export default CallsView;

/* ==========================================================================
   Scoped CSS Styles (Aligned with HubApp & Hub Views Design Tokens)
   ========================================================================== */

const CALLS_STYLES = `
.of-calls-root {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-height: 100%;
  color: var(--hub-text-primary, #141418);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif);
}

.of-calls-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.of-calls-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-calls-header-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.of-calls-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.of-calls-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.025em;
}

.of-calls-count-pill {
  padding: 2px 9px;
  border-radius: 9999px;
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  color: var(--hub-text-secondary, #5c5c66);
  font-size: 11.5px;
  font-weight: 600;
}

.of-calls-subtitle {
  margin: 0;
  font-size: 13px;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-calls-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 560;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-calls-btn:hover:not(:disabled) {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.045));
}

.of-calls-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.of-calls-btn:focus-visible,
.of-calls-input:focus,
.of-calls-select:focus,
.of-calls-textarea:focus,
.of-calls-title-input:focus {
  outline: none;
  box-shadow: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.32));
}

.of-calls-btn-primary {
  background: var(--hub-accent, #007aff);
  border-color: var(--hub-accent, #007aff);
  color: #ffffff;
}

.of-calls-btn-primary:hover:not(:disabled) {
  background: var(--hub-accent-hover, #0066dc);
  border-color: var(--hub-accent-hover, #0066dc);
}

.of-calls-btn-danger {
  background: var(--hub-danger, #ff3b30);
  border-color: var(--hub-danger, #ff3b30);
  color: #ffffff;
}

.of-calls-btn-danger:hover:not(:disabled) {
  filter: brightness(0.94);
  background: var(--hub-danger, #ff3b30);
}

.of-calls-btn-sm {
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
}

.of-calls-btn-xs {
  height: 26px;
  padding: 0 8px;
  font-size: 11.5px;
}

.of-calls-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--hub-text-tertiary, #8a8a94);
  cursor: pointer;
}

.of-calls-icon-btn:hover {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.05));
  color: var(--hub-text-primary, #141418);
}

.of-calls-select {
  height: 34px;
  padding: 0 10px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12.5px;
  max-width: 185px;
}

.of-calls-select-sm {
  height: 30px;
  font-size: 12px;
}

.of-calls-select-xs {
  height: 26px;
  padding: 0 8px;
  font-size: 11.5px;
}

.of-calls-input {
  width: 100%;
  height: 34px;
  padding: 0 11px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 13px;
}

.of-calls-input.has-icon {
  padding-left: 32px;
}

.of-calls-input-sm {
  height: 30px;
  font-size: 12.5px;
}

.of-calls-textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
  user-select: text;
}

.of-calls-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 13px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  font-size: 12.5px;
}

.of-calls-toast.is-error {
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  border-color: rgba(255, 59, 48, 0.25);
  color: var(--hub-danger, #ff3b30);
}

.of-calls-toast.is-success {
  background: rgba(34, 197, 94, 0.12);
  border-color: rgba(34, 197, 94, 0.28);
  color: #15803d;
}

/* Live Recording Banner */
.of-calls-live-banner {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 13px 16px;
  border-radius: var(--hub-radius-md, 12px);
  border: 1px solid rgba(255, 59, 48, 0.3);
  background: linear-gradient(135deg, rgba(255, 59, 48, 0.06), rgba(0, 122, 255, 0.05));
}

.of-calls-live-banner.is-paused {
  border-color: rgba(255, 159, 10, 0.35);
  background: rgba(255, 159, 10, 0.07);
}

.of-calls-live-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.of-calls-live-status {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-calls-live-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #ff3b30;
  animation: of-calls-pulse 1.3s ease-in-out infinite;
}

.of-calls-live-dot.is-paused {
  background: #ff9f0a;
  animation: none;
}

@keyframes of-calls-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.85); }
}

.of-calls-live-label {
  font-size: 13px;
  font-weight: 650;
}

.of-calls-live-timer {
  font-family: var(--hub-font-mono, monospace);
  font-size: 13px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--hub-bg-surface, #ffffff);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-calls-live-waveform {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 26px;
  flex: 1;
  min-width: 120px;
  max-width: 280px;
}

.of-calls-live-bar {
  flex: 1;
  min-width: 3px;
  border-radius: 9999px;
  background: var(--hub-accent, #007aff);
  transition: height 80ms linear;
}

.of-calls-live-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-calls-live-speakers {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-calls-live-spk-label {
  font-size: 12px;
  color: var(--hub-text-secondary, #5c5c66);
  font-weight: 550;
}

.of-calls-live-interim {
  font-size: 12.5px;
  color: var(--hub-text-secondary, #5c5c66);
  font-style: italic;
  margin-left: auto;
}

/* Main Split Workspace */
.of-calls-workspace {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 16px;
  min-height: 540px;
  flex: 1;
}

.of-calls-list-pane {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: var(--hub-radius-md, 12px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
  min-height: 0;
}

.of-calls-list-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-calls-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.of-calls-search-icon {
  position: absolute;
  left: 10px;
  display: inline-flex;
  color: var(--hub-text-tertiary, #8a8a94);
  pointer-events: none;
}

.of-calls-filter-tabs,
.of-calls-layout-tabs {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 8px;
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  gap: 2px;
}

.of-calls-filter-tab {
  flex: 1;
  padding: 4px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--hub-text-secondary, #5c5c66);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 560;
  cursor: pointer;
  white-space: nowrap;
}

.of-calls-filter-tab.is-active {
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.06));
}

.of-calls-dropzone {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 10px 12px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px dashed var(--hub-border-strong, rgba(0, 0, 0, 0.18));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  color: var(--hub-text-secondary, #5c5c66);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-calls-dropzone:hover,
.of-calls-dropzone.is-drag-over {
  border-color: var(--hub-accent, #007aff);
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.08));
  color: var(--hub-accent, #007aff);
}

.of-calls-list-scroll {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  max-height: 580px;
  padding-right: 2px;
}

.of-calls-list-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
  padding: 10px 11px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.of-calls-list-item:hover {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.04));
}

.of-calls-list-item.is-active {
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.1));
  border-color: var(--hub-border-nav-active, rgba(0, 122, 255, 0.25));
}

.of-calls-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-calls-item-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--hub-text-primary, #141418);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.of-calls-status-badge {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: 9999px;
  font-size: 10.5px;
  font-weight: 600;
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-status-badge.is-recording {
  background: rgba(255, 59, 48, 0.14);
  color: #dc2626;
}

.of-calls-status-badge.is-transcribing {
  background: rgba(255, 159, 10, 0.16);
  color: #b45309;
}

.of-calls-status-badge.is-error {
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  color: var(--hub-danger, #ff3b30);
}

.of-calls-item-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 11.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-item-action-pill {
  padding: 0 6px;
  border-radius: 9999px;
  background: rgba(0, 122, 255, 0.12);
  color: var(--hub-accent, #007aff);
  font-weight: 600;
}

.of-calls-empty-list,
.of-calls-detail-empty,
.of-calls-panel-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 36px 18px;
  text-align: center;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-panel-empty.is-compact {
  padding: 20px 14px;
}

.of-calls-empty-title,
.of-calls-detail-empty-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  color: var(--hub-text-primary, #141418);
}

.of-calls-empty-desc,
.of-calls-detail-empty-desc,
.of-calls-panel-empty span {
  margin: 0;
  max-width: 380px;
  font-size: 12.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-panel-empty p {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--hub-text-primary, #141418);
}

/* Detail Pane */
.of-calls-detail-pane {
  display: flex;
  flex-direction: column;
  border-radius: var(--hub-radius-md, 12px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
  min-width: 0;
  overflow: hidden;
}

.of-calls-detail-empty {
  flex: 1;
  min-height: 460px;
}

.of-calls-detail-empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 54px;
  height: 54px;
  border-radius: 14px;
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  color: var(--hub-accent, #007aff);
}

.of-calls-detail-empty-actions {
  display: flex;
  gap: 10px;
  margin-top: 6px;
}

.of-calls-detail-inner {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  min-height: 100%;
}

.of-calls-detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-calls-detail-title-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 220px;
}

.of-calls-title-input {
  width: 100%;
  padding: 3px 6px;
  margin-left: -6px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 17px;
  font-weight: 680;
  letter-spacing: -0.02em;
}

.of-calls-title-input:hover {
  border-color: var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
}

.of-calls-title-input:focus {
  border-color: var(--hub-accent, #007aff);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
}

.of-calls-detail-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-detail-actions,
.of-calls-confirm-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-calls-error-banner {
  padding: 9px 12px;
  border-radius: 8px;
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  color: var(--hub-danger, #ff3b30);
  font-size: 12.5px;
}

/* Audio Player Bar */
.of-calls-player-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
}

.of-calls-play-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 50%;
  background: var(--hub-accent, #007aff);
  color: #ffffff;
  cursor: pointer;
  flex-shrink: 0;
}

.of-calls-player-time {
  font-family: var(--hub-font-mono, monospace);
  font-size: 11.5px;
  color: var(--hub-text-secondary, #5c5c66);
  min-width: 38px;
  text-align: center;
}

.of-calls-waveform-scrubber {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: 1;
  height: 28px;
  cursor: pointer;
}

.of-calls-wave-bar {
  flex: 1;
  min-width: 2px;
  border-radius: 9999px;
  background: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  transition: background-color 120ms ease;
}

.of-calls-wave-bar.is-played {
  background: var(--hub-accent, #007aff);
}

.of-calls-rate-btn {
  padding: 3px 7px;
  border-radius: 6px;
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-secondary, #5c5c66);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

/* Speakers Bar */
.of-calls-speakers-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
}

.of-calls-speakers-list {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-calls-speakers-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--hub-text-secondary, #5c5c66);
  margin-right: 2px;
}

.of-calls-speaker-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 9px;
  border-radius: 9999px;
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
}

.of-calls-speaker-chip.is-selected {
  border-color: var(--hub-accent, #007aff);
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
}

.of-calls-speaker-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.of-calls-add-speaker-form,
.of-calls-speaker-edit-form {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.of-calls-inline-input {
  width: 112px;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12px;
}

/* Split Transcript + Notes Columns */
.of-calls-columns {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.95fr);
  gap: 12px;
  flex: 1;
  min-height: 380px;
}

.of-calls-columns.is-single {
  grid-template-columns: minmax(0, 1fr);
}

.of-calls-panel {
  display: flex;
  flex-direction: column;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  min-height: 0;
  overflow: hidden;
}

.of-calls-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
  flex-wrap: wrap;
}

.of-calls-panel-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 640;
}

.of-calls-panel-sub {
  font-size: 11.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-panel-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}

.of-calls-panel-scroll {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  overflow-y: auto;
  flex: 1;
  max-height: 460px;
}

.of-calls-segments-list,
.of-calls-notes-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-calls-segment {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
  background: var(--hub-bg-surface, #ffffff);
}

.of-calls-segment.is-playing {
  border-color: var(--hub-accent, #007aff);
  box-shadow: 0 0 0 2px rgba(0, 122, 255, 0.14);
}

.of-calls-segment-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-calls-segment-speaker-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
}

.of-calls-segment-speaker-select {
  border: none;
  background: transparent;
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 620;
  cursor: pointer;
  padding: 1px 2px;
}

.of-calls-timestamp-btn {
  padding: 1px 6px;
  border: none;
  border-radius: 5px;
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  color: var(--hub-text-secondary, #5c5c66);
  font-family: var(--hub-font-mono, monospace);
  font-size: 11px;
  cursor: pointer;
}

.of-calls-timestamp-btn:hover {
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  color: var(--hub-accent, #007aff);
}

.of-calls-segment-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-calls-text-btn {
  border: none;
  background: transparent;
  padding: 2px 4px;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 560;
  color: var(--hub-text-tertiary, #8a8a94);
  cursor: pointer;
}

.of-calls-text-btn:hover {
  color: var(--hub-text-primary, #141418);
}

.of-calls-text-btn.is-danger:hover {
  color: var(--hub-danger, #ff3b30);
}

.of-calls-segment-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--hub-text-primary, #141418);
  user-select: text;
}

.of-calls-segment-note {
  margin: 2px 0 0;
  padding: 5px 8px;
  border-left: 2px solid var(--hub-accent, #007aff);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  font-size: 12px;
  color: var(--hub-text-secondary, #5c5c66);
  border-radius: 0 6px 6px 0;
}

.of-calls-segment-edit-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.of-calls-edit-btns {
  display: flex;
  gap: 6px;
}

.of-calls-composer {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 10px;
  border-top: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
}

/* Speaker Notes Panel */
.of-calls-note-form {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
}

.of-calls-note-form-row,
.of-calls-note-input-row,
.of-calls-note-filters {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-calls-note-input-row .of-calls-input {
  flex: 1;
}

.of-calls-note-filters {
  padding: 7px 12px 0;
}

.of-calls-checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--hub-text-secondary, #5c5c66);
  margin-left: auto;
  cursor: pointer;
}

.of-calls-note-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
  background: var(--hub-bg-surface, #ffffff);
}

.of-calls-note-card.is-completed .of-calls-note-text {
  text-decoration: line-through;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-note-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-calls-note-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-calls-note-type {
  padding: 1px 7px;
  border-radius: 9999px;
  font-size: 10.5px;
  font-weight: 640;
}

.of-calls-note-type.is-note {
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-note-type.is-action {
  background: rgba(0, 122, 255, 0.14);
  color: var(--hub-accent, #007aff);
}

.of-calls-note-type.is-decision {
  background: rgba(34, 197, 94, 0.16);
  color: #15803d;
}

.of-calls-note-type.is-question {
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}

.of-calls-note-speaker {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
}

.of-calls-note-body {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.45;
  user-select: text;
}

.of-calls-scratchpad-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-calls-scratchpad-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-calls-scratchpad-label {
  font-size: 12px;
  font-weight: 620;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-export-mini {
  display: flex;
  gap: 6px;
}

.of-calls-scratchpad {
  min-height: 92px;
}

/* Modal */
.of-calls-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(4px);
}

.of-calls-modal {
  width: 100%;
  max-width: 520px;
  border-radius: var(--hub-radius-md, 12px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
  background: var(--hub-bg-surface, #ffffff);
  box-shadow: var(--hub-shadow-md, 0 12px 32px rgba(0, 0, 0, 0.18));
  overflow: hidden;
}

.of-calls-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 16px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-calls-modal-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
}

.of-calls-modal-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 16px;
}

.of-calls-modal-hint {
  margin: 0;
  font-size: 12.5px;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* Dark theme standalone fallbacks */
[data-theme='dark'] .of-calls-root {
  --hub-bg-surface: #1b1b1f;
  --hub-bg-surface-subtle: #222227;
  --hub-bg-surface-hover: rgba(255, 255, 255, 0.06);
  --hub-bg-pill: rgba(255, 255, 255, 0.08);
  --hub-text-primary: #f5f5f7;
  --hub-text-secondary: #a1a1aa;
  --hub-text-tertiary: #71717a;
  --hub-border-subtle: rgba(255, 255, 255, 0.085);
  --hub-border-strong: rgba(255, 255, 255, 0.16);
  --hub-accent: #0a84ff;
  --hub-accent-soft: rgba(10, 132, 255, 0.18);
  --hub-danger: #ff453a;
  --hub-danger-soft: rgba(255, 69, 58, 0.16);
}

@media (max-width: 980px) {
  .of-calls-workspace {
    grid-template-columns: minmax(0, 1fr);
  }

  .of-calls-list-scroll {
    max-height: 240px;
  }

  .of-calls-columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
`;
