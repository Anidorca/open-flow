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

interface MicOption {
  deviceId: string;
  label: string;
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

interface PreloadBridgeLike {
  isWebShim?: boolean;
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, cb: (payload: unknown) => void) => (() => void) | void;
  app?: {
    getState?: () => Promise<unknown>;
    checkPermissions?: () => Promise<unknown>;
    requestPermission?: (kind: 'microphone' | 'accessibility') => Promise<boolean>;
    openPermissionSettings?: (kind: 'microphone' | 'accessibility') => Promise<boolean>;
  };
  audio?: {
    listDevices?: () => Promise<Array<{ deviceId: string; label: string; isDefault?: boolean }>>;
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
    update?: (patch: Record<string, unknown>) => Promise<unknown>;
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
  startTestDictation?: () => Promise<void>;
  stopTestDictation?: () => Promise<void>;
  stats?: {
    get?: () => Promise<unknown>;
    onUpdate?: (cb: (stats: unknown) => void) => (() => void) | void;
  };
}

interface BridgeWindowLike {
  openflow?: PreloadBridgeLike;
  openFlow?: PreloadBridgeLike;
  electronAPI?: PreloadBridgeLike;
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const DEFAULT_BASELINE_TYPING_WPM = AVERAGE_TYPING_WPM;
const DEFAULT_SHORTCUT_LABEL = 'Control';
const DEFAULT_MAX_RECENT_ITEMS = 3;
const RECENT_FETCH_LIMIT = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const DEFAULT_STATS: HomeStats = {
  averageWpm: 0,
  wordsDictated: 0,
  timeSavedSeconds: 0,
  dictationCount: 0,
  dailyStreakDays: 0,
  todayWords: 0,
  baselineTypingWpm: DEFAULT_BASELINE_TYPING_WPM,
};

function getBridgeWindow(): BridgeWindowLike | undefined {
  if (typeof window === 'undefined') return undefined;
  return window as unknown as BridgeWindowLike;
}

function getBridge(): PreloadBridgeLike | undefined {
  const win = getBridgeWindow();
  if (!win) return undefined;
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

function cleanMicLabel(raw: string): string {
  return raw
    .replace(/^Default\s*-\s*/i, '')
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '')
    .trim();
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
  if (typeof value === 'boolean') return value ? 'granted' : 'denied';
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'granted' || lower === 'authorized' || lower === 'allowed' || lower === 'trusted') {
      return 'granted';
    }
    if (lower === 'denied' || lower === 'refused') return 'denied';
    if (
      lower === 'not-determined' ||
      lower === 'not_determined' ||
      lower === 'prompt' ||
      lower === 'undetermined'
    ) {
      return 'not-determined';
    }
    if (lower === 'restricted') return 'restricted';
  }
  return 'unknown';
}

function normalizeStats(raw: unknown): Partial<HomeStats> {
  if (!isRecord(raw)) return {};
  const next: Partial<HomeStats> = {};

  const averageWpm = readFiniteNumber(raw.averageWpm);
  if (averageWpm !== undefined) next.averageWpm = averageWpm;

  const wordsDictated = readFiniteNumber(raw.wordsDictated) ?? readFiniteNumber(raw.totalWords);
  if (wordsDictated !== undefined) next.wordsDictated = wordsDictated;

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
  if (dictationCount !== undefined) next.dictationCount = dictationCount;

  const todayWords = readFiniteNumber(raw.todayWords) ?? readFiniteNumber(raw.wordsToday);
  if (todayWords !== undefined) next.todayWords = todayWords;

  const dailyStreakDays = readFiniteNumber(raw.dailyStreakDays);
  if (dailyStreakDays !== undefined) next.dailyStreakDays = dailyStreakDays;

  const baselineTypingWpm = readFiniteNumber(raw.baselineTypingWpm);
  if (baselineTypingWpm !== undefined && baselineTypingWpm > 0) {
    next.baselineTypingWpm = baselineTypingWpm;
  }

  return next;
}

export function normalizeRecentItem(raw: unknown): RecentActivityItem | null {
  if (!isRecord(raw)) return null;
  const { formattedText, rawText } = extractTranscriptText(raw);
  const error = readNonEmptyString(raw.error);
  if (!formattedText && !error) return null;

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
    Boolean(rawTrimmed) && Boolean(formattedTrimmed) && rawTrimmed !== formattedTrimmed;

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
    if (!item || seen.has(item.id)) continue;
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
  inputDeviceId: string | null;
  inputDeviceLabel: string | null;
}

