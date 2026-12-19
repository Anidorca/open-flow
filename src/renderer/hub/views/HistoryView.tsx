import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/* ==========================================================================
   Public Types & Bridge Contracts
   ========================================================================== */

export type DiffViewMode = 'diff' | 'side-by-side' | 'cleaned' | 'raw';
export type HistoryFilterKind = 'all' | 'cleaned' | 'errors';

/**
 * Loose input shape compatible with `TranscriptItem` (shared/types),
 * `TranscriptEntry` (preload), and `HistoryEntry` (main/store).
 */
export interface HistoryItem {
  id: string;
  rawText?: string;
  formattedText?: string;
  text?: string;
  createdAt: number;
  updatedAt?: number;
  durationMs?: number;
  wordCount?: number;
  wpm?: number;
  language?: string;
  appName?: string | null;
  appBundleId?: string | null;
  windowTitle?: string | null;
  style?: string | null;
  sttProvider?: string | null;
  sttModel?: string | null;
  llmProvider?: string | null;
  llmModel?: string | null;
  provider?: string | null;
  model?: string | null;
  mode?: string | null;
  appliedDictionaryIds?: string[];
  appliedSnippetIds?: string[];
  injected?: boolean;
  starred?: boolean;
  error?: string | null;
  audioUrl?: string | null;
  audioDataUrl?: string | null;
  audioPath?: string | null;
  waveform?: number[] | null;
}

/** Normalized internal history record with guaranteed defaults. */
export interface HistoryRecord {
  id: string;
  rawText: string;
  formattedText: string;
  hasSeparateRawText: boolean;
  hasCleanupChanges: boolean;
  createdAt: number;
  durationMs: number;
  wordCount: number;
  wpm: number;
  language: string;
  appName: string | null;
  windowTitle: string | null;
  style: string | null;
  sttProvider: string | null;
  sttModel: string | null;
  llmProvider: string | null;
  llmModel: string | null;
  appliedDictionaryCount: number;
  appliedSnippetCount: number;
  injected: boolean;
  starred: boolean;
  error: string | null;
  audioUrl: string | null;
  audioPath: string | null;
  waveform: number[] | null;
}

export interface DiffSegment {
  type: 'equal' | 'added' | 'removed';
  text: string;
}

export interface DiffResult {
  segments: DiffSegment[];
  addedCount: number;
  removedCount: number;
  hasChanges: boolean;
  truncatedFallback: boolean;
}

export interface HistoryViewProps {
  /** Controlled history items. When omitted, HistoryView loads via Electron IPC. */
  items?: ReadonlyArray<HistoryItem>;
  /** Controlled loading state. */
  loading?: boolean;
  /** Dictation hotkey label displayed in the empty state. */
  hotkeyLabel?: string;
  /** Initially selected transcript ID. */
  initialSelectedId?: string | null;
  /** Initial diff/cleanup view mode (defaults to `'diff'`). */
  initialDiffMode?: DiffViewMode;
  /** Called when copying transcript text (`formatted` or `raw`). */
  onCopy?: (
    text: string,
    item: HistoryRecord,
    variant: 'formatted' | 'raw',
  ) => Promise<void | boolean> | void | boolean;
  /** Called when deleting a single transcript entry. */
  onDelete?: (id: string) => Promise<void | boolean> | void | boolean;
  /** Called when clearing all history entries. */
  onClearAll?: () => Promise<void> | void;
  /** Called when searching transcripts (server/IPC side). */
  onSearch?: (query: string) => Promise<ReadonlyArray<HistoryItem> | void> | void;
  /** Called when manually refreshing history. */
  onRefresh?: () => Promise<ReadonlyArray<HistoryItem> | void> | void;
  /** Optional lazy loader returning a playable audio URL or data URL for an item. */
  onLoadAudio?: (item: HistoryRecord) => Promise<string | null | undefined> | string | null | undefined;
  /** Optional custom audio playback handler when overriding built-in `<audio>` playback. */
  onPlayAudio?: (item: HistoryRecord) => void;
  /** Optional export handler (`txt` or `json`). */
  onExport?: (format: 'txt' | 'json', items: HistoryRecord[]) => Promise<void> | void;
  /** Optional extra CSS class name for the root container. */
  className?: string;
}

type Unsubscribe = () => void;

interface HistoryPreloadBridge {
  isWebShim?: boolean;
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, listener: (payload: unknown) => void) => Unsubscribe | void;
  transcripts?: {
    list?: (params?: { limit?: number; offset?: number; search?: string }) => Promise<unknown>;
    get?: (id: string) => Promise<unknown>;
    delete?: (id: string) => Promise<boolean>;
    clear?: () => Promise<void>;
    copy?: (id: string) => Promise<boolean>;
    export?: (format?: 'txt' | 'json' | 'csv') => Promise<string>;
  };
  history?: {
    list?: (params?: { limit?: number; offset?: number; search?: string }) => Promise<unknown>;
    get?: (id: string) => Promise<unknown>;
    delete?: (id: string) => Promise<boolean>;
    clear?: () => Promise<void>;
    search?: (query: string) => Promise<unknown>;
    getAudio?: (id: string) => Promise<string | null | undefined>;
  };
  clipboard?: {
    writeText?: (text: string) => Promise<void>;
  };
  events?: {
    onTranscriptCreated?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  };
  dictation?: {
    onTranscript?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  };
  ipcRenderer?: {
    invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  };
}

interface HistoryBridgeWindow {
  openflow?: HistoryPreloadBridge;
  openFlow?: HistoryPreloadBridge;
  electronAPI?: HistoryPreloadBridge;
  api?: HistoryPreloadBridge;
  electron?: HistoryPreloadBridge;
}

/* ==========================================================================
   Constants & Pure Helpers
   ========================================================================== */

const STORAGE_KEY = 'open-flow:history:v1';
const PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;
const MAX_DP_TOKEN_PRODUCT = 1_200_000;
const ALLOWED_AUDIO_SCHEMES = ['blob:', 'http:', 'https:', 'file:'] as const;
const SEARCH_DEBOUNCE_MS = 180;
const DEFAULT_WAVEFORM_BARS = 32;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getBridge(): HistoryPreloadBridge | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  const win = window as unknown as HistoryBridgeWindow;
  return win.openflow ?? win.openFlow ?? win.electronAPI ?? win.api ?? win.electron;
}

function hasBridgeHistoryIpc(bridge: HistoryPreloadBridge | undefined): boolean {
  return Boolean(
    bridge?.history?.list ||
      bridge?.invoke ||
      bridge?.transcripts?.list ||
      bridge?.ipcRenderer?.invoke,
  );
}

function isElectronEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = getBridge();
  if (bridge !== undefined) {
    return bridge.isWebShim !== true;
  }
  if (window.location?.protocol === 'file:') return true;
  return typeof navigator !== 'undefined' && /electron/i.test(navigator.userAgent);
}

function isBrowserOnlyWebRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  if (isElectronEnvironment()) return false;
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  if (isJsdom) return false;
  return /^https?:$/i.test(window.location?.protocol ?? '');
}

function readLocalHistory(): HistoryRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return normalizeHistoryList(parsed);
  } catch {
    return [];
  }
}

function writeLocalHistory(items: HistoryRecord[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // If quota is exceeded (e.g. large inline data:audio/ URLs in Web Staging),
    // retry keeping text history intact without inline audio blobs.
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const compact = items.map((item) =>
        item.audioUrl?.startsWith('data:') ? { ...item, audioUrl: null } : item,
      );
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota or private mode errors.
    }
  }
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function readFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Validates or resolves a safe playable audio URL from `audioDataUrl`, `audioUrl`,
 * or an absolute local `audioPath`.
 */
