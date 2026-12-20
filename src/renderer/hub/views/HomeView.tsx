import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AVERAGE_TYPING_WPM, buildMilestoneSummary } from '../../../shared/milestones';

export type PermissionState =
  | 'granted'
  | 'denied'
  | 'not-determined'
  | 'restricted'
  | 'unknown';

export type PermissionKind = 'microphone' | 'accessibility' | 'inputMonitoring';

export interface PermissionStatusMap {
  microphone: PermissionState;
  accessibility: PermissionState;
  inputMonitoring?: PermissionState;
}

export interface HomeStats {
  averageWpm: number;
  wordsDictated: number;
  timeSavedSeconds: number;
  dictationCount?: number;
  dailyStreakDays?: number;
  todayWords?: number;
  baselineTypingWpm?: number;
}

/** Loose input shape compatible with `TranscriptItem` and `HistoryEntry`. */
export interface RecentTranscriptInput {
  id: string;
  formattedText?: string;
  rawText?: string;
  text?: string;
  createdAt?: number;
  durationMs?: number;
  wordCount?: number;
  wpm?: number;
  appName?: string | null;
  style?: string | null;
  sttProvider?: string | null;
  llmProvider?: string | null;
  injected?: boolean;
  error?: string | null;
}

/** Normalized recent dictation entry rendered in the Home activity feed. */
export interface RecentActivityItem {
  id: string;
  formattedText: string;
  rawText: string;
  hasCleanupChanges: boolean;
  createdAt: number;
  durationMs: number;
  wordCount: number;
  wpm: number;
  appName: string | null;
  style: string | null;
  injected: boolean;
  error: string | null;
}

export interface DailyActivityPoint {
  dayKey: string;
  label: string;
  words: number;
  count: number;
  isToday: boolean;
}

export interface ActivitySummary {
  todayWords: number;
  dailyStreakDays: number;
  weeklyPoints: DailyActivityPoint[];
  weeklyWords: number;
  topAppName: string | null;
}

export interface HomeViewProps {
  userName?: string;
  shortcutLabel?: string;
  stats?: Partial<HomeStats>;
  permissions?: Partial<PermissionStatusMap>;
  recentTranscripts?: ReadonlyArray<RecentTranscriptInput>;
  maxRecentItems?: number;
  isDictating?: boolean;
  liveTranscript?: string;
  onRefreshStats?: () => Promise<Partial<HomeStats> | void> | void;
  onRefreshPermissions?: () => Promise<Partial<PermissionStatusMap> | void> | void;
  onRefreshActivity?: () => Promise<ReadonlyArray<RecentTranscriptInput> | void> | void;
  onRequestPermission?: (kind: PermissionKind) => Promise<PermissionState | boolean | void> | void;
  onOpenPermissionSettings?: (kind: PermissionKind) => Promise<boolean | void> | void;
  onStartTestDictation?: () => Promise<void> | void;
  onStopTestDictation?: () => Promise<void> | void;
  onCopyTranscript?: (
    text: string,
    item: RecentActivityItem
  ) => Promise<boolean | void> | boolean | void;
  onOpenHistory?: () => void;
  onOpenSettings?: () => void;
  className?: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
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

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

/**
 * Matches `window.openflow` from `src/preload/index.ts` as well as optional
 * fallback bridge shapes (`window.openFlow`, `window.electronAPI`).
 */
interface PreloadBridgeLike {
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, cb: (payload: unknown) => void) => (() => void) | void;
  app?: {
    getState?: () => Promise<unknown>;
    checkPermissions?: () => Promise<unknown>;
    requestPermission?: (kind: 'microphone' | 'accessibility') => Promise<boolean>;
    openPermissionSettings?: (kind: 'microphone' | 'accessibility') => Promise<boolean>;
  };
  dictation?: {
    start?: (options?: { mode?: string }) => Promise<void>;
    stop?: () => Promise<unknown>;
    cancel?: () => Promise<void>;
    startTest?: () => Promise<void>;
    stopTest?: () => Promise<void>;
    onTranscript?: (
      cb: (payload: string | { text?: string; isFinal?: boolean }) => void
    ) => (() => void) | void;
    onStatusChange?: (cb: (active: boolean) => void) => (() => void) | void;
  };
  transcripts?: {
    list?: (filter?: { limit?: number; offset?: number }) => Promise<unknown>;
    copy?: (id: string) => Promise<boolean>;
    stats?: () => Promise<unknown>;
  };
  history?: {
    list?: (filter?: { limit?: number; offset?: number }) => Promise<unknown>;
  };
  settings?: {
    get?: () => Promise<unknown>;
  };
  events?: {
    onStateChanged?: (cb: (state: unknown) => void) => (() => void) | void;
    onAudioLevel?: (cb: (update: unknown) => void) => (() => void) | void;
    onPartialTranscript?: (cb: (update: unknown) => void) => (() => void) | void;
    onTranscriptCreated?: (cb: (item: unknown) => void) => (() => void) | void;
    onSettingsChanged?: (cb: (settings: unknown) => void) => (() => void) | void;
    onError?: (cb: (error: unknown) => void) => (() => void) | void;
  };
  getStats?: () => Promise<unknown>;
  getPermissions?: () => Promise<unknown>;
  requestPermission?: (kind: PermissionKind) => Promise<unknown>;
  openPermissionSettings?: (kind: PermissionKind) => Promise<unknown>;
  startTestDictation?: () => Promise<void>;
  stopTestDictation?: () => Promise<void>;
  stats?: {
    get?: () => Promise<unknown>;
    onUpdate?: (cb: (stats: unknown) => void) => (() => void) | void;
  };
  permissions?: {
    check?: () => Promise<unknown>;
    get?: () => Promise<unknown>;
    request?: (kind: PermissionKind) => Promise<unknown>;
    openSettings?: (kind: PermissionKind) => Promise<unknown>;
    onChange?: (cb: (perms: unknown) => void) => (() => void) | void;
  };
}

interface BridgeWindowLike {
  openflow?: PreloadBridgeLike;
  openFlow?: PreloadBridgeLike;
  electronAPI?: PreloadBridgeLike;
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

interface EngineSummary {
  providerLabel: string;
  styleLabel: string | null;
}

interface QuickPromptPreset {
  id: string;
  label: string;
  sample: string;
}

const DEFAULT_BASELINE_TYPING_WPM = AVERAGE_TYPING_WPM;
const DEFAULT_SHORTCUT_LABEL = 'Fn';
const DEFAULT_MAX_RECENT_ITEMS = 5;
const RECENT_FETCH_LIMIT = 60;
const WAVE_BAR_COUNT = 24;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const QUICK_TEST_PROMPTS: readonly QuickPromptPreset[] = [
  {
    id: 'slack',
    label: 'Slack update',
    sample: 'Hey team, um, let us push the release review to Thursday at 10 AM.',
  },
  {
    id: 'email',
    label: 'Email reply',
    sample: 'Thanks for sending the proposal over. I will review the timeline this afternoon.',
  },
  {
    id: 'cleanup',
    label: 'Filler cleanup',
    sample: 'So basically I wanted to, like, quickly test how cleanly Open Flow formats speech.',
  },
  {
    id: 'notes',
    label: 'Product note',
    sample: 'Action items: finalize onboarding copy, verify microphone levels, and ship build.',
  },
];

const PROVIDER_LABELS: Record<string, string> = {
  'whisper-local': 'Local Whisper',
  'local-whisper': 'Local Whisper',
  openai: 'OpenAI Whisper',
  groq: 'Groq Whisper',
  deepgram: 'Deepgram',
  custom: 'Custom STT',
};

const DEFAULT_STATS: HomeStats = {
  averageWpm: 0,
  wordsDictated: 0,
  timeSavedSeconds: 0,
  dictationCount: 0,
  dailyStreakDays: 0,
  todayWords: 0,
  baselineTypingWpm: DEFAULT_BASELINE_TYPING_WPM,
};

const DEFAULT_PERMISSIONS: PermissionStatusMap = {
  microphone: 'unknown',
  accessibility: 'unknown',
};

function getBridgeWindow(): BridgeWindowLike | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  return window as unknown as BridgeWindowLike;
}

function getBridge(): PreloadBridgeLike | undefined {
  const win = getBridgeWindow();
  if (!win) {
    return undefined;
  }
  return win.openflow ?? win.openFlow ?? win.electronAPI;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function extractTranscriptText(record: Record<string, unknown>): {
  formattedText: string;
  rawText: string;
} {
  const formatted =
    readNonEmptyString(record.formattedText) ??
    readNonEmptyString(record.text) ??
    readNonEmptyString(record.rawText) ??
    '';
  const raw =
    readNonEmptyString(record.rawText) ??
    readNonEmptyString(record.text) ??
    formatted;
  return { formattedText: formatted, rawText: raw };
}

export function normalizePermissionState(value: unknown): PermissionState {
  if (typeof value === 'boolean') {
    return value ? 'granted' : 'denied';
  }
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (
      lower === 'granted' ||
      lower === 'authorized' ||
      lower === 'allowed' ||
      lower === 'trusted'
    ) {
      return 'granted';
    }
    if (lower === 'denied' || lower === 'refused') {
      return 'denied';
    }
    if (
      lower === 'not-determined' ||
      lower === 'not_determined' ||
      lower === 'prompt' ||
      lower === 'undetermined'
    ) {
      return 'not-determined';
    }
    if (lower === 'restricted') {
      return 'restricted';
    }
  }
  return 'unknown';
}

function normalizePermissionMap(raw: unknown): Partial<PermissionStatusMap> {
  if (!isRecord(raw)) {
    return {};
  }
  const next: Partial<PermissionStatusMap> = {};
  if ('microphone' in raw) {
    next.microphone = normalizePermissionState(raw.microphone);
  }
  if ('accessibility' in raw) {
    next.accessibility = normalizePermissionState(raw.accessibility);
  }
  if ('inputMonitoring' in raw && raw.inputMonitoring !== undefined) {
    next.inputMonitoring = normalizePermissionState(raw.inputMonitoring);
  }
  return next;
}

/**
 * Accepts both `HomeStats` and `TranscriptStats` (`totalWords`, `totalTranscripts`,
 * `averageWpm`, `estimatedTimeSavedMs`) or `HubStats` (`wordsToday`, `totalDictations`,
 * `timeSavedMinutes`).
 */
function normalizeStats(raw: unknown): Partial<HomeStats> {
  if (!isRecord(raw)) {
    return {};
  }
  const next: Partial<HomeStats> = {};

  const averageWpm = readFiniteNumber(raw.averageWpm);
  if (averageWpm !== undefined) {
    next.averageWpm = averageWpm;
  }

  const wordsDictated =
    readFiniteNumber(raw.wordsDictated) ?? readFiniteNumber(raw.totalWords);
  if (wordsDictated !== undefined) {
    next.wordsDictated = wordsDictated;
  }

  const timeSavedSeconds = readFiniteNumber(raw.timeSavedSeconds);
  const estimatedTimeSavedMs = readFiniteNumber(raw.estimatedTimeSavedMs);
  const timeSavedMinutes = readFiniteNumber(raw.timeSavedMinutes);
  if (timeSavedSeconds !== undefined) {
    next.timeSavedSeconds = timeSavedSeconds;
  } else if (estimatedTimeSavedMs !== undefined) {
    next.timeSavedSeconds = Math.round(estimatedTimeSavedMs / 1000);
  } else if (timeSavedMinutes !== undefined) {
    next.timeSavedSeconds = Math.round(timeSavedMinutes * 60);
  }

  const dictationCount =
    readFiniteNumber(raw.dictationCount) ??
    readFiniteNumber(raw.totalTranscripts) ??
    readFiniteNumber(raw.totalDictations);
  if (dictationCount !== undefined) {
    next.dictationCount = dictationCount;
  }

  const todayWords =
    readFiniteNumber(raw.todayWords) ?? readFiniteNumber(raw.wordsToday);
  if (todayWords !== undefined) {
    next.todayWords = todayWords;
  }

  const dailyStreakDays = readFiniteNumber(raw.dailyStreakDays);
  if (dailyStreakDays !== undefined) {
    next.dailyStreakDays = dailyStreakDays;
  }

  const baselineTypingWpm = readFiniteNumber(raw.baselineTypingWpm);
  if (baselineTypingWpm !== undefined && baselineTypingWpm > 0) {
    next.baselineTypingWpm = baselineTypingWpm;
  }

  return next;
}