function formatShortcutPill(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase().replace(/\s+/g, '');
  if (
    lower === 'control+alt' ||
    lower === 'ctrl+alt' ||
    lower === 'control+option' ||
    lower === 'ctrl+option'
  ) {
    return 'Ctrl + Option';
  }
  if (lower === 'rightalt' || lower === 'rightoption') return 'Right Option';
  if (lower === 'leftalt' || lower === 'leftoption') return 'Left Option';
  if (lower === 'control' || lower === 'ctrl') return 'Control';
  if (lower === 'leftcontrol' || lower === 'leftctrl') return 'Left Control';
  if (lower === 'rightcontrol' || lower === 'rightctrl') return 'Right Control';
  if (lower === 'capslock') return 'Caps Lock';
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

function extractInputAndNotchFromSettings(raw: unknown): InputAndNotchSummary | null {
  if (!isRecord(raw)) return null;
  const hotkeys = isRecord(raw.hotkeys) ? raw.hotkeys : undefined;
  const general = isRecord(raw.general) ? raw.general : undefined;
  const audio = isRecord(raw.audio) ? raw.audio : undefined;

  const rawShortcut =
    readNonEmptyString(hotkeys?.pushToTalk) ??
    readNonEmptyString(hotkeys?.toggleDictation) ??
    readNonEmptyString(raw.pushToTalkHotkey);

  const mouseButton =
    readNonEmptyString(hotkeys?.mouseButton) ?? readNonEmptyString(raw.mouseButton);
  const mouseSendButton =
    readNonEmptyString(hotkeys?.mouseSendButton) ?? readNonEmptyString(raw.mouseSendButton);

  const rawPos = general?.overlayPosition ?? raw.overlayPosition;
  const overlayPosition: 'top' | 'bottom' | 'cursor' =
    rawPos === 'top' || rawPos === 'bottom' || rawPos === 'cursor' ? rawPos : 'bottom';

  const inputDeviceId =
    typeof audio?.inputDeviceId === 'string'
      ? audio.inputDeviceId
      : typeof raw.microphoneId === 'string'
        ? raw.microphoneId
        : null;

  const inputDeviceLabel =
    typeof audio?.inputDeviceLabel === 'string' && audio.inputDeviceLabel.trim()
      ? audio.inputDeviceLabel.trim()
      : typeof raw.inputDeviceLabel === 'string' && raw.inputDeviceLabel.trim()
        ? raw.inputDeviceLabel.trim()
        : null;

  return {
    shortcut: rawShortcut,
    mouseButton,
    mouseSendButton,
    overlayPosition,
    inputDeviceId,
    inputDeviceLabel,
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function computeTimeSavedSeconds(
  wordsDictated: number,
  averageWpm: number,
  baselineTypingWpm = DEFAULT_BASELINE_TYPING_WPM
): number {
  if (wordsDictated <= 0 || averageWpm <= 0 || baselineTypingWpm <= 0) return 0;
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
  if (seconds === 0) return '0m';
  if (seconds < 60) return '< 1m';
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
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

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  const diffMs = Math.max(0, now - timestamp);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24 && getDayKey(timestamp) === getDayKey(now)) return `${diffHours}h ago`;
  const yesterdayKey = getDayKey(now - MS_PER_DAY);
  if (getDayKey(timestamp) === yesterdayKey) return 'Yesterday';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
    new Date(timestamp)
  );
}

export function computeActivitySummary(
  items: ReadonlyArray<RecentActivityItem>,
  now = Date.now()
): ActivitySummary {
  const dayTotals = new Map<string, { words: number; count: number }>();
  const appCounts = new Map<string, number>();

  for (const item of items) {
    if (!Number.isFinite(item.createdAt) || item.createdAt <= 0) continue;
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
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback.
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

async function fetchStatsFromBridge(bridge: PreloadBridgeLike): Promise<Partial<HomeStats> | null> {
  if (bridge.transcripts?.stats) return normalizeStats(await bridge.transcripts.stats());
  if (bridge.stats?.get) return normalizeStats(await bridge.stats.get());
  if (bridge.getStats) return normalizeStats(await bridge.getStats());
  if (bridge.invoke) return normalizeStats(await bridge.invoke('transcripts:stats'));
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

async function enumerateMicrophones(): Promise<{ defaultLabel: string; devices: MicOption[] }> {
  const devices: MicOption[] = [];
  const seen = new Set<string>();
  let defaultLabel = 'Mac Default Microphone';

  const addDevice = (deviceId: string, rawLabel: string) => {
    const id = deviceId.trim();
    if (!id) return;
    if (id === 'default') {
      const cleaned = cleanMicLabel(rawLabel);
      if (cleaned) defaultLabel = `Mac Default (${cleaned})`;
      return;
    }
    if (id === 'communications') return;
    if (seen.has(id)) return;
    seen.add(id);
    const cleaned = cleanMicLabel(rawLabel);
    devices.push({
      deviceId: id,
      label: cleaned || `Microphone ${devices.length + 1}`,
    });
  };

  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      for (const dev of list) {
        if (dev.kind === 'audioinput') {
          addDevice(dev.deviceId, dev.label);
        }
      }
    } catch {
      // Ignore permission / sandbox errors.
    }
  }

  const bridge = getBridge();
  if (devices.length === 0 && bridge?.audio?.listDevices) {
    try {
      const bridgeList = await bridge.audio.listDevices();
      if (Array.isArray(bridgeList)) {
        for (const dev of bridgeList) {
          addDevice(dev.deviceId, dev.label);
        }
      }
    } catch {
      // Ignore bridge errors.
    }
  }

  return { defaultLabel, devices };
}

/* ==========================================================================
   Minimal Inline Icons
   ========================================================================== */

const MicIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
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

const StopIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="6" y="6" width="12" height="12" rx="2.5" />
  </svg>
);

const CopyIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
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

const CheckIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

/* ==========================================================================
   Calm Akai Styles (Obsidian #090802 + Clean #141413 Cards + Mint #c2eae0)
   ========================================================================== */

const SCOPED_STYLES = `
.of-home-root {
  --of-surface: var(--hub-bg-surface, #141413);
  --of-surface-subtle: var(--hub-bg-surface-subtle, #1b1a16);
  --of-surface-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.055));
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.08));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --of-text: var(--hub-text-primary, #f4f4f2);
  --of-muted: var(--hub-text-secondary, rgba(244, 244, 242, 0.62));
  --of-subtle: var(--hub-text-tertiary, rgba(244, 244, 242, 0.38));
  --of-mint: var(--hub-accent, #c2eae0);
  --of-mint-hover: var(--hub-accent-hover, #d4f3eb);
  --of-mint-soft: var(--hub-accent-soft, rgba(194, 234, 224, 0.12));
  --of-mint-fg: var(--hub-accent-fg, #090802);
  --of-go: var(--hub-status-ready, #2ce890);
  --of-go-soft: rgba(44, 232, 144, 0.14);
  --of-danger: var(--hub-danger, #f87171);
  --of-danger-soft: var(--hub-danger-soft, rgba(248, 113, 113, 0.14));

  color: var(--of-text);
  font-family: var(--hub-font-sans, 'Geist', 'Inter', -apple-system, sans-serif);
  width: 100%;
  box-sizing: border-box;
}

.of-home-root *,
.of-home-root *::before,
.of-home-root *::after {
  box-sizing: border-box;
}

.of-home-stack {
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.of-home-card {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 18px;
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.035);
}

/* Card 1: Quick Controls Bar */
.of-home-controls-bar {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 16px;
  padding: 14px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.035);
}

.of-home-mic-picker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 250px;
  min-width: 0;
  padding: 6px 12px;
  border-radius: 11px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  transition: border-color 150ms ease;
}

.of-home-mic-picker:focus-within {
  border-color: var(--of-mint);
}

.of-home-live-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--of-go);
  box-shadow: 0 0 8px rgba(44, 232, 144, 0.65);
  flex-shrink: 0;
}

.of-home-mic-icon {
  color: var(--of-mint);
  display: inline-flex;
  flex-shrink: 0;
}

.of-home-mic-select {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--of-text);
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 500;
  outline: none;
  cursor: pointer;
  text-overflow: ellipsis;
}

.of-home-mic-select option {
  background: var(--hub-bg-surface, #141413);
  color: var(--hub-text-primary, #f4f4f2);
}

.of-home-mic-saved {
  font-size: 11.5px;
  font-weight: 550;
  color: var(--of-go);
  white-space: nowrap;
}

.of-home-pills-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.of-home-shortcut-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 11px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-subtle);
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;
}

.of-home-shortcut-pill:hover {
  border-color: var(--of-border-strong);
  background: var(--of-surface-hover);
  color: var(--of-text);
}

.of-home-kbd {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 6px;
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 11.5px;
  font-weight: 550;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid var(--of-border-strong);
  color: var(--of-text);
}

.of-home-kbd--mint {
  background: var(--of-mint-soft);
  border-color: rgba(194, 234, 224, 0.32);
  color: var(--of-mint);
}

.of-home-notch-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid var(--of-border);
  background: rgba(255, 255, 255, 0.035);
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 150ms ease, color 150ms ease;
}

.of-home-notch-badge:hover {
  border-color: var(--of-border-strong);
  color: var(--of-text);
}

.of-home-notch-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--of-mint);
}

/* Card 2: Fun Milestone & Stats Card */
.of-home-milestone-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-home-milestone-left {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  flex: 1 1 320px;
}

.of-home-kicker {
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--of-mint);
}

.of-home-milestone-headline {
  margin: 0;
  font-size: 23px;
  font-weight: 500;
  letter-spacing: -0.025em;
  line-height: 1.24;
  color: var(--of-text);
}

.of-home-milestone-speed {
  margin: 0;
  font-size: 14px;
  font-weight: 450;
  color: var(--of-muted);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.of-home-fun-fact {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 13px;
  border-radius: 12px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  font-size: 12.5px;
  font-weight: 480;
  color: var(--of-text);
  line-height: 1.35;
}

.of-home-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-home-progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
  color: var(--of-muted);
  font-variant-numeric: tabular-nums;
}

.of-home-progress-pct {
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 12px;
  font-weight: 550;
  color: var(--of-mint);
}

.of-home-progress-track {
  height: 8px;
  width: 100%;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--of-border);
  overflow: hidden;
}

.of-home-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--of-mint) 0%, var(--of-go) 100%);
  transition: width 300ms cubic-bezier(0.22, 1, 0.36, 1);
}

.of-home-stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  padding-top: 18px;
  border-top: 1px solid var(--of-border);
}

.of-home-stat-tile {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: 13px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-home-stat-label {
  font-size: 12px;
  font-weight: 480;
  color: var(--of-muted);
}

.of-home-stat-value {
  font-size: 24px;
  font-weight: 550;
  letter-spacing: -0.025em;
  line-height: 1.15;
  color: var(--of-text);
  font-variant-numeric: tabular-nums;
}

/* Card 3: Voice Test + Last 3 Notes */
.of-home-test-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-home-test-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.of-home-card-title {
  margin: 0;
  font-size: 17px;
  font-weight: 520;
  letter-spacing: -0.02em;
  color: var(--of-text);
}

.of-home-listening-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 11px;
  border-radius: 999px;
  background: var(--of-go-soft);
  border: 1px solid rgba(44, 232, 144, 0.35);
  color: var(--of-go);
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 12px;
  font-weight: 550;
}

.of-home-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  animation: of-home-pulse 1.1s ease-in-out infinite;
}

@keyframes of-home-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

.of-home-btn-mint {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 40px;
  padding: 0 18px;
  border-radius: 10px;
  border: 1px solid var(--of-mint);
  background: var(--of-mint);
  color: var(--of-mint-fg);
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 150ms ease, transform 120ms ease;
}

.of-home-btn-mint:hover {
  filter: brightness(1.06);
}

.of-home-btn-mint:active {
  transform: scale(0.985);
}

.of-home-btn-mint.is-listening {
  background: var(--of-danger-soft);
  border-color: rgba(248, 113, 113, 0.45);
  color: var(--of-danger);
}

.of-home-btn-ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--of-border-strong);
  background: rgba(255, 255, 255, 0.04);
  color: var(--of-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.of-home-btn-ghost:hover {
  background: var(--of-surface-hover);
  border-color: rgba(255, 255, 255, 0.25);
}

.of-home-textarea {
  width: 100%;
  min-height: 92px;
  resize: vertical;
  border-radius: 12px;
  border: 1px solid var(--of-border);
  background: var(--hub-bg-input, #0b0b09);
  color: var(--of-text);
  font-family: inherit;
  font-size: 14.5px;
  line-height: 1.55;
  padding: 13px 15px;
  user-select: text;
  outline: none;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.of-home-textarea::placeholder {
  color: var(--of-subtle);
}

.of-home-textarea:focus,
.of-home-textarea.is-listening {
  border-color: var(--of-mint);
  box-shadow: 0 0 0 3px var(--of-mint-soft);
}

.of-home-test-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: -10px;
}

.of-home-notice {
  margin: 0;
  font-size: 12.5px;
  color: var(--of-muted);
}

.of-home-notes-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 18px;
  border-top: 1px solid var(--of-border);
}

.of-home-notes-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.of-home-notes-label {
  font-size: 13px;
  font-weight: 550;
  color: var(--of-muted);
}

.of-home-link-btn {
  padding: 0;
  border: none;
  background: transparent;
  color: var(--of-mint);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.of-home-link-btn:hover {
  text-decoration: underline;
}

.of-home-notes-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-home-note-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-home-note-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}

.of-home-note-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.45;
  color: var(--of-text);
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  user-select: text;
}

.of-home-note-time {
  font-size: 11.5px;
  color: var(--of-subtle);
}

.of-home-empty-notes {
  margin: 0;
  font-size: 13px;
  color: var(--of-subtle);
  padding: 8px 2px;
}

@media (max-width: 720px) {
  .of-home-stats-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .of-home-card {
    padding: 20px;
  }
}
`;

export const HomeView: React.FC<HomeViewProps> = ({
  shortcutLabel: shortcutLabelProp,
  stats: statsProp,
  recentTranscripts: recentTranscriptsProp,
  maxRecentItems = DEFAULT_MAX_RECENT_ITEMS,
  isDictating: isDictatingProp,
  liveTranscript,
  onStartTestDictation,
  onStopTestDictation,
  onCopyTranscript,
  onOpenHistory,
  onOpenSettings,
  className,
}) => {
  const [bridgeStats, setBridgeStats] = useState<Partial<HomeStats>>({});
  const [bridgeRecent, setBridgeRecent] = useState<RecentActivityItem[]>([]);
  const [bridgeShortcut, setBridgeShortcut] = useState<string | null>(null);
  const [bridgeMouseButton, setBridgeMouseButton] = useState<string | null>(null);
  const [bridgeMouseSendButton, setBridgeMouseSendButton] = useState<string | null>(null);
  const [bridgeOverlayPosition, setBridgeOverlayPosition] = useState<'top' | 'bottom' | 'cursor'>(
    'bottom'
  );

  // Live Microphone Switcher state
  const [micDevices, setMicDevices] = useState<MicOption[]>([]);
  const [defaultMicLabel, setDefaultMicLabel] = useState('Mac Default Microphone');
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [selectedMicLabel, setSelectedMicLabel] = useState<string>('');
  const [micSavedFlash, setMicSavedFlash] = useState(false);

  // Simple voice test state
  const [testText, setTestText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isLocalTesting, setIsLocalTesting] = useState(false);
  const [isBridgeRecording, setIsBridgeRecording] = useState(false);
  const [testElapsedSec, setTestElapsedSec] = useState(0);
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [copiedTest, setCopiedTest] = useState(false);
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const testStartMsRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const itemCopyTimerRef = useRef<number | null>(null);
  const micSavedTimerRef = useRef<number | null>(null);
  const awaitingTimerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isBoxFocusedRef = useRef(false);
  const isLocalTestingRef = useRef(false);
  const awaitingTestResultRef = useRef(false);
  const isMountedRef = useRef(true);
  const lastAppendedTranscriptIdRef = useRef<string | null>(null);

  useEffect(() => {
    isLocalTestingRef.current = isLocalTesting;
  }, [isLocalTesting]);

  const shortcutLabel = shortcutLabelProp ?? bridgeShortcut ?? DEFAULT_SHORTCUT_LABEL;
  const formattedShortcutLabel = useMemo(
    () => (shortcutLabelProp ? shortcutLabelProp : formatShortcutPill(shortcutLabel)),
    [shortcutLabel, shortcutLabelProp]
  );
  const formattedMouseButton = useMemo(
    () => (bridgeMouseButton ? formatShortcutPill(bridgeMouseButton) : null),
    [bridgeMouseButton]
  );
  const formattedMouseSendButton = useMemo(
    () => (bridgeMouseSendButton ? formatShortcutPill(bridgeMouseSendButton) : null),
    [bridgeMouseSendButton]
  );
  const notchPlacementLabel = useMemo(
    () => formatNotchPlacementLabel(bridgeOverlayPosition),
    [bridgeOverlayPosition]
  );

  const recentItems: RecentActivityItem[] = useMemo(() => {
    if (recentTranscriptsProp) return normalizeRecentList(recentTranscriptsProp);
    return bridgeRecent;
  }, [bridgeRecent, recentTranscriptsProp]);

  const activitySummary = useMemo(() => computeActivitySummary(recentItems), [recentItems]);

  const stats: HomeStats = useMemo(() => {
    const merged: HomeStats = {
      ...DEFAULT_STATS,
      ...bridgeStats,
      ...statsProp,
      todayWords:
        statsProp?.todayWords ?? bridgeStats.todayWords ?? activitySummary.todayWords,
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

  // Enumerate connected microphones & listen for USB plug/unplug events
  const refreshMicrophones = useCallback(async () => {
    const { defaultLabel, devices } = await enumerateMicrophones();
    if (!isMountedRef.current) return;
    setDefaultMicLabel(defaultLabel);
    setMicDevices(devices);
  }, []);

  useEffect(() => {
    void refreshMicrophones();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const handleDeviceChange = () => {
      void refreshMicrophones();
    };
    md.addEventListener('devicechange', handleDeviceChange);
    return () => {
      md.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [refreshMicrophones]);

  const appendUniqueTestText = useCallback((incoming: string) => {
    const cleaned = incoming.trim();
    if (!cleaned) return;
    const domVal = textareaRef.current?.value?.trimEnd() ?? '';
    if (domVal && domVal.endsWith(cleaned)) return;
    setTestText((prev) => {
      const trimmedPrev = prev.trimEnd();
      if (trimmedPrev.endsWith(cleaned)) return prev;
      return trimmedPrev ? `${trimmedPrev} ${cleaned}` : cleaned;
    });
  }, []);

  const handleSelectMic = useCallback(
    async (nextDeviceId: string) => {
      setSelectedMicId(nextDeviceId);
      const selectedDevice = micDevices.find((dev) => dev.deviceId === nextDeviceId);
      const nextLabel = nextDeviceId ? (selectedDevice?.label ?? '') : '';
      setSelectedMicLabel(nextLabel);
      const bridge = getBridge();
      const audioPatch = {
        audio: {
          inputDeviceId: nextDeviceId,
          inputDeviceLabel: nextLabel,
        },
      };
      try {
        if (bridge?.settings?.update) {
          await bridge.settings.update(audioPatch);
        } else if (bridge?.invoke) {
          await bridge.invoke('settings:update', audioPatch);
        }
        if (isMountedRef.current) {
          setMicSavedFlash(true);
          if (micSavedTimerRef.current !== null) window.clearTimeout(micSavedTimerRef.current);
          micSavedTimerRef.current = window.setTimeout(() => {
            if (isMountedRef.current) setMicSavedFlash(false);
          }, 1600);
        }
      } catch {
        // Keep local selection active even if IPC bridge is unavailable.
      }
    },
    [micDevices],
  );

  const loadInitialData = useCallback(async () => {
    const bridge = getBridge();
    if (!bridge) return;
    try {
      const [fetchedStats, fetchedState, fetchedSettings, fetchedRecent] = await Promise.all([
        fetchStatsFromBridge(bridge).catch(() => null),
        bridge.app?.getState ? bridge.app.getState().catch(() => null) : Promise.resolve(null),
        bridge.settings?.get ? bridge.settings.get().catch(() => null) : Promise.resolve(null),
        fetchRecentFromBridge(bridge).catch(() => null),
      ]);

      if (!isMountedRef.current) return;

      if (fetchedStats) setBridgeStats((prev) => ({ ...prev, ...fetchedStats }));
      if (fetchedRecent) setBridgeRecent(fetchedRecent);
      if (isRecord(fetchedState) && typeof fetchedState.isRecording === 'boolean') {
        setIsBridgeRecording(fetchedState.isRecording);
      }
      const inputAndNotch = extractInputAndNotchFromSettings(fetchedSettings);
      if (inputAndNotch) {
        if (inputAndNotch.shortcut) setBridgeShortcut(inputAndNotch.shortcut);
        setBridgeMouseButton(inputAndNotch.mouseButton);
        setBridgeMouseSendButton(inputAndNotch.mouseSendButton);
        setBridgeOverlayPosition(inputAndNotch.overlayPosition);
        if (inputAndNotch.inputDeviceId !== null) {
          setSelectedMicId(inputAndNotch.inputDeviceId === 'default' ? '' : inputAndNotch.inputDeviceId);
        }
        if (inputAndNotch.inputDeviceLabel !== null) {
          setSelectedMicLabel(inputAndNotch.inputDeviceLabel);
        }
      }
    } catch {
      // Keep safe defaults when preload bridge calls are unavailable.
    }
  }, []);

  useEffect(() => {
    void loadInitialData();

    const bridge = getBridge();
    if (!bridge) return;

    const cleanups: Array<() => void> = [];
    const registerCleanup = (maybeCleanup: (() => void) | void) => {
      if (typeof maybeCleanup === 'function') cleanups.push(maybeCleanup);
    };

    if (bridge.events?.onStateChanged) {
      registerCleanup(
        bridge.events.onStateChanged((nextState) => {
          if (isRecord(nextState) && typeof nextState.isRecording === 'boolean') {
            setIsBridgeRecording(nextState.isRecording);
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
          if (!isRecord(update) || typeof update.text !== 'string') return;
          const isElectronDesktop = !bridge.isWebShim;
          if (update.isFinal) {
            const finalText = update.text.trim();
            if (finalText && !(isElectronDesktop && isBoxFocusedRef.current)) {
              appendUniqueTestText(finalText);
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

            const isElectronDesktop = !bridge.isWebShim;
            const pastedByMainIntoFocusedBox =
              isElectronDesktop && isBoxFocusedRef.current && item.injected !== false;

            if (pastedByMainIntoFocusedBox) {
              // In Electron desktop mode, main/index.ts already pasted via Cmd+V (injectText)
              // into this focused textarea — skip appending a duplicate copy.
              const itemId = typeof item.id === 'string' ? item.id : null;
              if (itemId) lastAppendedTranscriptIdRef.current = itemId;
              setInterimText('');
              awaitingTestResultRef.current = false;
              if (awaitingTimerRef.current !== null) {
                window.clearTimeout(awaitingTimerRef.current);
                awaitingTimerRef.current = null;
              }
            } else if (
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
                  if (itemId) lastAppendedTranscriptIdRef.current = itemId;
                  appendUniqueTestText(formattedText);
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
            if (inputAndNotch.shortcut) setBridgeShortcut(inputAndNotch.shortcut);
            setBridgeMouseButton(inputAndNotch.mouseButton);
            setBridgeMouseSendButton(inputAndNotch.mouseSendButton);
            setBridgeOverlayPosition(inputAndNotch.overlayPosition);
            if (inputAndNotch.inputDeviceId !== null) {
              setSelectedMicId(
                inputAndNotch.inputDeviceId === 'default' ? '' : inputAndNotch.inputDeviceId
              );
            }
            if (inputAndNotch.inputDeviceLabel !== null) {
              setSelectedMicLabel(inputAndNotch.inputDeviceLabel);
            }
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
          if (!text) return;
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
      for (const cleanup of cleanups) cleanup();
    };
  }, [appendUniqueTestText, loadInitialData]);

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

    return () => {
      window.clearInterval(timerInterval);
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
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (itemCopyTimerRef.current !== null) window.clearTimeout(itemCopyTimerRef.current);
      if (micSavedTimerRef.current !== null) window.clearTimeout(micSavedTimerRef.current);
      if (awaitingTimerRef.current !== null) window.clearTimeout(awaitingTimerRef.current);
    };
  }, []);

  const stopTestDictation = useCallback(async () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors.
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
        if (itemId && lastAppendedTranscriptIdRef.current === itemId) return;
        const isElectronDesktop = !bridge.isWebShim;
        if (isElectronDesktop && isBoxFocusedRef.current && item.injected !== false) {
          if (itemId) lastAppendedTranscriptIdRef.current = itemId;
          return;
        }
        const { formattedText } = extractTranscriptText(item);
        if (formattedText) {
          if (itemId) lastAppendedTranscriptIdRef.current = itemId;
          appendUniqueTestText(formattedText);
        }
      }
    }
  }, [appendUniqueTestText, onStopTestDictation]);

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
          const msg = err instanceof Error ? err.message : 'Unable to start voice test';
          setTestNotice(msg);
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
          const reason = event.error || event.message || 'error';
          setTestNotice(`Voice test stopped (${reason}).`);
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

    setTestNotice(`Hold ${formattedShortcutLabel} to speak, or type here to try it out.`);
  }, [formattedShortcutLabel, onStartTestDictation]);

  const handleToggleTest = useCallback(() => {
    if (isListening) {
      void stopTestDictation();
    } else {
      void startTestDictation();
    }
  }, [isListening, startTestDictation, stopTestDictation]);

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
  }, []);

  const handleCopyTest = useCallback(async () => {
    const content = [testText, interimText].filter(Boolean).join(' ').trim();
    if (!content) return;
    const copiedOk = await copyTextToClipboard(content);
    if (copiedOk && isMountedRef.current) {
      setCopiedTest(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) setCopiedTest(false);
      }, 1500);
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
        if (itemCopyTimerRef.current !== null) window.clearTimeout(itemCopyTimerRef.current);
        itemCopyTimerRef.current = window.setTimeout(() => {
          if (isMountedRef.current) setCopiedItemId(null);
        }, 1500);
      }
    },
    [onCopyTranscript]
  );

  const displayedTestValue = interimText
    ? testText
      ? `${testText.trimEnd()} ${interimText}`
      : interimText
    : testText;

  const streakDays = stats.dailyStreakDays ?? 0;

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

  const visibleRecentItems = useMemo(
    () => recentItems.slice(0, Math.max(1, maxRecentItems)),
    [maxRecentItems, recentItems]
  );

  // If the stored mic ID isn't currently plugged in, still show it so the dropdown reflects truth.
  const hasSelectedInList =
    selectedMicId === '' || micDevices.some((dev) => dev.deviceId === selectedMicId);

  return (
    <section
      className={className ? `of-home-root ${className}` : 'of-home-root'}
      aria-label="Open Flow Home"
    >
      <style>{SCOPED_STYLES}</style>
      <div className="of-home-stack">
        {/* Card 1: Quick Controls Bar (Live Mic Dropdown + Active Shortcut + Pill Placement) */}
        <section className="of-home-controls-bar" aria-label="Quick dictation controls">
          <label className="of-home-mic-picker">
            <span className="of-home-live-dot" aria-hidden="true" />
            <span className="of-home-mic-icon">
              <MicIcon size={15} />
            </span>
            <select
              aria-label="Choose microphone"
              className="of-home-mic-select"
              value={selectedMicId}
              onFocus={() => void refreshMicrophones()}
              onChange={(event) => void handleSelectMic(event.target.value)}
            >
              <option value="">{defaultMicLabel}</option>
              {!hasSelectedInList ? (
                <option value={selectedMicId}>{selectedMicLabel || 'Saved Microphone'}</option>
              ) : null}
              {micDevices.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.label}
                </option>
              ))}
            </select>
            {micSavedFlash ? <span className="of-home-mic-saved">Saved ✓</span> : null}
          </label>

          <div className="of-home-pills-row">
            <button
              type="button"
              className="of-home-shortcut-pill"
              onClick={onOpenSettings}
              title="Change shortcut in Settings"
            >
              <span>Talk:</span>
              <kbd className="of-home-kbd" data-testid="home-keyboard-shortcut">
                {formattedShortcutLabel}
              </kbd>
              {formattedMouseButton ? (
                <>
                  <span>Mouse:</span>
                  <kbd className="of-home-kbd of-home-kbd--mint" data-testid="home-mouse-shortcut">
                    {formattedMouseButton}
                  </kbd>
                </>
              ) : null}
              {formattedMouseSendButton ? (
                <kbd className="of-home-kbd" data-testid="home-mouse-send-shortcut">
                  {formattedMouseSendButton} · Send
                </kbd>
              ) : null}
            </button>

            <button
              type="button"
              className="of-home-notch-badge"
              data-testid="home-notch-badge"
              onClick={onOpenSettings}
              title="Change floating pill position in Settings"
            >
              <span className="of-home-notch-dot" aria-hidden="true" />
              <span>{notchPlacementLabel}</span>
            </button>
          </div>
        </section>

        {/* Card 2: Fun Milestone & 4 Clean Big Stats */}
        <article
          className="of-home-card"
          data-testid="home-milestone-card"
          aria-label="Voice stats and milestone progress"
        >
          <div className="of-home-milestone-head">
            <div className="of-home-milestone-left">
              <span className="of-home-kicker">Voice Stats</span>
              <h2 className="of-home-milestone-headline">
                {milestone.current.emoji} {milestone.headline}
              </h2>
              <p className="of-home-milestone-speed">
                <span aria-hidden="true">⚡</span>
                <span>{milestone.speedLine}</span>
              </p>
            </div>
            <div className="of-home-fun-fact" data-testid="home-milestone-fun-fact">
              <span aria-hidden="true">{milestone.timeSavedMinutes >= 4 ? '☕' : '✨'}</span>
              <span>{milestone.funFact}</span>
            </div>
          </div>

          <div className="of-home-progress-wrap">
            <div className="of-home-progress-meta">
              <span>
                {milestone.next
                  ? `Next: ${milestone.next.title} · ${formatNumber(milestone.wordsToNext)} words to go`
                  : 'All milestones unlocked 🏆'}
              </span>
              <span className="of-home-progress-pct">{milestone.progressPct}%</span>
            </div>
            <div
              className="of-home-progress-track"
              role="progressbar"
              aria-label="Progress toward next milestone"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={milestone.progressPct}
            >
              <div
                className="of-home-progress-fill"
                style={{
                  width: `${Math.max(milestone.totalWords > 0 ? 4 : 0, milestone.progressPct)}%`,
                }}
              />
            </div>
          </div>

          <div className="of-home-stats-row">
            <div className="of-home-stat-tile">
              <span className="of-home-stat-label">Total Words</span>
              <span className="of-home-stat-value">{formatNumber(stats.wordsDictated)}</span>
            </div>
            <div className="of-home-stat-tile">
              <span className="of-home-stat-label">Speed (WPM)</span>
              <span className="of-home-stat-value">
                {stats.averageWpm > 0 ? `${Math.round(stats.averageWpm)}` : '—'}
              </span>
            </div>
            <div className="of-home-stat-tile">
              <span className="of-home-stat-label">Time Saved</span>
              <span className="of-home-stat-value">{formatTimeSaved(stats.timeSavedSeconds)}</span>
            </div>
            <div className="of-home-stat-tile">
              <span className="of-home-stat-label">Day Streak</span>
              <span className="of-home-stat-value">{streakDays > 0 ? `${streakDays}d` : '0d'}</span>
            </div>
          </div>
        </article>

        {/* Card 3: Simple Voice Test Box + Last 3 Notes */}
        <section className="of-home-card" aria-label="Voice test and recent notes">
          <div className="of-home-test-head">
            <div className="of-home-test-title-wrap">
              <h2 className="of-home-card-title">Try your voice</h2>
              {isListening ? (
                <span className="of-home-listening-pill">
                  <span className="of-home-pulse-dot" />
                  Listening • {formatTimer(testElapsedSec)}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              className={`of-home-btn-mint${isListening ? ' is-listening' : ''}`}
              aria-label={isListening ? 'Stop test' : 'Start test'}
              onClick={handleToggleTest}
            >
              {isListening ? <StopIcon size={13} /> : <MicIcon size={15} />}
              <span>{isListening ? 'Stop test' : 'Click to test your voice'}</span>
            </button>
          </div>

          <textarea
            ref={textareaRef}
            className={`of-home-textarea${isListening ? ' is-listening' : ''}`}
            value={displayedTestValue}
            onChange={(event) => {
              setTestText(event.target.value);
              setInterimText('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && isListening) {
                event.preventDefault();
                void stopTestDictation();
              }
            }}
            onFocus={() => {
              isBoxFocusedRef.current = true;
            }}
            onBlur={() => {
              isBoxFocusedRef.current = false;
            }}
            placeholder={`Click the button above or hold ${formattedShortcutLabel} and say anything…`}
            aria-label="Test dictation input"
            aria-live="polite"
          />

          {testNotice || displayedTestValue ? (
            <div className="of-home-test-actions">
              <p className="of-home-notice" role={testNotice ? 'status' : undefined}>
                {testNotice ?? `${formatNumber(countWords(displayedTestValue))} words`}
              </p>
              {displayedTestValue ? (
                <div className="of-home-pills-row">
                  <button
                    type="button"
                    className="of-home-btn-ghost"
                    onClick={() => void handleCopyTest()}
                  >
                    {copiedTest ? <CheckIcon /> : <CopyIcon />}
                    <span>{copiedTest ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    className="of-home-btn-ghost"
                    onClick={handleClearTest}
                  >
                    Clear
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="of-home-notes-section">
            <div className="of-home-notes-head">
              <span className="of-home-notes-label">Last 3 notes</span>
              {onOpenHistory ? (
                <button
                  type="button"
                  className="of-home-link-btn"
                  onClick={onOpenHistory}
                >
                  View all →
                </button>
              ) : null}
            </div>

            {visibleRecentItems.length === 0 ? (
              <p className="of-home-empty-notes">
                Your latest voice notes will show up here so you can copy them in one click.
              </p>
            ) : (
              <div className="of-home-notes-list">
                {visibleRecentItems.map((item) => {
                  const isCopied = copiedItemId === item.id;
                  return (
                    <article key={item.id} className="of-home-note-row">
                      <div className="of-home-note-body">
                        <p className="of-home-note-text">{item.formattedText}</p>
                        {item.createdAt > 0 ? (
                          <span className="of-home-note-time">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="of-home-btn-ghost"
                        onClick={() => void handleCopyActivityItem(item)}
                        aria-label={`Copy transcript ${item.id}`}
                      >
                        {isCopied ? <CheckIcon /> : <CopyIcon />}
                        <span>{isCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </section>
  );
};

export default HomeView;