export function resolvePlayableAudioUrl(
  audioUrl?: string | null,
  audioPath?: string | null,
): string | null {
  const candidate = readString(audioUrl);
  if (candidate) {
    const lower = candidate.toLowerCase();
    if (lower.startsWith('data:audio/')) {
      return candidate;
    }
    if (ALLOWED_AUDIO_SCHEMES.some((scheme) => lower.startsWith(scheme))) {
      return candidate;
    }
  }

  const localPath = readString(audioPath);
  if (localPath && (localPath.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(localPath))) {
    const normalized = localPath.replace(/\\/g, '/');
    const prefix = normalized.startsWith('/') ? 'file://' : 'file:///';
    return encodeURI(`${prefix}${normalized}`)
      .replace(/#/g, '%23')
      .replace(/\?/g, '%3F');
  }

  return null;
}

/**
 * Normalizes any transcript/history payload into a strict {@link HistoryRecord}.
 */
export function normalizeHistoryItem(raw: unknown): HistoryRecord | null {
  if (!isRecord(raw)) {
    return null;
  }

  const id = readString(raw.id);
  if (!id) {
    return null;
  }

  const explicitFormatted =
    typeof raw.formattedText === 'string'
      ? raw.formattedText
      : typeof raw.text === 'string'
        ? raw.text
        : '';
  const explicitRaw = typeof raw.rawText === 'string' ? raw.rawText : '';

  const formattedText = explicitFormatted || explicitRaw;
  const rawText = explicitRaw || explicitFormatted;
  const hasSeparateRawText =
    typeof raw.rawText === 'string' && raw.rawText.trim().length > 0;
  const hasCleanupChanges =
    hasSeparateRawText && rawText.trim() !== formattedText.trim();

  const createdAt = readFiniteNumber(raw.createdAt, Date.now());
  const durationMs = readFiniteNumber(raw.durationMs, 0);
  const wordCount =
    typeof raw.wordCount === 'number' && Number.isFinite(raw.wordCount) && raw.wordCount >= 0
      ? Math.round(raw.wordCount)
      : countWords(formattedText);

  let wpm = readFiniteNumber(raw.wpm, 0);
  if (wpm === 0 && wordCount > 0 && durationMs >= 1000) {
    wpm = Math.round((wordCount / durationMs) * 60_000);
  } else {
    wpm = Math.round(wpm);
  }

  const language = readString(raw.language) ?? 'en';
  const appName = readString(raw.appName);
  const windowTitle = readString(raw.windowTitle);
  const style = readString(raw.style) ?? readString(raw.mode);

  const sttProvider = readString(raw.sttProvider) ?? readString(raw.provider);
  const sttModel = readString(raw.sttModel) ?? readString(raw.model);
  const llmProvider = readString(raw.llmProvider);
  const llmModel = readString(raw.llmModel);

  const appliedDictionaryCount = Array.isArray(raw.appliedDictionaryIds)
    ? raw.appliedDictionaryIds.length
    : 0;
  const appliedSnippetCount = Array.isArray(raw.appliedSnippetIds)
    ? raw.appliedSnippetIds.length
    : 0;

  const injected = Boolean(raw.injected);
  const starred = Boolean(raw.starred);
  const error = readString(raw.error);

  const rawAudioUrl = readString(raw.audioDataUrl) ?? readString(raw.audioUrl);
  const rawAudioPath = readString(raw.audioPath);
  const audioUrl = resolvePlayableAudioUrl(rawAudioUrl, rawAudioPath);

  const waveform = Array.isArray(raw.waveform)
    ? raw.waveform
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        .map((n) => Math.max(0.08, Math.min(1, n)))
    : null;

  return {
    id,
    rawText,
    formattedText,
    hasSeparateRawText,
    hasCleanupChanges,
    createdAt,
    durationMs,
    wordCount,
    wpm,
    language,
    appName,
    windowTitle,
    style,
    sttProvider,
    sttModel,
    llmProvider,
    llmModel,
    appliedDictionaryCount,
    appliedSnippetCount,
    injected,
    starred,
    error,
    audioUrl,
    audioPath: rawAudioPath,
    waveform: waveform && waveform.length > 0 ? waveform : null,
  };
}

function normalizeHistoryList(raw: unknown): HistoryRecord[] {
  const list = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.items)
      ? raw.items
      : [];
  const normalized: HistoryRecord[] = [];
  for (const entry of list) {
    const item = normalizeHistoryItem(entry);
    if (item) {
      normalized.push(item);
    }
  }
  return normalized.sort((a, b) => b.createdAt - a.createdAt);
}

/** Formats milliseconds into `m:ss` (e.g., `0:08`, `1:42`). */
export function formatDurationMs(durationMs: number): string {
  const safeMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
  const totalSeconds = Math.round(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  if (diffMs < 45_000) return 'Just now';
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatFullTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getDateBucketLabel(timestamp: number): string {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 6 * 86_400_000;

  if (timestamp >= startOfToday) return 'Today';
  if (timestamp >= startOfYesterday) return 'Yesterday';
  if (timestamp >= startOfWeek) return 'Earlier This Week';
  return 'Older';
}

function buildDeterministicBars(seed: string, count = DEFAULT_WAVEFORM_BARS): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    hash ^= i + 0x9e3779b9;
    hash = Math.imul(hash, 16777619);
    const normalized = ((hash >>> 0) % 1000) / 1000;
    const bell = 0.45 + 0.55 * Math.sin(((i + 0.5) / count) * Math.PI);
    bars.push(Number((0.2 + 0.8 * normalized * bell).toFixed(3)));
  }
  return bars;
}

/* ==========================================================================
   Word-Level Cleanup Diff Engine (LCS + Coalescing)
   ========================================================================== */

