import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { LocalModelsStatus } from '../../shared/types';
import {
  StagingFeedbackBanner,
  isWebMode,
  type StagingFeedbackEntry,
} from './components/StagingFeedbackBanner';
import './hub.css';

export type HubTabId =
  | 'home'
  | 'calls'
  | 'transform'
  | 'dictionary'
  | 'style'
  | 'snippets'
  | 'history'
  | 'settings';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type EngineStatus = 'ready' | 'listening' | 'processing' | 'offline';

export interface HubNavItem {
  id: HubTabId;
  label: string;
  /** Optional accessible page heading / landmark name for route compatibility. */
  accessibleLabel?: string;
  description: string;
  shortcut: string;
  section: 'primary' | 'footer';
}

export interface HubStats {
  wordsToday: number;
  totalDictations: number;
  averageWpm: number;
  timeSavedMinutes: number;
}

export interface HubAppProps {
  /** Initial tab when uncontrolled (defaults to 'home'). */
  initialTab?: HubTabId;
  /** Controlled active tab. */
  activeTab?: HubTabId;
  /** Called whenever the user navigates to another tab. */
  onTabChange?: (tab: HubTabId) => void;
  /** Initial theme preference when uncontrolled (defaults to stored or 'system'). */
  initialTheme?: ThemePreference;
  /** Controlled theme preference. */
  theme?: ThemePreference;
  /** Called whenever the theme preference changes. */
  onThemeChange?: (theme: ThemePreference) => void;
  /** Optional custom view elements keyed by tab ID. */
  views?: Partial<Record<HubTabId, React.ReactNode>>;
  /** Optional render callback to supply dynamic view content. */
  renderView?: (tab: HubTabId) => React.ReactNode;
  /** Optional right-aligned actions rendered in the top bar. */
  headerActions?: React.ReactNode;
  /** Optional summary metrics shown in the built-in Home view. */
  stats?: Partial<HubStats>;
  /** Optional count/text badges displayed beside sidebar items. */
  badges?: Partial<Record<HubTabId, number | string>>;
  /** Live dictation engine status indicator. */
  engineStatus?: EngineStatus;
  /** Optional custom status text override. */
  statusLabel?: string;
  /** Dictation trigger hotkey label displayed in the shell. */
  hotkeyLabel?: string;
  /** Display name for the greeting on Home. */
  userName?: string;
  /** Optional version string shown in Settings. */
  appVersion?: string;
  /** Override automatic Web mode detection for the Staging Preview banner. */
  webMode?: boolean;
  /** Optional handler invoked when staging feedback is saved. */
  onFeedbackSubmit?: (entry: StagingFeedbackEntry) => Promise<void> | void;
  /** Optional fallback children when no tab-specific view is provided. */
  children?: React.ReactNode;
}

interface DictionaryEntry {
  id: string;
  term: string;
  replacement?: string;
}

interface SnippetEntry {
  id: string;
  trigger: string;
  expansion: string;
}

interface PreloadBridge {
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, cb: (payload: unknown) => void) => (() => void) | void;
  app?: {
    getState?: () => Promise<{ status?: string } | null | undefined>;
    getVersion?: () => Promise<string>;
  };
  dictation?: {
    getState?: () => Promise<{ status?: string } | null | undefined>;
    onStateChange?: (cb: (state: { status?: string }) => void) => (() => void) | void;
  };
  settings?: {
    get?: (key?: string) => Promise<unknown>;
    set?: (key: string, value: unknown) => Promise<void>;
    update?: (patch: Record<string, unknown>) => Promise<unknown>;
    onChange?: (cb: (settings: { theme?: unknown }) => void) => (() => void) | void;
  };
  events?: {
    onStateChanged?: (cb: (state: { status?: string }) => void) => (() => void) | void;
    onSettingsChanged?: (cb: (settings: unknown) => void) => (() => void) | void;
    onModelsStatus?: (cb: (status: LocalModelsStatus) => void) => (() => void) | void;
  };
  models?: {
    getStatus?: () => Promise<LocalModelsStatus>;
    ensureDownload?: () => Promise<LocalModelsStatus>;
  };
}

interface LegacyBridge {
  onNavigate?: (cb: (tab: HubTabId) => void) => (() => void) | void;
  onStatusChange?: (cb: (status: EngineStatus) => void) => (() => void) | void;
}

interface OptionalWindowHost {
  openflow?: PreloadBridge;
  openFlow?: LegacyBridge;
  electronAPI?: LegacyBridge;
}

function getWindowHost(): OptionalWindowHost | undefined {
  if (typeof window === 'undefined') return undefined;
  return window as unknown as OptionalWindowHost;
}

function mapDictationStatus(status?: string): EngineStatus | null {
  switch (status) {
    case 'idle':
      return 'ready';
    case 'listening':
      return 'listening';
    case 'processing':
    case 'injecting':
      return 'processing';
    case 'error':
      return 'offline';
    default:
      return null;
  }
}

const STORAGE_THEME_KEY = 'open-flow:hub-theme';
const STORAGE_COLLAPSED_KEY = 'open-flow:hub-sidebar-collapsed';

