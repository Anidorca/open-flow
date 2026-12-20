import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/* ==========================================================================
   Public Types & Contracts (preserved for full compatibility)
   ========================================================================== */

export type DiffViewMode = 'diff' | 'side-by-side' | 'cleaned' | 'raw';
export type HistoryFilterKind = 'all' | 'cleaned' | 'errors';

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
  items?: ReadonlyArray<HistoryItem>;
  loading?: boolean;
  hotkeyLabel?: string;
  initialSelectedId?: string | null;
  initialDiffMode?: DiffViewMode;
  onCopy?: (
    text: string,
    item: HistoryRecord,
    variant: 'formatted' | 'raw',
  ) => Promise<void | boolean> | void | boolean;
  onDelete?: (id: string) => Promise<void | boolean> | void | boolean;
  onClearAll?: () => Promise<void> | void;
  onSearch?: (query: string) => Promise<ReadonlyArray<HistoryItem> | void> | void;
  onRefresh?: () => Promise<ReadonlyArray<HistoryItem> | void> | void;
  onLoadAudio?: (item: HistoryRecord) => Promise<string | null | undefined> | string | null | undefined;
  onPlayAudio?: (item: HistoryRecord) => void;
  onExport?: (format: 'txt' | 'json', items: HistoryRecord[]) => Promise<void> | void;
  className?: string;
}

type Unsubscribe = () => void;

interface HistoryPreloadBridge {
  isWebShim?: boolean;
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, listener: (payload: unknown) => void) => Unsubscribe | void;
  transcripts?: {
    list?: (params?: { limit?: number; offset?: number; search?: string }) => Promise<unknown>;
    delete?: (id: string) => Promise<boolean>;
    clear?: () => Promise<void>;
    copy?: (id: string) => Promise<boolean>;
  };
  history?: {
    list?: (params?: { limit?: number; offset?: number; search?: string }) => Promise<unknown>;
    delete?: (id: string) => Promise<boolean>;
    clear?: () => Promise<void>;
  };
  clipboard?: {
    writeText?: (text: string) => Promise<void>;
  };
  events?: {
    onTranscriptCreated?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  };
}

interface HistoryBridgeWindow {
  openflow?: HistoryPreloadBridge;
  openFlow?: HistoryPreloadBridge;
  electronAPI?: HistoryPreloadBridge;
  api?: HistoryPreloadBridge;
  electron?: HistoryPreloadBridge;
}

