import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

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

export interface HomeViewProps {
  userName?: string;
  shortcutLabel?: string;
  stats?: Partial<HomeStats>;
  permissions?: Partial<PermissionStatusMap>;
  isDictating?: boolean;
  liveTranscript?: string;
  onRefreshStats?: () => Promise<Partial<HomeStats> | void> | void;
  onRefreshPermissions?: () => Promise<Partial<PermissionStatusMap> | void> | void;
  onRequestPermission?: (kind: PermissionKind) => Promise<PermissionState | boolean | void> | void;
  onOpenPermissionSettings?: (kind: PermissionKind) => Promise<boolean | void> | void;
  onStartTestDictation?: () => Promise<void> | void;
  onStopTestDictation?: () => Promise<void> | void;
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
    stats?: () => Promise<unknown>;
  };
  settings?: {
    get?: () => Promise<unknown>;
  };
  events?: {
    onStateChanged?: (cb: (state: unknown) => void) => (() => void) | void;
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

const DEFAULT_BASELINE_TYPING_WPM = 40;
const DEFAULT_SHORTCUT_LABEL = 'Fn';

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

function extractShortcutFromSettings(raw: unknown): string | null {
  if (!isRecord(raw) || !isRecord(raw.hotkeys)) {
    return null;
  }
  const candidate = raw.hotkeys.pushToTalk ?? raw.hotkeys.toggleDictation;
  if (typeof candidate === 'string' && candidate.trim().length > 0) {
    return candidate.trim();
  }
  return null;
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

interface StatCardProps {
  label: string;
  value: string;
  detail: string;
  badge?: string;
  icon: React.ReactNode;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, detail, badge, icon }) => (
  <article className="of-home-stat-card">
    <div className="of-home-stat-top">
      <span className="of-home-stat-label">{label}</span>
      <span className="of-home-stat-icon">{icon}</span>
    </div>
    <div className="of-home-stat-value-row">
      <span className="of-home-stat-value">{value}</span>
      {badge ? <span className="of-home-stat-badge">{badge}</span> : null}
    </div>
    <p className="of-home-stat-detail">{detail}</p>
  </article>
);

const SCOPED_STYLES = `
.of-home-root {
  --of-bg: var(--hub-bg-canvas, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-muted: var(--hub-bg-surface-subtle, #f2f2f6);
  --of-border: var(--hub-border-subtle, rgba(20, 20, 24, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(20, 20, 24, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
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
  padding: 24px 28px 32px;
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
    --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --of-text: var(--hub-text-primary, #f5f5f7);
    --of-text-muted: var(--hub-text-secondary, #a1a1aa);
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
  --of-border: var(--hub-border-subtle, rgba(20, 20, 24, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(20, 20, 24, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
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
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --of-text: var(--hub-text-primary, #f5f5f7);
  --of-text-muted: var(--hub-text-secondary, #a1a1aa);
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

.of-home-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-home-title {
  margin: 0;
  font-size: 22px;
  font-weight: 650;
  letter-spacing: -0.025em;
  line-height: 1.25;
}

.of-home-subtitle {
  margin: 5px 0 0;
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
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  background: var(--of-surface);
  border: 1px solid var(--of-border-strong);
  color: var(--of-text);
  box-shadow: 0 1px 0 var(--of-border);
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
  font-weight: 550;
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
}

.of-home-status-dot--warn {
  background: var(--of-warning);
}

.of-home-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 720px) {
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
  border-radius: 14px;
  padding: 18px 20px;
  box-shadow: var(--of-shadow);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-home-stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-home-stat-label {
  font-size: 12.5px;
  font-weight: 550;
  color: var(--of-text-muted);
}

.of-home-stat-icon {
  width: 28px;
  height: 28px;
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
  gap: 10px;
  flex-wrap: wrap;
}

.of-home-stat-value {
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  user-select: text;
}

.of-home-stat-badge {
  font-size: 11.5px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--of-brand-soft);
  color: var(--of-brand);
}

.of-home-stat-detail {
  margin: 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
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

.of-home-card-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 650;
  letter-spacing: -0.015em;
  display: flex;
  align-items: center;
  gap: 8px;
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
  font-weight: 550;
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
.of-home-textarea:focus-visible {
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
  font-size: 12.5px;
  border-radius: 8px;
}

.of-home-textarea {
  width: 100%;
  min-height: 128px;
  resize: vertical;
  box-sizing: border-box;
  border-radius: 12px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface-muted);
  color: var(--of-text);
  font-family: inherit;
  font-size: 14.5px;
  line-height: 1.55;
  padding: 14px 16px;
  user-select: text;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-home-textarea--active {
  border-color: var(--of-brand);
  background: var(--of-surface);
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
  gap: 14px;
  font-size: 12.5px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
  flex-wrap: wrap;
}

.of-home-listening-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--of-danger-bg);
  color: var(--of-danger);
  font-weight: 600;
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
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  border-radius: 9px;
  padding: 8px 12px;
  line-height: 1.4;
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
  isDictating: isDictatingProp,
  liveTranscript,
  onRefreshStats,
  onRefreshPermissions,
  onRequestPermission,
  onOpenPermissionSettings,
  onStartTestDictation,
  onStopTestDictation,
  onOpenHistory,
  onOpenSettings,
  className,
}) => {
  const [bridgeStats, setBridgeStats] = useState<Partial<HomeStats>>({});
  const [bridgePermissions, setBridgePermissions] = useState<Partial<PermissionStatusMap>>({});
  const [bridgeShortcut, setBridgeShortcut] = useState<string | null>(null);
  const [isRefreshingPerms, setIsRefreshingPerms] = useState(false);
  const [pendingPermKind, setPendingPermKind] = useState<PermissionKind | null>(null);

  const [testText, setTestText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isLocalTesting, setIsLocalTesting] = useState(false);
  const [isBridgeRecording, setIsBridgeRecording] = useState(false);
  const [testElapsedSec, setTestElapsedSec] = useState(0);
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const testStartMsRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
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

  const stats: HomeStats = useMemo(() => {
    const merged: HomeStats = {
      ...DEFAULT_STATS,
      ...bridgeStats,
      ...statsProp,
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
  }, [bridgeStats, statsProp]);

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
      const [fetchedStats, fetchedPerms, fetchedState, fetchedSettings] = await Promise.all([
        fetchStatsFromBridge(bridge).catch(() => null),
        fetchPermissionsFromBridge(bridge).catch(() => null),
        bridge.app?.getState ? bridge.app.getState().catch(() => null) : Promise.resolve(null),
        bridge.settings?.get ? bridge.settings.get().catch(() => null) : Promise.resolve(null),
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
      }
      const shortcut = extractShortcutFromSettings(fetchedSettings);
      if (shortcut) {
        setBridgeShortcut(shortcut);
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
        })
      );
    }

    if (bridge.events?.onPartialTranscript) {
      registerCleanup(
        bridge.events.onPartialTranscript((update) => {
          if (!isBoxFocusedRef.current && !isLocalTestingRef.current && !awaitingTestResultRef.current) {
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
          if ((isBoxFocusedRef.current || isLocalTestingRef.current || awaitingTestResultRef.current) && isRecord(item)) {
            const itemId = typeof item.id === 'string' ? item.id : null;
            const alreadyAppended = Boolean(itemId && lastAppendedTranscriptIdRef.current === itemId);
            if (!alreadyAppended) {
              const createdText =
                typeof item.formattedText === 'string'
                  ? item.formattedText.trim()
                  : typeof item.rawText === 'string'
                    ? item.rawText.trim()
                    : '';
              if (createdText) {
                if (itemId) {
                  lastAppendedTranscriptIdRef.current = itemId;
                }
                setTestText((prev) => (prev ? `${prev.trimEnd()} ${createdText}` : createdText));
                setInterimText('');
              }
            }
            awaitingTestResultRef.current = false;
            if (awaitingTimerRef.current !== null) {
              window.clearTimeout(awaitingTimerRef.current);
              awaitingTimerRef.current = null;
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
          const shortcut = extractShortcutFromSettings(nextSettings);
          if (shortcut) {
            setBridgeShortcut(shortcut);
          }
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
    const interval = window.setInterval(() => {
      if (testStartMsRef.current !== null) {
        setTestElapsedSec(Math.max(0, Math.floor((Date.now() - testStartMsRef.current) / 1000)));
      }
    }, 500);
    return () => {
      window.clearInterval(interval);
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
        const text =
          typeof item.formattedText === 'string'
            ? item.formattedText.trim()
            : typeof item.rawText === 'string'
              ? item.rawText.trim()
              : '';
        if (text) {
          if (itemId) {
            lastAppendedTranscriptIdRef.current = itemId;
          }
          setTestText((prev) => (prev ? `${prev.trimEnd()} ${text}` : text));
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
    let copiedOk = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(content);
        copiedOk = true;
      } catch {
        copiedOk = false;
      }
    }
    if (!copiedOk && typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = content;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copiedOk = document.execCommand('copy');
      } catch {
        copiedOk = false;
      } finally {
        document.body.removeChild(textarea);
      }
    }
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

  const speedBadge = useMemo(() => {
    const baseline = stats.baselineTypingWpm ?? DEFAULT_BASELINE_TYPING_WPM;
    if (stats.averageWpm <= 0 || baseline <= 0) {
      return undefined;
    }
    const ratio = stats.averageWpm / baseline;
    if (ratio >= 1.2) {
      return `${ratio.toFixed(1)}× faster`;
    }
    return undefined;
  }, [stats.averageWpm, stats.baselineTypingWpm]);

  const wordsDetail = useMemo(() => {
    const parts: string[] = [];
    if (typeof stats.todayWords === 'number' && stats.todayWords > 0) {
      parts.push(`${formatNumber(stats.todayWords)} today`);
    }
    if (typeof stats.dictationCount === 'number' && stats.dictationCount > 0) {
      parts.push(
        `${formatNumber(stats.dictationCount)} ${
          stats.dictationCount === 1 ? 'dictation' : 'dictations'
        }`
      );
    }
    if (parts.length > 0) {
      return parts.join(' • ');
    }
    return stats.wordsDictated > 0
      ? 'Lifetime transcribed words'
      : 'Dictate anywhere to start tracking';
  }, [stats.dictationCount, stats.todayWords, stats.wordsDictated]);

  const greeting = userName?.trim() ? `Welcome back, ${userName.trim()}` : 'Welcome back';

  return (
    <section
      className={className ? `of-home-root ${className}` : 'of-home-root'}
      aria-label="Open Flow Home"
    >
      <style>{SCOPED_STYLES}</style>
      <div className="of-home-container">
        <header className="of-home-header">
          <div>
            <h1 className="of-home-title">{greeting}</h1>
            <p className="of-home-subtitle">
              <span>Hold</span>
              <kbd className="of-home-kbd">{shortcutLabel}</kbd>
              <span>and speak to dictate in any app.</span>
            </p>
          </div>
          <div className="of-home-header-actions">
            <span className="of-home-status-pill" role="status">
              <span
                className={`of-home-status-dot ${
                  allRequiredGranted ? 'of-home-status-dot--ok' : 'of-home-status-dot--warn'
                }`}
              />
              {allRequiredGranted ? 'Ready to dictate' : 'Setup incomplete'}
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

        <div className="of-home-stats-grid" aria-label="Dictation statistics">
          <StatCard
            label="Average speed"
            value={stats.averageWpm > 0 ? `${Math.round(stats.averageWpm)} WPM` : '—'}
            badge={speedBadge}
            detail={`Compared against ${stats.baselineTypingWpm ?? DEFAULT_BASELINE_TYPING_WPM} WPM average typing`}
            icon={<BoltIcon />}
          />
          <StatCard
            label="Words dictated"
            value={formatNumber(stats.wordsDictated)}
            badge={
              stats.dailyStreakDays && stats.dailyStreakDays > 0
                ? `${stats.dailyStreakDays}d streak`
                : undefined
            }
            detail={wordsDetail}
            icon={<TextIcon />}
          />
          <StatCard
            label="Time saved"
            value={formatTimeSaved(stats.timeSavedSeconds)}
            detail="Estimated time saved over manual typing"
            icon={<ClockIcon />}
          />
        </div>

        <section className="of-home-card" aria-label="Quick test dictation">
          <div className="of-home-card-header">
            <div>
              <h2 className="of-home-card-title">
                <MicIcon size={17} />
                Quick test dictation
              </h2>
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

          <div className="of-home-test-footer">
            <div className="of-home-test-metrics">
              {isListening ? (
                <span className="of-home-listening-pill">
                  <span className="of-home-pulse-dot" />
                  Listening • {formatTimer(testElapsedSec)}
                </span>
              ) : null}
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
                <CopyIcon />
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

        <section className="of-home-card" aria-label="Permission status">
          <div className="of-home-card-header">
            <div>
              <h2 className="of-home-card-title">
                <ShieldCheckIcon size={17} />
                Permissions
              </h2>
              <p className="of-home-card-desc">
                {allRequiredGranted
                  ? 'All required system permissions are enabled.'
                  : 'Grant the required permissions below so Open Flow can hear you and insert text.'}
              </p>
            </div>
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
        </section>
      </div>
    </section>
  );
};

export default HomeView;