export function normalizeRecentItem(raw: unknown): RecentActivityItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { formattedText, rawText } = extractTranscriptText(raw);
  const error = readNonEmptyString(raw.error);
  if (!formattedText && !error) {
    return null;
  }

  const createdAt = readFiniteNumber(raw.createdAt) ?? Date.now();
  const id =
    readNonEmptyString(raw.id) ??
    `recent-${createdAt}-${Math.abs(formattedText.length * 31)}`;
  const durationMs = readFiniteNumber(raw.durationMs) ?? 0;
  const wordCount = readFiniteNumber(raw.wordCount) ?? countWords(formattedText);

  let wpm = readFiniteNumber(raw.wpm) ?? 0;
  if (wpm === 0 && wordCount > 0 && durationMs >= 1000) {
    wpm = Math.round((wordCount / durationMs) * 60_000);
  }

  const rawTrimmed = rawText.trim();
  const formattedTrimmed = formattedText.trim();
  const hasCleanupChanges =
    Boolean(rawTrimmed) &&
    Boolean(formattedTrimmed) &&
    rawTrimmed !== formattedTrimmed;

  return {
    id,
    formattedText: formattedTrimmed || error || '',
    rawText: rawTrimmed,
    hasCleanupChanges,
    createdAt,
    durationMs,
    wordCount,
    wpm,
    appName: readNonEmptyString(raw.appName),
    style: readNonEmptyString(raw.style),
    injected: typeof raw.injected === 'boolean' ? raw.injected : true,
    error,
  };
}

function normalizeRecentList(raw: unknown): RecentActivityItem[] {
  const list = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.items)
      ? raw.items
      : [];

  const seen = new Set<string>();
  const normalized: RecentActivityItem[] = [];
  for (const entry of list) {
    const item = normalizeRecentItem(entry);
    if (!item || seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    normalized.push(item);
  }
  return normalized.sort((a, b) => b.createdAt - a.createdAt);
}

interface InputAndNotchSummary {
  shortcut: string | null;
  mouseButton: string | null;
  mouseSendButton: string | null;
  overlayPosition: 'top' | 'bottom' | 'cursor';
  notchStyle: 'notch' | 'pill';
}

function formatShortcutPill(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase().replace(/\s+/g, '');
  if (lower === 'control+alt' || lower === 'ctrl+alt' || lower === 'control+option' || lower === 'ctrl+option') {
    return 'Ctrl + Option';
  }
  if (lower === 'rightalt' || lower === 'rightoption') return 'Right Option';
  if (lower === 'fn' || lower === 'globe') return 'Fn';
  if (lower === 'alt+space' || lower === 'option+space') return 'Option + Space';
  if (lower === 'mouse4' || lower === 'mouseback') return 'Mouse 4 (Back)';
  if (lower === 'mouse5' || lower === 'mouseforward') return 'Mouse 5 (Forward)';
  if (lower === 'mousemiddle' || lower === 'mouse3') return 'Middle Click';
  if (lower === 'mouse6') return 'Mouse 6 (Thumb)';
  return trimmed
    .replace(/\bCommandOrControl\b/g, '⌘/Ctrl')
    .replace(/\bControl\b/g, 'Ctrl')
    .replace(/\bAlt\b/g, 'Option')
    .replace(/\+/g, ' + ');
}

function formatNotchPlacementLabel(position: 'top' | 'bottom' | 'cursor'): string {
  if (position === 'bottom') return 'Bottom Bar';
  if (position === 'cursor') return 'Follow Cursor';
  return 'Top Notch';
}

function extractShortcutFromSettings(raw: unknown): string | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (isRecord(raw.hotkeys)) {
    const candidate = raw.hotkeys.pushToTalk ?? raw.hotkeys.toggleDictation;
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  if (typeof raw.pushToTalkHotkey === 'string' && raw.pushToTalkHotkey.trim().length > 0) {
    return raw.pushToTalkHotkey.trim();
  }
  return null;
}

function extractInputAndNotchFromSettings(raw: unknown): InputAndNotchSummary | null {
  if (!isRecord(raw)) {
    return null;
  }
  const hotkeys = isRecord(raw.hotkeys) ? raw.hotkeys : undefined;
  const general = isRecord(raw.general) ? raw.general : undefined;

  const shortcut = extractShortcutFromSettings(raw);
  const mouseButton =
    readNonEmptyString(hotkeys?.mouseButton) ?? readNonEmptyString(raw.mouseButton);
  const mouseSendButton =
    readNonEmptyString(hotkeys?.mouseSendButton) ?? readNonEmptyString(raw.mouseSendButton);

  const rawPos = general?.overlayPosition ?? raw.overlayPosition;
  const overlayPosition: 'top' | 'bottom' | 'cursor' =
    rawPos === 'top' || rawPos === 'bottom' || rawPos === 'cursor' ? rawPos : 'bottom';

  const rawStyle = general?.notchStyle ?? raw.notchStyle;
  const notchStyle: 'notch' | 'pill' = rawStyle === 'notch' ? 'notch' : 'pill';

  return {
    shortcut,
    mouseButton,
    mouseSendButton,
    overlayPosition,
    notchStyle,
  };
}

function extractEngineSummary(raw: unknown): EngineSummary | null {
  if (!isRecord(raw)) {
    return null;
  }
  let providerRaw: string | null = null;
  let styleRaw: string | null = null;

  if (isRecord(raw.transcription)) {
    providerRaw = readNonEmptyString(raw.transcription.sttProvider);
  } else {
    providerRaw = readNonEmptyString(raw.transcriptionProvider);
  }

  if (isRecord(raw.formatting)) {
    styleRaw = readNonEmptyString(raw.formatting.defaultStyle);
  } else {
    styleRaw = readNonEmptyString(raw.tone);
  }

  if (!providerRaw && !styleRaw) {
    return null;
  }

  const providerLabel = providerRaw
    ? PROVIDER_LABELS[providerRaw] ?? providerRaw
    : 'Voice Engine';
  const styleLabel = styleRaw
    ? `${styleRaw.charAt(0).toUpperCase()}${styleRaw.slice(1)}`
    : null;
  return { providerLabel, styleLabel };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

export function computeTimeSavedSeconds(
  wordsDictated: number,
  averageWpm: number,
  baselineTypingWpm = DEFAULT_BASELINE_TYPING_WPM
): number {
  if (wordsDictated <= 0 || averageWpm <= 0 || baselineTypingWpm <= 0) {
    return 0;
  }
  const typingSeconds = (wordsDictated / baselineTypingWpm) * 60;
  const dictationSeconds = (wordsDictated / averageWpm) * 60;
  return Math.max(0, Math.round(typingSeconds - dictationSeconds));
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(value))
  );
}

export function formatTimeSaved(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds === 0) {
    return '0m';
  }
  if (seconds < 60) {
    return '< 1m';
  }
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${minutes}m`;
  }
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${minutes}m`;
}