const STORAGE_KEY = 'open-flow:history:v1';
const MAX_DP_TOKEN_PRODUCT = 1_200_000;
const ALLOWED_AUDIO_SCHEMES = ['blob:', 'http:', 'https:', 'file:'] as const;
const TOKEN_PATTERN =
  /[\p{L}\p{N}_]+(?:['’-][\p{L}\p{N}_]+)*|\s+|[^\s\p{L}\p{N}_]/gu;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getBridge(): HistoryPreloadBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as HistoryBridgeWindow;
  return win.openflow ?? win.openFlow ?? win.electronAPI ?? win.api ?? win.electron;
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

export function resolvePlayableAudioUrl(
  audioUrl?: string | null,
  audioPath?: string | null,
): string | null {
  const candidate = readString(audioUrl);
  if (candidate) {
    const lower = candidate.toLowerCase();
    if (lower.startsWith('data:audio/')) return candidate;
    if (ALLOWED_AUDIO_SCHEMES.some((scheme) => lower.startsWith(scheme))) return candidate;
  }
  const localPath = readString(audioPath);
  if (localPath && (localPath.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(localPath))) {
    const normalized = localPath.replace(/\\/g, '/');
    const prefix = normalized.startsWith('/') ? 'file://' : 'file:///';
    return encodeURI(`${prefix}${normalized}`).replace(/#/g, '%23').replace(/\?/g, '%3F');
  }
  return null;
}

export function normalizeHistoryItem(raw: unknown): HistoryRecord | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  if (!id) return null;

  const explicitFormatted =
    typeof raw.formattedText === 'string'
      ? raw.formattedText
      : typeof raw.text === 'string'
        ? raw.text
        : '';
  const explicitRaw = typeof raw.rawText === 'string' ? raw.rawText : '';
  const formattedText = explicitFormatted || explicitRaw;
  const rawText = explicitRaw || explicitFormatted;
  const hasSeparateRawText = typeof raw.rawText === 'string' && raw.rawText.trim().length > 0;
  const hasCleanupChanges = hasSeparateRawText && rawText.trim() !== formattedText.trim();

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

  const rawAudioUrl = readString(raw.audioDataUrl) ?? readString(raw.audioUrl);
  const rawAudioPath = readString(raw.audioPath);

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
    language: readString(raw.language) ?? 'en',
    appName: readString(raw.appName),
    windowTitle: readString(raw.windowTitle),
    style: readString(raw.style) ?? readString(raw.mode),
    sttProvider: readString(raw.sttProvider) ?? readString(raw.provider),
    sttModel: readString(raw.sttModel) ?? readString(raw.model),
    llmProvider: readString(raw.llmProvider),
    llmModel: readString(raw.llmModel),
    appliedDictionaryCount: Array.isArray(raw.appliedDictionaryIds)
      ? raw.appliedDictionaryIds.length
      : 0,
    appliedSnippetCount: Array.isArray(raw.appliedSnippetIds) ? raw.appliedSnippetIds.length : 0,
    injected: Boolean(raw.injected),
    starred: Boolean(raw.starred),
    error: readString(raw.error),
    audioUrl: resolvePlayableAudioUrl(rawAudioUrl, rawAudioPath),
    audioPath: rawAudioPath,
    waveform: Array.isArray(raw.waveform)
      ? raw.waveform.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      : null,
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
    if (item) normalized.push(item);
  }
  return normalized.sort((a, b) => b.createdAt - a.createdAt);
}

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
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatFullTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function tokenizeForDiff(text: string): string[] {
  if (!text) return [];
  return text.match(TOKEN_PATTERN) ?? [text];
}

function coalesceSegments(segments: DiffSegment[]): DiffSegment[] {
  const merged: DiffSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) prev.text += seg.text;
    else merged.push({ ...seg });
  }
  return merged;
}

function countNonWhitespaceTokens(segments: DiffSegment[], type: 'added' | 'removed'): number {
  let total = 0;
  for (const seg of segments) {
    if (seg.type !== type) continue;
    for (const tok of tokenizeForDiff(seg.text)) {
      if (tok.trim().length > 0) total += 1;
    }
  }
  return total;
}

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
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1;
    endB -= 1;
  }

  const rawSegments: DiffSegment[] = [];
  if (start > 0) rawSegments.push({ type: 'equal', text: a.slice(0, start).join('') });

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);
  let truncatedFallback = false;

  if ((midA.length + 1) * (midB.length + 1) > MAX_DP_TOKEN_PRODUCT) {
    truncatedFallback = true;
    if (midA.length > 0) rawSegments.push({ type: 'removed', text: midA.join('') });
    if (midB.length > 0) rawSegments.push({ type: 'added', text: midB.join('') });
  } else if (midA.length > 0 || midB.length > 0) {
    const rows = midA.length + 1;
    const cols = midB.length + 1;
    const dp = new Uint32Array(rows * cols);
    for (let i = midA.length - 1; i >= 0; i -= 1) {
      for (let j = midB.length - 1; j >= 0; j -= 1) {
        if (midA[i] === midB[j]) dp[i * cols + j] = dp[(i + 1) * cols + j + 1]! + 1;
        else dp[i * cols + j] = Math.max(dp[(i + 1) * cols + j]!, dp[i * cols + j + 1]!);
      }
    }
    let i = 0;
    let j = 0;
    while (i < midA.length && j < midB.length) {
      if (midA[i] === midB[j]) {
        rawSegments.push({ type: 'equal', text: midA[i]! });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j]! >= dp[i * cols + j + 1]!) {
        rawSegments.push({ type: 'removed', text: midA[i]! });
        i += 1;
      } else {
        rawSegments.push({ type: 'added', text: midB[j]! });
        j += 1;
      }
    }
    while (i < midA.length) rawSegments.push({ type: 'removed', text: midA[i++]! });
    while (j < midB.length) rawSegments.push({ type: 'added', text: midB[j++]! });
  }

  if (endA < a.length - 1) rawSegments.push({ type: 'equal', text: a.slice(endA + 1).join('') });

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