const TOKEN_PATTERN =
  /[\p{L}\p{N}_]+(?:['’-][\p{L}\p{N}_]+)*|\s+|[^\s\p{L}\p{N}_]/gu;

function tokenizeForDiff(text: string): string[] {
  if (!text) return [];
  return text.match(TOKEN_PATTERN) ?? [text];
}

function coalesceSegments(segments: DiffSegment[]): DiffSegment[] {
  const merged: DiffSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}

function countNonWhitespaceTokens(segments: DiffSegment[], type: 'added' | 'removed'): number {
  let total = 0;
  for (const seg of segments) {
    if (seg.type !== type) continue;
    const tokens = tokenizeForDiff(seg.text);
    for (const token of tokens) {
      if (token.trim().length > 0) {
        total += 1;
      }
    }
  }
  return total;
}

/**
 * Computes a readable word-and-punctuation diff between raw ASR speech output
 * and cleaned/formatted output. Uses exact DP LCS for normal transcripts and
 * a bounded common-prefix/suffix fallback for very large inputs.
 */
export function computeCleanupDiff(rawText: string, formattedText: string): DiffResult {
  if (rawText === formattedText) {
    return {
      segments: rawText ? [{ type: 'equal', text: rawText }] : [],
      addedCount: 0,
      removedCount: 0,
      hasChanges: false,
      truncatedFallback: false,
    };
  }

  if (!rawText) {
    const segments: DiffSegment[] = [{ type: 'added', text: formattedText }];
    return {
      segments,
      addedCount: countNonWhitespaceTokens(segments, 'added'),
      removedCount: 0,
      hasChanges: true,
      truncatedFallback: false,
    };
  }

  if (!formattedText) {
    const segments: DiffSegment[] = [{ type: 'removed', text: rawText }];
    return {
      segments,
      addedCount: 0,
      removedCount: countNonWhitespaceTokens(segments, 'removed'),
      hasChanges: true,
      truncatedFallback: false,
    };
  }

  const a = tokenizeForDiff(rawText);
  const b = tokenizeForDiff(formattedText);

  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start += 1;
  }

  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1;
    endB -= 1;
  }

  const prefixText = start > 0 ? a.slice(0, start).join('') : '';
  const suffixText = endA < a.length - 1 ? a.slice(endA + 1).join('') : '';
  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  const rawSegments: DiffSegment[] = [];
  if (prefixText) {
    rawSegments.push({ type: 'equal', text: prefixText });
  }

  let truncatedFallback = false;

  if ((midA.length + 1) * (midB.length + 1) > MAX_DP_TOKEN_PRODUCT) {
    truncatedFallback = true;
    if (midA.length > 0) {
      rawSegments.push({ type: 'removed', text: midA.join('') });
    }
    if (midB.length > 0) {
      rawSegments.push({ type: 'added', text: midB.join('') });
    }
  } else if (midA.length > 0 || midB.length > 0) {
    const rows = midA.length + 1;
    const cols = midB.length + 1;
    const dp = new Uint32Array(rows * cols);

    for (let i = midA.length - 1; i >= 0; i -= 1) {
      const rowOffset = i * cols;
      const nextRowOffset = (i + 1) * cols;
      for (let j = midB.length - 1; j >= 0; j -= 1) {
        if (midA[i] === midB[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < midA.length && j < midB.length) {
      if (midA[i] === midB[j]) {
        rawSegments.push({ type: 'equal', text: midA[i] });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
        rawSegments.push({ type: 'removed', text: midA[i] });
        i += 1;
      } else {
        rawSegments.push({ type: 'added', text: midB[j] });
        j += 1;
      }
    }

    while (i < midA.length) {
      rawSegments.push({ type: 'removed', text: midA[i] });
      i += 1;
    }
    while (j < midB.length) {
      rawSegments.push({ type: 'added', text: midB[j] });
      j += 1;
    }
  }

  if (suffixText) {
    rawSegments.push({ type: 'equal', text: suffixText });
  }

  const segments = coalesceSegments(rawSegments);
  const addedCount = countNonWhitespaceTokens(segments, 'added');
  const removedCount = countNonWhitespaceTokens(segments, 'removed');

  return {
    segments,
    addedCount,
    removedCount,
    hasChanges: addedCount > 0 || removedCount > 0,
    truncatedFallback,
  };
}

/* ==========================================================================
   Clipboard & Export Helpers
   ========================================================================== */

async function writeToClipboard(
  text: string,
  itemId: string,
  variant: 'formatted' | 'raw',
): Promise<boolean> {
  const bridge = getBridge();

  if (variant === 'formatted' && bridge?.invoke) {
    try {
      const ok = await bridge.invoke('transcripts:copy', itemId);
      if (ok === true) return true;
    } catch {
      // Fall through to direct clipboard methods.
    }
  }

  if (variant === 'formatted' && bridge?.transcripts?.copy) {
    try {
      const ok = await bridge.transcripts.copy(itemId);
      if (ok === true) return true;
    } catch {
      // Fall through to direct clipboard methods.
    }
  }

  if (bridge?.clipboard?.writeText) {
    try {
      await bridge.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to browser Clipboard API.
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea copy fallback.
    }
  }

  if (typeof document !== 'undefined' && document.body) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      textarea.setSelectionRange(0, text.length);
      const copied = document.execCommand('copy');
      return copied;
    } catch {
      return false;
    } finally {
      document.body.removeChild(textarea);
    }
  }

  return false;
}

function downloadExportFile(format: 'txt' | 'json', items: HistoryRecord[]): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const content =
    format === 'json'
      ? JSON.stringify(items, null, 2)
      : items
          .map(
            (item) =>
              `[${formatFullTimestamp(item.createdAt)}]${item.appName ? ` (${item.appName})` : ''}\n${item.formattedText}`,
          )
          .join('\n\n---\n\n');

  const blob = new Blob([content], {
    type: format === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `open-flow-history-${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ==========================================================================
   Inline SVG Icons (Zero external dependency)
   ========================================================================== */

function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.65" />
      <path d="M13.2 13.2L17 17" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4 4l8 8M12 4l-8 8"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8.5" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10.5 5.5V3.6A1.6 1.6 0 008.9 2H3.6A1.6 1.6 0 002 3.6v6.3a1.6 1.6 0 001.6 1.6h1.9"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M4.5 3.15a.65.65 0 01.98-.56l7.5 4.85a.65.65 0 010 1.12l-7.5 4.85a.65.65 0 01-.98-.56V3.15z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="4" y="3" width="2.75" height="10" rx="0.9" />
      <rect x="9.25" y="3" width="2.75" height="10" rx="0.9" />
    </svg>
  );
}

function WaveformIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.5v3M5.25 4.25v7.5M8 2.5v11M10.75 4.5v7M13.5 6.5v3"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SparkleDiffIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2l1.25 3.25L12.5 6.5 9.25 7.75 8 11 6.75 7.75 3.5 6.5l3.25-1.25L8 2z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M12.5 11.25v2.5M11.25 12.5h2.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M13.25 8a5.25 5.25 0 11-1.35-3.5M13.25 2.75v2.5h-2.5"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ==========================================================================
   Main HistoryView Component
   ========================================================================== */

export function HistoryView({
  items: controlledItems,
  loading: controlledLoading,
  hotkeyLabel = 'Fn',
  initialSelectedId = null,
  initialDiffMode = 'diff',
  onCopy,
  onDelete,
  onClearAll,
  onSearch,
  onRefresh,
  onLoadAudio,
  onPlayAudio,
  onExport,
  className,
}: HistoryViewProps): React.ReactElement {
  const [internalItems, setInternalItems] = useState<HistoryRecord[]>(() => {
    if (controlledItems !== undefined) return [];
    const bridge = getBridge();
    return hasBridgeHistoryIpc(bridge) ? [] : readLocalHistory();
  });
  const [internalLoading, setInternalLoading] = useState<boolean>(() => {
    if (controlledItems !== undefined) return false;
    return hasBridgeHistoryIpc(getBridge());
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [remoteSearchResults, setRemoteSearchResults] = useState<HistoryRecord[] | null>(null);
  const [filterKind, setFilterKind] = useState<HistoryFilterKind>('all');
  const [appFilter, setAppFilter] = useState<string>('all');

  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [diffMode, setDiffMode] = useState<DiffViewMode>(initialDiffMode);

  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState<boolean>(false);

  // Audio playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const loadSeqRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const [loadedAudioUrls, setLoadedAudioUrls] = useState<Record<string, string | null>>({});
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTimeMs, setCurrentTimeMs] = useState<number>(0);
  const [audioDurationMs, setAudioDurationMs] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<(typeof PLAYBACK_RATES)[number]>(1);
  const [audioError, setAudioError] = useState<string | null>(null);

  const isControlled = controlledItems !== undefined;
  const isLoading = controlledLoading ?? internalLoading;

  const baseItems = useMemo<HistoryRecord[]>(() => {
    if (isControlled) {
      return normalizeHistoryList(controlledItems);
    }
    return internalItems;
  }, [controlledItems, internalItems, isControlled]);

  const loadHistory = useCallback(async () => {
    if (isControlled) {
      if (onRefresh) {
        await onRefresh();
      }
      return;
    }

    const seq = ++loadSeqRef.current;
    const bridge = getBridge();
    const hasIpc = hasBridgeHistoryIpc(bridge);

    setInternalLoading(true);
    setErrorMessage(null);

    try {
      if (onRefresh) {
        const refreshed = await onRefresh();
        if (Array.isArray(refreshed)) {
          const next = normalizeHistoryList(refreshed);
          if (isMountedRef.current && loadSeqRef.current === seq) {
            setInternalItems(next);
            if (!hasIpc) {
              writeLocalHistory(next);
            }
          }
          return;
        }
      }

      if (!hasIpc) {
        const localItems = readLocalHistory();
        if (isMountedRef.current && loadSeqRef.current === seq) {
          setInternalItems(localItems);
        }
        return;
      }

      let raw: unknown = [];
      if (bridge?.history?.list) {
        raw = await bridge.history.list({ limit: 500, offset: 0 });
      } else if (bridge?.invoke) {
        raw = await bridge.invoke('transcripts:list', { limit: 500, offset: 0 });
      } else if (bridge?.transcripts?.list) {
        raw = await bridge.transcripts.list({ limit: 500, offset: 0 });
      } else if (bridge?.ipcRenderer?.invoke) {
        raw = await bridge.ipcRenderer.invoke('transcripts:list', { limit: 500, offset: 0 });
      }
      const nextRaw = normalizeHistoryList(raw);
      if (isMountedRef.current && loadSeqRef.current === seq) {
        setInternalItems(nextRaw);
      }
    } catch (err) {
      if (isMountedRef.current && loadSeqRef.current === seq) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load transcription history.',
        );
      }
    } finally {
      if (isMountedRef.current && loadSeqRef.current === seq) {
        setInternalLoading(false);
      }
    }
  }, [isControlled, onRefresh]);

  // Initial load & live transcript subscription in uncontrolled mode
  useEffect(() => {
    if (isControlled) return undefined;
    void loadHistory();

    const bridge = getBridge();
    const hasIpc = hasBridgeHistoryIpc(bridge);
    const unsubs: Unsubscribe[] = [];

    const handleNewTranscript = (payload: unknown) => {
      const normalized = normalizeHistoryItem(payload);
      if (!normalized) return;
      if (isRecord(payload) && payload.isFinal === false) return;
      setInternalItems((prev) => {
        const filtered = prev.filter((item) => item.id !== normalized.id);
        const next = [normalized, ...filtered];
        if (!hasIpc) {
          writeLocalHistory(next);
        }
        return next;
      });
    };

    const unsub1 = bridge?.on?.('event:transcript-created', handleNewTranscript);
    if (typeof unsub1 === 'function') unsubs.push(unsub1);

    const unsub2 = bridge?.events?.onTranscriptCreated?.(handleNewTranscript);
    if (typeof unsub2 === 'function') unsubs.push(unsub2);

    const unsub3 = bridge?.dictation?.onTranscript?.(handleNewTranscript);
    if (typeof unsub3 === 'function') unsubs.push(unsub3);

    if (typeof window !== 'undefined') {
      const handleCustomTranscript = (event: Event) => {
        const customEvent = event as CustomEvent<unknown>;
        handleNewTranscript(customEvent.detail);
      };
      window.addEventListener('openflow:transcript-created', handleCustomTranscript);
      unsubs.push(() =>
        window.removeEventListener('openflow:transcript-created', handleCustomTranscript),
      );

      if (!hasIpc) {
        const handleStorage = (event: StorageEvent) => {
          if (event.key === STORAGE_KEY) {
            setInternalItems(readLocalHistory());
          }
        };
        window.addEventListener('storage', handleStorage);
        unsubs.push(() => window.removeEventListener('storage', handleStorage));
      } else if (bridge?.isWebShim) {
        const handleStorage = (event: StorageEvent) => {
          if (event.key === 'open-flow:transcripts:v1') {
            void loadHistory();
          }
        };
        window.addEventListener('storage', handleStorage);
        unsubs.push(() => window.removeEventListener('storage', handleStorage));
      }
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [isControlled, loadHistory]);

  // Debounced server/bridge search when query changes
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setRemoteSearchResults(null);
      return undefined;
    }

    const bridge = getBridge();
    const canRemoteSearch =
      Boolean(onSearch) ||
      (!isControlled &&
        Boolean(
          bridge?.history?.search ||
            bridge?.invoke ||
            bridge?.transcripts?.list ||
            bridge?.ipcRenderer?.invoke,
        ));

    if (!canRemoteSearch) {
      setRemoteSearchResults(null);
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        let raw: unknown;
        if (onSearch) {
          raw = await onSearch(trimmed);
        } else if (bridge?.history?.search) {
          raw = await bridge.history.search(trimmed);
        } else if (bridge?.invoke) {
          raw = await bridge.invoke('transcripts:list', { search: trimmed });
        } else if (bridge?.transcripts?.list) {
          raw = await bridge.transcripts.list({ search: trimmed });
        } else if (bridge?.ipcRenderer?.invoke) {
          raw = await bridge.ipcRenderer.invoke('transcripts:list', { search: trimmed });
        }
        if (!cancelled && raw !== undefined) {
          setRemoteSearchResults(normalizeHistoryList(raw));
        }
      } catch {
        // Fall back silently to client-side filtering if remote search fails.
        if (!cancelled) {
          setRemoteSearchResults(null);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isControlled, onSearch, searchQuery]);

  // Available app names for app filter dropdown
  const appOptions = useMemo<string[]>(() => {
    const seen = new Set<string>();
    for (const item of baseItems) {
      if (item.appName) {
        seen.add(item.appName);
      }
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [baseItems]);

  // Reset app filter if selected app disappears after deletion
  useEffect(() => {
    if (appFilter !== 'all' && !appOptions.includes(appFilter)) {
      setAppFilter('all');
    }
  }, [appFilter, appOptions]);

  const filteredItems = useMemo<HistoryRecord[]>(() => {
    const source = searchQuery.trim() && remoteSearchResults !== null ? remoteSearchResults : baseItems;
    const needle = searchQuery.trim().toLowerCase();

    return source.filter((item) => {
      if (filterKind === 'cleaned' && !item.hasCleanupChanges) return false;
      if (filterKind === 'errors' && !item.error) return false;
      if (appFilter !== 'all' && item.appName !== appFilter) return false;

      if (!needle) return true;
      const haystack = [
        item.formattedText,
        item.rawText,
        item.appName ?? '',
        item.windowTitle ?? '',
        item.style ?? '',
        item.language,
        item.sttModel ?? '',
        item.llmModel ?? '',
      ]
        .join('\n')
        .toLowerCase();

      return haystack.includes(needle);
    });
  }, [appFilter, baseItems, filterKind, remoteSearchResults, searchQuery]);

  // Keep selection valid as list or filters change
  useEffect(() => {
    if (isLoading && baseItems.length === 0) {
      return;
    }
    if (filteredItems.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filteredItems.some((item) => item.id === selectedId)) {
      setSelectedId(filteredItems[0].id);
    }
  }, [baseItems.length, filteredItems, isLoading, selectedId]);

  const selectedItem = useMemo<HistoryRecord | null>(
    () => filteredItems.find((item) => item.id === selectedId) ?? null,
    [filteredItems, selectedId],
  );

  // Lazy-fetch audio URL for selected item if needed
  useEffect(() => {
    if (!selectedItem) return undefined;
    if (selectedItem.audioUrl || selectedItem.id in loadedAudioUrls) {
      return undefined;
    }

    const bridge = getBridge();
    const canLoad =
      Boolean(onLoadAudio) ||
      Boolean(bridge?.history?.getAudio) ||
      (Boolean(bridge?.invoke) && !bridge?.transcripts);

    if (!canLoad) return undefined;

    let cancelled = false;
    setLoadingAudioId(selectedItem.id);

    const resolveAudio = async () => {
      try {
        let fetched: unknown = null;
        if (onLoadAudio) {
          fetched = await onLoadAudio(selectedItem);
        } else if (bridge?.history?.getAudio) {
          fetched = await bridge.history.getAudio(selectedItem.id);
        } else if (bridge?.invoke && !bridge?.transcripts) {
          fetched = await bridge.invoke('transcripts:get-audio', selectedItem.id).catch(() => null);
        }
        const safeUrl =
          typeof fetched === 'string' ? resolvePlayableAudioUrl(fetched, fetched) : null;
        if (!cancelled) {
          setLoadedAudioUrls((prev) => ({ ...prev, [selectedItem.id]: safeUrl }));
        }
      } catch {
        if (!cancelled) {
          setLoadedAudioUrls((prev) => ({ ...prev, [selectedItem.id]: null }));
        }
      } finally {
        if (!cancelled) {
          setLoadingAudioId((prev) => (prev === selectedItem.id ? null : prev));
        }
      }
    };

    void resolveAudio();
    return () => {
      cancelled = true;
    };
  }, [loadedAudioUrls, onLoadAudio, selectedItem]);

  // Reset audio playback state whenever selected item changes
  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTimeMs(0);
    setAudioDurationMs(selectedItem?.durationMs ?? 0);
    setAudioError(null);
  }, [selectedItem?.id, selectedItem?.durationMs]);

  // Keep playbackRate synced on the HTMLAudioElement across item switches
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, selectedItem?.id, loadedAudioUrls]);

  // Clean up timers and audio on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Keyboard shortcut: Cmd/Ctrl+F focuses history search
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f' && !event.altKey) {
        if (searchInputRef.current) {
          event.preventDefault();
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Group filtered items by date bucket for clean visual scanning
  const groupedItems = useMemo(() => {
    const groups: Array<{ label: string; items: HistoryRecord[] }> = [];
    for (const item of filteredItems) {
      const label = getDateBucketLabel(item.createdAt);
      const current = groups[groups.length - 1];
      if (current && current.label === label) {
        current.items.push(item);
      } else {
        groups.push({ label, items: [item] });
      }
    }
    return groups;
  }, [filteredItems]);

  // Aggregate stats over visible items
  const summaryStats = useMemo(() => {
    let words = 0;
    let totalWpm = 0;
    let wpmCount = 0;
    let cleanedCount = 0;

    for (const item of filteredItems) {
      words += item.wordCount;
      if (item.wpm > 0) {
        totalWpm += item.wpm;
        wpmCount += 1;
      }
      if (item.hasCleanupChanges) {
        cleanedCount += 1;
      }
    }

    return {
      count: filteredItems.length,
      words,
      averageWpm: wpmCount > 0 ? Math.round(totalWpm / wpmCount) : 0,
      cleanedCount,
    };
  }, [filteredItems]);

  const errorCount = useMemo(
    () => baseItems.filter((item) => Boolean(item.error)).length,
    [baseItems],
  );
  const cleanedTotalCount = useMemo(
    () => baseItems.filter((item) => item.hasCleanupChanges).length,
    [baseItems],
  );

  const selectedDiff = useMemo<DiffResult | null>(() => {
    if (!selectedItem) return null;
    return computeCleanupDiff(selectedItem.rawText, selectedItem.formattedText);
  }, [selectedItem]);

  const rawResolvedAudioUrl = selectedItem
    ? selectedItem.audioUrl ?? loadedAudioUrls[selectedItem.id] ?? null
    : null;
  const isDesktopOnlyFileAudio = Boolean(
    rawResolvedAudioUrl &&
      rawResolvedAudioUrl.toLowerCase().startsWith('file:') &&
      isBrowserOnlyWebRuntime(),
  );
  const selectedAudioUrl = isDesktopOnlyFileAudio ? null : rawResolvedAudioUrl;

  const selectedWaveform = useMemo(() => {
    if (!selectedItem) return [];
    if (selectedItem.waveform && selectedItem.waveform.length > 0) {
      return selectedItem.waveform;
    }
    return buildDeterministicBars(selectedItem.id, DEFAULT_WAVEFORM_BARS);
  }, [selectedItem]);

  const handleCopyText = useCallback(
    async (item: HistoryRecord, variant: 'formatted' | 'raw' = 'formatted') => {
      const text = variant === 'raw' ? item.rawText : item.formattedText;
      if (!text) return;

      let ok = false;
      try {
        if (onCopy) {
          const result = await onCopy(text, item, variant);
          ok = result !== false;
        } else {
          ok = await writeToClipboard(text, item.id, variant);
        }
      } catch {
        ok = false;
      }

      if (!isMountedRef.current) return;

      if (ok) {
        const key = `${item.id}:${variant}`;
        setCopiedTarget(key);
        setStatusAnnouncement(
          variant === 'raw' ? 'Raw transcript copied to clipboard' : 'Transcript copied to clipboard',
        );
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          if (isMountedRef.current) {
            setCopiedTarget(null);
          }
        }, 1800);
      } else {
        setErrorMessage('Could not copy text to clipboard.');
      }
    },
    [onCopy],
  );

  const handleDeleteItem = useCallback(
    async (id: string) => {
      setDeletingId(id);
      setErrorMessage(null);

      try {
        const bridge = getBridge();
        const hasIpc = hasBridgeHistoryIpc(bridge);

        if (onDelete) {
          const result = await onDelete(id);
          if (result === false) {
            throw new Error('Delete was rejected.');
          }
        } else {
          if (bridge?.history?.delete) {
            const ok = await bridge.history.delete(id);
            if (!ok) throw new Error('Transcript could not be deleted.');
          } else if (bridge?.invoke) {
            const ok = await bridge.invoke('transcripts:delete', id);
            if (ok === false) throw new Error('Transcript could not be deleted.');
          } else if (bridge?.transcripts?.delete) {
            const ok = await bridge.transcripts.delete(id);
            if (ok === false) throw new Error('Transcript could not be deleted.');
          } else if (bridge?.ipcRenderer?.invoke) {
            await bridge.ipcRenderer.invoke('transcripts:delete', id);
          }
        }

        if (!isMountedRef.current) return;
        loadSeqRef.current += 1;
        if (!isControlled) {
          setInternalItems((prev) => {
            const next = prev.filter((item) => item.id !== id);
            if (!onDelete && !hasIpc) {
              writeLocalHistory(next);
            }
            return next;
          });
        }
        setRemoteSearchResults((prev) => (prev ? prev.filter((item) => item.id !== id) : null));
        setConfirmDeleteId(null);
        setStatusAnnouncement('Transcript deleted');
      } catch (err) {
        if (isMountedRef.current) {
          setErrorMessage(err instanceof Error ? err.message : 'Failed to delete transcript.');
        }
      } finally {
        if (isMountedRef.current) {
          setDeletingId(null);
        }
      }
    },
    [isControlled, onDelete],
  );

  const handleClearAll = useCallback(async () => {
    setClearingAll(true);
    setErrorMessage(null);

    try {
      const bridge = getBridge();
      const hasIpc = hasBridgeHistoryIpc(bridge);

      if (onClearAll) {
        await onClearAll();
      } else {
        if (bridge?.history?.clear) {
          await bridge.history.clear();
        } else if (bridge?.invoke) {
          await bridge.invoke('transcripts:clear');
        } else if (bridge?.transcripts?.clear) {
          await bridge.transcripts.clear();
        } else if (bridge?.ipcRenderer?.invoke) {
          await bridge.ipcRenderer.invoke('transcripts:clear');
        }
      }

      if (!isMountedRef.current) return;
      loadSeqRef.current += 1;
      if (!isControlled) {
        setInternalItems([]);
        if (!onClearAll && !hasIpc) {
          writeLocalHistory([]);
        }
      }
      setRemoteSearchResults(null);
      setSelectedId(null);
      setConfirmClearAll(false);
      setStatusAnnouncement('All transcription history cleared');
    } catch (err) {
      if (isMountedRef.current) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to clear history.');
      }
    } finally {
      if (isMountedRef.current) {
        setClearingAll(false);
      }
    }
  }, [isControlled, onClearAll]);

  const handleExport = useCallback(
    async (format: 'txt' | 'json') => {
      if (filteredItems.length === 0) return;
      if (onExport) {
        await onExport(format, filteredItems);
        if (isMountedRef.current) {
          setStatusAnnouncement(`Exported ${filteredItems.length} transcripts as ${format.toUpperCase()}`);
        }
        return;
      }

      const hasActiveFilters = Boolean(searchQuery.trim()) || filterKind !== 'all' || appFilter !== 'all';
      const bridge = getBridge();
      if (!hasActiveFilters && (bridge?.invoke || bridge?.transcripts?.export)) {
        try {
          const exported = bridge.invoke
            ? await bridge.invoke('transcripts:export', format)
            : await bridge.transcripts!.export!(format);
          if (typeof exported === 'string' && exported.length > 0 && typeof document !== 'undefined') {
            const blob = new Blob([exported], {
              type:
                format === 'json'
                  ? 'application/json;charset=utf-8'
                  : 'text/plain;charset=utf-8',
            });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `open-flow-history.${format}`;
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            if (isMountedRef.current) {
              setStatusAnnouncement(`Exported history as ${format.toUpperCase()}`);
            }
            return;
          }
        } catch {
          // Fall back to client-side export.
        }
      }

      downloadExportFile(format, filteredItems);
      if (isMountedRef.current) {
        setStatusAnnouncement(`Exported ${filteredItems.length} transcripts as ${format.toUpperCase()}`);
      }
    },
    [appFilter, filterKind, filteredItems, onExport, searchQuery],
  );

  const handleToggleAudioPlayback = useCallback(async () => {
    if (!selectedItem) return;

    if (onPlayAudio && !selectedAudioUrl) {
      onPlayAudio(selectedItem);
      return;
    }

    const el = audioRef.current;
    if (!el || !selectedAudioUrl) return;

    setAudioError(null);
    if (isPlaying) {
      el.pause();
      return;
    }

    try {
      await el.play();
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : 'Unable to play this audio recording.',
      );
      setIsPlaying(false);
    }
  }, [isPlaying, onPlayAudio, selectedAudioUrl, selectedItem]);

  const handleSeekAudio = useCallback((nextMs: number) => {
    const el = audioRef.current;
    if (!el) return;
    const clampedSeconds = Math.max(0, nextMs / 1000);
    el.currentTime = clampedSeconds;
    setCurrentTimeMs(nextMs);
  }, []);

  const handleCyclePlaybackRate = useCallback(() => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
  }, [playbackRate]);

  const handleListKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (filteredItems.length === 0) return;
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT')) {
        return;
      }

      event.preventDefault();
      const currentIndex = filteredItems.findIndex((item) => item.id === selectedId);
      const nextIndex =
        event.key === 'ArrowDown'
          ? Math.min(filteredItems.length - 1, currentIndex + 1)
          : Math.max(0, currentIndex <= 0 ? 0 : currentIndex - 1);

      const nextItem = filteredItems[nextIndex];
      if (nextItem) {
        setSelectedId(nextItem.id);
        setConfirmDeleteId(null);
        const container = listScrollRef.current;
        if (container) {
          const rows = container.querySelectorAll<HTMLElement>('[data-history-id]');
          for (const row of rows) {
            if (row.dataset.historyId === nextItem.id) {
              row.scrollIntoView?.({ block: 'nearest' });
              break;
            }
          }
        }
      }
    },
    [filteredItems, selectedId],
  );

  const effectiveTotalDurationMs =
    audioDurationMs > 0 ? audioDurationMs : selectedItem?.durationMs ?? 0;
  const playbackProgress =
    effectiveTotalDurationMs > 0
      ? Math.min(1, Math.max(0, currentTimeMs / effectiveTotalDurationMs))
      : 0;

  return (
    <div className={['of-history-root', className].filter(Boolean).join(' ')}>
      <style data-openflow-history-styles="true">{HISTORY_STYLES}</style>

      {/* Screen-reader live status updates */}
      <div className="of-sr-only" role="status" aria-live="polite">
        {statusAnnouncement}
      </div>

      {/* Top Search, Filter & Bulk Actions Card */}
      <section className="hub-card of-history-toolbar-card">
        <div className="hub-card-header of-history-header">
          <div>
            <h2 className="hub-card-title">Transcription History</h2>
            <p className="hub-card-subtitle">
              Search dictations, replay audio, and inspect raw-to-cleaned AI formatting diffs.
            </p>
          </div>

          <div className="of-history-header-actions">
            {onRefresh || !isControlled ? (
              <button
                type="button"
                className="hub-btn of-btn-compact"
                onClick={() => void loadHistory()}
                disabled={isLoading}
                title="Refresh history"
                aria-label="Refresh history"
              >
                <RefreshIcon />
                <span>Refresh</span>
              </button>
            ) : null}

            {filteredItems.length > 0 ? (
              <button
                type="button"
                className="hub-btn of-btn-compact"
                onClick={() => void handleExport('txt')}
                title="Export visible transcripts as text"
              >
                <DownloadIcon />
                <span>Export</span>
              </button>
            ) : null}

            {baseItems.length > 0 ? (
              confirmClearAll ? (
                <div className="of-confirm-inline" role="group" aria-label="Confirm clear all">
                  <span className="of-confirm-label">Clear all {baseItems.length}?</span>
                  <button
                    type="button"
                    className="hub-btn of-btn-compact of-btn-danger"
                    onClick={() => void handleClearAll()}
                    disabled={clearingAll}
                  >
                    {clearingAll ? 'Clearing…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    className="hub-btn of-btn-compact"
                    onClick={() => setConfirmClearAll(false)}
                    disabled={clearingAll}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="hub-btn of-btn-compact of-btn-danger-ghost"
                  onClick={() => setConfirmClearAll(true)}
                >
                  <TrashIcon />
                  <span>Clear All</span>
                </button>
              )
            ) : null}
          </div>
        </div>

        <div className="of-history-controls">
          <div className="hub-input-wrap of-search-wrap">
            <span className="hub-input-icon">
              <SearchIcon />
            </span>
            <input
              ref={searchInputRef}
              type="search"
              className="hub-input has-icon of-search-input"
              placeholder="Search cleaned text, raw speech, or app… (⌘F)"
              aria-label="Search transcription history"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  setSearchQuery('');
                }
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                className="of-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
              >
                <ClearIcon />
              </button>
            ) : null}
          </div>

          <div className="hub-segmented" role="tablist" aria-label="Filter history">
            <button
              type="button"
              role="tab"
              aria-selected={filterKind === 'all'}
              className={`hub-segmented-btn${filterKind === 'all' ? ' is-active' : ''}`}
              onClick={() => setFilterKind('all')}
            >
              All ({baseItems.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterKind === 'cleaned'}
              className={`hub-segmented-btn${filterKind === 'cleaned' ? ' is-active' : ''}`}
              onClick={() => setFilterKind('cleaned')}
            >
              Cleaned ({cleanedTotalCount})
            </button>
            {errorCount > 0 ? (
              <button
                type="button"
                role="tab"
                aria-selected={filterKind === 'errors'}
                className={`hub-segmented-btn${filterKind === 'errors' ? ' is-active' : ''}`}
                onClick={() => setFilterKind('errors')}
              >
                Errors ({errorCount})
              </button>
            ) : null}
          </div>

          {appOptions.length > 1 ? (
            <select
              className="of-select"
              aria-label="Filter by application"
              value={appFilter}
              onChange={(e) => setAppFilter(e.target.value)}
            >
              <option value="all">All Apps</option>
              {appOptions.map((app) => (
                <option key={app} value={app}>
                  {app}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {/* Summary Metrics Bar */}
        <div className="of-history-summary">
          <span>
            <strong>{summaryStats.count}</strong>{' '}
            {summaryStats.count === 1 ? 'dictation' : 'dictations'}
          </span>
          <span className="of-dot-sep" aria-hidden="true">
            ·
          </span>
          <span>
            <strong>{summaryStats.words.toLocaleString()}</strong> words
          </span>
          {summaryStats.averageWpm > 0 ? (
            <>
              <span className="of-dot-sep" aria-hidden="true">
                ·
              </span>
              <span>
                <strong>{summaryStats.averageWpm}</strong> avg WPM
              </span>
            </>
          ) : null}
          {summaryStats.cleanedCount > 0 ? (
            <>
              <span className="of-dot-sep" aria-hidden="true">
                ·
              </span>
              <span>
                <strong>{summaryStats.cleanedCount}</strong> AI cleaned
              </span>
            </>
          ) : null}
        </div>
      </section>

      {errorMessage ? (
        <div className="of-error-banner" role="alert">
          <span>{errorMessage}</span>
          <button
            type="button"
            className="hub-btn of-btn-compact"
            onClick={() => setErrorMessage(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Main Content: Loading / Empty / Master-Detail Split */}
      {isLoading && baseItems.length === 0 ? (
        <section className="hub-card">
          <div className="hub-empty-state">
            <p className="hub-empty-title">Loading transcription history…</p>
            <p className="hub-empty-desc">Reading recent dictations from your local store.</p>
          </div>
        </section>
      ) : filteredItems.length === 0 ? (
        <section className="hub-card">
          <div className="hub-empty-state">
            <p className="hub-empty-title">
              {searchQuery.trim()
                ? `No transcripts matching “${searchQuery.trim()}”`
                : filterKind !== 'all' || appFilter !== 'all'
                  ? 'No transcripts match the active filter'
                  : 'No dictations recorded yet'}
            </p>
            <p className="hub-empty-desc">
              {searchQuery.trim() || filterKind !== 'all' || appFilter !== 'all' ? (
                'Try clearing your search query or switching back to All.'
              ) : isElectronEnvironment() ? (
                <>
                  Press and hold <kbd className="hub-kbd">{hotkeyLabel}</kbd> anywhere on macOS to
                  record speech. Audio transcripts and cleanup diffs will appear here.
                </>
              ) : (
                <>
                  Use Quick Test on Home or press and hold <kbd className="hub-kbd">{hotkeyLabel}</kbd>{' '}
                  in the desktop app to record speech. Audio transcripts and cleanup diffs will
                  appear here.
                </>
              )}
            </p>
            {searchQuery.trim() || filterKind !== 'all' || appFilter !== 'all' ? (
              <button
                type="button"
                className="hub-btn"
                onClick={() => {
                  setSearchQuery('');
                  setFilterKind('all');
                  setAppFilter('all');
                }}
              >
                Reset Filters
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <div className="of-history-split">
          {/* Left Master List */}
          <section
            className="hub-card of-history-list-pane"
            aria-label="Transcript list"
            onKeyDown={handleListKeyDown}
          >
            <div
              ref={listScrollRef}
              className="of-history-list-scroll"
              role="listbox"
              aria-label="Dictation entries"
            >
              {groupedItems.map((group) => (
                <div key={group.label} className="of-history-group">
                  <div className="of-group-header">{group.label}</div>
                  {group.items.map((item) => {
                    const isSelected = item.id === selectedItem?.id;
                    const isCopied = copiedTarget === `${item.id}:formatted`;
                    const isConfirming = confirmDeleteId === item.id;
                    const previewText =
                      item.formattedText.trim() || item.rawText.trim() || '(Empty transcript)';

                    return (
                      <div
                        key={item.id}
                        data-history-id={item.id}
                        role="option"
                        aria-selected={isSelected}
                        tabIndex={0}
                        className={`of-history-row${isSelected ? ' is-selected' : ''}${
                          item.error ? ' has-error' : ''
                        }`}
                        onClick={() => {
                          setSelectedId(item.id);
                          setConfirmDeleteId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId(item.id);
                            setConfirmDeleteId(null);
                          }
                        }}
                      >
                        <div className="of-row-top">
                          <div className="of-row-badges">
                            <span className="of-row-time" title={formatFullTimestamp(item.createdAt)}>
                              {formatRelativeTime(item.createdAt)}
                            </span>
                            {item.appName ? (
                              <span className="of-badge of-badge-app">{item.appName}</span>
                            ) : null}
                            {item.hasCleanupChanges ? (
                              <span className="of-badge of-badge-cleaned" title="Cleaned by AI/rules">
                                Cleaned
                              </span>
                            ) : null}
                            {item.error ? (
                              <span className="of-badge of-badge-error">Error</span>
                            ) : null}
                          </div>

                          <div
                            className="of-row-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className={`of-mini-btn${isCopied ? ' is-success' : ''}`}
                              aria-label="Copy transcript"
                              title="Copy cleaned text"
                              onClick={() => void handleCopyText(item, 'formatted')}
                            >
                              {isCopied ? <CheckIcon /> : <CopyIcon />}
                            </button>

                            {isConfirming ? (
                              <button
                                type="button"
                                className="of-mini-btn is-danger-confirm"
                                aria-label="Confirm delete transcript"
                                disabled={deletingId === item.id}
                                onClick={() => void handleDeleteItem(item.id)}
                              >
                                {deletingId === item.id ? '…' : 'Delete'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="of-mini-btn is-danger"
                                aria-label="Delete transcript"
                                title="Delete"
                                onClick={() => setConfirmDeleteId(item.id)}
                              >
                                <TrashIcon />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="of-row-preview">{previewText}</p>

                        <div className="of-row-meta">
                          <span>{item.wordCount} words</span>
                          {item.durationMs > 0 ? (
                            <>
                              <span>·</span>
                              <span>{formatDurationMs(item.durationMs)}</span>
                            </>
                          ) : null}
                          {item.wpm > 0 ? (
                            <>
                              <span>·</span>
                              <span>{item.wpm} WPM</span>
                            </>
                          ) : null}
                          {item.audioUrl ? (
                            <>
                              <span>·</span>
                              <span className="of-audio-tag">Audio</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>

          {/* Right Detail Pane: Audio & Cleanup Diff Inspector */}
          {selectedItem ? (
            <section
              className="hub-card of-history-detail-pane"
              aria-label="Transcript audio and cleanup inspector"
            >
              {/* Inspector Header */}
              <div className="hub-card-header of-detail-header">
                <div className="of-detail-title-group">
                  <div className="of-detail-timestamp-row">
                    <h3 className="hub-card-title">{formatFullTimestamp(selectedItem.createdAt)}</h3>
                    {selectedItem.appName ? (
                      <span className="of-badge of-badge-app">
                        {selectedItem.appName}
                        {selectedItem.windowTitle ? ` — ${selectedItem.windowTitle}` : ''}
                      </span>
                    ) : null}
                  </div>
                  <div className="of-detail-submeta">
                    <span>{selectedItem.wordCount} words</span>
                    <span>·</span>
                    <span>{formatDurationMs(selectedItem.durationMs)}</span>
                    {selectedItem.wpm > 0 ? (
                      <>
                        <span>·</span>
                        <span>{selectedItem.wpm} WPM</span>
                      </>
                    ) : null}
                    <span>·</span>
                    <span>{selectedItem.language.toUpperCase()}</span>
                    {selectedItem.style ? (
                      <>
                        <span>·</span>
                        <span>Style: {selectedItem.style}</span>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="of-detail-actions">
                  <button
                    type="button"
                    className={`hub-btn hub-btn-primary of-btn-compact${
                      copiedTarget === `${selectedItem.id}:formatted` ? ' is-copied' : ''
                    }`}
                    onClick={() => void handleCopyText(selectedItem, 'formatted')}
                  >
                    {copiedTarget === `${selectedItem.id}:formatted` ? <CheckIcon /> : <CopyIcon />}
                    <span>
                      {copiedTarget === `${selectedItem.id}:formatted` ? 'Copied' : 'Copy Cleaned'}
                    </span>
                  </button>

                  {selectedItem.hasSeparateRawText ? (
                    <button
                      type="button"
                      className="hub-btn of-btn-compact"
                      onClick={() => void handleCopyText(selectedItem, 'raw')}
                    >
                      {copiedTarget === `${selectedItem.id}:raw` ? <CheckIcon /> : <CopyIcon />}
                      <span>
                        {copiedTarget === `${selectedItem.id}:raw` ? 'Copied Raw' : 'Copy Raw'}
                      </span>
                    </button>
                  ) : null}

                  {confirmDeleteId === selectedItem.id ? (
                    <div className="of-confirm-inline">
                      <button
                        type="button"
                        className="hub-btn of-btn-compact of-btn-danger"
                        disabled={deletingId === selectedItem.id}
                        onClick={() => void handleDeleteItem(selectedItem.id)}
                      >
                        {deletingId === selectedItem.id ? 'Deleting…' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        className="hub-btn of-btn-compact"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="hub-btn of-btn-compact of-btn-danger-ghost"
                      aria-label="Delete selected transcript"
                      onClick={() => setConfirmDeleteId(selectedItem.id)}
                    >
                      <TrashIcon />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>

              {selectedItem.error ? (
                <div className="of-detail-error" role="alert">
                  <strong>Pipeline warning:</strong> {selectedItem.error}
                </div>
              ) : null}

              {/* Audio Player & Recording Metadata Card */}
              <div className="of-audio-panel">
                <div className="of-audio-panel-header">
                  <div className="of-section-label">
                    <WaveformIcon />
                    <span>Recorded Audio</span>
                  </div>
                  <div className="of-pipeline-chips">
                    {selectedItem.sttProvider ? (
                      <span className="of-chip">
                        STT: {selectedItem.sttProvider}
                        {selectedItem.sttModel ? ` (${selectedItem.sttModel})` : ''}
                      </span>
                    ) : null}
                    {selectedItem.llmProvider && selectedItem.llmProvider !== 'none' ? (
                      <span className="of-chip">
                        Cleanup: {selectedItem.llmProvider}
                        {selectedItem.llmModel ? ` (${selectedItem.llmModel})` : ''}
                      </span>
                    ) : null}
                    {selectedItem.appliedDictionaryCount > 0 ? (
                      <span className="of-chip">
                        {selectedItem.appliedDictionaryCount} dictionary{' '}
                        {selectedItem.appliedDictionaryCount === 1 ? 'rule' : 'rules'}
                      </span>
                    ) : null}
                    {selectedItem.appliedSnippetCount > 0 ? (
                      <span className="of-chip">
                        {selectedItem.appliedSnippetCount} snippet{' '}
                        {selectedItem.appliedSnippetCount === 1 ? 'expansion' : 'expansions'}
                      </span>
                    ) : null}
                  </div>
                </div>

                {selectedAudioUrl ? (
                  <audio
                    ref={audioRef}
                    src={selectedAudioUrl}
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      e.currentTarget.playbackRate = playbackRate;
                      const dur = e.currentTarget.duration;
                      if (Number.isFinite(dur) && dur > 0) {
                        setAudioDurationMs(Math.round(dur * 1000));
                      }
                    }}
                    onTimeUpdate={(e) => {
                      setCurrentTimeMs(Math.round(e.currentTarget.currentTime * 1000));
                    }}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => {
                      setIsPlaying(false);
                      setCurrentTimeMs(0);
                    }}
                    onError={() => {
                      setIsPlaying(false);
                      setAudioError('Audio file could not be decoded or was removed.');
                    }}
                  />
                ) : null}

                <div className="of-audio-player">
                  <button
                    type="button"
                    className="of-play-btn"
                    onClick={() => void handleToggleAudioPlayback()}
                    disabled={!selectedAudioUrl && !onPlayAudio}
                    aria-label={isPlaying ? 'Pause recording' : 'Play recording'}
                    title={
                      selectedAudioUrl || onPlayAudio
                        ? isPlaying
                          ? 'Pause'
                          : 'Play'
                        : 'Audio file not retained'
                    }
                  >
                    {isPlaying ? <PauseIcon /> : <PlayIcon />}
                  </button>

                  <div className="of-audio-track">
                    <div className="of-waveform-strip" aria-hidden="true">
                      {selectedWaveform.map((bar, index) => {
                        const threshold = (index + 0.5) / selectedWaveform.length;
                        const active = selectedAudioUrl && playbackProgress >= threshold;
                        return (
                          <span
                            key={index}
                            className={`of-waveform-bar${active ? ' is-played' : ''}`}
                            style={{ height: `${Math.round(bar * 100)}%` }}
                          />
                        );
                      })}
                    </div>
                    {selectedAudioUrl ? (
                      <input
                        type="range"
                        className="of-audio-scrubber"
                        aria-label="Audio playback position"
                        min={0}
                        max={Math.max(100, effectiveTotalDurationMs)}
                        value={Math.min(currentTimeMs, Math.max(100, effectiveTotalDurationMs))}
                        onChange={(e) => handleSeekAudio(Number(e.target.value))}
                      />
                    ) : null}
                  </div>

                  <div className="of-audio-times">
                    <span>
                      {selectedAudioUrl
                        ? `${formatDurationMs(currentTimeMs)} / ${formatDurationMs(
                            effectiveTotalDurationMs,
                          )}`
                        : formatDurationMs(selectedItem.durationMs)}
                    </span>
                  </div>

                  {selectedAudioUrl ? (
                    <button
                      type="button"
                      className="hub-btn of-btn-compact of-rate-btn"
                      onClick={handleCyclePlaybackRate}
                      aria-label={`Playback speed ${playbackRate}x`}
                      title="Cycle playback speed"
                    >
                      {playbackRate}x
                    </button>
                  ) : null}
                </div>

                {loadingAudioId === selectedItem.id ? (
                  <p className="of-audio-note">Loading audio recording…</p>
                ) : audioError ? (
                  <p className="of-audio-note is-error">{audioError}</p>
                ) : isDesktopOnlyFileAudio && !onPlayAudio ? (
                  <p className="of-audio-note">
                    Local desktop audio recording — playable in the Open Flow desktop app.
                  </p>
                ) : !selectedAudioUrl && !onPlayAudio ? (
                  <p className="of-audio-note">
                    Text-only history entry — raw audio recording was not retained on disk.
                  </p>
                ) : null}
              </div>

              {/* Cleanup Diff View Section */}
              <div className="of-diff-section">
                <div className="of-diff-toolbar">
                  <div className="of-diff-heading">
                    <span className="of-section-label">
                      <SparkleDiffIcon />
                      <span>Audio-to-Cleaned Diff</span>
                    </span>

                    {selectedDiff ? (
                      selectedDiff.hasChanges ? (
                        <div className="of-diff-counts">
                          {selectedDiff.removedCount > 0 ? (
                            <span className="of-diff-pill is-removed">
                              -{selectedDiff.removedCount} removed
                            </span>
                          ) : null}
                          {selectedDiff.addedCount > 0 ? (
                            <span className="of-diff-pill is-added">
                              +{selectedDiff.addedCount} refined
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="of-diff-pill is-unchanged">
                          {selectedItem.hasSeparateRawText
                            ? 'Identical to raw speech'
                            : 'No separate raw transcript'}
                        </span>
                      )
                    ) : null}
                  </div>

                  <div className="hub-segmented" role="tablist" aria-label="Transcript view mode">
                    {(
                      [
                        ['diff', 'Diff'],
                        ['side-by-side', 'Side by Side'],
                        ['cleaned', 'Cleaned'],
                        ['raw', 'Raw Audio'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        role="tab"
                        aria-selected={diffMode === mode}
                        className={`hub-segmented-btn${diffMode === mode ? ' is-active' : ''}`}
                        onClick={() => setDiffMode(mode)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedDiff?.truncatedFallback && (diffMode === 'diff' || diffMode === 'side-by-side') ? (
                  <p className="of-diff-notice">
                    Long transcript — showing summary block diff around unchanged prefix and suffix.
                  </p>
                ) : null}

                {diffMode === 'diff' && selectedDiff ? (
                  <div className="of-diff-surface" aria-label="Inline cleanup diff">
                    {selectedDiff.segments.length === 0 ? (
                      <span className="of-muted-text">(Empty transcript)</span>
                    ) : (
                      selectedDiff.segments.map((seg, idx) => {
                        if (seg.type === 'removed') {
                          return (
                            <del key={idx} className="of-diff-del">
                              {seg.text}
                            </del>
                          );
                        }
                        if (seg.type === 'added') {
                          return (
                            <ins key={idx} className="of-diff-ins">
                              {seg.text}
                            </ins>
                          );
                        }
                        return <span key={idx}>{seg.text}</span>;
                      })
                    )}
                  </div>
                ) : null}

                {diffMode === 'side-by-side' && selectedDiff ? (
                  <div className="of-side-by-side">
                    <div className="of-compare-card">
                      <div className="of-compare-label">Raw Audio Transcript</div>
                      <div className="of-compare-body">
                        {selectedDiff.segments.map((seg, idx) => {
                          if (seg.type === 'added') return null;
                          if (seg.type === 'removed') {
                            return (
                              <mark key={idx} className="of-diff-del-mark">
                                {seg.text}
                              </mark>
                            );
                          }
                          return <span key={idx}>{seg.text}</span>;
                        })}
                      </div>
                    </div>

                    <div className="of-compare-card">
                      <div className="of-compare-label">Cleaned Output</div>
                      <div className="of-compare-body">
                        {selectedDiff.segments.map((seg, idx) => {
                          if (seg.type === 'removed') return null;
                          if (seg.type === 'added') {
                            return (
                              <mark key={idx} className="of-diff-ins-mark">
                                {seg.text}
                              </mark>
                            );
                          }
                          return <span key={idx}>{seg.text}</span>;
                        })}
                      </div>
                    </div>
                  </div>
                ) : null}

                {diffMode === 'cleaned' ? (
                  <div className="of-diff-surface" aria-label="Cleaned transcript">
                    {selectedItem.formattedText || (
                      <span className="of-muted-text">(Empty transcript)</span>
                    )}
                  </div>
                ) : null}

                {diffMode === 'raw' ? (
                  <div className="of-diff-surface is-raw" aria-label="Raw audio transcript">
                    {selectedItem.rawText || (
                      <span className="of-muted-text">(No raw transcript recorded)</span>
                    )}
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default HistoryView;

/* ==========================================================================
   Scoped Styles (Inherits --hub-* tokens from hub.css with safe fallbacks)
   ========================================================================== */

const HISTORY_STYLES = `
.of-history-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--hub-text-primary, #141418);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif);
}

.of-sr-only {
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

.of-history-header {
  flex-wrap: wrap;
}

.of-history-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-btn-compact {
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
}

.of-btn-danger {
  background: var(--hub-danger, #ff3b30);
  border-color: var(--hub-danger, #ff3b30);
  color: #ffffff;
}

.of-btn-danger:hover:not(:disabled) {
  opacity: 0.9;
  background: var(--hub-danger, #ff3b30);
}

.of-btn-danger-ghost {
  color: var(--hub-danger, #ff3b30);
  border-color: transparent;
  background: transparent;
}

.of-btn-danger-ghost:hover:not(:disabled) {
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  border-color: rgba(255, 59, 48, 0.25);
}

.of-confirm-inline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.of-confirm-label {
  font-size: 12px;
  font-weight: 550;
  color: var(--hub-danger, #ff3b30);
}

.of-history-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-search-wrap {
  flex: 1 1 260px;
}

.of-search-input {
  padding-right: 30px;
}

.of-search-clear {
  position: absolute;
  right: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--hub-text-tertiary, #8a8a94);
  cursor: pointer;
}

.of-search-clear:hover {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-primary, #141418);
}

.of-select {
  height: 34px;
  padding: 0 10px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.of-history-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 18px;
  font-size: 12px;
  color: var(--hub-text-tertiary, #8a8a94);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
}

.of-history-summary strong {
  color: var(--hub-text-secondary, #5c5c66);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.of-dot-sep {
  opacity: 0.6;
}

.of-error-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: var(--hub-radius-md, 12px);
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  border: 1px solid rgba(255, 59, 48, 0.28);
  color: var(--hub-danger, #ff3b30);
  font-size: 12.5px;
  font-weight: 500;
}

.of-history-split {
  display: grid;
  grid-template-columns: minmax(290px, 360px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.of-history-list-pane {
  max-height: 640px;
  display: flex;
  flex-direction: column;
}

.of-history-list-scroll {
  overflow-y: auto;
  max-height: 640px;
}

.of-group-header {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 7px 14px;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--hub-text-tertiary, #8a8a94);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
}

.of-history-row {
  padding: 12px 14px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
  cursor: pointer;
  transition: background-color 120ms ease;
}

.of-history-row:hover {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.04));
}

.of-history-row.is-selected {
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.1));
  box-shadow: inset 3px 0 0 var(--hub-accent, #007aff);
}

.of-history-row:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px var(--hub-accent, #007aff);
}

.of-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 5px;
}

.of-row-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.of-row-time {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--hub-text-secondary, #5c5c66);
  font-variant-numeric: tabular-nums;
}

.of-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.45;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.of-badge-app {
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-secondary, #5c5c66);
}

.of-badge-cleaned {
  background: rgba(40, 205, 65, 0.14);
  color: #16a34a;
}

.of-badge-error {
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  color: var(--hub-danger, #ff3b30);
}

.of-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.of-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 24px;
  padding: 0 5px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--hub-text-tertiary, #8a8a94);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.of-mini-btn:hover {
  background: var(--hub-bg-surface, #ffffff);
  border-color: var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
  color: var(--hub-text-primary, #141418);
}

.of-mini-btn.is-success {
  color: #16a34a;
}

.of-mini-btn.is-danger:hover {
  color: var(--hub-danger, #ff3b30);
}

.of-mini-btn.is-danger-confirm {
  background: var(--hub-danger, #ff3b30);
  color: #ffffff;
  padding: 0 8px;
}

.of-row-preview {
  margin: 0 0 6px;
  font-size: 13px;
  line-height: 1.42;
  color: var(--hub-text-primary, #141418);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.of-row-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--hub-text-tertiary, #8a8a94);
  font-variant-numeric: tabular-nums;
}

.of-audio-tag {
  color: var(--hub-accent, #007aff);
  font-weight: 600;
}

/* Detail Inspector */
.of-history-detail-pane {
  display: flex;
  flex-direction: column;
}

.of-detail-header {
  flex-wrap: wrap;
  align-items: flex-start;
}

.of-detail-title-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.of-detail-timestamp-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-detail-submeta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--hub-text-tertiary, #8a8a94);
  font-variant-numeric: tabular-nums;
}

.of-detail-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-detail-error {
  margin: 12px 18px 0;
  padding: 9px 12px;
  border-radius: var(--hub-radius-sm, 8px);
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  border: 1px solid rgba(255, 59, 48, 0.25);
  color: var(--hub-danger, #ff3b30);
  font-size: 12.5px;
}

/* Audio Panel */
.of-audio-panel {
  padding: 14px 18px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-audio-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.of-section-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 650;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-pipeline-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--hub-bg-surface, #ffffff);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  font-size: 11px;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-audio-player {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: var(--hub-radius-sm, 8px);
  background: var(--hub-bg-surface, #ffffff);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-play-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: none;
  background: var(--hub-accent, #007aff);
  color: var(--hub-accent-fg, #ffffff);
  cursor: pointer;
  flex-shrink: 0;
  transition: opacity 120ms ease;
}

.of-play-btn:disabled {
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.08));
  color: var(--hub-text-tertiary, #8a8a94);
  cursor: not-allowed;
}

.of-audio-track {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 28px;
  display: flex;
  align-items: center;
}

.of-waveform-strip {
  display: flex;
  align-items: center;
  gap: 3px;
  width: 100%;
  height: 24px;
}

.of-waveform-bar {
  flex: 1;
  min-width: 2px;
  border-radius: 999px;
  background: var(--hub-border-strong, rgba(120, 120, 130, 0.25));
  transition: background-color 120ms ease;
}

.of-waveform-bar.is-played {
  background: var(--hub-accent, #007aff);
}

.of-audio-scrubber {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  margin: 0;
}

.of-audio-times {
  font-size: 11.5px;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  color: var(--hub-text-secondary, #5c5c66);
  white-space: nowrap;
}

.of-rate-btn {
  min-width: 42px;
  height: 26px;
  padding: 0 7px;
  font-variant-numeric: tabular-nums;
}

.of-audio-note {
  margin: 0;
  font-size: 11.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-audio-note.is-error {
  color: var(--hub-danger, #ff3b30);
}

/* Diff Section */
.of-diff-section {
  padding: 16px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.of-diff-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.of-diff-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-diff-counts {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.of-diff-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.of-diff-pill.is-removed {
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
}

.of-diff-pill.is-added {
  background: rgba(34, 197, 94, 0.14);
  color: #16a34a;
}

.of-diff-pill.is-unchanged {
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-diff-notice {
  margin: 0;
  font-size: 11.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-diff-surface {
  padding: 14px 16px;
  border-radius: var(--hub-radius-sm, 8px);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  font-size: 14px;
  line-height: 1.65;
  color: var(--hub-text-primary, #141418);
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.of-diff-surface.is-raw {
  color: var(--hub-text-secondary, #5c5c66);
}

.of-diff-del {
  background: rgba(239, 68, 68, 0.14);
  color: #dc2626;
  text-decoration: line-through;
  border-radius: 4px;
  padding: 1px 3px;
}

.of-diff-ins {
  background: rgba(34, 197, 94, 0.16);
  color: #15803d;
  text-decoration: none;
  border-radius: 4px;
  padding: 1px 3px;
  font-weight: 550;
}

.of-side-by-side {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.of-compare-card {
  display: flex;
  flex-direction: column;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  overflow: hidden;
}

.of-compare-label {
  padding: 7px 12px;
  font-size: 11px;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--hub-text-tertiary, #8a8a94);
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
}

.of-compare-body {
  padding: 12px;
  font-size: 13.5px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.of-diff-del-mark {
  background: rgba(239, 68, 68, 0.16);
  color: #dc2626;
  border-radius: 4px;
  padding: 1px 2px;
}

.of-diff-ins-mark {
  background: rgba(34, 197, 94, 0.18);
  color: #15803d;
  border-radius: 4px;
  padding: 1px 2px;
}

.of-muted-text {
  color: var(--hub-text-tertiary, #8a8a94);
}

/* Dark theme adjustments for diff readability & standalone rendering */
[data-theme='dark'] .of-history-root {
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

@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) .of-history-root {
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
}

.hub-shell[data-theme='dark'] .of-badge-cleaned,
[data-theme='dark'] .of-history-root .of-badge-cleaned,
.hub-shell[data-theme='dark'] .of-diff-pill.is-added,
[data-theme='dark'] .of-history-root .of-diff-pill.is-added,
.hub-shell[data-theme='dark'] .of-mini-btn.is-success,
[data-theme='dark'] .of-history-root .of-mini-btn.is-success {
  color: #4ade80;
}

.hub-shell[data-theme='dark'] .of-diff-pill.is-removed,
[data-theme='dark'] .of-history-root .of-diff-pill.is-removed,
.hub-shell[data-theme='dark'] .of-diff-del,
[data-theme='dark'] .of-history-root .of-diff-del,
.hub-shell[data-theme='dark'] .of-diff-del-mark,
[data-theme='dark'] .of-history-root .of-diff-del-mark {
  color: #fca5a5;
}

.hub-shell[data-theme='dark'] .of-diff-ins,
[data-theme='dark'] .of-history-root .of-diff-ins,
.hub-shell[data-theme='dark'] .of-diff-ins-mark,
[data-theme='dark'] .of-history-root .of-diff-ins-mark {
  color: #86efac;
}

@media (prefers-color-scheme: dark) {
  .hub-shell:not([data-theme='light']) .of-badge-cleaned,
  .hub-shell:not([data-theme='light']) .of-diff-pill.is-added,
  .hub-shell:not([data-theme='light']) .of-mini-btn.is-success {
    color: #4ade80;
  }

  .hub-shell:not([data-theme='light']) .of-diff-pill.is-removed,
  .hub-shell:not([data-theme='light']) .of-diff-del,
  .hub-shell:not([data-theme='light']) .of-diff-del-mark {
    color: #fca5a5;
  }

  .hub-shell:not([data-theme='light']) .of-diff-ins,
  .hub-shell:not([data-theme='light']) .of-diff-ins-mark {
    color: #86efac;
  }
}

@media (max-width: 860px) {
  .of-history-split {
    grid-template-columns: minmax(0, 1fr);
  }

  .of-history-list-pane,
  .of-history-list-scroll {
    max-height: 320px;
  }

  .of-side-by-side {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .of-history-row,
  .of-play-btn,
  .of-waveform-bar {
    transition: none !important;
  }
}
`;