export function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return '';
  }
  const diffMs = Math.max(0, now - timestamp);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) {
    return 'Just now';
  }
  if (diffMin < 60) {
    return `${diffMin}m ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24 && getDayKey(timestamp) === getDayKey(now)) {
    return `${diffHours}h ago`;
  }
  const yesterdayKey = getDayKey(now - MS_PER_DAY);
  if (getDayKey(timestamp) === yesterdayKey) {
    return 'Yesterday';
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(timestamp));
}

function formatDurationCompact(durationMs: number): string | null {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return null;
  }
  const seconds = Math.max(1, Math.round(durationMs / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  return formatTimer(seconds);
}

function getDayKey(timestamp: number): string {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfLocalDay(timestamp: number): Date {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function computeActivitySummary(
  items: ReadonlyArray<RecentActivityItem>,
  now = Date.now()
): ActivitySummary {
  const dayTotals = new Map<string, { words: number; count: number }>();
  const appCounts = new Map<string, number>();

  for (const item of items) {
    if (!Number.isFinite(item.createdAt) || item.createdAt <= 0) {
      continue;
    }
    const key = getDayKey(item.createdAt);
    const prev = dayTotals.get(key) ?? { words: 0, count: 0 };
    dayTotals.set(key, {
      words: prev.words + Math.max(0, item.wordCount),
      count: prev.count + 1,
    });
    if (item.appName) {
      appCounts.set(item.appName, (appCounts.get(item.appName) ?? 0) + 1);
    }
  }

  const todayDate = startOfLocalDay(now);
  const todayKey = getDayKey(todayDate.getTime());
  const todayWords = dayTotals.get(todayKey)?.words ?? 0;

  let dailyStreakDays = 0;
  const cursor = new Date(todayDate.getTime());
  if (!dayTotals.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dayTotals.has(getDayKey(cursor.getTime()))) {
    dailyStreakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const weeklyPoints: DailyActivityPoint[] = [];
  let weeklyWords = 0;

  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(todayDate.getTime());
    day.setDate(todayDate.getDate() - offset);
    const key = getDayKey(day.getTime());
    const entry = dayTotals.get(key);
    const words = entry?.words ?? 0;
    weeklyWords += words;
    weeklyPoints.push({
      dayKey: key,
      label: weekdayFmt.format(day).slice(0, 3),
      words,
      count: entry?.count ?? 0,
      isToday: offset === 0,
    });
  }

  let topAppName: string | null = null;
  let topAppCount = 0;
  for (const [name, count] of appCounts.entries()) {
    if (count > topAppCount) {
      topAppName = name;
      topAppCount = count;
    }
  }

  return {
    todayWords,
    dailyStreakDays,
    weeklyPoints,
    weeklyWords,
    topAppName,
  };
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand copy fallback.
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

function buildWaveBars(level: number, bands: number[] | undefined, tick: number, active: boolean): number[] {
  const result: number[] = [];
  for (let i = 0; i < WAVE_BAR_COUNT; i += 1) {
    if (!active) {
      const center = (WAVE_BAR_COUNT - 1) / 2;
      const dist = Math.abs(i - center) / center;
      result.push(0.14 + (1 - dist) * 0.08);
      continue;
    }
    const bandVal =
      bands && bands.length > 0
        ? bands[Math.floor((i / WAVE_BAR_COUNT) * bands.length)] ?? level
        : level;
    const clampedLevel = Math.max(0.08, Math.min(1, Number.isFinite(bandVal) ? bandVal : 0.15));
    const wave =
      0.55 +
      0.45 * Math.sin(tick * 0.45 + i * 0.58) * Math.cos(tick * 0.23 - i * 0.27);
    const center = (WAVE_BAR_COUNT - 1) / 2;
    const envelope = 1 - Math.abs(i - center) / (center * 1.45);
    const height = Math.max(0.16, Math.min(1, clampedLevel * (0.45 + 0.55 * wave) * envelope + 0.16));
    result.push(height);
  }
  return result;
}

async function fetchStatsFromBridge(bridge: PreloadBridgeLike): Promise<Partial<HomeStats> | null> {
  if (bridge.transcripts?.stats) {
    return normalizeStats(await bridge.transcripts.stats());
  }
  if (bridge.stats?.get) {
    return normalizeStats(await bridge.stats.get());
  }
  if (bridge.getStats) {
    return normalizeStats(await bridge.getStats());
  }
  if (bridge.invoke) {
    return normalizeStats(await bridge.invoke('transcripts:stats'));
  }
  return null;
}

async function fetchPermissionsFromBridge(
  bridge: PreloadBridgeLike
): Promise<Partial<PermissionStatusMap> | null> {
  if (bridge.app?.checkPermissions) {
    return normalizePermissionMap(await bridge.app.checkPermissions());
  }
  if (bridge.permissions?.check) {
    return normalizePermissionMap(await bridge.permissions.check());
  }
  if (bridge.permissions?.get) {
    return normalizePermissionMap(await bridge.permissions.get());
  }
  if (bridge.getPermissions) {
    return normalizePermissionMap(await bridge.getPermissions());
  }
  if (bridge.invoke) {
    return normalizePermissionMap(await bridge.invoke('app:check-permissions'));
  }
  return null;
}

async function fetchRecentFromBridge(bridge: PreloadBridgeLike): Promise<RecentActivityItem[] | null> {
  if (bridge.transcripts?.list) {
    return normalizeRecentList(await bridge.transcripts.list({ limit: RECENT_FETCH_LIMIT }));
  }
  if (bridge.history?.list) {
    return normalizeRecentList(await bridge.history.list({ limit: RECENT_FETCH_LIMIT }));
  }
  if (bridge.invoke) {
    return normalizeRecentList(await bridge.invoke('transcripts:list', { limit: RECENT_FETCH_LIMIT }));
  }
  return null;
}

interface PermissionMeta {
  kind: PermissionKind;
  title: string;
  description: string;
  required: boolean;
}

const PERMISSION_CATALOG: readonly PermissionMeta[] = [
  {
    kind: 'microphone',
    title: 'Microphone',
    description: 'Captures your voice locally for live speech-to-text transcription.',
    required: true,
  },
  {
    kind: 'accessibility',
    title: 'Accessibility',
    description: 'Inserts dictated text directly into whichever app you are focused on.',
    required: true,
  },
  {
    kind: 'inputMonitoring',
    title: 'Input Monitoring',
    description: 'Listens for your push-to-talk hotkey globally across all apps.',
    required: false,
  },
];

function getPermissionBadge(state: PermissionState): {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
} {
  switch (state) {
    case 'granted':
      return { label: 'Granted', tone: 'success' };
    case 'denied':
      return { label: 'Denied', tone: 'danger' };
    case 'restricted':
      return { label: 'Restricted', tone: 'danger' };
    case 'not-determined':
      return { label: 'Not granted', tone: 'warning' };
    default:
      return { label: 'Check needed', tone: 'neutral' };
  }
}

/* ==========================================================================
   Inline Icons
   ========================================================================== */

const MicIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10a7 7 0 0 0 14 0" />
    <line x1="12" y1="17" x2="12" y2="22" />
    <line x1="8" y1="22" x2="16" y2="22" />
  </svg>
);

const StopIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="6" y="6" width="12" height="12" rx="2.5" />
  </svg>
);

const BoltIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);

const ClockIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7 12 12 15.5 14" />
  </svg>
);

const TextIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 6h16" />
    <path d="M4 12h12" />
    <path d="M4 18h8" />
  </svg>
);

const FlameIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 2c1 3 4 5.2 4 9a4 4 0 1 1-8 0c0-1.9.8-3.6 2-5-.2 1.6.7 2.8 2 3-1-2.5-.5-4.8 0-7z" />
  </svg>
);

const ActivityIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </svg>
);

const ShieldCheckIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 2l7 3.5v6c0 4.8-3 8.8-7 10.5-4-1.7-7-5.7-7-10.5v-6L12 2z" />
    <polyline points="9 12 11.2 14.2 15.5 9.8" />
  </svg>
);

const RefreshIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
);

const CopyIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const CheckIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const SparkleIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
  </svg>
);

const ArrowRightIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
);

/* ==========================================================================
   Subcomponents
   ========================================================================== */

interface StatCardProps {
  label: string;
  value: string;
  detail: string;
  badge?: string;
  badgeTone?: 'brand' | 'success' | 'warm';
  icon: React.ReactNode;
  footerExtra?: React.ReactNode;
}

const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  detail,
  badge,
  badgeTone = 'brand',
  icon,
  footerExtra,
}) => (
  <article className="of-home-stat-card">
    <div className="of-home-stat-top">
      <span className="of-home-stat-label">{label}</span>
      <span className="of-home-stat-icon">{icon}</span>
    </div>
    <div className="of-home-stat-value-row">
      <span className="of-home-stat-value">{value}</span>
      {badge ? (
        <span className={`of-home-stat-badge of-home-stat-badge--${badgeTone}`}>
          {badge}
        </span>
      ) : null}
    </div>
    <p className="of-home-stat-detail">{detail}</p>
    {footerExtra}
  </article>
);

/* ==========================================================================
   Scoped Wispr-Inspired Styles
   ========================================================================== */

const SCOPED_STYLES = `
.of-home-root {
  --of-bg: var(--hub-bg-canvas, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-muted: var(--hub-bg-surface-subtle, #f2f2f6);
  --of-surface-hover: var(--hub-bg-surface-hover, rgba(20, 20, 24, 0.04));
  --of-border: var(--hub-border-subtle, rgba(20, 20, 24, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(20, 20, 24, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --of-accent: var(--hub-text-primary, #141418);
  --of-accent-fg: var(--hub-bg-surface, #ffffff);
  --of-brand: var(--hub-accent, #007aff);
  --of-brand-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --of-success: var(--hub-status-ready, #15803d);
  --of-success-bg: rgba(40, 205, 65, 0.13);
  --of-warning: #b45309;
  --of-warning-bg: rgba(255, 159, 10, 0.14);
  --of-danger: var(--hub-danger, #dc2626);
  --of-danger-bg: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --of-neutral-bg: rgba(128, 128, 140, 0.12);
  --of-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.03));
  color: var(--of-text);
  background: var(--of-bg);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  width: 100%;
  padding: 24px 28px 36px;
  box-sizing: border-box;
}

.hub-shell .of-home-root {
  background: transparent;
  padding: 0;
}

@media (prefers-color-scheme: dark) {
  .of-home-root {
    --of-bg: var(--hub-bg-canvas, #131316);
    --of-surface: var(--hub-bg-surface, #1b1b1f);
    --of-surface-muted: var(--hub-bg-surface-subtle, #222227);
    --of-surface-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
    --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --of-text: var(--hub-text-primary, #f5f5f7);
    --of-text-muted: var(--hub-text-secondary, #a1a1aa);
    --of-text-tertiary: var(--hub-text-tertiary, #71717a);
    --of-accent: var(--hub-text-primary, #f5f5f7);
    --of-accent-fg: var(--hub-bg-canvas, #131316);
    --of-brand: var(--hub-accent, #0a84ff);
    --of-brand-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --of-success: var(--hub-status-ready, #30d158);
    --of-success-bg: rgba(48, 209, 88, 0.15);
    --of-warning: #fbbf24;
    --of-warning-bg: rgba(251, 191, 36, 0.16);
    --of-danger: var(--hub-danger, #ff453a);
    --of-danger-bg: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
    --of-neutral-bg: rgba(255, 255, 255, 0.1);
    --of-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.32));
  }
}

[data-theme="light"] .of-home-root {
  --of-bg: var(--hub-bg-canvas, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-muted: var(--hub-bg-surface-subtle, #f2f2f6);
  --of-surface-hover: var(--hub-bg-surface-hover, rgba(20, 20, 24, 0.04));
  --of-border: var(--hub-border-subtle, rgba(20, 20, 24, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(20, 20, 24, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --of-accent: var(--hub-text-primary, #141418);
  --of-accent-fg: var(--hub-bg-surface, #ffffff);
  --of-brand: var(--hub-accent, #007aff);
  --of-brand-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --of-success: var(--hub-status-ready, #15803d);
  --of-success-bg: rgba(40, 205, 65, 0.13);
  --of-warning: #b45309;
  --of-warning-bg: rgba(255, 159, 10, 0.14);
  --of-danger: var(--hub-danger, #dc2626);
  --of-danger-bg: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --of-neutral-bg: rgba(128, 128, 140, 0.12);
  --of-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.03));
}

[data-theme="dark"] .of-home-root {
  --of-bg: var(--hub-bg-canvas, #131316);
  --of-surface: var(--hub-bg-surface, #1b1b1f);
  --of-surface-muted: var(--hub-bg-surface-subtle, #222227);
  --of-surface-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --of-text: var(--hub-text-primary, #f5f5f7);
  --of-text-muted: var(--hub-text-secondary, #a1a1aa);
  --of-text-tertiary: var(--hub-text-tertiary, #71717a);
  --of-accent: var(--hub-text-primary, #f5f5f7);
  --of-accent-fg: var(--hub-bg-canvas, #131316);
  --of-brand: var(--hub-accent, #0a84ff);
  --of-brand-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --of-success: var(--hub-status-ready, #30d158);
  --of-success-bg: rgba(48, 209, 88, 0.15);
  --of-warning: #fbbf24;
  --of-warning-bg: rgba(251, 191, 36, 0.16);
  --of-danger: var(--hub-danger, #ff453a);
  --of-danger-bg: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
  --of-neutral-bg: rgba(255, 255, 255, 0.1);
  --of-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.32));
}

.of-home-container {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.of-home-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 20px 22px;
  border-radius: 18px;
  background: linear-gradient(135deg, var(--of-surface) 0%, var(--of-surface-muted) 100%);
  border: 1px solid var(--of-border);
  box-shadow: var(--of-shadow);
}

.of-home-title {
  margin: 0;
  font-size: 22px;
  font-weight: 680;
  letter-spacing: -0.028em;
  line-height: 1.2;
}

.of-home-subtitle {
  margin: 6px 0 0;
  font-size: 13.5px;
  color: var(--of-text-muted);
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-home-kbd {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  font-family: var(--hub-font-mono, ui-monospace, SFMono-Regular, monospace);
  background: var(--of-surface);
  border: 1px solid var(--of-border-strong);
  color: var(--of-text);
  box-shadow: 0 1px 0 var(--of-border);
}

.of-home-kbd--mouse {
  background: var(--of-brand-soft);
  border-color: transparent;
  color: var(--of-brand);
}

.of-home-kbd--send {
  background: var(--of-surface-muted);
  border-color: var(--of-border);
  color: var(--of-text-muted);
}

.of-home-notch-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 560;
  border: 1px solid var(--of-border);
  background: var(--of-surface);
  color: var(--of-text-muted);
}

.of-home-notch-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--of-brand);
  flex-shrink: 0;
}

.of-home-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 560;
  border: 1px solid var(--of-border);
  background: var(--of-surface);
}

.of-home-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.of-home-status-dot--ok {
  background: var(--of-success);
  box-shadow: 0 0 0 3px var(--of-success-bg);
}

.of-home-status-dot--warn {
  background: var(--of-warning);
  box-shadow: 0 0 0 3px var(--of-warning-bg);
}

.of-home-status-dot--live {
  background: var(--of-brand);
  box-shadow: 0 0 0 3px var(--of-brand-soft);
  animation: of-home-pulse 1.2s ease-in-out infinite;
}

.of-home-stats-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.of-home-milestone-card {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px;
  border-radius: 18px;
  background: linear-gradient(135deg, var(--of-surface) 0%, var(--of-surface-muted) 100%);
  border: 1px solid var(--of-border);
  box-shadow: var(--of-shadow);
}

.of-home-milestone-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.of-home-milestone-lead {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  flex: 1 1 320px;
}

.of-home-milestone-emoji {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: var(--of-brand-soft);
  border: 1px solid var(--of-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  line-height: 1;
  flex-shrink: 0;
}

.of-home-milestone-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.of-home-milestone-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-home-milestone-rank {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.01em;
  background: var(--of-brand-soft);
  color: var(--of-brand);
}

.of-home-milestone-tagline {
  font-size: 11.5px;
  color: var(--of-text-tertiary);
}

.of-home-milestone-headline {
  margin: 0;
  font-size: 17px;
  font-weight: 680;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: var(--of-text);
}

.of-home-milestone-speed {
  margin: 0;
  font-size: 13px;
  font-weight: 560;
  color: var(--of-text-muted);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.of-home-milestone-fact {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-radius: 12px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  font-size: 12.5px;
  font-weight: 550;
  color: var(--of-text);
  line-height: 1.35;
  align-self: center;
}

.of-home-milestone-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.of-home-milestone-progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
}

.of-home-milestone-progress-next {
  font-weight: 560;
  color: var(--of-text-muted);
}

.of-home-milestone-progress-pct {
  font-weight: 650;
  color: var(--of-text);
}

.of-home-milestone-track {
  height: 7px;
  width: 100%;
  border-radius: 999px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  overflow: hidden;
}

.of-home-milestone-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--of-brand), var(--of-success));
  transition: width 280ms ease;
}

.of-home-stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 900px) {
  .of-home-stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .of-home-root {
    padding: 16px;
  }
  .of-home-stats-grid {
    grid-template-columns: 1fr;
  }
}

.of-home-stat-card {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 15px;
  padding: 16px 18px;
  box-shadow: var(--of-shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-home-stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-home-stat-label {
  font-size: 12px;
  font-weight: 580;
  color: var(--of-text-muted);
}

.of-home-stat-icon {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--of-surface-muted);
  color: var(--of-text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.of-home-stat-value-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-stat-value {
  font-size: 25px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  user-select: text;
}

.of-home-stat-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--of-brand-soft);
  color: var(--of-brand);
  white-space: nowrap;
}

.of-home-stat-badge--success {
  background: var(--of-success-bg);
  color: var(--of-success);
}

.of-home-stat-badge--warm {
  background: var(--of-warning-bg);
  color: var(--of-warning);
}

.of-home-stat-detail {
  margin: 0;
  font-size: 12px;
  color: var(--of-text-muted);
  line-height: 1.38;
}

.of-home-speed-meter {
  margin-top: 2px;
  height: 4px;
  width: 100%;
  border-radius: 999px;
  background: var(--of-surface-muted);
  overflow: hidden;
}

.of-home-speed-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--of-brand), var(--of-success));
  transition: width 260ms ease;
}

.of-home-cadence-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 12px 18px;
  border-radius: 14px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  box-shadow: var(--of-shadow);
}

.of-home-cadence-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.of-home-cadence-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--of-text);
}

.of-home-cadence-sub {
  font-size: 12px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
}

.of-home-sparkline {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.of-home-spark-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 28px;
}

.of-home-spark-track {
  width: 10px;
  height: 30px;
  border-radius: 999px;
  background: var(--of-surface-muted);
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}

.of-home-spark-fill {
  width: 100%;
  border-radius: 999px;
  background: var(--of-brand);
  opacity: 0.6;
  transition: height 220ms ease;
}

.of-home-spark-day.is-today .of-home-spark-fill {
  opacity: 1;
  background: linear-gradient(180deg, var(--of-brand), var(--of-success));
}

.of-home-spark-day.is-empty .of-home-spark-fill {
  background: var(--of-border-strong);
  opacity: 0.45;
}

.of-home-spark-label {
  font-size: 10.5px;
  font-weight: 550;
  color: var(--of-text-tertiary);
}

.of-home-spark-day.is-today .of-home-spark-label {
  color: var(--of-text);
  font-weight: 650;
}

.of-home-card {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 16px;
  padding: 20px 22px;
  box-shadow: var(--of-shadow);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.of-home-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-home-card-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-card-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 650;
  letter-spacing: -0.015em;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.of-home-engine-chip {
  font-size: 11px;
  font-weight: 580;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  color: var(--of-text-muted);
}

.of-home-card-desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--of-text-muted);
  line-height: 1.45;
}

.of-home-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 560;
  font-family: inherit;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface);
  color: var(--of-text);
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-home-btn:hover:not(:disabled) {
  background: var(--of-surface-muted);
}

.of-home-btn:focus-visible,
.of-home-textarea:focus-visible,
.of-home-chip-btn:focus-visible {
  outline: 2px solid var(--of-brand);
  outline-offset: 2px;
}

.of-home-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.of-home-btn--primary {
  background: var(--of-accent);
  color: var(--of-accent-fg);
  border-color: transparent;
}

.of-home-btn--primary:hover:not(:disabled) {
  opacity: 0.9;
  background: var(--of-accent);
}

.of-home-btn--recording {
  background: var(--of-danger);
  color: #ffffff;
  border-color: transparent;
}

.of-home-btn--recording:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--of-danger);
}

.of-home-btn--sm {
  padding: 5px 10px;
  font-size: 12px;
  border-radius: 8px;
}

.of-home-voice-stage {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 13px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.of-home-voice-stage.is-listening {
  border-color: var(--of-brand);
  box-shadow: 0 0 0 3px var(--of-brand-soft);
}

.of-home-wave-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-home-waveform {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 26px;
  flex: 1;
  min-width: 140px;
}

.of-home-wave-bar {
  flex: 1;
  max-width: 6px;
  min-width: 3px;
  border-radius: 999px;
  background: var(--of-border-strong);
  transition: height 90ms ease, background-color 150ms ease;
}

.of-home-voice-stage.is-listening .of-home-wave-bar {
  background: var(--of-brand);
}

.of-home-prompts-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-home-prompts-label {
  font-size: 11.5px;
  font-weight: 550;
  color: var(--of-text-tertiary);
  margin-right: 2px;
}

.of-home-chip-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--of-border);
  background: var(--of-surface);
  color: var(--of-text-muted);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.of-home-chip-btn:hover {
  background: var(--of-surface-hover);
  color: var(--of-text);
}

.of-home-chip-btn.is-selected {
  background: var(--of-brand-soft);
  border-color: transparent;
  color: var(--of-brand);
}

.of-home-prompt-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--of-surface);
  border: 1px dashed var(--of-border-strong);
  font-size: 12.5px;
  color: var(--of-text-muted);
}

.of-home-prompt-quote {
  color: var(--of-text);
  font-style: italic;
}

.of-home-textarea {
  width: 100%;
  min-height: 112px;
  resize: vertical;
  box-sizing: border-box;
  border-radius: 11px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface);
  color: var(--of-text);
  font-family: inherit;
  font-size: 14.5px;
  line-height: 1.55;
  padding: 12px 14px;
  user-select: text;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-home-textarea--active {
  border-color: var(--of-brand);
}

.of-home-textarea::placeholder {
  color: var(--of-text-muted);
}

.of-home-test-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-home-test-metrics {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12.5px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
  flex-wrap: wrap;
}

.of-home-listening-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--of-danger-bg);
  color: var(--of-danger);
  font-weight: 600;
  font-size: 12px;
}

.of-home-idle-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  color: var(--of-text-muted);
  font-weight: 550;
  font-size: 12px;
}

.of-home-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  animation: of-home-pulse 1.2s ease-in-out infinite;
}

@keyframes of-home-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.8); }
}

.of-home-test-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-feedback {
  font-size: 12.5px;
  color: var(--of-text-muted);
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 9px;
  padding: 8px 12px;
  line-height: 1.4;
}

.of-home-activity-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-home-activity-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-home-activity-item:hover {
  border-color: var(--of-border-strong);
}

.of-home-activity-main {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  flex: 1;
}

.of-home-activity-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.48;
  color: var(--of-text);
  user-select: text;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.of-home-activity-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
}

.of-home-activity-app {
  display: inline-flex;
  align-items: center;
  padding: 1.5px 7px;
  border-radius: 6px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  color: var(--of-text);
  font-weight: 560;
}

.of-home-activity-cleaned {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1.5px 7px;
  border-radius: 999px;
  background: var(--of-brand-soft);
  color: var(--of-brand);
  font-weight: 600;
}

.of-home-activity-error {
  display: inline-flex;
  align-items: center;
  padding: 1.5px 7px;
  border-radius: 999px;
  background: var(--of-danger-bg);
  color: var(--of-danger);
  font-weight: 600;
}

.of-home-empty {
  padding: 22px 16px;
  border-radius: 12px;
  background: var(--of-surface-muted);
  border: 1px dashed var(--of-border-strong);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.of-home-empty-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--of-text);
}

.of-home-empty-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
}

.of-home-perm-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-home-perm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  flex-wrap: wrap;
}

.of-home-perm-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 200px;
  flex: 1;
}

.of-home-perm-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-perm-title {
  font-size: 13.5px;
  font-weight: 600;
}

.of-home-perm-optional {
  font-size: 11px;
  color: var(--of-text-muted);
  font-weight: 500;
}

.of-home-perm-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-home-perm-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-home-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}

.of-home-badge--success {
  color: var(--of-success);
  background: var(--of-success-bg);
}

.of-home-badge--warning {
  color: var(--of-warning);
  background: var(--of-warning-bg);
}

.of-home-badge--danger {
  color: var(--of-danger);
  background: var(--of-danger-bg);
}

.of-home-badge--neutral {
  color: var(--of-text-muted);
  background: var(--of-neutral-bg);
}
`;

export const HomeView: React.FC<HomeViewProps> = ({
  userName,
  shortcutLabel: shortcutLabelProp,
  stats: statsProp,
  permissions: permissionsProp,
  recentTranscripts: recentTranscriptsProp,
  maxRecentItems = DEFAULT_MAX_RECENT_ITEMS,
  isDictating: isDictatingProp,
  liveTranscript,
  onRefreshStats,
  onRefreshPermissions,
  onRefreshActivity,
  onRequestPermission,
  onOpenPermissionSettings,
  onStartTestDictation,
  onStopTestDictation,
  onCopyTranscript,
  onOpenHistory,
  onOpenSettings,
  className,
}) => {
  const [bridgeStats, setBridgeStats] = useState<Partial<HomeStats>>({});
  const [bridgePermissions, setBridgePermissions] = useState<Partial<PermissionStatusMap>>({});
  const [bridgeRecent, setBridgeRecent] = useState<RecentActivityItem[]>([]);
  const [bridgeShortcut, setBridgeShortcut] = useState<string | null>(null);
  const [bridgeMouseButton, setBridgeMouseButton] = useState<string | null>(null);
  const [bridgeMouseSendButton, setBridgeMouseSendButton] = useState<string | null>(null);
  const [bridgeOverlayPosition, setBridgeOverlayPosition] = useState<'top' | 'bottom' | 'cursor'>('bottom');
  const [engineSummary, setEngineSummary] = useState<EngineSummary | null>(null);
  const [isRefreshingPerms, setIsRefreshingPerms] = useState(false);
  const [isRefreshingActivity, setIsRefreshingActivity] = useState(false);
  const [pendingPermKind, setPendingPermKind] = useState<PermissionKind | null>(null);
  const [showPermDetails, setShowPermDetails] = useState(false);

  const [testText, setTestText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isLocalTesting, setIsLocalTesting] = useState(false);
  const [isBridgeRecording, setIsBridgeRecording] = useState(false);
  const [isBridgeProcessing, setIsBridgeProcessing] = useState(false);
  const [testElapsedSec, setTestElapsedSec] = useState(0);
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [audioBands, setAudioBands] = useState<number[] | undefined>(undefined);
  const [waveTick, setWaveTick] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const testStartMsRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const itemCopyTimerRef = useRef<number | null>(null);
  const awaitingTimerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isBoxFocusedRef = useRef(false);
  const isLocalTestingRef = useRef(false);
  const awaitingTestResultRef = useRef(false);
  const isMountedRef = useRef(true);
  const lastAppendedTranscriptIdRef = useRef<string | null>(null);
  const hasRealAudioLevelRef = useRef(false);

  useEffect(() => {
    isLocalTestingRef.current = isLocalTesting;
  }, [isLocalTesting]);

  const shortcutLabel = shortcutLabelProp ?? bridgeShortcut ?? DEFAULT_SHORTCUT_LABEL;
  const formattedShortcutLabel = useMemo(
    () => (shortcutLabelProp ? shortcutLabelProp : formatShortcutPill(shortcutLabel)),
    [shortcutLabel, shortcutLabelProp],
  );
  const formattedMouseButton = useMemo(
    () => (bridgeMouseButton ? formatShortcutPill(bridgeMouseButton) : null),
    [bridgeMouseButton],
  );
  const formattedMouseSendButton = useMemo(
    () => (bridgeMouseSendButton ? formatShortcutPill(bridgeMouseSendButton) : null),
    [bridgeMouseSendButton],
  );
  const notchPlacementLabel = useMemo(
    () => formatNotchPlacementLabel(bridgeOverlayPosition),
    [bridgeOverlayPosition],
  );

  const recentItems: RecentActivityItem[] = useMemo(() => {
    if (recentTranscriptsProp) {
      return normalizeRecentList(recentTranscriptsProp);
    }
    return bridgeRecent;
  }, [bridgeRecent, recentTranscriptsProp]);

  const activitySummary = useMemo(
    () => computeActivitySummary(recentItems),
    [recentItems]
  );

  const stats: HomeStats = useMemo(() => {
    const merged: HomeStats = {
      ...DEFAULT_STATS,
      ...bridgeStats,
      ...statsProp,
      todayWords:
        statsProp?.todayWords ??
        bridgeStats.todayWords ??
        activitySummary.todayWords,
      dailyStreakDays:
        statsProp?.dailyStreakDays ??
        bridgeStats.dailyStreakDays ??
        activitySummary.dailyStreakDays,
    };
    const baseline =
      merged.baselineTypingWpm && merged.baselineTypingWpm > 0
        ? merged.baselineTypingWpm
        : DEFAULT_BASELINE_TYPING_WPM;
    const derivedTimeSaved =
      merged.timeSavedSeconds > 0
        ? merged.timeSavedSeconds
        : computeTimeSavedSeconds(merged.wordsDictated, merged.averageWpm, baseline);
    return {
      ...merged,
      baselineTypingWpm: baseline,
      timeSavedSeconds: derivedTimeSaved,
    };
  }, [activitySummary.dailyStreakDays, activitySummary.todayWords, bridgeStats, statsProp]);

  const permissions: PermissionStatusMap = useMemo(
    () => ({
      ...DEFAULT_PERMISSIONS,
      ...bridgePermissions,
      ...permissionsProp,
    }),
    [bridgePermissions, permissionsProp]
  );

  const loadInitialData = useCallback(async () => {
    const bridge = getBridge();
    if (!bridge) {
      return;
    }
    try {
      const [fetchedStats, fetchedPerms, fetchedState, fetchedSettings, fetchedRecent] =
        await Promise.all([
          fetchStatsFromBridge(bridge).catch(() => null),
          fetchPermissionsFromBridge(bridge).catch(() => null),
          bridge.app?.getState ? bridge.app.getState().catch(() => null) : Promise.resolve(null),
          bridge.settings?.get ? bridge.settings.get().catch(() => null) : Promise.resolve(null),
          fetchRecentFromBridge(bridge).catch(() => null),
        ]);

      if (!isMountedRef.current) {
        return;
      }

      if (fetchedStats) {
        setBridgeStats((prev) => ({ ...prev, ...fetchedStats }));
      }
      if (fetchedPerms) {
        setBridgePermissions((prev) => ({ ...prev, ...fetchedPerms }));
      }
      if (fetchedRecent) {
        setBridgeRecent(fetchedRecent);
      }
      if (isRecord(fetchedState)) {
        if (isRecord(fetchedState.permissions)) {
          setBridgePermissions((prev) => ({
            ...prev,
            ...normalizePermissionMap(fetchedState.permissions),
          }));
        }
        if (typeof fetchedState.isRecording === 'boolean') {
          setIsBridgeRecording(fetchedState.isRecording);
        }
        if (typeof fetchedState.isProcessing === 'boolean') {
          setIsBridgeProcessing(fetchedState.isProcessing);
        }
        if (typeof fetchedState.audioLevel === 'number') {
          setAudioLevel(fetchedState.audioLevel);
        }
      }
      const inputAndNotch = extractInputAndNotchFromSettings(fetchedSettings);
      if (inputAndNotch) {
        if (inputAndNotch.shortcut) {
          setBridgeShortcut(inputAndNotch.shortcut);
        }
        setBridgeMouseButton(inputAndNotch.mouseButton);
        setBridgeMouseSendButton(inputAndNotch.mouseSendButton);
        setBridgeOverlayPosition(inputAndNotch.overlayPosition);
      }
      const summary = extractEngineSummary(fetchedSettings);
      if (summary) {
        setEngineSummary(summary);
      }
    } catch {
      // Keep safe defaults when preload bridge calls are unavailable.
    }
  }, []);

  useEffect(() => {
    void loadInitialData();

    const bridge = getBridge();
    if (!bridge) {
      return;
    }

    const cleanups: Array<() => void> = [];
    const registerCleanup = (maybeCleanup: (() => void) | void) => {
      if (typeof maybeCleanup === 'function') {
        cleanups.push(maybeCleanup);
      }
    };

    if (bridge.events?.onStateChanged) {
      registerCleanup(
        bridge.events.onStateChanged((nextState) => {
          if (!isRecord(nextState)) {
            return;
          }
          if (isRecord(nextState.permissions)) {
            setBridgePermissions((prev) => ({
              ...prev,
              ...normalizePermissionMap(nextState.permissions),
            }));
          }
          if (typeof nextState.isRecording === 'boolean') {
            setIsBridgeRecording(nextState.isRecording);
          }
          if (typeof nextState.isProcessing === 'boolean') {
            setIsBridgeProcessing(nextState.isProcessing);
          }
          if (typeof nextState.audioLevel === 'number') {
            setAudioLevel(nextState.audioLevel);
          }
        })
      );
    }

    if (bridge.events?.onAudioLevel) {
      registerCleanup(
        bridge.events.onAudioLevel((update) => {
          if (!isRecord(update)) {
            return;
          }
          hasRealAudioLevelRef.current = true;
          if (typeof update.level === 'number' && Number.isFinite(update.level)) {
            setAudioLevel(Math.max(0, Math.min(1, update.level)));
          }
          if (Array.isArray(update.bands)) {
            setAudioBands(
              update.bands.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
            );
          }
        })
      );
    }

    if (bridge.events?.onPartialTranscript) {
      registerCleanup(
        bridge.events.onPartialTranscript((update) => {
          if (
            !isBoxFocusedRef.current &&
            !isLocalTestingRef.current &&
            !awaitingTestResultRef.current
          ) {
            return;
          }
          if (!isRecord(update) || typeof update.text !== 'string') {
            return;
          }
          if (update.isFinal) {
            const finalText = update.text.trim();
            if (finalText) {
              setTestText((prev) => (prev ? `${prev.trimEnd()} ${finalText}` : finalText));
            }
            setInterimText('');
          } else {
            setInterimText(update.text);
          }
        })
      );
    }

    if (bridge.events?.onTranscriptCreated) {
      registerCleanup(
        bridge.events.onTranscriptCreated((item) => {
          if (isRecord(item)) {
            const normalized = normalizeRecentItem(item);
            if (normalized) {
              setBridgeRecent((prev) => {
                const filtered = prev.filter((existing) => existing.id !== normalized.id);
                return [normalized, ...filtered].slice(0, RECENT_FETCH_LIMIT);
              });
            }

            if (
              isBoxFocusedRef.current ||
              isLocalTestingRef.current ||
              awaitingTestResultRef.current
            ) {
              const itemId = typeof item.id === 'string' ? item.id : null;
              const alreadyAppended = Boolean(
                itemId && lastAppendedTranscriptIdRef.current === itemId
              );
              if (!alreadyAppended) {
                const { formattedText } = extractTranscriptText(item);
                if (formattedText) {
                  if (itemId) {
                    lastAppendedTranscriptIdRef.current = itemId;
                  }
                  setTestText((prev) =>
                    prev ? `${prev.trimEnd()} ${formattedText}` : formattedText
                  );
                  setInterimText('');
                }
              }
              awaitingTestResultRef.current = false;
              if (awaitingTimerRef.current !== null) {
                window.clearTimeout(awaitingTimerRef.current);
                awaitingTimerRef.current = null;
              }
            }
          }

          void fetchStatsFromBridge(bridge)
            .then((nextStats) => {
              if (isMountedRef.current && nextStats) {
                setBridgeStats((prev) => ({ ...prev, ...nextStats }));
              }
            })
            .catch(() => undefined);
        })
      );
    }

    if (bridge.events?.onSettingsChanged) {
      registerCleanup(
        bridge.events.onSettingsChanged((nextSettings) => {
          const inputAndNotch = extractInputAndNotchFromSettings(nextSettings);
          if (inputAndNotch) {
            if (inputAndNotch.shortcut) {
              setBridgeShortcut(inputAndNotch.shortcut);
            }
            setBridgeMouseButton(inputAndNotch.mouseButton);
            setBridgeMouseSendButton(inputAndNotch.mouseSendButton);
            setBridgeOverlayPosition(inputAndNotch.overlayPosition);
          }
          const summary = extractEngineSummary(nextSettings);
          if (summary) {
            setEngineSummary(summary);
          }
        })
      );
    }

    if (bridge.events?.onError) {
      registerCleanup(
        bridge.events.onError((err) => {
          if (
            !isRecord(err) ||
            typeof err.message !== 'string' ||
            (!isLocalTestingRef.current && !awaitingTestResultRef.current)
          ) {
            return;
          }
          setTestNotice(err.message);
          setIsLocalTesting(false);
          awaitingTestResultRef.current = false;
        })
      );
    }

    if (bridge.stats?.onUpdate) {
      registerCleanup(
        bridge.stats.onUpdate((next) => {
          setBridgeStats((prev) => ({ ...prev, ...normalizeStats(next) }));
        })
      );
    }

    if (bridge.permissions?.onChange) {
      registerCleanup(
        bridge.permissions.onChange((next) => {
          setBridgePermissions((prev) => ({ ...prev, ...normalizePermissionMap(next) }));
        })
      );
    }

    if (bridge.dictation?.onStatusChange) {
      registerCleanup(
        bridge.dictation.onStatusChange((active) => {
          setIsBridgeRecording(Boolean(active));
        })
      );
    }

    if (bridge.dictation?.onTranscript) {
      registerCleanup(
        bridge.dictation.onTranscript((payload) => {
          const text =
            typeof payload === 'string'
              ? payload
              : isRecord(payload) && typeof payload.text === 'string'
                ? payload.text
                : '';
          if (!text) {
            return;
          }
          const isFinal =
            typeof payload === 'string' ? true : isRecord(payload) && payload.isFinal !== false;
          if (isFinal) {
            setTestText((prev) => (prev ? `${prev.trimEnd()} ${text.trim()}` : text.trim()));
            setInterimText('');
          } else {
            setInterimText(text);
          }
        })
      );
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, [loadInitialData]);

  useEffect(() => {
    if (typeof liveTranscript === 'string' && liveTranscript.length > 0) {
      setInterimText(liveTranscript);
    } else if (liveTranscript === '') {
      setInterimText('');
    }
  }, [liveTranscript]);

  const isListening = Boolean(isDictatingProp || isLocalTesting || isBridgeRecording);

  useEffect(() => {
    if (!isListening) {
      testStartMsRef.current = null;
      hasRealAudioLevelRef.current = false;
      setAudioLevel(0);
      setAudioBands(undefined);
      return;
    }
    if (isBoxFocusedRef.current || isLocalTesting) {
      awaitingTestResultRef.current = true;
      if (awaitingTimerRef.current !== null) {
        window.clearTimeout(awaitingTimerRef.current);
        awaitingTimerRef.current = null;
      }
    }
    testStartMsRef.current = Date.now();
    setTestElapsedSec(0);
    const timerInterval = window.setInterval(() => {
      if (testStartMsRef.current !== null) {
        setTestElapsedSec(Math.max(0, Math.floor((Date.now() - testStartMsRef.current) / 1000)));
      }
    }, 500);

    const waveInterval = window.setInterval(() => {
      setWaveTick((prev) => prev + 1);
      if (!hasRealAudioLevelRef.current) {
        setAudioLevel((prev) => (prev > 0.1 ? prev : 0.36));
      }
    }, 110);

    return () => {
      window.clearInterval(timerInterval);
      window.clearInterval(waveInterval);
      testStartMsRef.current = null;
    };
  }, [isListening, isLocalTesting]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors on unmount.
        }
        recognitionRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (itemCopyTimerRef.current !== null) {
        window.clearTimeout(itemCopyTimerRef.current);
      }
      if (awaitingTimerRef.current !== null) {
        window.clearTimeout(awaitingTimerRef.current);
      }
    };
  }, []);

  const handleRefreshPermissions = useCallback(async () => {
    setIsRefreshingPerms(true);
    try {
      if (onRefreshPermissions) {
        const result = await onRefreshPermissions();
        if (isMountedRef.current && result) {
          setBridgePermissions((prev) => ({ ...prev, ...normalizePermissionMap(result) }));
        }
      } else {
        const bridge = getBridge();
        if (bridge) {
          const perms = await fetchPermissionsFromBridge(bridge);
          if (isMountedRef.current && perms) {
            setBridgePermissions((prev) => ({ ...prev, ...perms }));
          }
        }
      }
      if (onRefreshStats) {
        const nextStats = await onRefreshStats();
        if (isMountedRef.current && nextStats) {
          setBridgeStats((prev) => ({ ...prev, ...normalizeStats(nextStats) }));
        }
      } else {
        const bridge = getBridge();
        if (bridge) {
          const fetchedStats = await fetchStatsFromBridge(bridge).catch(() => null);
          if (isMountedRef.current && fetchedStats) {
            setBridgeStats((prev) => ({ ...prev, ...fetchedStats }));
          }
        }
      }
    } finally {
      if (isMountedRef.current) {
        setIsRefreshingPerms(false);
      }
    }
  }, [onRefreshPermissions, onRefreshStats]);

  const handleRefreshActivity = useCallback(async () => {
    setIsRefreshingActivity(true);
    try {
      if (onRefreshActivity) {
        const items = await onRefreshActivity();
        if (isMountedRef.current && items) {
          setBridgeRecent(normalizeRecentList(items));
        }
        return;
      }
      const bridge = getBridge();
      if (bridge) {
        const [recent, fetchedStats] = await Promise.all([
          fetchRecentFromBridge(bridge).catch(() => null),
          fetchStatsFromBridge(bridge).catch(() => null),
        ]);
        if (isMountedRef.current) {
          if (recent) {
            setBridgeRecent(recent);
          }
          if (fetchedStats) {
            setBridgeStats((prev) => ({ ...prev, ...fetchedStats }));
          }
        }
      }
    } finally {
      if (isMountedRef.current) {
        setIsRefreshingActivity(false);
      }
    }
  }, [onRefreshActivity]);

  const handlePermissionAction = useCallback(
    async (kind: PermissionKind, currentState: PermissionState) => {
      setPendingPermKind(kind);
      try {
        const shouldOpenSettings =
          currentState === 'denied' || currentState === 'restricted' || kind !== 'microphone';

        if (shouldOpenSettings && onOpenPermissionSettings) {
          await onOpenPermissionSettings(kind);
          return;
        }
        if (onRequestPermission) {
          const next = await onRequestPermission(kind);
          if (next !== undefined) {
            setBridgePermissions((prev) => ({ ...prev, [kind]: normalizePermissionState(next) }));
          }
          return;
        }

        const bridge = getBridge();
        const coreKind = kind === 'microphone' || kind === 'accessibility' ? kind : null;

        if (shouldOpenSettings) {
          if (coreKind && bridge?.app?.openPermissionSettings) {
            await bridge.app.openPermissionSettings(coreKind);
          } else if (bridge?.permissions?.openSettings) {
            await bridge.permissions.openSettings(kind);
          } else if (bridge?.openPermissionSettings) {
            await bridge.openPermissionSettings(kind);
          }
        } else if (coreKind && bridge?.app?.requestPermission) {
          const granted = await bridge.app.requestPermission(coreKind);
          setBridgePermissions((prev) => ({
            ...prev,
            [kind]: granted ? 'granted' : 'denied',
          }));
        } else if (bridge?.permissions?.request) {
          const res = await bridge.permissions.request(kind);
          if (res !== undefined) {
            setBridgePermissions((prev) => ({ ...prev, [kind]: normalizePermissionState(res) }));
          }
        } else if (bridge?.requestPermission) {
          const res = await bridge.requestPermission(kind);
          if (res !== undefined) {
            setBridgePermissions((prev) => ({ ...prev, [kind]: normalizePermissionState(res) }));
          }
        } else if (kind === 'microphone' && navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          for (const track of stream.getTracks()) {
            track.stop();
          }
          setBridgePermissions((prev) => ({ ...prev, microphone: 'granted' }));
        }

        if (isMountedRef.current && bridge) {
          const refreshed = await fetchPermissionsFromBridge(bridge).catch(() => null);
          if (isMountedRef.current && refreshed) {
            setBridgePermissions((prev) => ({ ...prev, ...refreshed }));
          }
        }
      } catch {
        if (isMountedRef.current) {
          setBridgePermissions((prev) => ({ ...prev, [kind]: 'denied' }));
        }
      } finally {
        if (isMountedRef.current) {
          setPendingPermKind(null);
        }
      }
    },
    [onOpenPermissionSettings, onRequestPermission]
  );

  const stopTestDictation = useCallback(async () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if recognition already ended.
      }
      recognitionRef.current = null;
    }
    awaitingTestResultRef.current = true;
    if (awaitingTimerRef.current !== null) {
      window.clearTimeout(awaitingTimerRef.current);
    }
    awaitingTimerRef.current = window.setTimeout(() => {
      awaitingTestResultRef.current = false;
      awaitingTimerRef.current = null;
    }, 30_000);

    setIsLocalTesting(false);
    setInterimText('');

    if (onStopTestDictation) {
      await onStopTestDictation();
      return;
    }
    const bridge = getBridge();
    if (bridge?.dictation?.stopTest) {
      await bridge.dictation.stopTest();
    } else if (bridge?.stopTestDictation) {
      await bridge.stopTestDictation();
    } else if (bridge?.dictation?.stop) {
      const item = await bridge.dictation.stop().catch(() => null);
      if (isRecord(item)) {
        const itemId = typeof item.id === 'string' ? item.id : null;
        if (itemId && lastAppendedTranscriptIdRef.current === itemId) {
          return;
        }
        const { formattedText } = extractTranscriptText(item);
        if (formattedText) {
          if (itemId) {
            lastAppendedTranscriptIdRef.current = itemId;
          }
          setTestText((prev) => (prev ? `${prev.trimEnd()} ${formattedText}` : formattedText));
        }
      }
    }
  }, [onStopTestDictation]);

  const startTestDictation = useCallback(async () => {
    setTestNotice(null);
    testStartMsRef.current = Date.now();
    setTestElapsedSec(0);
    isBoxFocusedRef.current = true;
    textareaRef.current?.focus();

    const bridge = getBridge();
    const startHandler: (() => Promise<unknown> | void) | undefined = onStartTestDictation
      ? () => onStartTestDictation()
      : bridge?.dictation?.startTest
        ? () => bridge.dictation!.startTest!()
        : bridge?.startTestDictation
          ? () => bridge.startTestDictation!()
          : bridge?.dictation?.start
            ? () => bridge.dictation!.start!({ mode: 'toggle' })
            : undefined;

    if (startHandler) {
      awaitingTestResultRef.current = true;
      setIsLocalTesting(true);
      try {
        await startHandler();
      } catch (err) {
        awaitingTestResultRef.current = false;
        if (isMountedRef.current) {
          setIsLocalTesting(false);
          const msg = err instanceof Error ? err.message : 'Unable to start dictation test';
          setTestNotice(`${msg}. You can still type in the box to measure words and WPM.`);
        }
      }
      return;
    }

    const win = getBridgeWindow();
    const SpeechRec = win?.SpeechRecognition ?? win?.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = navigator.language || 'en-US';

        recognition.onresult = (event) => {
          let finalChunk = '';
          let interimChunk = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            const transcript = result[0]?.transcript ?? '';
            if (result.isFinal) {
              finalChunk += transcript;
            } else {
              interimChunk += transcript;
            }
          }
          if (finalChunk.trim()) {
            setTestText((prev) =>
              prev ? `${prev.trimEnd()} ${finalChunk.trim()}` : finalChunk.trim()
            );
          }
          setInterimText(interimChunk);
        };

        recognition.onerror = (event) => {
          const reason = event.error || event.message || 'unknown error';
          setTestNotice(
            `Voice test stopped (${reason}). You can still test by holding ${shortcutLabel} or typing.`
          );
          setIsLocalTesting(false);
          setInterimText('');
        };

        recognition.onend = () => {
          setIsLocalTesting(false);
          setInterimText('');
          recognitionRef.current = null;
        };

        recognitionRef.current = recognition;
        setIsLocalTesting(true);
        recognition.start();
        return;
      } catch {
        recognitionRef.current = null;
      }
    }

    setTestNotice(
      `Ready in sandbox mode — hold ${shortcutLabel} to dictate with Open Flow, or type here to measure words and WPM.`
    );
  }, [onStartTestDictation, shortcutLabel]);

  const handleToggleTest = useCallback(() => {
    if (isListening) {
      void stopTestDictation();
    } else {
      void startTestDictation();
    }
  }, [isListening, startTestDictation, stopTestDictation]);

  const handleTextareaChange = useCallback((event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    if (value.length > 0 && testStartMsRef.current === null) {
      testStartMsRef.current = Date.now();
    }
    setTestText(value);
    setInterimText('');
  }, []);

  const handleTextareaKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === 'Escape' && isListening) {
        event.preventDefault();
        void stopTestDictation();
      }
    },
    [isListening, stopTestDictation]
  );

  const handleClearTest = useCallback(() => {
    awaitingTestResultRef.current = false;
    if (awaitingTimerRef.current !== null) {
      window.clearTimeout(awaitingTimerRef.current);
      awaitingTimerRef.current = null;
    }
    setTestText('');
    setInterimText('');
    setTestElapsedSec(0);
    setTestNotice(null);
    testStartMsRef.current = isListening ? Date.now() : null;
  }, [isListening]);

  const handleCopyTest = useCallback(async () => {
    const content = [testText, interimText].filter(Boolean).join(' ').trim();
    if (!content) {
      return;
    }
    const copiedOk = await copyTextToClipboard(content);
    if (copiedOk && isMountedRef.current) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) setCopied(false);
      }, 1600);
    }
  }, [interimText, testText]);

  const handleCopyActivityItem = useCallback(
    async (item: RecentActivityItem) => {
      let copiedOk = false;
      if (onCopyTranscript) {
        const res = await onCopyTranscript(item.formattedText, item);
        copiedOk = res !== false;
      } else {
        const bridge = getBridge();
        if (bridge?.transcripts?.copy) {
          copiedOk = await bridge.transcripts.copy(item.id).catch(() => false);
        }
        if (!copiedOk) {
          copiedOk = await copyTextToClipboard(item.formattedText);
        }
      }
      if (copiedOk && isMountedRef.current) {
        setCopiedItemId(item.id);
        if (itemCopyTimerRef.current !== null) {
          window.clearTimeout(itemCopyTimerRef.current);
        }
        itemCopyTimerRef.current = window.setTimeout(() => {
          if (isMountedRef.current) setCopiedItemId(null);
        }, 1600);
      }
    },
    [onCopyTranscript]
  );

  const displayedTestValue = interimText
    ? testText
      ? `${testText.trimEnd()} ${interimText}`
      : interimText
    : testText;

  const sandboxWordCount = useMemo(() => countWords(displayedTestValue), [displayedTestValue]);

  const sandboxWpm = useMemo(() => {
    if (sandboxWordCount === 0 || testElapsedSec < 2) {
      return null;
    }
    return Math.round((sandboxWordCount / testElapsedSec) * 60);
  }, [sandboxWordCount, testElapsedSec]);

  const waveBars = useMemo(
    () => buildWaveBars(audioLevel, audioBands, waveTick, isListening),
    [audioBands, audioLevel, isListening, waveTick]
  );

  const selectedPrompt = useMemo(
    () => QUICK_TEST_PROMPTS.find((p) => p.id === selectedPromptId) ?? null,
    [selectedPromptId]
  );

  const visiblePermissions = useMemo(
    () =>
      PERMISSION_CATALOG.filter(
        (item) => item.required || permissions[item.kind] !== undefined
      ),
    [permissions]
  );

  const allRequiredGranted = useMemo(
    () =>
      PERMISSION_CATALOG.filter((item) => item.required).every(
        (item) => permissions[item.kind] === 'granted'
      ),
    [permissions]
  );

  const baselineWpm = stats.baselineTypingWpm ?? DEFAULT_BASELINE_TYPING_WPM;

  const speedBadge = useMemo(() => {
    if (stats.averageWpm <= 0 || baselineWpm <= 0) {
      return undefined;
    }
    const ratio = stats.averageWpm / baselineWpm;
    if (ratio >= 1.2) {
      return `${ratio.toFixed(1)}× faster`;
    }
    return undefined;
  }, [baselineWpm, stats.averageWpm]);

  const speedMeterPercent = useMemo(() => {
    if (stats.averageWpm <= 0) {
      return 0;
    }
    return Math.max(12, Math.min(100, Math.round((stats.averageWpm / (baselineWpm * 4)) * 100)));
  }, [baselineWpm, stats.averageWpm]);

  const wordsDetail = useMemo(() => {
    const parts: string[] = [];
    if (typeof stats.dictationCount === 'number' && stats.dictationCount > 0) {
      parts.push(
        `${formatNumber(stats.dictationCount)} ${
          stats.dictationCount === 1 ? 'dictation' : 'dictations'
        }`
      );
    }
    if (activitySummary.topAppName) {
      parts.push(`Top app: ${activitySummary.topAppName}`);
    }
    if (parts.length > 0) {
      return parts.join(' • ');
    }
    return stats.wordsDictated > 0
      ? 'Lifetime transcribed words'
      : 'Dictate anywhere to start tracking';
  }, [activitySummary.topAppName, stats.dictationCount, stats.wordsDictated]);

  const streakDays = stats.dailyStreakDays ?? 0;
  const todayWords = stats.todayWords ?? 0;

  const milestone = useMemo(
    () =>
      buildMilestoneSummary({
        totalWords: stats.wordsDictated,
        averageWpm: stats.averageWpm,
        totalSessions: stats.dictationCount,
        streakDays,
      }),
    [stats.averageWpm, stats.dictationCount, stats.wordsDictated, streakDays]
  );
  const maxWeeklyWords = useMemo(
    () => Math.max(1, ...activitySummary.weeklyPoints.map((p) => p.words)),
    [activitySummary.weeklyPoints]
  );

  const visibleRecentItems = useMemo(
    () => recentItems.slice(0, Math.max(1, maxRecentItems)),
    [maxRecentItems, recentItems]
  );

  const greeting = userName?.trim() ? `Welcome back, ${userName.trim()}` : 'Welcome back';
  const showPermRows = !allRequiredGranted || showPermDetails;

  return (
    <section
      className={className ? `of-home-root ${className}` : 'of-home-root'}
      aria-label="Open Flow Home"
    >
      <style>{SCOPED_STYLES}</style>
      <div className="of-home-container">
        <header className="of-home-hero">
          <div>
            <h1 className="of-home-title">{greeting}</h1>
            <p className="of-home-subtitle">
              <span>Hold</span>
              <kbd className="of-home-kbd" data-testid="home-keyboard-shortcut">
                {formattedShortcutLabel}
              </kbd>
              {formattedMouseButton ? (
                <>
                  <span>or</span>
                  <kbd className="of-home-kbd of-home-kbd--mouse" data-testid="home-mouse-shortcut">
                    {formattedMouseButton}
                  </kbd>
                </>
              ) : null}
              {formattedMouseSendButton ? (
                <kbd className="of-home-kbd of-home-kbd--send" data-testid="home-mouse-send-shortcut">
                  {formattedMouseSendButton} · Send
                </kbd>
              ) : null}
              <span>anywhere to dictate cleanly at speaking speed.</span>
            </p>
          </div>
          <div className="of-home-header-actions">
            <span
              className="of-home-notch-pill"
              data-testid="home-notch-badge"
              title={`Transcription Notch: ${notchPlacementLabel}`}
            >
              <span className="of-home-notch-dot" aria-hidden="true" />
              {notchPlacementLabel}
            </span>
            <span className="of-home-status-pill" role="status">
              <span
                className={`of-home-status-dot ${
                  isListening
                    ? 'of-home-status-dot--live'
                    : allRequiredGranted
                      ? 'of-home-status-dot--ok'
                      : 'of-home-status-dot--warn'
                }`}
              />
              {isListening
                ? 'Listening now'
                : allRequiredGranted
                  ? 'Ready to dictate'
                  : 'Setup incomplete'}
            </span>
            {onOpenHistory ? (
              <button type="button" className="of-home-btn of-home-btn--sm" onClick={onOpenHistory}>
                History
              </button>
            ) : null}
            {onOpenSettings ? (
              <button
                type="button"
                className="of-home-btn of-home-btn--sm"
                onClick={onOpenSettings}
              >
                Settings
              </button>
            ) : null}
          </div>
        </header>

        <section className="of-home-stats-section" aria-label="Dictation statistics">
          <article
            className="of-home-milestone-card"
            data-testid="home-milestone-card"
            aria-label="Voice milestone progress"
          >
            <div className="of-home-milestone-top">
              <div className="of-home-milestone-lead">
                <span className="of-home-milestone-emoji" aria-hidden="true">
                  {milestone.current.emoji}
                </span>
                <div className="of-home-milestone-copy">
                  <div className="of-home-milestone-eyebrow">
                    <span className="of-home-milestone-rank">{milestone.current.title}</span>
                    <span className="of-home-milestone-tagline">{milestone.current.tagline}</span>
                  </div>
                  <h2 className="of-home-milestone-headline">
                    {milestone.current.emoji} {milestone.headline}
                  </h2>
                  <p className="of-home-milestone-speed">
                    <span aria-hidden="true">⚡</span>
                    <span>{milestone.speedLine}</span>
                  </p>
                </div>
              </div>
              <div className="of-home-milestone-fact" data-testid="home-milestone-fun-fact">
                <span aria-hidden="true">{milestone.timeSavedMinutes >= 4 ? '☕' : '✨'}</span>
                <span>{milestone.funFact}</span>
              </div>
            </div>

            <div className="of-home-milestone-progress">
              <div className="of-home-milestone-progress-meta">
                <span className="of-home-milestone-progress-next">
                  {milestone.next
                    ? `Next: ${milestone.next.title} · ${formatNumber(milestone.wordsToNext)} words to go`
                    : 'All voice milestones unlocked 🏆'}
                </span>
                <span className="of-home-milestone-progress-pct">{milestone.progressPct}%</span>
              </div>
              <div
                className="of-home-milestone-track"
                role="progressbar"
                aria-label="Progress toward next voice milestone"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={milestone.progressPct}
              >
                <div
                  className="of-home-milestone-fill"
                  style={{ width: `${Math.max(milestone.totalWords > 0 ? 4 : 0, milestone.progressPct)}%` }}
                />
              </div>
            </div>
          </article>

          <div className="of-home-stats-grid">
            <StatCard
              label="Total words"
              value={formatNumber(stats.wordsDictated)}
              badge={todayWords > 0 ? `+${formatNumber(todayWords)} today` : undefined}
              badgeTone="success"
              detail={wordsDetail}
              icon={<TextIcon />}
            />
            <StatCard
              label="Average speed"
              value={stats.averageWpm > 0 ? `${Math.round(stats.averageWpm)} WPM` : '—'}
              badge={speedBadge}
              badgeTone="brand"
              detail={`vs ${baselineWpm} WPM average typing`}
              icon={<BoltIcon />}
              footerExtra={
                stats.averageWpm > 0 ? (
                  <div className="of-home-speed-meter" aria-hidden="true">
                    <div
                      className="of-home-speed-fill"
                      style={{ width: `${speedMeterPercent}%` }}
                    />
                  </div>
                ) : null
              }
            />
            <StatCard
              label="Time saved"
              value={formatTimeSaved(stats.timeSavedSeconds)}
              badge={
                milestone.timeSavedMinutes >= 4
                  ? `☕ ${milestone.espressosSaved} ${milestone.espressosSaved === 1 ? 'espresso' : 'espressos'}`
                  : stats.timeSavedSeconds >= 3600
                    ? 'Hours saved'
                    : undefined
              }
              badgeTone="brand"
              detail="Estimated time saved over typing"
              icon={<ClockIcon />}
            />
            <StatCard
              label="Day streak"
              value={streakDays > 0 ? `${streakDays}d` : '0d'}
              badge={
                typeof stats.dictationCount === 'number' && stats.dictationCount > 0
                  ? `${formatNumber(stats.dictationCount)} ${stats.dictationCount === 1 ? 'session' : 'sessions'}`
                  : todayWords > 0
                    ? 'Active today'
                    : undefined
              }
              badgeTone="warm"
              detail={
                streakDays > 0
                  ? `${streakDays} consecutive ${streakDays === 1 ? 'day' : 'days'} in flow`
                  : 'Dictate today to start your streak'
              }
              icon={<FlameIcon />}
            />
          </div>

          <div className="of-home-cadence-bar" aria-label="7-day dictation activity">
            <div className="of-home-cadence-copy">
              <span className="of-home-cadence-title">Last 7 days</span>
              <span className="of-home-cadence-sub">
                {activitySummary.weeklyWords > 0
                  ? `${formatNumber(activitySummary.weeklyWords)} words across the past week`
                  : 'Your daily dictation rhythm appears here as you speak'}
              </span>
            </div>
            <div className="of-home-sparkline">
              {activitySummary.weeklyPoints.map((point) => {
                const pct =
                  point.words > 0
                    ? Math.max(20, Math.round((point.words / maxWeeklyWords) * 100))
                    : 12;
                return (
                  <div
                    key={point.dayKey}
                    className={`of-home-spark-day${point.isToday ? ' is-today' : ''}${
                      point.words === 0 ? ' is-empty' : ''
                    }`}
                    title={`${point.label}: ${formatNumber(point.words)} words (${point.count} ${
                      point.count === 1 ? 'dictation' : 'dictations'
                    })`}
                  >
                    <div className="of-home-spark-track">
                      <div className="of-home-spark-fill" style={{ height: `${pct}%` }} />
                    </div>
                    <span className="of-home-spark-label">{point.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="of-home-card" aria-label="Quick test dictation">
          <div className="of-home-card-header">
            <div>
              <div className="of-home-card-title-row">
                <h2 className="of-home-card-title">
                  <MicIcon size={17} />
                  Quick voice test
                </h2>
                {engineSummary ? (
                  <span className="of-home-engine-chip">
                    {engineSummary.styleLabel
                      ? `${engineSummary.providerLabel} • ${engineSummary.styleLabel}`
                      : engineSummary.providerLabel}
                  </span>
                ) : null}
              </div>
              <p className="of-home-card-desc">
                Focus the box and hold <strong>{shortcutLabel}</strong>, or click{' '}
                <strong>Start test</strong> to verify your microphone and transcription.
              </p>
            </div>
            <button
              type="button"
              className={`of-home-btn ${
                isListening ? 'of-home-btn--recording' : 'of-home-btn--primary'
              }`}
              onClick={handleToggleTest}
            >
              {isListening ? <StopIcon size={14} /> : <MicIcon size={15} />}
              {isListening ? 'Stop test' : 'Start test'}
            </button>
          </div>

          <div className={`of-home-voice-stage${isListening ? ' is-listening' : ''}`}>
            <div className="of-home-wave-row">
              <div className="of-home-waveform" aria-hidden="true">
                {waveBars.map((height, idx) => (
                  <span
                    key={idx}
                    className="of-home-wave-bar"
                    style={{ height: `${Math.round(height * 100)}%` }}
                  />
                ))}
              </div>
              {isListening ? (
                <span className="of-home-listening-pill">
                  <span className="of-home-pulse-dot" />
                  Listening • {formatTimer(testElapsedSec)}
                </span>
              ) : isBridgeProcessing ? (
                <span className="of-home-idle-pill">Transcribing…</span>
              ) : (
                <span className="of-home-idle-pill">Mic ready</span>
              )}
            </div>

            <div className="of-home-prompts-row">
              <span className="of-home-prompts-label">Try saying:</span>
              {QUICK_TEST_PROMPTS.map((preset) => {
                const isSelected = selectedPromptId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`of-home-chip-btn${isSelected ? ' is-selected' : ''}`}
                    onClick={() =>
                      setSelectedPromptId((prev) => (prev === preset.id ? null : preset.id))
                    }
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {selectedPrompt ? (
              <div className="of-home-prompt-preview">
                <span>
                  Read aloud:{' '}
                  <span className="of-home-prompt-quote">“{selectedPrompt.sample}”</span>
                </span>
                <button
                  type="button"
                  className="of-home-btn of-home-btn--sm"
                  onClick={() => setSelectedPromptId(null)}
                >
                  Hide
                </button>
              </div>
            ) : null}

            <textarea
              ref={textareaRef}
              className={`of-home-textarea ${isListening ? 'of-home-textarea--active' : ''}`}
              value={displayedTestValue}
              onChange={handleTextareaChange}
              onKeyDown={handleTextareaKeyDown}
              onFocus={() => {
                isBoxFocusedRef.current = true;
              }}
              onBlur={() => {
                isBoxFocusedRef.current = false;
              }}
              placeholder={`Click here and hold ${shortcutLabel} to test dictating a quick sentence...`}
              aria-label="Test dictation input"
              aria-live="polite"
            />

            {testNotice ? (
              <div className="of-home-feedback" role="status">
                {testNotice}
              </div>
            ) : null}
          </div>

          <div className="of-home-test-footer">
            <div className="of-home-test-metrics">
              <span>
                {formatNumber(sandboxWordCount)}{' '}
                {sandboxWordCount === 1 ? 'word' : 'words'}
              </span>
              {sandboxWpm !== null ? <span>{sandboxWpm} WPM</span> : null}
            </div>
            <div className="of-home-test-actions">
              <button
                type="button"
                className="of-home-btn of-home-btn--sm"
                onClick={handleCopyTest}
                disabled={sandboxWordCount === 0}
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                className="of-home-btn of-home-btn--sm"
                onClick={handleClearTest}
                disabled={!displayedTestValue && testElapsedSec === 0 && !testNotice}
              >
                Clear
              </button>
            </div>
          </div>
        </section>

        <section className="of-home-card" aria-label="Recent activity">
          <div className="of-home-card-header">
            <div>
              <div className="of-home-card-title-row">
                <h2 className="of-home-card-title">
                  <ActivityIcon size={17} />
                  Recent activity
                </h2>
                {recentItems.length > 0 ? (
                  <span className="of-home-engine-chip">
                    {formatNumber(recentItems.length)} recent
                  </span>
                ) : null}
              </div>
              <p className="of-home-card-desc">
                Your latest voice transcriptions with app context, speed, and quick copy.
              </p>
            </div>
            <div className="of-home-test-actions">
              <button
                type="button"
                className="of-home-btn of-home-btn--sm"
                onClick={handleRefreshActivity}
                disabled={isRefreshingActivity}
              >
                <RefreshIcon />
                {isRefreshingActivity ? 'Refreshing...' : 'Refresh'}
              </button>
              {onOpenHistory ? (
                <button
                  type="button"
                  className="of-home-btn of-home-btn--sm"
                  onClick={onOpenHistory}
                >
                  View all
                  <ArrowRightIcon />
                </button>
              ) : null}
            </div>
          </div>

          {visibleRecentItems.length === 0 ? (
            <div className="of-home-empty">
              <p className="of-home-empty-title">No recent dictations yet</p>
              <p className="of-home-empty-desc">
                Hold <kbd className="of-home-kbd">{shortcutLabel}</kbd> in any app or try the quick
                voice test above to see your activity here.
              </p>
            </div>
          ) : (
            <div className="of-home-activity-list">
              {visibleRecentItems.map((item) => {
                const isItemCopied = copiedItemId === item.id;
                const durationLabel = formatDurationCompact(item.durationMs);
                return (
                  <article key={item.id} className="of-home-activity-item">
                    <div className="of-home-activity-main">
                      <p className="of-home-activity-text">{item.formattedText}</p>
                      <div className="of-home-activity-meta">
                        {item.appName ? (
                          <span className="of-home-activity-app">{item.appName}</span>
                        ) : null}
                        {item.hasCleanupChanges ? (
                          <span className="of-home-activity-cleaned">
                            <SparkleIcon size={11} />
                            Cleaned
                          </span>
                        ) : null}
                        {item.error ? (
                          <span className="of-home-activity-error">Issue</span>
                        ) : null}
                        <span>
                          {formatNumber(item.wordCount)}{' '}
                          {item.wordCount === 1 ? 'word' : 'words'}
                        </span>
                        {item.wpm > 0 ? <span>• {Math.round(item.wpm)} WPM</span> : null}
                        {durationLabel ? <span>• {durationLabel}</span> : null}
                        {item.createdAt > 0 ? (
                          <span>• {formatRelativeTime(item.createdAt)}</span>
                        ) : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="of-home-btn of-home-btn--sm"
                      onClick={() => void handleCopyActivityItem(item)}
                      aria-label={`Copy transcript ${item.id}`}
                    >
                      {isItemCopied ? <CheckIcon /> : <CopyIcon />}
                      {isItemCopied ? 'Copied' : 'Copy'}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="of-home-card" aria-label="Permission status">
          <div className="of-home-card-header">
            <div>
              <div className="of-home-card-title-row">
                <h2 className="of-home-card-title">
                  <ShieldCheckIcon size={17} />
                  Permissions
                </h2>
                {allRequiredGranted ? (
                  <span className="of-home-badge of-home-badge--success">All ready</span>
                ) : null}
              </div>
              <p className="of-home-card-desc">
                {allRequiredGranted
                  ? 'All required system permissions are enabled.'
                  : 'Grant the required permissions below so Open Flow can hear you and insert text.'}
              </p>
            </div>
            <div className="of-home-test-actions">
              {allRequiredGranted ? (
                <button
                  type="button"
                  className="of-home-btn of-home-btn--sm"
                  onClick={() => setShowPermDetails((prev) => !prev)}
                >
                  {showPermDetails ? 'Hide details' : 'Details'}
                </button>
              ) : null}
              <button
                type="button"
                className="of-home-btn of-home-btn--sm"
                onClick={handleRefreshPermissions}
                disabled={isRefreshingPerms}
              >
                <RefreshIcon />
                {isRefreshingPerms ? 'Checking...' : 'Re-check'}
              </button>
            </div>
          </div>

          {showPermRows ? (
            <div className="of-home-perm-list">
              {visiblePermissions.map((item) => {
                const state = permissions[item.kind] ?? 'unknown';
                const badge = getPermissionBadge(state);
                const isGranted = state === 'granted';
                const isBusy = pendingPermKind === item.kind;
                const actionLabel =
                  state === 'denied' || state === 'restricted' || item.kind !== 'microphone'
                    ? 'Open Settings'
                    : 'Grant Access';

                return (
                  <div key={item.kind} className="of-home-perm-row">
                    <div className="of-home-perm-info">
                      <div className="of-home-perm-title-row">
                        <span className="of-home-perm-title">{item.title}</span>
                        {!item.required ? (
                          <span className="of-home-perm-optional">Optional</span>
                        ) : null}
                        <span className={`of-home-badge of-home-badge--${badge.tone}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="of-home-perm-desc">{item.description}</p>
                    </div>
                    {!isGranted ? (
                      <div className="of-home-perm-actions">
                        <button
                          type="button"
                          className="of-home-btn of-home-btn--sm of-home-btn--primary"
                          onClick={() => void handlePermissionAction(item.kind, state)}
                          disabled={isBusy}
                        >
                          {isBusy ? 'Opening...' : actionLabel}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      </div>
    </section>
  );
};

export default HomeView;