export const HUB_NAV_ITEMS: readonly HubNavItem[] = [
  {
    id: 'home',
    label: 'Home',
    description: 'Overview and voice test',
    shortcut: '⌘1',
    section: 'primary',
  },
  {
    id: 'calls',
    label: 'Calls',
    description: 'Meeting recordings and notes',
    shortcut: '⌘2',
    section: 'primary',
  },
  {
    id: 'transform',
    label: 'Keywords',
    accessibleLabel: 'Transform',
    description: 'Spoken keywords and rewrites',
    shortcut: '⌘3',
    section: 'primary',
  },
  {
    id: 'dictionary',
    label: 'Dictionary',
    description: 'Custom words and names',
    shortcut: '⌘4',
    section: 'primary',
  },
  {
    id: 'style',
    label: 'Style',
    description: 'How your writing sounds',
    shortcut: '⌘5',
    section: 'primary',
  },
  {
    id: 'snippets',
    label: 'Snippets',
    description: 'Voice shortcuts for phrases',
    shortcut: '⌘6',
    section: 'primary',
  },
  {
    id: 'history',
    label: 'History',
    description: 'Past voice notes',
    shortcut: '⌘7',
    section: 'primary',
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Microphone, keys, and voice',
    shortcut: '⌘8',
    section: 'footer',
  },
];

const STATUS_LABELS: Record<EngineStatus, string> = {
  ready: 'Ready',
  listening: 'Listening…',
  processing: 'Transcribing…',
  offline: 'Offline',
};

const THEME_CYCLE_ORDER: readonly ThemePreference[] = [
  'system',
  'light',
  'dark',
];

const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Auto',
  light: 'Light',
  dark: 'Dark',
};

function readStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

function isValidTheme(value: string | null): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractThemeFromSettings(raw: unknown): ThemePreference | null {
  if (typeof raw === 'string' && isValidTheme(raw)) {
    return raw;
  }
  if (isRecord(raw)) {
    if (typeof raw.theme === 'string' && isValidTheme(raw.theme)) {
      return raw.theme;
    }
    if (isRecord(raw.general) && typeof raw.general.theme === 'string' && isValidTheme(raw.general.theme)) {
      return raw.general.theme;
    }
  }
  return null;
}

function extractHotkeyFromSettings(raw: unknown): string | null {
  if (!isRecord(raw)) return null;
  if (isRecord(raw.hotkeys)) {
    const candidate = raw.hotkeys.pushToTalk ?? raw.hotkeys.toggleDictation;
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

function isValidTab(value: string): value is HubTabId {
  return HUB_NAV_ITEMS.some((item) => item.id === value);
}

/* ==========================================================================
   Inline SF-Symbols-style SVG Icons (zero external icon dependency)
   ========================================================================== */

interface IconProps {
  size?: number;
}

function BrandWaveformIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.5v3M5.25 4v8M8 2.5v11M10.75 4.5v7M13.5 6.5v3"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HomeIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3.25 8.75L10 3.25l6.75 5.5v7.5a1 1 0 01-1 1h-3.5v-4.75a1 1 0 00-1-1h-2.5a1 1 0 00-1 1v4.75h-3.5a1 1 0 01-1-1v-7.5z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CallsIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.5 3.75h2.6a1 1 0 01.96.73l.64 2.32a1 1 0 01-.28.99l-1.28 1.28a10.5 10.5 0 004.79 4.79l1.28-1.28a1 1 0 01.99-.28l2.32.64a1 1 0 01.73.96v2.6a1.25 1.25 0 01-1.35 1.25A13.5 13.5 0 013.25 5.1 1.25 1.25 0 014.5 3.75z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TransformIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 3l1.35 3.65L15 8l-3.65 1.35L10 13l-1.35-3.65L5 8l3.65-1.35L10 3z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.25 12.5l.65 1.6 1.6.65-1.6.65-.65 1.6-.65-1.6-1.6-.65 1.6-.65.65-1.6zM4.5 13l.45 1.05L6 14.5l-1.05.45L4.5 16l-.45-1.05L3 14.5l1.05-.45L4.5 13z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StyleIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M13.75 3.75l2.5 2.5-8.5 8.5-3.5 1 1-3.5 8.5-8.5z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.75 5.75l2.5 2.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HistoryIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3.5 10a6.5 6.5 0 101.6-4.25M3.5 3.75v2.75h2.75"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 6.5v3.75l2.5 1.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DictionaryIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.5 3.75h10a1.5 1.5 0 011.5 1.5v11a.75.75 0 01-.75.75H5.75A1.75 1.75 0 014 15.25V4.25a.5.5 0 01.5-.5z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M4 14.5h11.75M7.5 7h5M7.5 10h3.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SnippetsIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M7.25 6.5L3.75 10l3.5 3.5M12.75 6.5l3.5 3.5-3.5 3.5M11 4.5l-2 11"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SettingsIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="2.6" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M10 3v1.5M10 15.5V17M3 10h1.5M15.5 10H17M5.05 5.05l1.06 1.06M13.89 13.89l1.06 1.06M14.95 5.05l-1.06 1.06M6.11 13.89l-1.06 1.06"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SidebarToggleIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect
        x="2.75"
        y="3.5"
        width="14.5"
        height="13"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.55"
      />
      <path d="M7.5 3.75v12.5" stroke="currentColor" strokeWidth="1.55" />
    </svg>
  );
}

function MenuIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3.5 5.75h13M3.5 10h13M3.5 14.25h13"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ThemeIcon({ theme }: { theme: ThemePreference }) {
  if (theme === 'light') {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.4" />
        <path
          d="M8 1.75v1.3M8 12.95v1.3M1.75 8h1.3M12.95 8h1.3M3.58 3.58l.92.92M11.5 11.5l.92.92M12.42 3.58l-.92.92M4.5 11.5l-.92.92"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (theme === 'dark') {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M13.25 9.85A5.5 5.5 0 016.15 2.75a5.5 5.5 0 107.1 7.1z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect
        x="2"
        y="2.75"
        width="12"
        height="8.5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M5.5 13.5h5M8 11.25v2.25" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function SearchIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="4.75" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11.75 11.75L15 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function renderNavIcon(tab: HubTabId): React.ReactNode {
  switch (tab) {
    case 'home':
      return <HomeIcon />;
    case 'calls':
      return <CallsIcon />;
    case 'transform':
      return <TransformIcon />;
    case 'dictionary':
      return <DictionaryIcon />;
    case 'style':
      return <StyleIcon />;
    case 'snippets':
      return <SnippetsIcon />;
    case 'history':
      return <HistoryIcon />;
    case 'settings':
      return <SettingsIcon />;
  }
}

/* ==========================================================================
   Built-in Default Views (used when external views are not injected)
   ========================================================================== */

function DefaultHomeView({
  userName,
  hotkeyLabel,
  statusText,
  stats,
  onNavigate,
}: {
  userName?: string;
  hotkeyLabel: string;
  statusText: string;
  stats: HubStats;
  onNavigate: (tab: HubTabId) => void;
}) {
  return (
    <>
      <section className="hub-hero-card">
        <div>
          <h2 className="hub-hero-title">
            {userName ? `Welcome back, ${userName}` : 'Welcome to Open Flow'}
          </h2>
          <p className="hub-hero-desc">
            Hold <kbd className="hub-kbd">{hotkeyLabel}</kbd> in any macOS app to
            dictate clean, formatted text directly at your cursor.
          </p>
        </div>
        <div className="hub-hero-badge" aria-live="polite">
          <BrandWaveformIcon />
          <span>{statusText}</span>
        </div>
      </section>

      <section className="hub-stats-grid" aria-label="Dictation statistics">
        <div className="hub-stat-card">
          <span className="hub-stat-label">Words Today</span>
          <span className="hub-stat-value">{stats.wordsToday.toLocaleString()}</span>
        </div>
        <div className="hub-stat-card">
          <span className="hub-stat-label">Total Dictations</span>
          <span className="hub-stat-value">{stats.totalDictations.toLocaleString()}</span>
        </div>
        <div className="hub-stat-card">
          <span className="hub-stat-label">Average Speed</span>
          <span className="hub-stat-value">{stats.averageWpm} WPM</span>
        </div>
        <div className="hub-stat-card">
          <span className="hub-stat-label">Time Saved</span>
          <span className="hub-stat-value">{stats.timeSavedMinutes} min</span>
        </div>
      </section>

      <section className="hub-card">
        <div className="hub-card-header">
          <div>
            <h3 className="hub-card-title">Workspace Shortcuts</h3>
            <p className="hub-card-subtitle">
              Jump directly to transcripts, custom vocabulary, or snippets.
            </p>
          </div>
        </div>
        <div className="hub-list">
          <div className="hub-list-row">
            <div className="hub-list-row-main">
              <span className="hub-list-row-title">Review recent transcriptions</span>
              <span className="hub-list-row-meta">
                Search, copy, or inspect past dictations in History.
              </span>
            </div>
            <button type="button" className="hub-btn" onClick={() => onNavigate('history')}>
              Open History
            </button>
          </div>
          <div className="hub-list-row">
            <div className="hub-list-row-main">
              <span className="hub-list-row-title">Teach domain vocabulary</span>
              <span className="hub-list-row-meta">
                Add teammate names, acronyms, and brand spellings.
              </span>
            </div>
            <button
              type="button"
              className="hub-btn"
              onClick={() => onNavigate('dictionary')}
            >
              Open Dictionary
            </button>
          </div>
          <div className="hub-list-row">
            <div className="hub-list-row-main">
              <span className="hub-list-row-title">Create voice snippets</span>
              <span className="hub-list-row-meta">
                Expand short spoken triggers into reusable templates.
              </span>
            </div>
            <button
              type="button"
              className="hub-btn"
              onClick={() => onNavigate('snippets')}
            >
              Open Snippets
            </button>
          </div>
        </div>
      </section>
    </>
  );
}

function DefaultCallsView() {
  const [query, setQuery] = useState('');

  return (
    <section className="hub-card">
      <div className="hub-card-header">
        <div>
          <h3 className="hub-card-title">Calls &amp; Meeting Notes</h3>
          <p className="hub-card-subtitle">
            Record, transcribe, and summarize voice calls or meetings locally.
          </p>
        </div>
        <div className="hub-toolbar">
          <div className="hub-input-wrap">
            <span className="hub-input-icon">
              <SearchIcon />
            </span>
            <input
              type="search"
              className="hub-input has-icon"
              placeholder="Search calls…"
              aria-label="Search calls"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>
      <div className="hub-empty-state">
        <p className="hub-empty-title">
          {query.trim() ? `No calls matching "${query.trim()}"` : 'No call recordings yet'}
        </p>
        <p className="hub-empty-desc">
          Start a call session to capture speaker transcripts, key takeaways, and action items.
        </p>
      </div>
    </section>
  );
}

function DefaultTransformView() {
  const [preset, setPreset] = useState<'polish' | 'summarize' | 'bullets' | 'email'>('polish');
  const [sourceText, setSourceText] = useState('');

  return (
    <section className="hub-card">
      <div className="hub-card-header">
        <div>
          <h3 className="hub-card-title">Text Transform</h3>
          <p className="hub-card-subtitle">
            Clean up, rewrite, or reformat dictated text with reusable presets.
          </p>
        </div>
        <div className="hub-segmented" role="radiogroup" aria-label="Transform preset">
          {(
            [
              { id: 'polish', label: 'Polish' },
              { id: 'summarize', label: 'Summarize' },
              { id: 'bullets', label: 'Bullets' },
              { id: 'email', label: 'Email' },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={preset === option.id}
              className={`hub-segmented-btn${preset === option.id ? ' is-active' : ''}`}
              onClick={() => setPreset(option.id)}
            >
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="hub-list-row">
        <div className="hub-input-wrap" style={{ width: '100%' }}>
          <input
            type="text"
            className="hub-input"
            placeholder="Paste or type text to transform…"
            aria-label="Text to transform"
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
          />
        </div>
      </div>
      <div className="hub-empty-state">
        <p className="hub-empty-title">
          {sourceText.trim()
            ? `Ready to apply "${preset}" transform`
            : 'Choose a preset above to transform text'}
        </p>
        <p className="hub-empty-desc">
          Configure a language model in Settings to run live rewrites and prompt templates.
        </p>
      </div>
    </section>
  );
}

const DEFAULT_STYLE_OPTIONS = [
  {
    id: 'natural',
    label: 'Natural',
    desc: 'Light punctuation and filler cleanup while keeping your voice.',
  },
  {
    id: 'concise',
    label: 'Concise',
    desc: 'Tighter phrasing with unnecessary words removed.',
  },
  {
    id: 'formal',
    label: 'Formal',
    desc: 'Professional grammar and polished sentence structure.',
  },
  {
    id: 'casual',
    label: 'Casual',
    desc: 'Relaxed conversational tone for chat and quick replies.',
  },
] as const;

type DefaultStyleId = (typeof DEFAULT_STYLE_OPTIONS)[number]['id'];

function DefaultStyleView() {
  const [selectedStyle, setSelectedStyle] = useState<DefaultStyleId>('natural');

  return (
    <section className="hub-card">
      <div className="hub-card-header">
        <div>
          <h3 className="hub-card-title">Writing Style</h3>
          <p className="hub-card-subtitle">
            Select how Open Flow shapes tone and formatting across your apps.
          </p>
        </div>
      </div>
      <div className="hub-list" role="radiogroup" aria-label="Writing style presets">
        {DEFAULT_STYLE_OPTIONS.map((style) => {
          const isSelected = selectedStyle === style.id;
          return (
            <div key={style.id} className="hub-list-row">
              <div className="hub-list-row-main">
                <span className="hub-list-row-title">{style.label}</span>
                <span className="hub-list-row-meta">{style.desc}</span>
              </div>
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`hub-btn${isSelected ? ' hub-btn-primary' : ''}`}
                onClick={() => setSelectedStyle(style.id)}
              >
                {isSelected ? 'Active' : 'Select'}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DefaultHistoryView({ hotkeyLabel }: { hotkeyLabel: string }) {
  const [query, setQuery] = useState('');

  return (
    <section className="hub-card">
      <div className="hub-card-header">
        <div>
          <h3 className="hub-card-title">Transcription History</h3>
          <p className="hub-card-subtitle">
            All dictations stay local on your Mac unless cloud sync is enabled.
          </p>
        </div>
        <div className="hub-toolbar">
          <div className="hub-input-wrap">
            <span className="hub-input-icon">
              <SearchIcon />
            </span>
            <input
              type="search"
              className="hub-input has-icon"
              placeholder="Search transcripts…"
              aria-label="Search transcripts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>
      <div className="hub-empty-state">
        <p className="hub-empty-title">
          {query.trim() ? `No transcripts matching "${query.trim()}"` : 'No dictations recorded yet'}
        </p>
        <p className="hub-empty-desc">
          Press and hold <kbd className="hub-kbd">{hotkeyLabel}</kbd> to start your
          first dictation. Completed transcripts will appear here automatically.
        </p>
      </div>
    </section>
  );
}

function DefaultDictionaryView() {
  const [term, setTerm] = useState('');
  const [replacement, setReplacement] = useState('');
  const [entries, setEntries] = useState<DictionaryEntry[]>([]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = term.trim();
    if (!cleaned) return;
    setEntries((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        term: cleaned,
        replacement: replacement.trim() || undefined,
      },
      ...prev,
    ]);
    setTerm('');
    setReplacement('');
  };

  return (
    <section className="hub-card">
      <div className="hub-card-header">
        <div>
          <h3 className="hub-card-title">Custom Dictionary</h3>
          <p className="hub-card-subtitle">
            Boost recognition accuracy for proper nouns, symbols, and code terms.
          </p>
        </div>
      </div>
      <div className="hub-list-row">
        <form className="hub-toolbar" style={{ width: '100%' }} onSubmit={handleAdd}>
          <div className="hub-input-wrap">
            <input
              type="text"
              className="hub-input"
              placeholder="Word or phrase (e.g. Open Flow)"
              aria-label="Dictionary word or phrase"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </div>
          <div className="hub-input-wrap">
            <input
              type="text"
              className="hub-input"
              placeholder="Optional replacement spelling"
              aria-label="Replacement spelling"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
            />
          </div>
          <button type="submit" className="hub-btn hub-btn-primary">
            Add Term
          </button>
        </form>
      </div>
      {entries.length === 0 ? (
        <div className="hub-empty-state">
          <p className="hub-empty-title">Your dictionary is empty</p>
          <p className="hub-empty-desc">
            Add technical terms, product names, or teammates above so Open Flow
            spells them reliably every time.
          </p>
        </div>
      ) : (
        <div className="hub-list">
          {entries.map((entry) => (
            <div key={entry.id} className="hub-list-row">
              <div className="hub-list-row-main">
                <span className="hub-list-row-title">{entry.term}</span>
                {entry.replacement ? (
                  <span className="hub-list-row-meta">
                    Replaces with: {entry.replacement}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                className="hub-btn"
                onClick={() =>
                  setEntries((prev) => prev.filter((item) => item.id !== entry.id))
                }
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function DefaultSnippetsView() {
  const [trigger, setTrigger] = useState('');
  const [expansion, setExpansion] = useState('');
  const [snippets, setSnippets] = useState<SnippetEntry[]>([]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTrigger = trigger.trim();
    const cleanExpansion = expansion.trim();
    if (!cleanTrigger || !cleanExpansion) return;
    setSnippets((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        trigger: cleanTrigger,
        expansion: cleanExpansion,
      },
      ...prev,
    ]);
    setTrigger('');
    setExpansion('');
  };

  return (
    <section className="hub-card">
      <div className="hub-card-header">
        <div>
          <h3 className="hub-card-title">Voice Snippets</h3>
          <p className="hub-card-subtitle">
            Say a trigger phrase to insert signatures, links, or boilerplate text.
          </p>
        </div>
      </div>
      <div className="hub-list-row">
        <form className="hub-toolbar" style={{ width: '100%' }} onSubmit={handleCreate}>
          <div className="hub-input-wrap">
            <input
              type="text"
              className="hub-input"
              placeholder="Voice trigger (e.g. my calendar link)"
              aria-label="Voice trigger"
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
            />
          </div>
          <div className="hub-input-wrap">
            <input
              type="text"
              className="hub-input"
              placeholder="Expanded text"
              aria-label="Expanded text"
              value={expansion}
              onChange={(e) => setExpansion(e.target.value)}
            />
          </div>
          <button type="submit" className="hub-btn hub-btn-primary">
            Add Snippet
          </button>
        </form>
      </div>
      {snippets.length === 0 ? (
        <div className="hub-empty-state">
          <p className="hub-empty-title">No snippets configured</p>
          <p className="hub-empty-desc">
            Create voice shortcuts for emails, addresses, or standard replies.
          </p>
        </div>
      ) : (
        <div className="hub-list">
          {snippets.map((snippet) => (
            <div key={snippet.id} className="hub-list-row">
              <div className="hub-list-row-main">
                <span className="hub-list-row-title">“{snippet.trigger}”</span>
                <span className="hub-list-row-meta">{snippet.expansion}</span>
              </div>
              <button
                type="button"
                className="hub-btn"
                onClick={() =>
                  setSnippets((prev) => prev.filter((item) => item.id !== snippet.id))
                }
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function DefaultSettingsView({
  themePreference,
  onSelectTheme,
  sidebarCollapsed,
  onToggleSidebar,
  hotkeyLabel,
  appVersion,
}: {
  themePreference: ThemePreference;
  onSelectTheme: (theme: ThemePreference) => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  hotkeyLabel: string;
  appVersion?: string;
}) {
  return (
    <section className="hub-card">
      <div className="hub-card-header">
        <div>
          <h3 className="hub-card-title">General & Appearance</h3>
          <p className="hub-card-subtitle">
            Customize how Open Flow looks and behaves on macOS.
          </p>
        </div>
      </div>
      <div className="hub-list">
        <div className="hub-list-row">
          <div className="hub-list-row-main">
            <span className="hub-list-row-title">Theme</span>
            <span className="hub-list-row-meta">
              Match macOS appearance or lock to Light / Dark mode.
            </span>
          </div>
          <div className="hub-segmented" role="radiogroup" aria-label="Appearance theme">
            {THEME_CYCLE_ORDER.map((mode) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={themePreference === mode}
                className={`hub-segmented-btn${
                  themePreference === mode ? ' is-active' : ''
                }`}
                onClick={() => onSelectTheme(mode)}
              >
                <ThemeIcon theme={mode} />
                <span>{THEME_LABELS[mode]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="hub-list-row">
          <div className="hub-list-row-main">
            <span className="hub-list-row-title">Sidebar Layout</span>
            <span className="hub-list-row-meta">
              Toggle compact icon rail (<kbd className="hub-kbd">⌘\</kbd>).
            </span>
          </div>
          <button type="button" className="hub-btn" onClick={onToggleSidebar}>
            {sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          </button>
        </div>

        <div className="hub-list-row">
          <div className="hub-list-row-main">
            <span className="hub-list-row-title">Dictation Hotkey</span>
            <span className="hub-list-row-meta">
              Press and hold anywhere on macOS to capture speech.
            </span>
          </div>
          <kbd className="hub-kbd">{hotkeyLabel}</kbd>
        </div>

        {appVersion ? (
          <div className="hub-list-row">
            <div className="hub-list-row-main">
              <span className="hub-list-row-title">Open Flow Version</span>
              <span className="hub-list-row-meta">macOS Desktop Hub</span>
            </div>
            <span className="hub-list-row-meta">v{appVersion}</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ==========================================================================
   Main HubApp Shell Component
   ========================================================================== */

/**
 * macOS-native Hub dashboard shell featuring a translucent collapsible sidebar
 * (Home, Calls, Transform, Dictionary, Style, Snippets, History, Settings) and adaptive Dark/Light theming.
 */
export function HubApp({
  initialTab = 'home',
  activeTab: controlledTab,
  onTabChange,
  initialTheme,
  theme: controlledTheme,
  onThemeChange,
  views,
  renderView,
  headerActions,
  stats,
  badges: _badges,
  engineStatus: propEngineStatus = 'ready',
  statusLabel,
  hotkeyLabel: propHotkeyLabel,
  userName,
  appVersion: propAppVersion,
  webMode,
  onFeedbackSubmit,
  children,
}: HubAppProps) {
  const [uncontrolledTab, setUncontrolledTab] = useState<HubTabId>(initialTab);
  const currentTab = controlledTab ?? uncontrolledTab;

  const [uncontrolledTheme, setUncontrolledTheme] = useState<ThemePreference>(() => {
    if (initialTheme) return initialTheme;
    const stored = readStorage(STORAGE_THEME_KEY);
    return isValidTheme(stored) ? stored : 'dark';
  });
  const themePreference = controlledTheme ?? uncontrolledTheme;

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => readStorage(STORAGE_COLLAPSED_KEY) === 'true'
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [bridgeStatus, setBridgeStatus] = useState<EngineStatus | null>(null);
  const [bridgeHotkey, setBridgeHotkey] = useState<string | null>(null);
  const [bridgeVersion, setBridgeVersion] = useState<string | undefined>(undefined);
  const [modelsStatus, setModelsStatus] = useState<LocalModelsStatus | null>(null);

  const hotkeyLabel = propHotkeyLabel ?? bridgeHotkey ?? 'Fn';
  const appVersion = propAppVersion ?? bridgeVersion;
  const effectiveWebMode = useMemo(() => webMode ?? isWebMode(), [webMode]);

  const effectiveStatus = bridgeStatus ?? propEngineStatus;
  const effectiveStatusLabel = statusLabel ?? STATUS_LABELS[effectiveStatus];

  // Keep the Hub visual palette consistently in Akai Obsidian dark mode across
  // every view so there is never a black-on-black contrast mismatch.
  const resolvedTheme: ResolvedTheme = 'dark';

  const mergedStats = useMemo<HubStats>(
    () => ({
      wordsToday: stats?.wordsToday ?? 0,
      totalDictations: stats?.totalDictations ?? 0,
      averageWpm: stats?.averageWpm ?? 0,
      timeSavedMinutes: stats?.timeSavedMinutes ?? 0,
    }),
    [stats]
  );

  // Sync document theme attribute for native scrollbars & portal layers.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  const selectTab = useCallback(
    (nextTab: HubTabId) => {
      if (controlledTab === undefined) {
        setUncontrolledTab(nextTab);
      }
      setMobileDrawerOpen(false);
      onTabChange?.(nextTab);
    },
    [controlledTab, onTabChange]
  );

  const selectTheme = useCallback(
    (nextTheme: ThemePreference) => {
      if (controlledTheme === undefined) {
        setUncontrolledTheme(nextTheme);
      }
      writeStorage(STORAGE_THEME_KEY, nextTheme);
      const preload = getWindowHost()?.openflow;
      if (preload?.settings?.update) {
        void Promise.resolve(preload.settings.update({ general: { theme: nextTheme } })).catch(() => {
          // Ignore when preload settings IPC is unavailable.
        });
      } else if (preload?.settings?.set) {
        void Promise.resolve(preload.settings.set('theme', nextTheme)).catch(() => {
          // Ignore when preload settings IPC is unavailable.
        });
      } else if (preload?.invoke) {
        void Promise.resolve(preload.invoke('settings:update', { general: { theme: nextTheme } })).catch(() => {
          // Ignore when preload settings IPC is unavailable.
        });
      }
      onThemeChange?.(nextTheme);
    },
    [controlledTheme, onThemeChange]
  );

  const cycleTheme = useCallback(() => {
    const idx = THEME_CYCLE_ORDER.indexOf(themePreference);
    const next = THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length];
    selectTheme(next);
  }, [selectTheme, themePreference]);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeStorage(STORAGE_COLLAPSED_KEY, String(next));
      return next;
    });
  }, []);

  // Optional preload IPC subscription when hosted inside Electron.
  useEffect(() => {
    const host = getWindowHost();
    if (!host) return;

    let cancelled = false;
    const cleanups: Array<() => void> = [];

    const legacyBridge = (host.openFlow ?? host.electronAPI) as LegacyBridge | undefined;
    const unsubNav = legacyBridge?.onNavigate?.((tab) => {
      if (isValidTab(tab)) {
        selectTab(tab);
      }
    });
    if (unsubNav) cleanups.push(unsubNav);

    const unsubStatus = legacyBridge?.onStatusChange?.((nextStatus) => {
      setBridgeStatus(nextStatus);
    });
    if (unsubStatus) cleanups.push(unsubStatus);

    const preload = host.openflow;
    if (preload) {
      const readInitialState = preload.app?.getState
        ? () => preload.app!.getState!()
        : preload.dictation?.getState
          ? () => preload.dictation!.getState!()
          : preload.invoke
            ? () => preload.invoke!('app:get-state') as Promise<{ status?: string } | null | undefined>
            : null;

      if (readInitialState) {
        void Promise.resolve(readInitialState())
          .then((state) => {
            if (cancelled || !state) return;
            const mapped = mapDictationStatus(state.status);
            if (mapped) setBridgeStatus(mapped);
          })
          .catch(() => {
            // Ignore when running outside Electron IPC.
          });
      }

      if (preload.app?.getVersion && !propAppVersion) {
        void Promise.resolve(preload.app.getVersion())
          .then((ver) => {
            if (!cancelled && typeof ver === 'string' && ver.trim()) {
              setBridgeVersion(ver.trim());
            }
          })
          .catch(() => undefined);
      }

      if (!effectiveWebMode) {
        const readModels = preload.models?.getStatus
          ? () => preload.models!.getStatus!()
          : preload.invoke
            ? () => preload.invoke!('models:get-status') as Promise<LocalModelsStatus | undefined>
            : null;
        if (readModels) {
          void Promise.resolve(readModels())
            .then((st) => {
              if (!cancelled && st) setModelsStatus(st);
            })
            .catch(() => undefined);
        }
        if (preload.events?.onModelsStatus) {
          const unsubModels = preload.events.onModelsStatus((st) => {
            if (!cancelled && st) setModelsStatus(st);
          });
          if (unsubModels) cleanups.push(unsubModels);
        } else if (preload.on) {
          const unsubModels = preload.on('event:models-status', (payload) => {
            if (!cancelled && isRecord(payload) && isRecord(payload.whisper)) {
              setModelsStatus(payload as unknown as LocalModelsStatus);
            }
          });
          if (unsubModels) cleanups.push(unsubModels);
        }
        const onOnline = () => {
          const ensure = preload.models?.ensureDownload
            ? () => preload.models!.ensureDownload!()
            : preload.invoke
              ? () => preload.invoke!('models:ensure-download') as Promise<LocalModelsStatus | undefined>
              : null;
          if (ensure) {
            void Promise.resolve(ensure())
              .then((st) => {
                if (!cancelled && st) setModelsStatus(st);
              })
              .catch(() => undefined);
          }
        };
        if (typeof window !== 'undefined') {
          window.addEventListener('online', onOnline);
          cleanups.push(() => window.removeEventListener('online', onOnline));
        }
      }

      if (preload.events?.onStateChanged) {
        const unsubState = preload.events.onStateChanged((state) => {
          const mapped = mapDictationStatus(state?.status);
          if (mapped) setBridgeStatus(mapped);
        });
        if (unsubState) cleanups.push(unsubState);
      } else if (preload.on) {
        const unsubState = preload.on('event:state-changed', (state) => {
          if (isRecord(state) && typeof state.status === 'string') {
            const mapped = mapDictationStatus(state.status);
            if (mapped) setBridgeStatus(mapped);
          }
        });
        if (unsubState) cleanups.push(unsubState);
      } else if (preload.dictation?.onStateChange) {
        const unsubDictation = preload.dictation.onStateChange((state) => {
          const mapped = mapDictationStatus(state?.status);
          if (mapped) setBridgeStatus(mapped);
        });
        if (unsubDictation) cleanups.push(unsubDictation);
      }

      const readSettings = preload.settings?.get
        ? () => preload.settings!.get!('theme')
        : preload.invoke
          ? () => preload.invoke!('settings:get')
          : null;

      if (readSettings) {
        void Promise.resolve(readSettings())
          .then((raw) => {
            if (cancelled) return;
            if (controlledTheme === undefined && !initialTheme) {
              const extractedTheme = extractThemeFromSettings(raw);
              if (extractedTheme) {
                setUncontrolledTheme(extractedTheme);
              }
            }
            const extractedHotkey = extractHotkeyFromSettings(raw);
            if (extractedHotkey) {
              setBridgeHotkey(extractedHotkey);
            }
          })
          .catch(() => {
            // Local storage theme remains active.
          });
      }

      const handleSettingsPayload = (nextSettings: unknown) => {
        if (controlledTheme === undefined && !initialTheme) {
          const extractedTheme = extractThemeFromSettings(nextSettings);
          if (extractedTheme) {
            setUncontrolledTheme(extractedTheme);
          }
        }
        const extractedHotkey = extractHotkeyFromSettings(nextSettings);
        if (extractedHotkey) {
          setBridgeHotkey(extractedHotkey);
        }
      };

      if (preload.events?.onSettingsChanged) {
        const unsubSettings = preload.events.onSettingsChanged(handleSettingsPayload);
        if (unsubSettings) cleanups.push(unsubSettings);
      } else if (preload.on) {
        const unsubSettings = preload.on('event:settings-changed', handleSettingsPayload);
        if (unsubSettings) cleanups.push(unsubSettings);
      } else if (preload.settings?.onChange) {
        const unsubSettings = preload.settings.onChange(handleSettingsPayload);
        if (unsubSettings) cleanups.push(unsubSettings);
      }
    }

    return () => {
      cancelled = true;
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, [controlledTheme, initialTheme, propAppVersion, selectTab]);

  // Global macOS keyboard shortcuts: Cmd+1..8 for tabs, Cmd+\ for sidebar, Esc for drawer.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      if (event.key === 'Escape' && mobileDrawerOpen) {
        setMobileDrawerOpen(false);
        return;
      }

      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
        if (event.key === '\\') {
          event.preventDefault();
          toggleSidebar();
          return;
        }
        if (/^[1-9]$/.test(event.key)) {
          const index = Number(event.key) - 1;
          if (index >= 0 && index < HUB_NAV_ITEMS.length) {
            event.preventDefault();
            selectTab(HUB_NAV_ITEMS[index].id);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileDrawerOpen, selectTab, toggleSidebar]);

  const primaryItems = useMemo(
    () => HUB_NAV_ITEMS.filter((item) => item.section === 'primary'),
    []
  );
  const footerItems = useMemo(
    () => HUB_NAV_ITEMS.filter((item) => item.section === 'footer'),
    []
  );

  const activeMeta = useMemo(
    () => HUB_NAV_ITEMS.find((item) => item.id === currentTab) ?? HUB_NAV_ITEMS[0],
    [currentTab]
  );

  const renderNavGroup = (items: readonly HubNavItem[]) => (
    <ul className="hub-nav-list">
      {items.map((item) => {
        const isActive = currentTab === item.id;
        return (
          <li key={item.id}>
            <button
              type="button"
              className={`hub-nav-item${isActive ? ' is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              title={sidebarCollapsed ? item.label : undefined}
              onClick={() => selectTab(item.id)}
            >
              <span className="hub-nav-icon">{renderNavIcon(item.id)}</span>
              <span className="hub-nav-label">{item.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  const renderActiveContent = (): React.ReactNode => {
    if (views && views[currentTab] !== undefined) {
      return (
        <div key={currentTab} className="hub-content-view">
          {views[currentTab]}
        </div>
      );
    }
    if (renderView) {
      return (
        <div key={currentTab} className="hub-content-view">
          {renderView(currentTab)}
        </div>
      );
    }
    if (children !== undefined) {
      return (
        <div key={currentTab} className="hub-content-view">
          {children}
        </div>
      );
    }

    let defaultView: React.ReactNode;
    switch (currentTab) {
      case 'home':
        defaultView = (
          <DefaultHomeView
            userName={userName}
            hotkeyLabel={hotkeyLabel}
            statusText={effectiveStatusLabel}
            stats={mergedStats}
            onNavigate={selectTab}
          />
        );
        break;
      case 'calls':
        defaultView = <DefaultCallsView />;
        break;
      case 'transform':
        defaultView = <DefaultTransformView />;
        break;
      case 'dictionary':
        defaultView = <DefaultDictionaryView />;
        break;
      case 'style':
        defaultView = <DefaultStyleView />;
        break;
      case 'snippets':
        defaultView = <DefaultSnippetsView />;
        break;
      case 'history':
        defaultView = <DefaultHistoryView hotkeyLabel={hotkeyLabel} />;
        break;
      case 'settings':
        defaultView = (
          <DefaultSettingsView
            themePreference={themePreference}
            onSelectTheme={selectTheme}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={toggleSidebar}
            hotkeyLabel={hotkeyLabel}
            appVersion={appVersion}
          />
        );
        break;
    }

    return (
      <div key={currentTab} className="hub-content-inner hub-content-padded">
        {defaultView}
      </div>
    );
  };

  const shellClassName = [
    'hub-shell',
    sidebarCollapsed ? 'is-collapsed' : '',
    mobileDrawerOpen ? 'is-mobile-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={shellClassName}
      data-theme={resolvedTheme}
      data-theme-preference={themePreference}
    >
      <div
        className="hub-backdrop"
        aria-hidden="true"
        onClick={() => setMobileDrawerOpen(false)}
      />

      <aside className="hub-sidebar" aria-label="Hub sidebar">
        <div className="hub-sidebar-drag-strip" aria-hidden="true" />

        <div className="hub-sidebar-header">
          <div className="hub-brand">
            <span className="hub-brand-mark">
              <BrandWaveformIcon />
            </span>
            <div className="hub-brand-text">
              <span className="hub-brand-title">Open Flow</span>
            </div>
          </div>

          <button
            type="button"
            className="hub-icon-btn"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={toggleSidebar}
          >
            <SidebarToggleIcon />
          </button>
        </div>

        <nav className="hub-nav-scroll" aria-label="Primary navigation">
          {renderNavGroup(primaryItems)}
        </nav>

        <div className="hub-sidebar-footer">
          <nav aria-label="Utility navigation">{renderNavGroup(footerItems)}</nav>

          <div className="hub-sidebar-status" title={effectiveStatusLabel}>
            <div className="hub-status-indicator">
              <span
                className="hub-status-dot"
                data-status={effectiveStatus}
                aria-hidden="true"
              />
              <span className="hub-status-text">{effectiveStatusLabel}</span>
            </div>

            <button
              type="button"
              className="hub-theme-cycle-btn"
              aria-label={`Theme: ${THEME_LABELS[themePreference]}. Click to switch.`}
              title={`Theme: ${THEME_LABELS[themePreference]}`}
              onClick={cycleTheme}
            >
              <ThemeIcon theme={themePreference} />
            </button>
          </div>
        </div>
      </aside>

      <div className="hub-main">
        {effectiveWebMode ? (
          <StagingFeedbackBanner
            currentTab={currentTab}
            resolvedTheme={resolvedTheme}
            appVersion={appVersion}
            onFeedbackSubmit={onFeedbackSubmit}
          />
        ) : modelsStatus && !modelsStatus.allReady ? (
          (() => {
            const activeEntry =
              modelsStatus.whisper.state !== 'ready' ? modelsStatus.whisper : modelsStatus.llm;
            if (activeEntry.state === 'pending' && !modelsStatus.downloading) {
              return null;
            }
            const isErr = activeEntry.state === 'error';
            const label = isErr
              ? activeEntry.error || 'Voice engine download paused. Check Wi-Fi and click Retry.'
              : activeEntry.id === 'whisper'
                ? `Setting up on-device voice engine… ${activeEntry.percent}%`
                : `Downloading local AI polish model… ${activeEntry.percent}%`;
            return (
              <div
                className={`hub-model-banner${isErr ? ' is-error' : ''}`}
                role={isErr ? 'alert' : 'status'}
                data-testid="hub-model-banner"
              >
                <span className="hub-model-banner-text">{label}</span>
                {isErr ? (
                  <button
                    type="button"
                    className="hub-model-banner-retry"
                    onClick={() => {
                      const preload = getWindowHost()?.openflow;
                      const run = preload?.models?.ensureDownload
                        ? preload.models.ensureDownload()
                        : (preload?.invoke?.('models:ensure-download') as Promise<LocalModelsStatus | undefined>);
                      void Promise.resolve(run)
                        .then((st) => {
                          if (st) setModelsStatus(st);
                        })
                        .catch(() => undefined);
                    }}
                  >
                    Retry
                  </button>
                ) : (
                  <div className="hub-model-banner-track" aria-hidden="true">
                    <div
                      className="hub-model-banner-fill"
                      style={{ width: `${Math.max(4, activeEntry.percent)}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })()
        ) : null}

        <header className="hub-topbar">
          <div className="hub-topbar-left">
            <button
              type="button"
              className="hub-icon-btn hub-mobile-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={mobileDrawerOpen}
              onClick={() => setMobileDrawerOpen((prev) => !prev)}
            >
              <MenuIcon />
            </button>
            <h1
              className="hub-topbar-title"
              aria-label={activeMeta.accessibleLabel}
            >
              {activeMeta.label}
            </h1>
          </div>

          {headerActions ? <div className="hub-topbar-right">{headerActions}</div> : null}
        </header>

        <main
          className="hub-content"
          aria-label={activeMeta.accessibleLabel ?? activeMeta.label}
        >
          {renderActiveContent()}
        </main>
      </div>
    </div>
  );
}

export default HubApp;