function readLocalHistory(): HistoryRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeHistoryList(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(items: readonly HistoryRecord[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors.
  }
}

async function copyHistoryText(text: string): Promise<boolean> {
  const bridge = getBridge();
  if (bridge?.clipboard?.writeText) {
    try {
      await bridge.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through.
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through.
    }
  }
  return false;
}

function downloadExportTxt(items: readonly HistoryRecord[]): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const content = items
    .map(
      (item) =>
        `[${formatFullTimestamp(item.createdAt)}]${item.appName ? ` (${item.appName})` : ''}\n${item.formattedText}`,
    )
    .join('\n\n---\n\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `open-flow-history-${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function HistoryView({
  items: controlledItems,
  hotkeyLabel = 'Ctrl + Option',
  initialSelectedId,
  onCopy,
  onDelete,
  onClearAll,
  onExport,
  className,
}: HistoryViewProps = {}): React.ReactElement {
  const [internalItems, setInternalItems] = useState<HistoryRecord[]>(() => readLocalHistory());
  const allItems = useMemo<HistoryRecord[]>(
    () => (controlledItems ? normalizeHistoryList(controlledItems) : internalItems),
    [controlledItems, internalItems],
  );

  const [search, setSearch] = useState<string>('');
  const [appFilter, setAppFilter] = useState<string>('all');
  const [expandedDiffId, setExpandedDiffId] = useState<string | null>(initialSelectedId ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Load persisted history from Electron IPC (NEVER invoking unauthorized 'transcripts:get-audio')
  useEffect(() => {
    if (controlledItems) return;
    let cancelled = false;
    const bridge = getBridge();

    const load = async () => {
      try {
        let raw: unknown = null;
        if (typeof bridge?.invoke === 'function') {
          raw = await bridge.invoke('transcripts:list');
        } else if (typeof bridge?.transcripts?.list === 'function') {
          raw = await bridge.transcripts.list();
        } else if (typeof bridge?.history?.list === 'function') {
          raw = await bridge.history.list();
        } else {
          raw = readLocalHistory();
        }
        if (!cancelled) {
          const list = normalizeHistoryList(raw);
          setInternalItems(list);
        }
      } catch {
        // Keep local history.
      }
    };

    void load();

    const unsub = bridge?.events?.onTranscriptCreated?.((payload) => {
      const item = normalizeHistoryItem(payload);
      if (!item || cancelled) return;
      setInternalItems((prev) => {
        const next = [item, ...prev.filter((p) => p.id !== item.id)];
        writeLocalHistory(next);
        return next;
      });
    });

    return () => {
      cancelled = true;
      if (typeof unsub === 'function') unsub();
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, [controlledItems]);

  const appNames = useMemo(() => {
    const names = new Set<string>();
    for (const item of allItems) {
      if (item.appName) names.add(item.appName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (appFilter !== 'all' && item.appName !== appFilter) return false;
      if (!q) return true;
      return (
        item.formattedText.toLowerCase().includes(q) ||
        item.rawText.toLowerCase().includes(q) ||
        (item.appName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allItems, appFilter, search]);

  const handleCopy = useCallback(
    async (item: HistoryRecord) => {
      if (onCopy) {
        await onCopy(item.formattedText, item, 'formatted');
      } else {
        await copyHistoryText(item.formattedText);
      }
      setCopiedId(item.id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1600);
    },
    [onCopy],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (onDelete) {
        await onDelete(id);
      } else {
        const bridge = getBridge();
        if (typeof bridge?.invoke === 'function') {
          await bridge.invoke('transcripts:delete', id).catch(() => undefined);
        } else if (typeof bridge?.transcripts?.delete === 'function') {
          await bridge.transcripts.delete(id).catch(() => undefined);
        }
      }
      if (!controlledItems) {
        setInternalItems((prev) => {
          const next = prev.filter((item) => item.id !== id);
          writeLocalHistory(next);
          return next;
        });
      }
    },
    [controlledItems, onDelete],
  );

  const handleClearAll = useCallback(async () => {
    if (onClearAll) {
      await onClearAll();
    } else {
      const bridge = getBridge();
      if (typeof bridge?.invoke === 'function') {
        await bridge.invoke('transcripts:clear').catch(() => undefined);
      } else if (typeof bridge?.transcripts?.clear === 'function') {
        await bridge.transcripts.clear().catch(() => undefined);
      }
    }
    if (!controlledItems) {
      setInternalItems([]);
      writeLocalHistory([]);
    }
  }, [controlledItems, onClearAll]);

  const handleExport = useCallback(async () => {
    if (onExport) {
      await onExport('txt', filteredItems);
      return;
    }
    downloadExportTxt(filteredItems);
  }, [filteredItems, onExport]);

  return (
    <div className={`akai-hist-root${className ? ` ${className}` : ''}`}>
      <style>{HISTORY_STYLES}</style>

      {/* Calm Header */}
      <header className="akai-hist-header">
        <div>
          <h2 className="akai-hist-title">History</h2>
          <p className="akai-hist-subtitle">
            Everything you said, cleaned up and ready to copy.
          </p>
        </div>

        <div className="akai-hist-header-actions">
          <button
            type="button"
            className="akai-hist-btn-outline"
            disabled={filteredItems.length === 0}
            onClick={() => void handleExport()}
          >
            Export
          </button>
          {allItems.length > 0 ? (
            <button
              type="button"
              className="akai-hist-btn-subtle"
              onClick={() => void handleClearAll()}
            >
              Clear all
            </button>
          ) : null}
        </div>
      </header>

      {/* Simple Search + App Filter */}
      <div className="akai-hist-toolbar">
        <input
          type="search"
          className="akai-hist-search"
          aria-label="Search transcription history"
          placeholder="Search what you said…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          className="akai-hist-select"
          aria-label="Filter by application"
          value={appFilter}
          onChange={(e) => setAppFilter(e.target.value)}
        >
          <option value="all">All apps</option>
          {appNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Empty State or Clean Single-Column Transcript Feed */}
      {filteredItems.length === 0 ? (
        <section className="akai-hist-empty">
          <p className="akai-hist-empty-title">
            {search.trim() || appFilter !== 'all' ? 'No matching transcripts' : 'No history yet'}
          </p>
          <p className="akai-hist-empty-sub">
            Hold <strong>{hotkeyLabel}</strong> anywhere to speak — your cleaned transcripts appear
            here.
          </p>
        </section>
      ) : (
        <ul className="akai-hist-list" aria-label="Dictation entries">
          {filteredItems.map((item) => {
            const diffOpen = expandedDiffId === item.id;
            const diff = diffOpen ? computeCleanupDiff(item.rawText, item.formattedText) : null;
            return (
              <li key={item.id} className="akai-hist-card">
                <div className="akai-hist-card-top">
                  <div className="akai-hist-row-meta">
                    <span>{formatRelativeTime(item.createdAt)}</span>
                    {item.appName ? (
                      <span className="akai-hist-app-pill">{item.appName}</span>
                    ) : null}
                  </div>
                  <div className="akai-hist-detail-actions">
                    <button
                      type="button"
                      className="akai-hist-btn-mint"
                      aria-label="Copy transcript"
                      onClick={() => void handleCopy(item)}
                    >
                      {copiedId === item.id ? 'Copied ✓' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      className="akai-hist-btn-subtle"
                      aria-label="Delete transcript"
                      onClick={() => void handleDelete(item.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {diffOpen && diff && diff.hasChanges ? (
                  <p className="akai-hist-text">
                    {diff.segments.map((seg, i) =>
                      seg.type === 'removed' ? (
                        <del key={i} className="akai-hist-del">
                          {seg.text}
                        </del>
                      ) : seg.type === 'added' ? (
                        <ins key={i} className="akai-hist-ins">
                          {seg.text}
                        </ins>
                      ) : (
                        <React.Fragment key={i}>{seg.text}</React.Fragment>
                      ),
                    )}
                  </p>
                ) : (
                  <p className="akai-hist-text">{item.formattedText}</p>
                )}

                {item.hasCleanupChanges ? (
                  <button
                    type="button"
                    className="akai-hist-toggle-diff"
                    onClick={() =>
                      setExpandedDiffId((prev) => (prev === item.id ? null : item.id))
                    }
                  >
                    {diffOpen ? 'Hide changes' : 'Show what Open Flow cleaned up'}
                  </button>
                ) : null}

                {item.audioUrl ? (
                  <audio className="akai-hist-audio" controls src={item.audioUrl} />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const HISTORY_STYLES = `
.akai-hist-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-hist-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-hist-title {
  margin: 0;
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.akai-hist-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.58);
}

.akai-hist-header-actions {
  display: inline-flex;
  gap: 8px;
}

.akai-hist-toolbar {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-hist-search {
  flex: 1 1 220px;
  min-width: 0;
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #141413;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.akai-hist-search:focus,
.akai-hist-select:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-hist-select {
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #141413;
  color: #f4f4f2;
  font-size: 13px;
  outline: none;
}

.akai-hist-btn-mint {
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.akai-hist-btn-outline {
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #141413;
  color: #f4f4f2;
  font-size: 13px;
  cursor: pointer;
}

.akai-hist-btn-outline:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.akai-hist-btn-subtle {
  height: 34px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: transparent;
  color: rgba(244, 244, 242, 0.6);
  font-size: 12.5px;
  cursor: pointer;
}

.akai-hist-btn-subtle:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.22);
}

.akai-hist-empty {
  padding: 40px 24px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  text-align: center;
}

.akai-hist-empty-title {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  color: #ffffff;
}

.akai-hist-empty-sub {
  margin: 6px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.54);
}

.akai-hist-layout {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

@media (max-width: 780px) {
  .akai-hist-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-hist-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.akai-hist-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-hist-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-hist-row {
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-hist-row.is-active {
  border-color: rgba(194, 234, 224, 0.45);
  background: rgba(194, 234, 224, 0.07);
}

.akai-hist-row-btn {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.akai-hist-row-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.4;
  color: #ffffff;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.akai-hist-row-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: rgba(244, 244, 242, 0.48);
}

.akai-hist-app-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 11px;
}

.akai-hist-detail {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-hist-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-hist-detail-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.55);
}

.akai-hist-detail-actions {
  display: inline-flex;
  gap: 8px;
}

.akai-hist-reader {
  padding: 16px;
  border-radius: 12px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-hist-text {
  margin: 0;
  font-size: 15px;
  line-height: 1.65;
  color: #ffffff;
  white-space: pre-wrap;
}

.akai-hist-del {
  background: rgba(255, 107, 107, 0.16);
  color: #ff9c9c;
  padding: 0 3px;
  border-radius: 4px;
}

.akai-hist-ins {
  text-decoration: none;
  background: rgba(194, 234, 224, 0.18);
  color: #c2eae0;
  padding: 0 3px;
  border-radius: 4px;
}

.akai-hist-toggle-diff {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: transparent;
  color: rgba(194, 234, 224, 0.8);
  font-size: 12.5px;
  cursor: pointer;
}

.akai-hist-toggle-diff:hover {
  color: #c2eae0;
}

.akai-hist-audio {
  width: 100%;
  height: 36px;
}
`;

export default HistoryView;
