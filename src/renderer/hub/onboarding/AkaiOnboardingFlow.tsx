import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  IPC_CHANNELS,
  type AppError,
  type KeyboardPreset,
  type NativeInputEvent,
  type OnboardingSettings,
  type OnboardingStepId,
  type OverlayPosition,
  type PartialSettings,
  type PermissionsState,
  type Settings,
  type StyleCategory,
  type Unsubscribe,
} from '../../../shared/types';
import { buildMilestoneSummary } from '../../../shared/milestones';
import { isWebMode } from '../components/StagingFeedbackBanner';
import './akaiOnboarding.css';

export const ONBOARDING_STORAGE_KEY = 'open-flow:onboarding:v1';

export type ActiveOnboardingStepId = 'permissions' | 'shortcut' | 'test' | 'ready';

export interface InstallerInfo {
  available: boolean;
  filename: string;
  downloadFilename?: string;
  version: string;
  arch: string;
  platform: string;
  sizeBytes: number;
  sizeFormatted: string | null;
  signed: string;
  sha256: string | null;
  updatedAt?: string;
  downloadUrl: string;
  remoteUrl?: string;
}

export interface OnboardingCompletionPayload {
  onboarding: OnboardingSettings;
  userName: string;
  hotkey: string;
  styleCategory: StyleCategory;
}

export interface AkaiOnboardingFlowProps {
  /** Start directly on a specific step (legacy IDs map cleanly to the 4-step flow). */
  initialStep?: OnboardingStepId;
  /** Override web/Electron detection (useful in tests). */
  webMode?: boolean;
  /** Called once the user finishes setup and enters the Hub workspace. */
  onComplete: (payload: OnboardingCompletionPayload) => void;
  /** Optional handler to exit directly to the Hub workspace without losing draft state. */
  onSkipToWorkspace?: () => void;
}

export interface StepDefinition {
  id: ActiveOnboardingStepId;
  num: string;
  label: string;
}

export const ONBOARDING_STEPS: readonly StepDefinition[] = [
  { id: 'permissions', num: '1', label: 'Permissions' },
  { id: 'shortcut', num: '2', label: 'Shortcut' },
  { id: 'test', num: '3', label: 'Test Voice' },
  { id: 'ready', num: '4', label: 'Done' },
] as const;

type DeviceTabId = 'mx-keys' | 'macbook' | 'mx-mouse';
type NotchPhase = 'ready' | 'listening' | 'checking' | 'checked';

interface ExtendedOpenFlowBridge {
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, listener: (payload: unknown) => void) => Unsubscribe;
  input?: {
    setTestMode?: (enabled: boolean) => Promise<{ active: boolean; helperAvailable: boolean }>;
  };
  events?: {
    onNativeInput?: (listener: (event: NativeInputEvent) => void) => Unsubscribe;
    onPartialTranscript?: (listener: (payload: { text: string; isFinal: boolean }) => void) => Unsubscribe;
    onAudioLevel?: (listener: (payload: { level: number; bands?: number[] }) => void) => Unsubscribe;
    onError?: (listener: (error: AppError) => void) => Unsubscribe;
  };
  app?: {
    checkPermissions?: () => Promise<PermissionsState>;
    requestPermission?: (kind: 'microphone' | 'accessibility') => Promise<boolean>;
    openPermissionSettings?: (kind: 'microphone' | 'accessibility') => Promise<boolean>;
  };
  settings?: {
    get?: () => Promise<Settings>;
    update?: (patch: PartialSettings) => Promise<Settings>;
  };
  dictation?: {
    start?: (options?: { mode?: 'hold' | 'toggle' }) => Promise<void>;
    stop?: () => Promise<{
      formattedText?: string;
      rawText?: string;
      wpm?: number;
      error?: string | null;
    } | null>;
    cancel?: () => Promise<void>;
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

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const VOICE_TEST_PROMPT = "Umm hey, let's meet Friday at 3, no actually 4";
const HOLD_SPEAK_THRESHOLD_MS = 260;
const BELL_CURVE_WEIGHTS = [0.34, 0.56, 0.78, 0.94, 1.0, 1.0, 0.94, 0.78, 0.56, 0.34] as const;
const IDLE_BARS = [0.22, 0.28, 0.36, 0.42, 0.48, 0.48, 0.42, 0.36, 0.28, 0.22] as const;

const DEFAULT_INSTALLER_INFO: InstallerInfo = {
  available: true,
  filename: 'Open Flow-0.3.0-arm64.dmg',
  downloadFilename: 'Open-Flow-0.3.0-arm64.dmg',
  version: '0.3.0',
  arch: 'arm64',
  platform: 'darwin',
  sizeBytes: 0,
  sizeFormatted: 'Apple Silicon DMG',
  signed: 'ad-hoc',
  sha256: null,
  downloadUrl: '/download/mac',
};

const BOTTOM_PILL_PREVIEW_STYLES = `
.akai-flow .akai-notch-bars.is-white .akai-notch-bar {
  background: #ffffff;
}
.akai-flow .akai-notch-bars.is-idle .akai-notch-bar {
  opacity: 0.55;
}
.akai-flow .akai-pill-ctrl {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.1s ease;
}
.akai-flow .akai-pill-ctrl:hover {
  background: rgba(255, 255, 255, 0.16);
}
.akai-flow .akai-pill-ctrl:active {
  transform: scale(0.94);
}
.akai-flow .akai-pill-ctrl.is-muted {
  opacity: 0.45;
  cursor: default;
  pointer-events: none;
}
.akai-flow .akai-pill-ctrl.is-confirm {
  background: rgba(194, 234, 224, 0.2);
  border-color: rgba(194, 234, 224, 0.55);
  color: #c2eae0;
}
.akai-flow .akai-pill-ctrl.is-confirm:hover {
  background: #c2eae0;
  color: #090802;
}
.akai-flow .akai-pill-outcome-card {
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(22, 22, 20, 0.96) 0%, rgba(12, 12, 10, 0.98) 100%);
  border: 1px solid rgba(194, 234, 224, 0.34);
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.52), 0 0 24px rgba(194, 234, 224, 0.12);
}
.akai-flow .akai-pill-outcome-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.akai-flow .akai-pill-outcome-badges {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.akai-flow .akai-pill-outcome-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(44, 232, 144, 0.14);
  color: #2ce890;
  font-size: 11.5px;
  font-weight: 600;
}
.akai-flow .akai-pill-outcome-speed {
  font-family: var(--akai-font-mono);
  font-size: 11px;
  color: #c2eae0;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.12);
}
.akai-flow .akai-pill-outcome-copy {
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
  font-family: var(--akai-font-display);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}
.akai-flow .akai-pill-outcome-copy:hover {
  background: rgba(194, 234, 224, 0.18);
  border-color: rgba(194, 234, 224, 0.45);
}
.akai-flow .akai-pill-outcome-text {
  margin: 0;
  font-size: 13px;
  color: #f4f4f2;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.akai-flow .akai-pill-outcome-milestone {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 11.5px;
  color: rgba(244, 244, 242, 0.72);
}
`;

const MX_KEYS_PRESETS: ReadonlyArray<{ value: string; label: string; badge?: string }> = [
  { value: 'Control+Alt', label: 'Ctrl + Option', badge: 'Recommended' },
  { value: 'RightAlt', label: 'Right Option' },
];

const MACBOOK_PRESETS: ReadonlyArray<{ value: string; label: string; badge?: string }> = [
  { value: 'Fn', label: 'Fn (Globe)', badge: 'Wispr default' },
  { value: 'Alt+Space', label: 'Option + Space' },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeOnboardingStep(value: unknown): ActiveOnboardingStepId {
  switch (value) {
    case 'permissions':
    case 'account':
    case 'profile':
    case 'engine':
      return 'permissions';
    case 'shortcut':
      return 'shortcut';
    case 'test':
      return 'test';
    case 'ready':
    case 'install':
      return 'ready';
    default:
      return 'permissions';
  }
}

export function loadOnboardingState(): OnboardingSettings | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;

    return {
      completed: parsed.completed === true,
      completedAt:
        typeof parsed.completedAt === 'number' && Number.isFinite(parsed.completedAt)
          ? parsed.completedAt
          : null,
      lastStep: normalizeOnboardingStep(parsed.lastStep),
      skipped: parsed.skipped === true,
      account: isRecord(parsed.account)
        ? {
            fullName: typeof parsed.account.fullName === 'string' ? parsed.account.fullName : '',
            email: typeof parsed.account.email === 'string' ? parsed.account.email : '',
            workspaceName:
              typeof parsed.account.workspaceName === 'string' ? parsed.account.workspaceName : '',
            teamSize: typeof parsed.account.teamSize === 'string' ? parsed.account.teamSize : '',
            role: typeof parsed.account.role === 'string' ? parsed.account.role : '',
            useCases: Array.isArray(parsed.account.useCases)
              ? parsed.account.useCases.filter((item): item is string => typeof item === 'string')
              : [],
            authMode: parsed.account.authMode === 'login' ? 'login' : 'signup',
            createdAt:
              typeof parsed.account.createdAt === 'number' &&
              Number.isFinite(parsed.account.createdAt)
                ? parsed.account.createdAt
                : Date.now(),
          }
        : null,
      macAppInstalled: parsed.macAppInstalled === true,
      micVerified: parsed.micVerified === true,
      hotkeyVerified: parsed.hotkeyVerified === true,
      mouseVerified: parsed.mouseVerified === true,
      installerDownloaded: parsed.installerDownloaded === true,
      testWpm:
        typeof parsed.testWpm === 'number' && Number.isFinite(parsed.testWpm)
          ? parsed.testWpm
          : undefined,
      testedTranscript:
        typeof parsed.testedTranscript === 'string' ? parsed.testedTranscript : undefined,
    };
  } catch {
    return null;
  }
}

export function saveOnboardingState(state: OnboardingSettings): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

export function clearOnboardingState(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
}

export function isOnboardingCompleted(): boolean {
  const stored = loadOnboardingState();
  return Boolean(stored?.completed);
}

export function resolveRouteOnboardingIntent(pathname: string, hash: string): {
  forceShow: boolean;
  forceHub: boolean;
  step?: OnboardingStepId;
} {
  const cleanPath = (pathname || '').toLowerCase().replace(/\/+$/, '');
  const cleanHash = (hash || '').toLowerCase().replace(/^#\/?/, '');
  const isHtmlBundlePath = cleanPath.endsWith('.html');
  const routePath = isHtmlBundlePath ? '' : cleanPath;

  if (
    routePath === '/app' ||
    routePath === '/workspace' ||
    cleanHash === 'app' ||
    cleanHash === 'workspace'
  ) {
    return { forceShow: false, forceHub: true };
  }
  if (
    routePath === '/install' ||
    routePath === '/download' ||
    routePath === '/ready' ||
    cleanHash === 'install' ||
    cleanHash === 'download' ||
    cleanHash === 'ready'
  ) {
    return { forceShow: true, forceHub: false, step: 'ready' };
  }
  if (routePath === '/shortcut' || cleanHash === 'shortcut') {
    return { forceShow: true, forceHub: false, step: 'shortcut' };
  }
  if (routePath === '/test' || cleanHash === 'test') {
    return { forceShow: true, forceHub: false, step: 'test' };
  }
  if (
    routePath === '/permissions' ||
    routePath === '/signup' ||
    routePath === '/login' ||
    routePath === '/onboarding' ||
    routePath === '/setup' ||
    cleanHash === 'permissions' ||
    cleanHash === 'signup' ||
    cleanHash === 'login' ||
    cleanHash === 'onboarding' ||
    cleanHash === 'setup'
  ) {
    return { forceShow: true, forceHub: false, step: 'permissions' };
  }
  return { forceShow: false, forceHub: false };
}

function normalizeTriggerToken(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase().replace(/\s+/g, '');
  if (
    lower === 'ctrl+alt' ||
    lower === 'control+alt' ||
    lower === 'ctrl+option' ||
    lower === 'control+option' ||
    lower === 'ctrl+rightalt' ||
    lower === 'control+rightalt' ||
    lower === 'rightctrl+alt' ||
    lower === 'rightctrl+rightalt'
  ) {
    return 'Control+Alt';
  }
  if (lower === 'rightalt' || lower === 'altright' || lower === 'rightoption' || lower === 'optionright') {
    return 'RightAlt';
  }
  if (lower === 'rightctrl' || lower === 'rightcontrol' || lower === 'controlright') {
    return 'RightControl';
  }
  if (lower === 'rightshift' || lower === 'shiftright') {
    return 'RightShift';
  }
  if (lower === 'rightcmd' || lower === 'rightcommand' || lower === 'metaright') {
    return 'RightCommand';
  }
  if (lower === 'fn' || lower === 'globe') {
    return 'Fn';
  }
  if (lower === 'esc' || lower === 'escape') {
    return 'Escape';
  }
  if (lower === 'alt+space' || lower === 'option+space') {
    return 'Alt+Space';
  }
  if (lower === 'mouse4' || lower === 'mouseback' || lower === 'back' || lower === 'button4') {
    return 'Mouse4';
  }
  if (lower === 'mouse5' || lower === 'mouseforward' || lower === 'forward' || lower === 'button5') {
    return 'Mouse5';
  }
  if (lower === 'mousemiddle' || lower === 'middle' || lower === 'mouse3' || lower === 'button3') {
    return 'MouseMiddle';
  }
  if (lower === 'mouse6' || lower === 'button6') {
    return 'Mouse6';
  }
  return cleaned
    .split('+')
    .map((part) => {
      const p = part.trim();
      const pl = p.toLowerCase();
      if (pl === 'ctrl' || pl === 'control') return 'Control';
      if (pl === 'rightctrl' || pl === 'rightcontrol' || pl === 'controlright') return 'RightControl';
      if (pl === 'opt' || pl === 'option' || pl === 'alt') return 'Alt';
      if (pl === 'rightalt' || pl === 'altright' || pl === 'rightoption') return 'RightAlt';
      if (pl === 'cmd' || pl === 'command' || pl === 'meta' || pl === 'commandorcontrol') {
        return 'CommandOrControl';
      }
      if (pl === 'rightcmd' || pl === 'rightcommand' || pl === 'metaright') return 'RightCommand';
      if (pl === 'shift') return 'Shift';
      if (pl === 'rightshift' || pl === 'shiftright') return 'RightShift';
      if (pl === 'fn' || pl === 'globe') return 'Fn';
      if (pl === 'esc' || pl === 'escape') return 'Escape';
      if (pl === 'space' || p === ' ') return 'Space';
      return p.length === 1 ? p.toUpperCase() : p;
    })
    .join('+');
}

const MODIFIER_TOKENS = new Set<string>([
  'CommandOrControl',
  'RightCommand',
  'Control',
  'RightControl',
  'Alt',
  'RightAlt',
  'Shift',
  'RightShift',
  'Fn',
]);

const MODIFIER_ORDER = [
  'CommandOrControl',
  'Control',
  'Alt',
  'RightAlt',
  'Shift',
  'Fn',
] as const;

function canonicalizeModifierCombo(tokens: Iterable<string>): string {
  const normalized = new Set<string>();
  for (const raw of tokens) {
    const tok = normalizeTriggerToken(raw);
    if (tok) normalized.add(tok);
  }
  if (normalized.size === 0) return '';
  if (normalized.size === 1 && normalized.has('RightAlt')) return 'RightAlt';
  if (normalized.size === 1 && normalized.has('Fn')) return 'Fn';

  const collapsed = new Set<string>();
  for (const tok of normalized) {
    if (tok === 'RightControl') collapsed.add('Control');
    else if (tok === 'RightAlt') collapsed.add('Alt');
    else if (tok === 'RightShift') collapsed.add('Shift');
    else if (tok === 'RightCommand') collapsed.add('CommandOrControl');
    else collapsed.add(tok);
  }

  const ordered: string[] = [];
  for (const mod of MODIFIER_ORDER) {
    if (collapsed.has(mod)) {
      ordered.push(mod);
      collapsed.delete(mod);
    }
  }
  for (const extra of collapsed) {
    ordered.push(extra);
  }
  return normalizeTriggerToken(ordered.join('+'));
}

function doesTokenSatisfyTargetPart(token: string, targetPart: string): boolean {
  if (token === targetPart) return true;
  if (targetPart === 'Control') return token === 'Control' || token === 'RightControl';
  if (targetPart === 'Alt') return token === 'Alt' || token === 'RightAlt';
  if (targetPart === 'Shift') return token === 'Shift' || token === 'RightShift';
  if (targetPart === 'CommandOrControl') {
    return token === 'CommandOrControl' || token === 'RightCommand';
  }
  return false;
}

function doesNativeDownMatchTarget(evt: NativeInputEvent, targetRaw: string): boolean {
  const targetNorm = normalizeTriggerToken(targetRaw);
  if (!targetNorm) return false;
  const trig = normalizeTriggerToken(evt.trigger || '');
  if (trig === targetNorm) return true;

  const heldNorm = Array.isArray(evt.held)
    ? evt.held.map(normalizeTriggerToken).filter(Boolean)
    : [];
  const activeTokens =
    heldNorm.length > 0
      ? heldNorm
      : trig
        ? trig.split('+').map(normalizeTriggerToken).filter(Boolean)
        : [];

  if (activeTokens.length === 0) return false;
  const targetParts = targetNorm.split('+').filter(Boolean);
  return targetParts.every((part) =>
    activeTokens.some((tok) => doesTokenSatisfyTargetPart(tok, part)),
  );
}

function doesNativeUpReleaseTarget(evt: NativeInputEvent, targetRaw: string): boolean {
  const targetNorm = normalizeTriggerToken(targetRaw);
  if (!targetNorm) return false;
  const trig = normalizeTriggerToken(evt.trigger || '');
  if (!trig) return false;
  if (trig === targetNorm) return true;

  const releasedTokens = trig.split('+').map(normalizeTriggerToken).filter(Boolean);
  const targetParts = targetNorm.split('+').filter(Boolean);
  return targetParts.some((part) =>
    releasedTokens.some((tok) => doesTokenSatisfyTargetPart(tok, part)),
  );
}

function buildApiKeySettingsPatch(rawKey: string): PartialSettings | null {
  const trimmedKey = rawKey.trim();
  if (trimmedKey.startsWith('gsk_')) {
    return {
      transcription: {
        sttProvider: 'groq',
        sttModel: 'whisper-large-v3-turbo',
        groqApiKey: trimmedKey,
      },
      formatting: {
        enablePostProcessing: true,
        llmProvider: 'groq',
        removeFillerWords: true,
      },
    } as unknown as PartialSettings;
  }
  if (trimmedKey.startsWith('sk-')) {
    return {
      transcription: {
        sttProvider: 'openai',
        sttModel: 'whisper-1',
        openaiApiKey: trimmedKey,
      },
      formatting: {
        enablePostProcessing: true,
        llmProvider: 'openai',
        removeFillerWords: true,
      },
    } as unknown as PartialSettings;
  }
  return null;
}

function formatTriggerLabel(raw: string): string {
  const normalized = normalizeTriggerToken(raw);
  if (!normalized) return 'Ctrl + Opt';
  if (normalized === 'Control+Alt') return 'Ctrl + Option';
  if (normalized === 'RightAlt') return 'Right Option';
  if (normalized === 'Fn') return 'Fn (Globe)';
  if (normalized === 'Alt+Space') return 'Option + Space';
  if (normalized === 'Mouse4') return 'Mouse 4 (Back)';
  if (normalized === 'Mouse5') return 'Mouse 5 (Forward)';
  if (normalized === 'MouseMiddle') return 'Middle Click';
  if (normalized === 'Mouse6') return 'Mouse 6';
  return normalized
    .replace(/CommandOrControl/g, '⌘')
    .replace(/Control/g, 'Ctrl')
    .replace(/Alt/g, 'Option')
    .replace(/\+/g, ' + ');
}

interface KeycapVisual {
  id: string;
  symbol?: string;
  label: string;
  matchCode?: string;
}

function getKeycapsForShortcut(shortcut: string): KeycapVisual[] {
  const normalized = normalizeTriggerToken(shortcut);
  if (normalized === 'Control+Alt') {
    return [
      { id: 'Control', symbol: '⌃', label: 'Ctrl' },
      { id: 'Alt', symbol: '⌥', label: 'Opt' },
    ];
  }
  if (normalized === 'RightAlt') {
    return [{ id: 'RightAlt', symbol: '⌥', label: 'Right Opt' }];
  }
  if (normalized === 'Fn') {
    return [{ id: 'Fn', symbol: '🌐', label: 'Fn' }];
  }
  if (normalized === 'Alt+Space') {
    return [
      { id: 'Alt', symbol: '⌥', label: 'Opt' },
      { id: 'Space', label: 'Space' },
    ];
  }
  return normalized.split('+').map((token) => {
    if (token === 'CommandOrControl') return { id: 'CommandOrControl', symbol: '⌘', label: 'Cmd' };
    if (token === 'Control') return { id: 'Control', symbol: '⌃', label: 'Ctrl' };
    if (token === 'Alt') return { id: 'Alt', symbol: '⌥', label: 'Opt' };
    if (token === 'Shift') return { id: 'Shift', symbol: '⇧', label: 'Shift' };
    return { id: token, label: token };
  });
}

function doesKeyboardEventMatchShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const normalized = normalizeTriggerToken(shortcut);
  if (!normalized) return false;
  if (normalized === 'Control+Alt') {
    return event.ctrlKey && event.altKey;
  }
  if (normalized === 'RightAlt') {
    return event.code === 'AltRight';
  }
  if (normalized === 'Fn') {
    return event.key === 'Fn' || event.code === 'Fn';
  }
  const tokens = normalized.split('+');
  const needsMeta = tokens.includes('CommandOrControl');
  const needsCtrl = tokens.includes('Control');
  const needsAlt = tokens.includes('Alt');
  const needsShift = tokens.includes('Shift');
  const primary = tokens.find(
    (t) => t !== 'CommandOrControl' && t !== 'Control' && t !== 'Alt' && t !== 'Shift',
  );

  if (needsMeta !== event.metaKey) return false;
  if (needsCtrl !== event.ctrlKey) return false;
  if (needsAlt !== event.altKey) return false;
  if (needsShift !== event.shiftKey) return false;

  if (!primary) {
    return needsMeta || needsCtrl || needsAlt || needsShift;
  }
  if (primary === 'Space') {
    return event.code === 'Space' || event.key === ' ';
  }
  return event.key.toUpperCase() === primary.toUpperCase() || event.code === primary;
}

function mapDomMouseButton(button: number): string | null {
  if (button === 3) return 'Mouse4';
  if (button === 4) return 'Mouse5';
  if (button === 1) return 'MouseMiddle';
  return null;
}

function isMouseTrigger(trigger: string): boolean {
  return normalizeTriggerToken(trigger).startsWith('Mouse');
}

export interface CheckedTranscriptResult {
  rawText: string;
  cleanedText: string;
  fixes: string[];
  changed: boolean;
}

function cleanAndCheckTranscript(raw: string): CheckedTranscriptResult {
  const rawTrimmed = raw.trim();
  if (!rawTrimmed) {
    return { rawText: '', cleanedText: '', fixes: [], changed: false };
  }

  let text = rawTrimmed;
  const fixes: string[] = [];

  // 1. Strip spoken filler words (umm, um, uh, erm, hmm, leading "like,")
  const withoutFillers = text
    .replace(/(^|[\s,(])\b(?:u+m+|u+h+|e+r+m+|h+m+m+)\b[,]?/gi, '$1')
    .replace(/(^|\s)like,\s+/gi, '$1')
    .replace(/,\s*you know,?\s+/gi, ', ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,]+/, '')
    .trim();

  if (withoutFillers !== text) {
    fixes.push('Fillers removed');
    text = withoutFillers;
  }

  // 2. Resolve spoken self-corrections (e.g., "at 3, no actually 4" -> "at 4")
  const afterPrepCorrection = text.replace(
    /\b(at|on|in|by|for|to)\s+([a-z0-9:.-]+(?:\s*(?:a\.?m\.?|p\.?m\.?))?)\s*,?\s*(?:no[,]?\s+)?(?:actually|wait(?:\s+no)?|i mean|sorry|make that)\s*,?\s*(?:(at|on|in|by|for|to)\s+)?([a-z0-9:.-]+(?:\s*(?:a\.?m\.?|p\.?m\.?))?)\b/gi,
    (_match, prep1: string, _oldVal: string, prep2: string | undefined, newVal: string) =>
      `${prep2 || prep1} ${newVal}`,
  );

  const afterGeneralCorrection = afterPrepCorrection.replace(
    /\b([a-z0-9:.-]+)\s*,?\s*(?:no[,]?\s+actually|wait[,]?\s+no|i mean|scratch that)\s*,?\s*([a-z0-9:.-]+)\b/gi,
    '$2',
  );

  if (afterGeneralCorrection !== text) {
    fixes.push('Self-correction fixed');
    text = afterGeneralCorrection;
  }

  // 3. Remove accidental repeated-word stutters
  const afterStutters = text.replace(
    /\b(the|to|a|an|i|we|it|is|in|on|at|for|and|let's)\s+\1\b/gi,
    '$1',
  );
  if (afterStutters !== text) {
    fixes.push('Stutter cleaned');
    text = afterStutters;
  }

  // 4. Clean spacing, standalone "I", capitalization, and terminal punctuation
  const normalizedPunct = text
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/,\s*,+/g, ',')
    .replace(/\s{2,}/g, ' ')
    .replace(/\bi\b/g, 'I')
    .trim();

  let polished = normalizedPunct;
  if (!polished) {
    polished = rawTrimmed;
  } else {
    polished = polished[0].toUpperCase() + polished.slice(1);
    if (!/[.!?]$/.test(polished)) {
      polished = `${polished}.`;
    }
  }

  if (polished !== text && fixes.length === 0) {
    fixes.push('Punctuation polished');
  }

  return {
    rawText: rawTrimmed,
    cleanedText: polished,
    fixes,
    changed: polished !== rawTrimmed,
  };
}

function getBridge(): ExtendedOpenFlowBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { openflow?: ExtendedOpenFlowBridge }).openflow;
}

function setNativeTestMode(enabled: boolean): void {
  const bridge = getBridge();
  if (!bridge) return;
  try {
    if (typeof bridge.input?.setTestMode === 'function') {
      void Promise.resolve(bridge.input.setTestMode(enabled)).catch(() => undefined);
      return;
    }
    if (typeof bridge.invoke === 'function') {
      void Promise.resolve(bridge.invoke(IPC_CHANNELS.INPUT_SET_TEST_MODE, enabled)).catch(
        () => undefined,
      );
    }
  } catch {
    // Ignore when running in standalone web preview without native helper.
  }
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function BrandWaveIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.5v3M5.25 4v8M8 2.5v11M10.75 4.5v7M13.5 6.5v3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.25 8.5l3 3 6.5-6.75"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseSmallIcon({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.5 2.5l7 7M9.5 2.5l-7 7"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 8h9M9 4.5L12.5 8 9 11.5"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MicIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.75" y="2" width="4.5" height="7" rx="2.25" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M3.5 7.75a4.5 4.5 0 009 0M8 12.25v2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function AccessibilityIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="3.5" r="1.4" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3.25 6.5h9.5M8 6.5v3.25M8 9.75l-2.25 3.75M8 9.75l2.25 3.75"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2.5v7.25M5 7l3 3 3-3M3 12.75h10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function EightSpokeSpinner() {
  const spokes = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <svg
      className="akai-notch-spinner"
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      {spokes.map((angle, idx) => (
        <line
          key={angle}
          x1="8"
          y1="2.2"
          x2="8"
          y2="4.9"
          stroke="currentColor"
          strokeWidth="1.55"
          strokeLinecap="round"
          opacity={0.28 + ((idx + 1) / spokes.length) * 0.72}
          transform={`rotate(${angle} 8 8)`}
        />
      ))}
    </svg>
  );
}

interface MxMasterMouseSvgProps {
  activeButton: string | null;
  mouse4Enabled: boolean;
  mouse4Detected: boolean;
  mouse5Enabled: boolean;
  mouse5Detected: boolean;
  onSimulateButton: (button: 'Mouse4' | 'Mouse5') => void;
}

function MxMasterMouseSvg({
  activeButton,
  mouse4Enabled,
  mouse4Detected,
  mouse5Enabled,
  mouse5Detected,
  onSimulateButton,
}: MxMasterMouseSvgProps) {
  const m4Active = activeButton === 'Mouse4';
  const m5Active = activeButton === 'Mouse5';

  return (
    <div className="akai-mx-mouse-stage">
      <svg
        className="akai-mx-mouse-svg"
        viewBox="0 0 320 176"
        fill="none"
        role="img"
        aria-label="Logitech MX Master mouse showing Side Button 4 (Back) and Side Button 5 (Forward)"
      >
        <defs>
          <linearGradient id="mxBodyGrad" x1="110" y1="14" x2="210" y2="164" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#242423" />
            <stop offset="100%" stopColor="#121211" />
          </linearGradient>
          <filter id="mintGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Sculpted MX Master Body */}
        <path
          d="M158 14 C194 14, 215 38, 216 78 C217 122, 200 160, 162 162 C125 164, 108 136, 104 106 C100 78, 105 46, 118 28 C128 16, 142 14, 158 14 Z"
          fill="url(#mxBodyGrad)"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1.5"
        />

        {/* Ergonomic Thumb Wing */}
        <path
          d="M107 78 C95 86, 92 108, 100 124 C105 134, 113 139, 118 138"
          fill="#181817"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.3"
        />

        {/* Top Left/Right Click Split */}
        <path d="M160 15 V66" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
        <path d="M114 66 Q160 72 214 66" stroke="rgba(255,255,255,0.08)" strokeWidth="1.1" />

        {/* MagSpeed Scroll Wheel */}
        <rect
          x="154"
          y="28"
          width="12"
          height="28"
          rx="6"
          fill="#0b0b0a"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.2"
        />
        <line x1="160" y1="34" x2="160" y2="50" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" strokeLinecap="round" />

        {/* Side Thumb Wheel (decorative detail) */}
        <rect
          x="105"
          y="60"
          width="6"
          height="16"
          rx="3"
          fill="#2d2d2b"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1"
        />

        {/* Side Button 5 (Forward — upper thumb button) */}
        <g
          className={`akai-mx-btn-group${m5Active ? ' is-pressed' : ''}${mouse5Enabled ? ' is-enabled' : ''}`}
          onClick={() => onSimulateButton('Mouse5')}
          style={{ cursor: 'pointer' }}
        >
          <rect
            x="99"
            y="81"
            width="10"
            height="19"
            rx="4.5"
            fill={m5Active || mouse5Detected ? '#c2eae0' : mouse5Enabled ? 'rgba(194,234,224,0.38)' : '#2b2b29'}
            stroke={m5Active || mouse5Enabled || mouse5Detected ? '#c2eae0' : 'rgba(255,255,255,0.28)'}
            strokeWidth="1.4"
            filter={m5Active ? 'url(#mintGlow)' : undefined}
          />
          <line
            x1="97"
            y1="90"
            x2="78"
            y2="62"
            stroke={m5Active || mouse5Enabled ? 'rgba(194,234,224,0.65)' : 'rgba(255,255,255,0.22)'}
            strokeWidth="1.1"
            strokeDasharray="2.5 2.5"
          />
          <circle
            cx="78"
            cy="62"
            r="2.5"
            fill={m5Active || mouse5Enabled ? '#c2eae0' : 'rgba(255,255,255,0.3)'}
          />
        </g>

        {/* Side Button 4 (Back — lower thumb button, primary Talk) */}
        <g
          className={`akai-mx-btn-group${m4Active ? ' is-pressed' : ''}${mouse4Enabled ? ' is-primary' : ''}`}
          onClick={() => onSimulateButton('Mouse4')}
          style={{ cursor: 'pointer' }}
        >
          <rect
            x="100"
            y="104"
            width="10"
            height="21"
            rx="4.5"
            fill={
              m4Active || mouse4Detected
                ? '#c2eae0'
                : mouse4Enabled
                  ? 'rgba(194,234,224,0.65)'
                  : '#2b2b29'
            }
            stroke={m4Active || mouse4Enabled || mouse4Detected ? '#c2eae0' : 'rgba(255,255,255,0.28)'}
            strokeWidth="1.6"
            filter={m4Active || mouse4Detected ? 'url(#mintGlow)' : undefined}
          />
          <line
            x1="98"
            y1="115"
            x2="78"
            y2="132"
            stroke={m4Active || mouse4Enabled ? '#c2eae0' : 'rgba(255,255,255,0.24)'}
            strokeWidth="1.25"
          />
          <circle
            cx="78"
            cy="132"
            r="3"
            fill={m4Active || mouse4Enabled ? '#c2eae0' : 'rgba(255,255,255,0.32)'}
          />
        </g>

        {/* Callout Text Labels */}
        <text
          x="12"
          y="55"
          fill={mouse5Enabled || m5Active ? '#c2eae0' : 'rgba(245,245,245,0.52)'}
          fontSize="11"
          fontWeight="500"
          fontFamily="var(--akai-font-display)"
        >
          Mouse 5
        </text>
        <text
          x="12"
          y="69"
          fill="rgba(245,245,245,0.45)"
          fontSize="10"
          fontFamily="var(--akai-font-mono)"
        >
          {mouse5Enabled ? 'SEND / ENTER' : 'FORWARD (OFF)'}
        </text>

        <text
          x="12"
          y="128"
          fill={mouse4Enabled || m4Active ? '#c2eae0' : 'rgba(245,245,245,0.52)'}
          fontSize="11.5"
          fontWeight="600"
          fontFamily="var(--akai-font-display)"
        >
          Mouse 4
        </text>
        <text
          x="12"
          y="142"
          fill={mouse4Enabled || m4Active ? 'rgba(245,245,245,0.62)' : 'rgba(245,245,245,0.42)'}
          fontSize="10"
          fontFamily="var(--akai-font-mono)"
        >
          {mouse4Enabled ? 'HOLD TO TALK' : 'BACK (OFF)'}
        </text>

        {/* Right-side subtle MX badge */}
        <text
          x="234"
          y="92"
          fill="rgba(245,245,245,0.32)"
          fontSize="10"
          fontFamily="var(--akai-font-mono)"
          letterSpacing="0.06em"
        >
          MX MASTER
        </text>
      </svg>
    </div>
  );
}

export function AkaiOnboardingFlow({
  initialStep,
  webMode,
  onComplete,
  onSkipToWorkspace,
}: AkaiOnboardingFlowProps): React.ReactElement {
  const effectiveWebMode = useMemo(() => webMode ?? isWebMode(), [webMode]);
  const stored = useMemo(() => loadOnboardingState(), []);

  const [step, setStep] = useState<ActiveOnboardingStepId>(() =>
    normalizeOnboardingStep(initialStep ?? stored?.lastStep ?? 'permissions'),
  );

  // Step 1: Permissions
  const [permissions, setPermissions] = useState<PermissionsState>({
    microphone: stored?.micVerified ? 'granted' : 'not-determined',
    accessibility: 'not-determined',
  });
  const [permissionNote, setPermissionNote] = useState<string>('');
  const [micVerified, setMicVerified] = useState<boolean>(Boolean(stored?.micVerified));

  // Step 2: Shortcut (MX Keys / MacBook / MX Mouse)
  const [deviceTab, setDeviceTab] = useState<DeviceTabId>('mx-keys');
  const [keyboardPreset, setKeyboardPreset] = useState<KeyboardPreset>('mx-keys');
  const [hotkey, setHotkey] = useState<string>('Control+Alt');
  const [mouseButton, setMouseButton] = useState<string>('');
  const [mouseSendButton, setMouseSendButton] = useState<string>('');
  const [hotkeyVerified, setHotkeyVerified] = useState<boolean>(Boolean(stored?.hotkeyVerified));
  const [mouseVerified, setMouseVerified] = useState<boolean>(Boolean(stored?.mouseVerified));
  const [mouse5Verified, setMouse5Verified] = useState<boolean>(false);
  const [heldTokens, setHeldTokens] = useState<string[]>([]);
  const [activeMouseBtn, setActiveMouseBtn] = useState<string | null>(null);
  const [isHoldingTarget, setIsHoldingTarget] = useState<boolean>(false);
  const [recordingCustom, setRecordingCustom] = useState<boolean>(false);
  const peakModifiersRef = useRef<Set<string>>(new Set());
  const mouseClearedByUserRef = useRef<boolean>(false);

  // Step 3: Voice Test & Live Bottom Pill / Transcription Notch
  const [overlayPosition, setOverlayPosition] = useState<OverlayPosition>('bottom');
  const [notchPhase, setNotchPhase] = useState<NotchPhase>('ready');
  const [notchBars, setNotchBars] = useState<number[]>([...IDLE_BARS]);
  const [listenSeconds, setListenSeconds] = useState<number>(0);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [checkedResult, setCheckedResult] = useState<CheckedTranscriptResult | null>(() =>
    stored?.testedTranscript
      ? {
          rawText: stored.testedTranscript,
          cleanedText: stored.testedTranscript,
          fixes: ['Checked'],
          changed: false,
        }
      : null,
  );
  const [testWpm, setTestWpm] = useState<number>(stored?.testWpm ?? 0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [showApiKeyField, setShowApiKeyField] = useState<boolean>(false);
  const [optionalApiKey, setOptionalApiKey] = useState<string>('');
  const [apiKeySavedNotice, setApiKeySavedNotice] = useState<string>('');
  const [copiedPreview, setCopiedPreview] = useState<boolean>(false);

  // Step 4: Ready / Download
  const [installerInfo, setInstallerInfo] = useState<InstallerInfo>(DEFAULT_INSTALLER_INFO);
  const [installerDownloaded, setInstallerDownloaded] = useState<boolean>(
    Boolean(stored?.installerDownloaded),
  );
  const [copiedTerminal, setCopiedTerminal] = useState<boolean>(false);
  const [isCompleting, setIsCompleting] = useState<boolean>(false);
  const [completionError, setCompletionError] = useState<string | null>(null);

  const apiKeyId = useId();
  const dirtyFieldsRef = useRef(new Set<string>());
  const markDirty = useCallback((field: string) => {
    dirtyFieldsRef.current.add(field);
  }, []);

  // Audio / speech capture refs for Step 3
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const listenStartRef = useRef<number>(0);
  const listenTimerRef = useRef<number | null>(null);
  const capturedSpeechRef = useRef<string>('');
  const simTimersRef = useRef<number[]>([]);
  const isSimulatingRef = useRef<boolean>(false);
  const copyTimerRef = useRef<number | null>(null);
  const previewCopyTimerRef = useRef<number | null>(null);
  const mouseFlashTimerRef = useRef<number | null>(null);
  const notchPhaseRef = useRef<NotchPhase>('ready');
  const startedByHoldRef = useRef<boolean>(false);
  const usingNativeDictationRef = useRef<boolean>(false);
  const hasElectronSttConfigRef = useRef<boolean>(false);
  const savedApiKeyRef = useRef<string>('');
  const nativeDictationErrorRef = useRef<string | null>(null);
  const nativeDictationUnsubsRef = useRef<Unsubscribe[]>([]);
  const receivedNativeAudioLevelRef = useRef<boolean>(false);
  const speakPointerDownAtRef = useRef<number | null>(null);
  const speakStartedOnDownRef = useRef<boolean>(false);
  const suppressSpeakClickAtRef = useRef<number | null>(null);

  const getNotchPhase = useCallback((): NotchPhase => notchPhaseRef.current, []);

  const updateNotchPhase = useCallback((next: NotchPhase) => {
    notchPhaseRef.current = next;
    setNotchPhase(next);
  }, []);

  const cleanupNativeDictationListeners = useCallback(() => {
    for (const unsub of nativeDictationUnsubsRef.current) {
      try {
        unsub();
      } catch {
        // Ignore listener cleanup errors.
      }
    }
    nativeDictationUnsubsRef.current = [];
  }, []);

  const clearSimulationTimers = useCallback(() => {
    isSimulatingRef.current = false;
    for (const id of simTimersRef.current) {
      window.clearTimeout(id);
      window.clearInterval(id);
    }
    simTimersRef.current = [];
  }, []);

  const stopAudioHardware = useCallback(
    (options?: { keepNativeListeners?: boolean }) => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (listenTimerRef.current !== null) {
        window.clearInterval(listenTimerRef.current);
        listenTimerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors.
        }
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop errors.
        }
      }
      mediaRecorderRef.current = null;
      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors.
          }
        }
        mediaStreamRef.current = null;
      }
      if (audioContextRef.current) {
        const ctx = audioContextRef.current;
        audioContextRef.current = null;
        analyserRef.current = null;
        if (ctx.state !== 'closed') {
          void ctx.close().catch(() => undefined);
        }
      }
      if (!options?.keepNativeListeners) {
        cleanupNativeDictationListeners();
      }
      if (usingNativeDictationRef.current) {
        usingNativeDictationRef.current = false;
        void Promise.resolve(getBridge()?.dictation?.cancel?.()).catch(() => undefined);
      }
    },
    [cleanupNativeDictationListeners],
  );

  // Load initial persisted settings, OS permissions, and Mac installer metadata
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      const bridge = getBridge();
      try {
        const currentSettings = await bridge?.settings?.get?.();
        if (!cancelled && currentSettings) {
          const dirty = dirtyFieldsRef.current;
          if (!dirty.has('hotkey') && currentSettings.hotkeys?.pushToTalk) {
            const loadedKey = normalizeTriggerToken(currentSettings.hotkeys.pushToTalk);
            setHotkey(loadedKey);
            if (!dirty.has('deviceTab')) {
              if (currentSettings.hotkeys.keyboardPreset === 'macbook' || loadedKey === 'Fn' || loadedKey === 'Alt+Space') {
                setDeviceTab('macbook');
                setKeyboardPreset('macbook');
              } else if (currentSettings.hotkeys.keyboardPreset === 'mx-keys' || loadedKey === 'Control+Alt' || loadedKey === 'RightAlt') {
                setDeviceTab('mx-keys');
                setKeyboardPreset('mx-keys');
              }
            }
          }
          if (!dirty.has('mouseButton') && typeof currentSettings.hotkeys?.mouseButton === 'string') {
            setMouseButton(currentSettings.hotkeys.mouseButton);
          }
          if (!dirty.has('mouseSendButton') && typeof currentSettings.hotkeys?.mouseSendButton === 'string') {
            setMouseSendButton(currentSettings.hotkeys.mouseSendButton);
          }
          if (
            !dirty.has('overlayPosition') &&
            (currentSettings.general?.overlayPosition === 'top' ||
              currentSettings.general?.overlayPosition === 'bottom')
          ) {
            setOverlayPosition(currentSettings.general.overlayPosition);
          }
          const tx = currentSettings.transcription;
          hasElectronSttConfigRef.current = Boolean(
            tx?.groqApiKey ||
              tx?.openaiApiKey ||
              tx?.deepgramApiKey ||
              tx?.localWhisperModelPath ||
              tx?.customEndpointUrl,
          );
          if (!dirty.has('apiKey')) {
            const existingKey = tx?.groqApiKey || tx?.openaiApiKey || '';
            if (existingKey) {
              setOptionalApiKey(existingKey);
              savedApiKeyRef.current = existingKey;
            }
          }
        }
      } catch {
        // Non-fatal in standalone web preview.
      }

      try {
        const perm = await bridge?.app?.checkPermissions?.();
        if (!cancelled && perm) {
          setPermissions(perm);
          if (perm.microphone === 'granted') {
            setMicVerified(true);
          }
        }
      } catch {
        // Non-fatal.
      }

      if (effectiveWebMode && typeof fetch === 'function') {
        try {
          const res = await fetch('/api/installer/info');
          if (!cancelled && res.ok) {
            const data = (await res.json()) as Partial<InstallerInfo>;
            if (data && typeof data.filename === 'string') {
              setInstallerInfo({
                ...DEFAULT_INSTALLER_INFO,
                ...data,
              });
            }
          }
        } catch {
          // Keep default metadata if offline or in unit tests.
        }
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [effectiveWebMode]);

  // Poll macOS permissions while on Step 1 in Electron mode so toggling System Settings updates live
  useEffect(() => {
    if (step !== 'permissions' || effectiveWebMode) return;
    const bridge = getBridge();
    if (!bridge?.app?.checkPermissions) return;

    let cancelled = false;
    const checkNow = async () => {
      try {
        const perm = await bridge.app?.checkPermissions?.();
        if (!cancelled && perm) {
          setPermissions(perm);
          if (perm.microphone === 'granted') setMicVerified(true);
        }
      } catch {
        // Ignore poll errors.
      }
    };

    const poll = window.setInterval(() => {
      void checkNow();
    }, 600);
    const onFocus = () => {
      void checkNow();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.removeEventListener('focus', onFocus);
    };
  }, [effectiveWebMode, step]);

  // Enable native CGEvent test mode on Steps 2 & 3 so testing shortcuts/voice never triggers background injection
  useEffect(() => {
    if (step === 'shortcut' || step === 'test') {
      setNativeTestMode(true);
      return () => {
        setNativeTestMode(false);
      };
    }
    setRecordingCustom(false);
    setHeldTokens([]);
    setActiveMouseBtn(null);
    setIsHoldingTarget(false);
    return undefined;
  }, [step]);

  // Stop any running audio/simulation when leaving Step 3 or unmounting
  useEffect(() => {
    if (step !== 'test') {
      clearSimulationTimers();
      stopAudioHardware();
      if (notchPhaseRef.current === 'listening' || notchPhaseRef.current === 'checking') {
        updateNotchPhase('ready');
        setNotchBars([...IDLE_BARS]);
      }
    }
  }, [clearSimulationTimers, step, stopAudioHardware, updateNotchPhase]);

  useEffect(() => {
    return () => {
      clearSimulationTimers();
      stopAudioHardware();
      setNativeTestMode(false);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (previewCopyTimerRef.current !== null) window.clearTimeout(previewCopyTimerRef.current);
      if (mouseFlashTimerRef.current !== null) window.clearTimeout(mouseFlashTimerRef.current);
    };
  }, [clearSimulationTimers, stopAudioHardware]);

  const buildOnboardingRecord = useCallback(
    (overrides: Partial<OnboardingSettings> = {}): OnboardingSettings => ({
      completed: overrides.completed ?? false,
      completedAt: overrides.completedAt ?? null,
      lastStep: overrides.lastStep ?? step,
      skipped: overrides.skipped ?? false,
      account: stored?.account ?? null,
      macAppInstalled: overrides.macAppInstalled ?? !effectiveWebMode,
      micVerified: overrides.micVerified ?? micVerified,
      hotkeyVerified: overrides.hotkeyVerified ?? hotkeyVerified,
      mouseVerified: overrides.mouseVerified ?? mouseVerified,
      installerDownloaded: overrides.installerDownloaded ?? installerDownloaded,
      testWpm: overrides.testWpm ?? (testWpm > 0 ? testWpm : undefined),
      testedTranscript: overrides.testedTranscript ?? checkedResult?.cleanedText,
    }),
    [
      checkedResult?.cleanedText,
      effectiveWebMode,
      hotkeyVerified,
      installerDownloaded,
      micVerified,
      mouseVerified,
      step,
      stored?.account,
      testWpm,
    ],
  );

  const persistProgress = useCallback(
    (nextStep: ActiveOnboardingStepId, overrides: Partial<OnboardingSettings> = {}) => {
      const record = buildOnboardingRecord({ lastStep: nextStep, ...overrides });
      saveOnboardingState(record);
    },
    [buildOnboardingRecord],
  );

  const goToStep = useCallback(
    (target: ActiveOnboardingStepId) => {
      setCompletionError(null);
      setVoiceError(null);
      persistProgress(target);
      setStep(target);
    },
    [persistProgress],
  );

  // Step 1 handlers
  const handleAllowMicrophone = useCallback(async () => {
    setPermissionNote('');
    const bridge = getBridge();
    try {
      if (!effectiveWebMode && bridge?.app?.requestPermission) {
        const granted = await bridge.app.requestPermission('microphone');
        setPermissions((prev) => ({ ...prev, microphone: granted ? 'granted' : 'denied' }));
        if (granted) {
          setMicVerified(true);
        } else {
          // Main's requestPermission already opens System Settings via openSettingsIfDenied: true.
          setPermissionNote('Enable Open Flow in macOS Privacy & Security → Microphone.');
        }
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) {
          track.stop();
        }
        setPermissions((prev) => ({ ...prev, microphone: 'granted' }));
        setMicVerified(true);
        return;
      }

      setPermissions((prev) => ({ ...prev, microphone: 'granted' }));
      setMicVerified(true);
    } catch {
      setPermissions((prev) => ({ ...prev, microphone: 'denied' }));
      setPermissionNote('Browser blocked mic access. You can allow it in your browser bar or continue.');
    }
  }, [effectiveWebMode]);

  const handleAllowAccessibility = useCallback(async () => {
    if (effectiveWebMode) return;
    setPermissionNote('');
    const bridge = getBridge();
    try {
      if (bridge?.app?.requestPermission) {
        const granted = await bridge.app.requestPermission('accessibility');
        setPermissions((prev) => ({
          ...prev,
          accessibility: granted ? 'granted' : prev.accessibility,
        }));
        if (!granted) {
          // Do NOT also call openPermissionSettings('accessibility') here —
          // main's requestPermission('accessibility') already opens System Settings.
          setPermissionNote('Toggle Open Flow on in System Settings → Accessibility.');
        }
      }
    } catch {
      // Non-fatal.
    }
  }, [effectiveWebMode]);

  // Step 2: Device tab selection
  const handleSelectDeviceTab = useCallback(
    (tab: DeviceTabId) => {
      markDirty('deviceTab');
      setDeviceTab(tab);
      peakModifiersRef.current.clear();
      setRecordingCustom(false);
      setHeldTokens([]);
      setIsHoldingTarget(false);

      if (tab === 'mx-keys') {
        markDirty('hotkey');
        setKeyboardPreset('mx-keys');
        if (hotkey !== 'Control+Alt' && hotkey !== 'RightAlt') {
          setHotkey('Control+Alt');
          setHotkeyVerified(false);
        }
      } else if (tab === 'macbook') {
        markDirty('hotkey');
        setKeyboardPreset('macbook');
        if (hotkey !== 'Fn' && hotkey !== 'Alt+Space') {
          setHotkey('Fn');
          setHotkeyVerified(false);
        }
      } else if (tab === 'mx-mouse') {
        if (!mouseButton && !mouseClearedByUserRef.current) {
          markDirty('mouseButton');
          setMouseButton('Mouse4');
        }
      }
    },
    [hotkey, markDirty, mouseButton],
  );

  const handleSelectHotkeyPreset = useCallback(
    (presetValue: string, presetKind: KeyboardPreset) => {
      markDirty('hotkey');
      peakModifiersRef.current.clear();
      setKeyboardPreset(presetKind);
      setHotkey(presetValue);
      setHotkeyVerified(false);
      setRecordingCustom(false);
      setIsHoldingTarget(false);
    },
    [markDirty],
  );

  const handleToggleMouseTalk = useCallback(() => {
    markDirty('mouseButton');
    setMouseButton((prev) => {
      if (prev) {
        mouseClearedByUserRef.current = true;
        setMouseVerified(false);
        setActiveMouseBtn(null);
        return '';
      }
      mouseClearedByUserRef.current = false;
      return 'Mouse4';
    });
  }, [markDirty]);

  const handleClearMouseBindings = useCallback(() => {
    markDirty('mouseButton');
    markDirty('mouseSendButton');
    mouseClearedByUserRef.current = true;
    setMouseButton('');
    setMouseSendButton('');
    setMouseVerified(false);
    setMouse5Verified(false);
    setActiveMouseBtn(null);
  }, [markDirty]);

  const handleToggleMouseSend = useCallback(() => {
    markDirty('mouseSendButton');
    setMouseSendButton((prev) => (prev ? '' : 'Mouse5'));
  }, [markDirty]);

  const flashMouseButton = useCallback((btn: 'Mouse4' | 'Mouse5') => {
    setActiveMouseBtn(btn);
    if (btn === 'Mouse4') {
      markDirty('mouseButton');
      mouseClearedByUserRef.current = false;
      if (!mouseButton) setMouseButton('Mouse4');
      setMouseVerified(true);
    } else if (btn === 'Mouse5') {
      setMouse5Verified(true);
    }
    if (mouseFlashTimerRef.current !== null) {
      window.clearTimeout(mouseFlashTimerRef.current);
    }
    mouseFlashTimerRef.current = window.setTimeout(() => {
      setActiveMouseBtn(null);
    }, 360);
  }, [markDirty, mouseButton]);

  // Step 2: Live DOM keyboard + mouse listeners AND Native CGEvent input stream
  useEffect(() => {
    if (step !== 'shortcut') return;

    const cancelCustomRecording = () => {
      peakModifiersRef.current.clear();
      setHeldTokens([]);
      setRecordingCustom(false);
    };

    const commitRecordedShortcut = (rawCombo: string) => {
      const normalized = normalizeTriggerToken(rawCombo);
      if (!normalized || normalized === 'Escape') {
        cancelCustomRecording();
        return;
      }
      peakModifiersRef.current.clear();
      setHeldTokens([]);
      markDirty('hotkey');
      if (normalized === 'Control+Alt' || normalized === 'RightAlt') {
        setKeyboardPreset('mx-keys');
        setDeviceTab('mx-keys');
      } else if (normalized === 'Fn' || normalized === 'Alt+Space') {
        setKeyboardPreset('macbook');
        setDeviceTab('macbook');
      } else {
        setKeyboardPreset('custom');
        setDeviceTab((prev) => (prev === 'mx-mouse' ? 'mx-keys' : prev));
      }
      setHotkey(normalized);
      setHotkeyVerified(true);
      setRecordingCustom(false);
    };

    const applyDetectedNativeTrigger = (evt: NativeInputEvent) => {
      const trigger = normalizeTriggerToken(evt.trigger || '');
      const heldNorm = Array.isArray(evt.held)
        ? evt.held.map(normalizeTriggerToken).filter(Boolean)
        : [];

      if (recordingCustom) {
        if (trigger === 'Escape' || heldNorm.includes('Escape') || evt.keyCode === 53) {
          cancelCustomRecording();
          return;
        }
        if (evt.kind === 'mouse' || isMouseTrigger(trigger)) {
          if (evt.action === 'down' && trigger) {
            peakModifiersRef.current.clear();
            mouseClearedByUserRef.current = false;
            markDirty('mouseButton');
            setMouseButton(trigger);
            setDeviceTab('mx-mouse');
            setMouseVerified(true);
            setActiveMouseBtn(trigger);
            setRecordingCustom(false);
          }
          return;
        }

        if (evt.action === 'down') {
          const rawTokens =
            heldNorm.length > 0
              ? heldNorm
              : trigger
                ? trigger.split('+').map(normalizeTriggerToken).filter(Boolean)
                : [];
          if (rawTokens.includes('Escape')) {
            cancelCustomRecording();
            return;
          }

          const nonModifiers: string[] = [];
          for (const tok of rawTokens) {
            if (MODIFIER_TOKENS.has(tok)) {
              peakModifiersRef.current.add(tok);
            } else if (tok) {
              nonModifiers.push(tok);
            }
          }

          if (nonModifiers.length > 0) {
            const modPrefix =
              peakModifiersRef.current.size > 0
                ? canonicalizeModifierCombo(peakModifiersRef.current)
                : '';
            const combo = modPrefix ? `${modPrefix}+${nonModifiers[0]}` : nonModifiers[0];
            commitRecordedShortcut(combo);
          } else {
            setHeldTokens(Array.from(peakModifiersRef.current));
          }
          return;
        }

        // action === 'up': commit accumulated modifier chord/single modifier on release
        if (peakModifiersRef.current.size > 0) {
          const combo = canonicalizeModifierCombo(peakModifiersRef.current);
          commitRecordedShortcut(combo);
        } else {
          setHeldTokens(heldNorm);
        }
        return;
      }

      if (evt.kind === 'mouse' || isMouseTrigger(trigger)) {
        if (evt.action === 'down') {
          setActiveMouseBtn(trigger);
          const targetMouse = normalizeTriggerToken(mouseButton || 'Mouse4');
          if (trigger === targetMouse || (trigger === 'Mouse4' && (mouseButton || deviceTab === 'mx-mouse'))) {
            mouseClearedByUserRef.current = false;
            setMouseVerified(true);
            if (!mouseButton) {
              markDirty('mouseButton');
              setMouseButton(trigger);
            }
          }
          if (trigger === 'Mouse5') {
            setMouse5Verified(true);
          }
        } else {
          setActiveMouseBtn(null);
        }
        return;
      }

      // Keyboard native event
      if (evt.action === 'down') {
        setHeldTokens(heldNorm.length > 0 ? heldNorm : trigger ? [trigger] : []);
        if (doesNativeDownMatchTarget(evt, hotkey)) {
          setIsHoldingTarget(true);
          setHotkeyVerified(true);
        }
      } else {
        setHeldTokens(heldNorm);
        setIsHoldingTarget(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (recordingCustom) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape' || event.code === 'Escape') {
          cancelCustomRecording();
          return;
        }
        if (event.ctrlKey || event.key === 'Control') {
          peakModifiersRef.current.add(event.code === 'ControlRight' ? 'RightControl' : 'Control');
        }
        if (event.altKey || event.key === 'Alt') {
          peakModifiersRef.current.add(event.code === 'AltRight' ? 'RightAlt' : 'Alt');
        }
        if (event.metaKey || event.key === 'Meta') {
          peakModifiersRef.current.add(event.code === 'MetaRight' ? 'RightCommand' : 'CommandOrControl');
        }
        if (event.shiftKey || event.key === 'Shift') {
          peakModifiersRef.current.add(event.code === 'ShiftRight' ? 'RightShift' : 'Shift');
        }
        if (event.key === 'Fn' || event.code === 'Fn') {
          peakModifiersRef.current.add('Fn');
        }

        // Do NOT commit on modifier down; wait for non-modifier key down OR modifier release
        if (
          ['Meta', 'Control', 'Alt', 'Shift', 'Fn'].includes(event.key) ||
          event.code === 'Fn'
        ) {
          setHeldTokens(Array.from(peakModifiersRef.current));
          return;
        }

        const keyName =
          event.code === 'Space' || event.key === ' '
            ? 'Space'
            : event.key.length === 1
              ? event.key.toUpperCase()
              : event.key;
        const modPrefix =
          peakModifiersRef.current.size > 0
            ? canonicalizeModifierCombo(peakModifiersRef.current)
            : '';
        commitRecordedShortcut(modPrefix ? `${modPrefix}+${keyName}` : keyName);
        return;
      }

      // Live testing mode (DOM keyboard)
      const active: string[] = [];
      if (event.ctrlKey) active.push('Control');
      if (event.altKey) active.push(event.code === 'AltRight' ? 'RightAlt' : 'Alt');
      if (event.metaKey) active.push('CommandOrControl');
      if (event.shiftKey) active.push('Shift');
      if (event.code === 'Space' || event.key === ' ') active.push('Space');
      else if (event.key === 'Fn' || event.code === 'Fn') active.push('Fn');
      else if (!['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) {
        active.push(event.key.length === 1 ? event.key.toUpperCase() : event.key);
      }
      setHeldTokens(active);

      if (doesKeyboardEventMatchShortcut(event, hotkey)) {
        event.preventDefault();
        setIsHoldingTarget(true);
        setHotkeyVerified(true);
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (recordingCustom) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape' || event.code === 'Escape') {
          cancelCustomRecording();
          return;
        }
        if (peakModifiersRef.current.size > 0) {
          commitRecordedShortcut(canonicalizeModifierCombo(peakModifiersRef.current));
        }
        return;
      }
      setHeldTokens([]);
      setIsHoldingTarget(false);
    };

    const handleMouseDown = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped) return;
      // Prevent Electron / Browser Back-Forward history navigation on Mouse 4 / Mouse 5!
      event.preventDefault();
      event.stopPropagation();

      if (recordingCustom) {
        peakModifiersRef.current.clear();
        mouseClearedByUserRef.current = false;
        markDirty('mouseButton');
        setMouseButton(mapped);
        setDeviceTab('mx-mouse');
        setMouseVerified(true);
        setActiveMouseBtn(mapped);
        setRecordingCustom(false);
        return;
      }

      setActiveMouseBtn(mapped);
      if (
        (mapped === 'Mouse4' && (mouseButton || deviceTab === 'mx-mouse')) ||
        (mouseButton && mapped === normalizeTriggerToken(mouseButton))
      ) {
        mouseClearedByUserRef.current = false;
        setMouseVerified(true);
        if (!mouseButton) {
          markDirty('mouseButton');
          setMouseButton(mapped);
        }
      } else if (mapped === 'Mouse5') {
        setMouse5Verified(true);
      }
    };

    const handleMouseUp = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped) return;
      event.preventDefault();
      event.stopPropagation();
      setActiveMouseBtn(null);
    };

    const handleAuxClick = (event: MouseEvent) => {
      if (mapDomMouseButton(event.button)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('mousedown', handleMouseDown, true);
    window.addEventListener('mouseup', handleMouseUp, true);
    window.addEventListener('auxclick', handleAuxClick, true);

    // Subscribe to native Swift CGEvent stream in Electron
    let unsubNative: Unsubscribe | undefined;
    const bridge = getBridge();
    try {
      if (typeof bridge?.events?.onNativeInput === 'function') {
        unsubNative = bridge.events.onNativeInput(applyDetectedNativeTrigger);
      } else if (typeof bridge?.on === 'function') {
        unsubNative = bridge.on(IPC_CHANNELS.EVENT_NATIVE_INPUT, (payload) => {
          if (isRecord(payload)) {
            applyDetectedNativeTrigger(payload as unknown as NativeInputEvent);
          }
        });
      }
    } catch {
      // Ignore if native input IPC channel is unavailable in web mode.
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('mousedown', handleMouseDown, true);
      window.removeEventListener('mouseup', handleMouseUp, true);
      window.removeEventListener('auxclick', handleAuxClick, true);
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, [deviceTab, hotkey, markDirty, mouseButton, recordingCustom, step]);

  // Step 3: Overlay Position Toggle (persists immediately to settings.general)
  const handleSelectOverlayPosition = useCallback(
    (pos: OverlayPosition) => {
      markDirty('overlayPosition');
      setOverlayPosition(pos);
      const bridge = getBridge();
      if (bridge?.settings?.update) {
        const patch = {
          general: {
            overlayPosition: pos,
            notchStyle: pos === 'top' ? 'notch' : 'pill',
            overlayAlwaysVisible: true,
          },
        } as unknown as PartialSettings;
        void Promise.resolve(bridge.settings.update(patch)).catch(() => undefined);
      }
    },
    [markDirty],
  );

  // Step 3: Persist optional OpenAI / Groq key immediately in Electron before transcribing
  const persistOptionalApiKeyIfNeeded = useCallback(async (): Promise<boolean> => {
    const trimmedKey = optionalApiKey.trim();
    const patch = buildApiKeySettingsPatch(trimmedKey);
    if (!patch) return false;
    if (savedApiKeyRef.current === trimmedKey) return true;

    if (!effectiveWebMode) {
      const bridge = getBridge();
      if (bridge?.settings?.update) {
        try {
          await bridge.settings.update(patch);
          savedApiKeyRef.current = trimmedKey;
          hasElectronSttConfigRef.current = true;
          setApiKeySavedNotice(trimmedKey.startsWith('gsk_') ? 'Groq key saved ✓' : 'OpenAI key saved ✓');
          setVoiceError(null);
          return true;
        } catch {
          return false;
        }
      }
    }
    return true;
  }, [effectiveWebMode, optionalApiKey]);

  // Step 3: Finalize captured speech through checking animation & text checker
  const finalizeVoiceTest = useCallback(
    async (
      rawSpoken: string,
      elapsedMs: number,
      audioBlob: Blob | null,
      extra?: {
        preformattedText?: string;
        reportedWpm?: number;
        nativeError?: string | null;
      },
    ) => {
      updateNotchPhase('checking');
      const startCheck = Date.now();

      let transcript = rawSpoken.trim();
      let transcribeErrorCode: string | null = null;
      let transcribeErrorMessage: string | null = extra?.nativeError ?? null;

      // Web mode ONLY: if no browser speech text yet and we have an audio recording, try /api/transcribe.
      // NEVER call fetch('/api/transcribe') in Electron (file:// protocol!).
      if (
        effectiveWebMode &&
        !transcript &&
        audioBlob &&
        audioBlob.size > 0 &&
        typeof fetch === 'function'
      ) {
        try {
          const trimmedKey = optionalApiKey.trim();
          const provider = trimmedKey.startsWith('gsk_')
            ? 'groq'
            : trimmedKey.startsWith('sk-')
              ? 'openai'
              : 'groq';
          const form = new FormData();
          form.append('file', audioBlob, 'voice-test.webm');
          form.append('provider', provider);
          const headers: Record<string, string> = {};
          if (trimmedKey) {
            headers[provider === 'groq' ? 'X-Groq-API-Key' : 'X-OpenAI-API-Key'] = trimmedKey;
          }
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers,
            body: form,
          });
          if (res.ok) {
            const payload = (await res.json()) as { text?: string };
            if (typeof payload.text === 'string' && payload.text.trim()) {
              transcript = payload.text.trim();
            }
          } else {
            try {
              const errPayload = (await res.json()) as {
                error?: { code?: string; message?: string };
              };
              transcribeErrorCode =
                errPayload?.error?.code ?? (res.status === 401 ? 'MISSING_API_KEY' : null);
              transcribeErrorMessage = errPayload?.error?.message ?? null;
            } catch {
              if (res.status === 401) {
                transcribeErrorCode = 'MISSING_API_KEY';
              }
            }
          }
        } catch {
          // Fall back gracefully below.
        }
      }

      // Ensure the checking spinner is visible for at least 600ms so the user clearly sees text checking
      const remaining = Math.max(0, 620 - (Date.now() - startCheck));
      if (remaining > 0) {
        await new Promise<void>((resolve) => {
          const id = window.setTimeout(resolve, remaining);
          simTimersRef.current.push(id);
        });
      }

      if (!transcript) {
        updateNotchPhase('ready');
        setNotchBars([...IDLE_BARS]);

        const hasKey = Boolean(optionalApiKey.trim()) || hasElectronSttConfigRef.current;
        const looksLikeMissingKey =
          transcribeErrorCode === 'MISSING_API_KEY' ||
          (typeof transcribeErrorMessage === 'string' &&
            /api key|missing.*key|not configured|invalid_config|unauthorized/i.test(
              transcribeErrorMessage,
            )) ||
          (!effectiveWebMode && !hasKey);

        if (looksLikeMissingKey) {
          setShowApiKeyField(true);
          setVoiceError(
            effectiveWebMode
              ? 'Server transcription requires an OpenAI or Groq API key — paste one below, speak in Chrome Web Speech, or click "Simulate Voice Test".'
              : 'Add an OpenAI or Groq API key below to test live transcription on Mac (it saves right away), or click "Simulate Voice Test".',
          );
          return;
        }

        if (transcribeErrorMessage) {
          setVoiceError(
            `${transcribeErrorMessage} — try again or click "Simulate Voice Test" below.`,
          );
          return;
        }

        setVoiceError(
          'No words were heard — try speaking again or click "Simulate Voice Test" below.',
        );
        return;
      }

      const checked = cleanAndCheckTranscript(transcript);
      const result: CheckedTranscriptResult =
        extra?.preformattedText && extra.preformattedText.trim()
          ? {
              rawText: transcript,
              cleanedText: extra.preformattedText.trim(),
              fixes: checked.fixes.length > 0 ? checked.fixes : ['Cleaned & formatted'],
              changed: extra.preformattedText.trim() !== transcript,
            }
          : checked;

      const wordCount = Math.max(1, result.cleanedText.split(/\s+/).filter(Boolean).length);
      const durationMinutes = Math.max(elapsedMs, 1800) / 60_000;
      const computedWpm =
        extra?.reportedWpm && extra.reportedWpm > 0
          ? extra.reportedWpm
          : Math.min(240, Math.max(92, Math.round(wordCount / durationMinutes)));

      setCheckedResult(result);
      setLiveTranscript(result.cleanedText);
      setTestWpm(computedWpm);
      setMicVerified(true);
      updateNotchPhase('checked');
      setNotchBars([...IDLE_BARS]);
      persistProgress('test', {
        micVerified: true,
        testWpm: computedWpm,
        testedTranscript: result.cleanedText,
      });
    },
    [effectiveWebMode, optionalApiKey, persistProgress, updateNotchPhase],
  );

  const stopLiveVoiceTest = useCallback(() => {
    if (notchPhaseRef.current !== 'listening') return;
    startedByHoldRef.current = false;
    const elapsedMs = Math.max(1200, Date.now() - listenStartRef.current);
    const spokenSoFar = capturedSpeechRef.current;

    if (!effectiveWebMode || usingNativeDictationRef.current) {
      usingNativeDictationRef.current = false;
      const bridge = getBridge();
      // Keep native error listener alive until dictation.stop() settles so STT errors aren't missed.
      stopAudioHardware({ keepNativeListeners: true });
      updateNotchPhase('checking');
      if (bridge?.dictation?.stop) {
        void Promise.resolve(bridge.dictation.stop())
          .then((item) => {
            const nativeRaw =
              item && typeof item.rawText === 'string' ? item.rawText.trim() : '';
            const nativeFormatted =
              item && typeof item.formattedText === 'string' ? item.formattedText.trim() : '';
            const nativeErr =
              (item && typeof item.error === 'string' && item.error.trim()) ||
              nativeDictationErrorRef.current ||
              null;
            cleanupNativeDictationListeners();
            void finalizeVoiceTest(nativeRaw || nativeFormatted || spokenSoFar, elapsedMs, null, {
              preformattedText:
                nativeFormatted && nativeFormatted !== nativeRaw ? nativeFormatted : undefined,
              reportedWpm:
                item && typeof item.wpm === 'number' && item.wpm > 0 ? item.wpm : undefined,
              nativeError: nativeErr,
            });
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : nativeDictationErrorRef.current;
            cleanupNativeDictationListeners();
            void finalizeVoiceTest(spokenSoFar, elapsedMs, null, {
              nativeError: msg || null,
            });
          });
        return;
      }
      cleanupNativeDictationListeners();
      void finalizeVoiceTest(spokenSoFar, elapsedMs, null, {
        nativeError: nativeDictationErrorRef.current,
      });
      return;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      const finalizeFromRecorder = () => {
        const blob =
          recordedChunksRef.current.length > 0
            ? new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
            : null;
        recordedChunksRef.current = [];
        stopAudioHardware();
        void finalizeVoiceTest(capturedSpeechRef.current || spokenSoFar, elapsedMs, blob);
      };
      recorder.onstop = finalizeFromRecorder;
      try {
        recorder.stop();
        return;
      } catch {
        // Fall through to direct stop.
      }
    }

    stopAudioHardware();
    void finalizeVoiceTest(spokenSoFar, elapsedMs, null);
  }, [
    cleanupNativeDictationListeners,
    effectiveWebMode,
    finalizeVoiceTest,
    stopAudioHardware,
    updateNotchPhase,
  ]);

  const startLiveVoiceTest = useCallback(async () => {
    if (notchPhaseRef.current === 'listening') {
      stopLiveVoiceTest();
      return;
    }
    if (notchPhaseRef.current === 'checking') return;

    clearSimulationTimers();
    stopAudioHardware();
    setVoiceError(null);
    setCheckedResult(null);
    setLiveTranscript('');
    capturedSpeechRef.current = '';
    recordedChunksRef.current = [];
    nativeDictationErrorRef.current = null;
    receivedNativeAudioLevelRef.current = false;
    listenStartRef.current = Date.now();
    setListenSeconds(0);
    updateNotchPhase('listening');

    listenTimerRef.current = window.setInterval(() => {
      setListenSeconds(Math.max(0, Math.floor((Date.now() - listenStartRef.current) / 1000)));
    }, 250);

    // Electron Desktop Mode: ALWAYS use real Electron IPC dictation bridge (never webkitSpeechRecognition or /api/transcribe!)
    if (!effectiveWebMode) {
      // Save optional OpenAI/Groq API key immediately via settings.update before transcribing
      if (optionalApiKey.trim()) {
        await persistOptionalApiKeyIfNeeded();
        if (getNotchPhase() !== 'listening') {
          return;
        }
      }

      const bridge = getBridge();
      try {
        if (typeof bridge?.events?.onPartialTranscript === 'function') {
          nativeDictationUnsubsRef.current.push(
            bridge.events.onPartialTranscript((payload) => {
              const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
              if (text) {
                capturedSpeechRef.current = text;
                setLiveTranscript(text);
              }
            }),
          );
        }
        if (typeof bridge?.events?.onAudioLevel === 'function') {
          nativeDictationUnsubsRef.current.push(
            bridge.events.onAudioLevel((payload) => {
              if (notchPhaseRef.current !== 'listening') return;
              receivedNativeAudioLevelRef.current = true;
              if (Array.isArray(payload?.bands) && payload.bands.length >= BELL_CURVE_WEIGHTS.length) {
                setNotchBars(
                  BELL_CURVE_WEIGHTS.map((weight, idx) =>
                    Math.max(0.16, Math.min(1, 0.16 + (payload.bands?.[idx] ?? 0) * 0.84 * weight)),
                  ),
                );
              } else if (typeof payload?.level === 'number') {
                const lvl = Math.max(0, Math.min(1, payload.level * 1.4));
                setNotchBars(
                  BELL_CURVE_WEIGHTS.map((weight) =>
                    Math.max(0.16, Math.min(1, 0.16 + lvl * 0.84 * weight)),
                  ),
                );
              }
            }),
          );
        }
        if (typeof bridge?.events?.onError === 'function') {
          nativeDictationUnsubsRef.current.push(
            bridge.events.onError((err) => {
              if (err && typeof err.message === 'string' && err.message.trim()) {
                nativeDictationErrorRef.current = err.message.trim();
              } else if (err && typeof err.code === 'string') {
                nativeDictationErrorRef.current = err.code;
              }
            }),
          );
        } else if (typeof bridge?.on === 'function') {
          nativeDictationUnsubsRef.current.push(
            bridge.on(IPC_CHANNELS.EVENT_ERROR, (payload) => {
              if (isRecord(payload) && typeof payload.message === 'string' && payload.message.trim()) {
                nativeDictationErrorRef.current = payload.message.trim();
              }
            }),
          );
        }
      } catch {
        // Non-fatal if optional event channels aren't mocked.
      }

      // Smooth wave animation until real native audio-level events arrive
      let stepTick = 0;
      const animId = window.setInterval(() => {
        if (notchPhaseRef.current !== 'listening' || receivedNativeAudioLevelRef.current) return;
        stepTick += 1;
        setNotchBars(
          BELL_CURVE_WEIGHTS.map((weight, idx) => {
            const wave = 0.45 + 0.55 * Math.abs(Math.sin(stepTick * 0.42 + idx * 0.55));
            return Math.max(0.18, Math.min(1, wave * weight));
          }),
        );
      }, 95);
      simTimersRef.current.push(animId);

      if (bridge?.dictation?.start) {
        usingNativeDictationRef.current = true;
        void Promise.resolve(bridge.dictation.start({ mode: 'hold' })).catch((err: unknown) => {
          usingNativeDictationRef.current = false;
          if (err instanceof Error && err.message) {
            nativeDictationErrorRef.current = err.message;
          }
        });
      }
      return;
    }

    // Web Mode: Real microphone + WebAudio analyser driving the 10-bar bell-curve notch
    let micStarted = false;
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (getNotchPhase() !== 'listening') {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        mediaStreamRef.current = stream;
        micStarted = true;
        setPermissions((prev) => ({ ...prev, microphone: 'granted' }));
        setMicVerified(true);

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);
          audioContextRef.current = ctx;
          analyserRef.current = analyser;

          const bins = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!analyserRef.current || notchPhaseRef.current !== 'listening') return;
            analyserRef.current.getByteFrequencyData(bins);
            const nextBars = BELL_CURVE_WEIGHTS.map((weight, idx) => {
              const binIdx = Math.min(bins.length - 1, idx + 1);
              const rawNorm = (bins[binIdx] ?? 0) / 255;
              const boosted = Math.min(1, rawNorm * 1.45);
              return Math.max(0.16, Math.min(1, 0.16 + boosted * 0.84 * weight));
            });
            setNotchBars(nextBars);
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        }

        if (typeof MediaRecorder !== 'undefined') {
          try {
            const recorder = new MediaRecorder(stream);
            recorder.ondataavailable = (evt) => {
              if (evt.data && evt.data.size > 0) {
                recordedChunksRef.current.push(evt.data);
              }
            };
            recorder.start(250);
            mediaRecorderRef.current = recorder;
          } catch {
            // MediaRecorder optional.
          }
        }
      } catch {
        setVoiceError(
          'Microphone unavailable in this browser — click "Simulate Voice Test" to preview the notch.',
        );
      }
    }

    // Fallback smooth wave animation if AnalyserNode wasn't created
    if (!analyserRef.current) {
      let stepTick = 0;
      const animId = window.setInterval(() => {
        if (notchPhaseRef.current !== 'listening') return;
        stepTick += 1;
        setNotchBars(
          BELL_CURVE_WEIGHTS.map((weight, idx) => {
            const wave = 0.45 + 0.55 * Math.abs(Math.sin(stepTick * 0.42 + idx * 0.55));
            return Math.max(0.18, Math.min(1, wave * weight));
          }),
        );
      }, 95);
      simTimersRef.current.push(animId);
    }

    // Web Mode: Real-time browser SpeechRecognition with proper space-joining
    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor && micStarted) {
      try {
        const recognition = new SpeechCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          const segments: string[] = [];
          for (let i = 0; i < event.results.length; i += 1) {
            const seg = (event.results[i]?.[0]?.transcript ?? '').trim();
            if (seg) segments.push(seg);
          }
          const trimmed = segments.join(' ').replace(/\s{2,}/g, ' ').trim();
          if (trimmed) {
            capturedSpeechRef.current = trimmed;
            setLiveTranscript(trimmed);
          }
        };
        recognition.onerror = () => {
          // Keep audio recorder running even if SpeechRecognition errors.
        };
        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        // Ignore SpeechRecognition start failures.
      }
    }
  }, [
    clearSimulationTimers,
    effectiveWebMode,
    getNotchPhase,
    optionalApiKey,
    persistOptionalApiKeyIfNeeded,
    stopAudioHardware,
    stopLiveVoiceTest,
    updateNotchPhase,
  ]);

  // Step 3: "Hold or Click to Speak" dual press-and-hold (>= 260ms) + tap-toggle handlers
  const handleSpeakPointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (notchPhaseRef.current === 'checking') return;

      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // Ignore where pointer capture is unavailable (e.g. jsdom).
      }

      if (notchPhaseRef.current !== 'listening') {
        speakPointerDownAtRef.current = Date.now();
        speakStartedOnDownRef.current = true;
        void startLiveVoiceTest();
      } else {
        speakPointerDownAtRef.current = Date.now();
        speakStartedOnDownRef.current = false;
      }
    },
    [startLiveVoiceTest],
  );

  const handleSpeakPointerUp = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      try {
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore.
      }

      const downAt = speakPointerDownAtRef.current;
      if (downAt === null) return;
      const startedOnDown = speakStartedOnDownRef.current;
      speakPointerDownAtRef.current = null;
      speakStartedOnDownRef.current = false;
      suppressSpeakClickAtRef.current = Date.now();

      const heldMs = Date.now() - downAt;
      if (startedOnDown) {
        if (heldMs >= HOLD_SPEAK_THRESHOLD_MS && notchPhaseRef.current === 'listening') {
          stopLiveVoiceTest();
        }
      } else if (notchPhaseRef.current === 'listening') {
        stopLiveVoiceTest();
      }
    },
    [stopLiveVoiceTest],
  );

  const handleSpeakPointerCancel = useCallback(() => {
    const downAt = speakPointerDownAtRef.current;
    const startedOnDown = speakStartedOnDownRef.current;
    speakPointerDownAtRef.current = null;
    speakStartedOnDownRef.current = false;
    suppressSpeakClickAtRef.current = null;
    if (
      startedOnDown &&
      downAt !== null &&
      Date.now() - downAt >= HOLD_SPEAK_THRESHOLD_MS &&
      notchPhaseRef.current === 'listening'
    ) {
      stopLiveVoiceTest();
    }
  }, [stopLiveVoiceTest]);

  const handleSpeakClick = useCallback(() => {
    if (suppressSpeakClickAtRef.current !== null) {
      const delta = Date.now() - suppressSpeakClickAtRef.current;
      suppressSpeakClickAtRef.current = null;
      if (delta >= 0 && delta < 80) {
        return;
      }
    }
    if (notchPhaseRef.current === 'checking') return;
    if (notchPhaseRef.current === 'listening') {
      stopLiveVoiceTest();
    } else {
      void startLiveVoiceTest();
    }
  }, [startLiveVoiceTest, stopLiveVoiceTest]);

  // Step 3: 1-click Simulate Voice Test (works without a mic or in headless staging tests)
  const handleSimulateVoiceTest = useCallback(() => {
    clearSimulationTimers();
    stopAudioHardware();
    isSimulatingRef.current = true;
    setVoiceError(null);
    setCheckedResult(null);
    setLiveTranscript('');
    setListenSeconds(0);
    updateNotchPhase('listening');

    const words = VOICE_TEST_PROMPT.split(' ');
    let tick = 0;

    const waveId = window.setInterval(() => {
      tick += 1;
      setNotchBars(
        BELL_CURVE_WEIGHTS.map((weight, idx) => {
          const wave = 0.35 + 0.65 * Math.abs(Math.sin(tick * 0.55 + idx * 0.62));
          return Math.max(0.18, Math.min(1, wave * weight));
        }),
      );
      const revealedCount = Math.min(words.length, Math.ceil((tick / 12) * words.length));
      setLiveTranscript(words.slice(0, revealedCount).join(' '));
      setListenSeconds(Math.floor((tick * 110) / 1000));
    }, 110);
    simTimersRef.current.push(waveId);

    const checkId = window.setTimeout(() => {
      window.clearInterval(waveId);
      updateNotchPhase('checking');
      setLiveTranscript(VOICE_TEST_PROMPT);

      const doneId = window.setTimeout(() => {
        isSimulatingRef.current = false;
        const result = cleanAndCheckTranscript(VOICE_TEST_PROMPT);
        const wpm = 152;
        setCheckedResult(result);
        setLiveTranscript(result.cleanedText);
        setTestWpm(wpm);
        setMicVerified(true);
        updateNotchPhase('checked');
        setNotchBars([...IDLE_BARS]);
        persistProgress('test', {
          micVerified: true,
          testWpm: wpm,
          testedTranscript: result.cleanedText,
        });
      }, 720);
      simTimersRef.current.push(doneId);
    }, 1400);
    simTimersRef.current.push(checkId);
  }, [clearSimulationTimers, persistProgress, stopAudioHardware, updateNotchPhase]);

  const handleCancelVoiceTest = useCallback(() => {
    clearSimulationTimers();
    stopAudioHardware();
    startedByHoldRef.current = false;
    setLiveTranscript('');
    setListenSeconds(0);
    setNotchBars([...IDLE_BARS]);
    updateNotchPhase('ready');
  }, [clearSimulationTimers, stopAudioHardware, updateNotchPhase]);

  const handleFinishVoiceTest = useCallback(() => {
    if (notchPhaseRef.current !== 'listening') return;
    if (isSimulatingRef.current) {
      clearSimulationTimers();
      updateNotchPhase('checking');
      setLiveTranscript(VOICE_TEST_PROMPT);
      const doneId = window.setTimeout(() => {
        const result = cleanAndCheckTranscript(VOICE_TEST_PROMPT);
        const wpm = 152;
        setCheckedResult(result);
        setLiveTranscript(result.cleanedText);
        setTestWpm(wpm);
        setMicVerified(true);
        updateNotchPhase('checked');
        setNotchBars([...IDLE_BARS]);
        persistProgress('test', {
          micVerified: true,
          testWpm: wpm,
          testedTranscript: result.cleanedText,
        });
      }, 640);
      simTimersRef.current.push(doneId);
      return;
    }
    stopLiveVoiceTest();
  }, [clearSimulationTimers, persistProgress, stopLiveVoiceTest, updateNotchPhase]);

  const handleCopyPreview = useCallback(async () => {
    const text = checkedResult?.cleanedText;
    if (!text) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
    setCopiedPreview(true);
    if (previewCopyTimerRef.current !== null) {
      window.clearTimeout(previewCopyTimerRef.current);
    }
    previewCopyTimerRef.current = window.setTimeout(() => setCopiedPreview(false), 1800);
  }, [checkedResult?.cleanedText]);

  // Step 3: Allow holding/pressing chosen shortcut or Mouse 4 right on the Test step!
  useEffect(() => {
    if (step !== 'test') return;

    const isTextInputFocused = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      return (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTextInputFocused(event.target)) return;
      if (event.repeat) return;
      if (doesKeyboardEventMatchShortcut(event, hotkey)) {
        event.preventDefault();
        if (notchPhaseRef.current !== 'listening') {
          startedByHoldRef.current = true;
          void startLiveVoiceTest();
        }
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (isTextInputFocused(event.target)) return;
      if (notchPhaseRef.current === 'listening' && startedByHoldRef.current) {
        const keyNorm = normalizeTriggerToken(hotkey);
        const releasedTarget =
          (keyNorm === 'Control+Alt' && (!event.ctrlKey || !event.altKey)) ||
          (keyNorm === 'RightAlt' && event.code === 'AltRight') ||
          (keyNorm === 'Alt+Space' && (event.code === 'Space' || !event.altKey)) ||
          (keyNorm === 'Fn' && (event.key === 'Fn' || event.code === 'Fn')) ||
          !doesKeyboardEventMatchShortcut(event, hotkey);
        if (releasedTarget) {
          stopLiveVoiceTest();
        }
      }
    };

    const onMouseDown = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped || !mouseButton) return;
      if (mapped === normalizeTriggerToken(mouseButton)) {
        event.preventDefault();
        if (notchPhaseRef.current !== 'listening') {
          startedByHoldRef.current = true;
          void startLiveVoiceTest();
        }
      }
    };

    const onMouseUp = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped || !mouseButton) return;
      if (mapped === normalizeTriggerToken(mouseButton)) {
        event.preventDefault();
        if (notchPhaseRef.current === 'listening') {
          stopLiveVoiceTest();
        }
      }
    };

    const onAuxClick = (event: MouseEvent) => {
      if (mapDomMouseButton(event.button)) {
        event.preventDefault();
      }
    };

    const onNative = (evt: NativeInputEvent) => {
      const targetKey = normalizeTriggerToken(hotkey);
      const targetMouse = normalizeTriggerToken(mouseButton);

      if (evt.action === 'down') {
        const downMatched =
          (targetKey && doesNativeDownMatchTarget(evt, targetKey)) ||
          (targetMouse && doesNativeDownMatchTarget(evt, targetMouse));
        if (
          downMatched &&
          notchPhaseRef.current !== 'listening' &&
          notchPhaseRef.current !== 'checking'
        ) {
          startedByHoldRef.current = true;
          void startLiveVoiceTest();
        }
        return;
      }

      // action === 'up': release ANY constituent key of the chosen shortcut (or target mouse button) stops & checks!
      if (notchPhaseRef.current === 'listening') {
        const upReleased =
          (targetKey && doesNativeUpReleaseTarget(evt, targetKey)) ||
          (targetMouse && doesNativeUpReleaseTarget(evt, targetMouse));
        if (upReleased) {
          stopLiveVoiceTest();
        }
      }
    };

    let unsubNative: Unsubscribe | undefined;
    const bridge = getBridge();
    try {
      if (typeof bridge?.events?.onNativeInput === 'function') {
        unsubNative = bridge.events.onNativeInput(onNative);
      } else if (typeof bridge?.on === 'function') {
        unsubNative = bridge.on(IPC_CHANNELS.EVENT_NATIVE_INPUT, (payload) => {
          if (isRecord(payload)) onNative(payload as unknown as NativeInputEvent);
        });
      }
    } catch {
      // Ignore in web mode.
    }

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('mouseup', onMouseUp, true);
    window.addEventListener('auxclick', onAuxClick, true);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('mouseup', onMouseUp, true);
      window.removeEventListener('auxclick', onAuxClick, true);
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, [hotkey, mouseButton, startLiveVoiceTest, step, stopLiveVoiceTest]);

  // Step 4: Download & Complete Setup
  const primaryDownloadHref = installerInfo.remoteUrl || installerInfo.downloadUrl || '/download/mac';
  const originUrl = useMemo(() => {
    if (
      typeof window !== 'undefined' &&
      window.location?.origin &&
      window.location.origin !== 'null'
    ) {
      return window.location.origin;
    }
    return 'http://localhost:4173';
  }, []);

  const terminalDownloadUrl = installerInfo.remoteUrl
    ? installerInfo.remoteUrl
    : `${originUrl}${installerInfo.downloadUrl}`;
  const terminalInstallCommand = `curl -fL "${terminalDownloadUrl}" -o ~/Downloads/${installerInfo.downloadFilename || 'Open-Flow-0.3.0-arm64.dmg'} && open ~/Downloads/${installerInfo.downloadFilename || 'Open-Flow-0.3.0-arm64.dmg'}`;

  const handleCopyTerminal = useCallback(async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(terminalInstallCommand);
      }
    } catch {
      // Ignore clipboard failures.
    }
    setCopiedTerminal(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedTerminal(false), 2000);
  }, [terminalInstallCommand]);

  const handleCompleteSetup = useCallback(async () => {
    if (isCompleting) return;
    setIsCompleting(true);
    setCompletionError(null);

    const now = Date.now();
    const trimmedKey = optionalApiKey.trim();
    const detectedProvider = trimmedKey.startsWith('gsk_')
      ? 'groq'
      : trimmedKey.startsWith('sk-')
        ? 'openai'
        : null;

    const completedRecord = buildOnboardingRecord({
      completed: true,
      completedAt: now,
      lastStep: 'ready',
      skipped: false,
      macAppInstalled: !effectiveWebMode || installerDownloaded,
      micVerified,
      hotkeyVerified: hotkeyVerified || Boolean(hotkey.trim()),
      mouseVerified: mouseVerified || Boolean(mouseButton),
      installerDownloaded,
      testWpm: testWpm || 148,
      testedTranscript: checkedResult?.cleanedText,
    });

    try {
      const bridge = getBridge();
      if (bridge?.settings?.update) {
        const patch = {
          general: {
            overlayPosition,
            notchStyle: overlayPosition === 'top' ? 'notch' : 'pill',
            overlayAlwaysVisible: true,
          },
          hotkeys: {
            pushToTalk: hotkey,
            mouseButton,
            mouseSendButton,
            keyboardPreset,
          },
          ...(detectedProvider === 'groq'
            ? {
                transcription: {
                  sttProvider: 'groq',
                  sttModel: 'whisper-large-v3-turbo',
                  groqApiKey: trimmedKey,
                },
                formatting: {
                  enablePostProcessing: true,
                  llmProvider: 'groq',
                  removeFillerWords: true,
                },
              }
            : detectedProvider === 'openai'
              ? {
                  transcription: {
                    sttProvider: 'openai',
                    sttModel: 'whisper-1',
                    openaiApiKey: trimmedKey,
                  },
                  formatting: {
                    enablePostProcessing: true,
                    llmProvider: 'openai',
                    removeFillerWords: true,
                  },
                }
              : {}),
          onboarding: completedRecord,
        } as unknown as PartialSettings;
        await bridge.settings.update(patch);
      }

      saveOnboardingState(completedRecord);

      if (effectiveWebMode && typeof fetch === 'function') {
        try {
          await fetch('/api/onboarding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(completedRecord),
          });
        } catch {
          // Best-effort sync.
        }
      }

      onComplete({
        onboarding: completedRecord,
        userName: completedRecord.account?.fullName || '',
        hotkey,
        styleCategory: 'work',
      });
    } catch (err) {
      setCompletionError(
        err instanceof Error && err.message ? err.message : 'Could not save settings. Try again.',
      );
    } finally {
      setIsCompleting(false);
    }
  }, [
    buildOnboardingRecord,
    checkedResult?.cleanedText,
    effectiveWebMode,
    hotkey,
    hotkeyVerified,
    installerDownloaded,
    isCompleting,
    keyboardPreset,
    micVerified,
    mouseButton,
    mouseSendButton,
    mouseVerified,
    onComplete,
    optionalApiKey,
    overlayPosition,
    testWpm,
  ]);

  const stepIndex = ONBOARDING_STEPS.findIndex((item) => item.id === step);
  const keycaps = useMemo(() => getKeycapsForShortcut(hotkey), [hotkey]);
  const hotkeyLabel = formatTriggerLabel(hotkey);
  const mouseLabel = mouseButton ? formatTriggerLabel(mouseButton) : '';
  const apiKeyHint = optionalApiKey.trim().startsWith('gsk_')
    ? 'Groq key detected'
    : optionalApiKey.trim().startsWith('sk-')
      ? 'OpenAI key detected'
      : 'Starts with sk- or gsk_';

  const previewMilestone = useMemo(() => {
    const words = checkedResult?.cleanedText
      ? checkedResult.cleanedText.trim().split(/\s+/).filter(Boolean).length
      : 0;
    return buildMilestoneSummary({
      totalWords: words,
      averageWpm: testWpm || 152,
      streakDays: 1,
    });
  }, [checkedResult?.cleanedText, testWpm]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className={`akai-flow${!effectiveWebMode ? ' is-desktop' : ''}`}
      data-testid="akai-onboarding-flow"
    >
      <style>{BOTTOM_PILL_PREVIEW_STYLES}</style>
      {/* Subtle Akai orbital radiance */}
      <div className="akai-backdrop" aria-hidden="true">
        <div className="akai-backdrop-glow" />
      </div>

      {/* Minimal Top Bar: Wordmark · 4-Step Progress · Discreet Skip */}
      <header className="akai-topbar">
        <div className="akai-brand">
          <span className="akai-brand-mark">
            <BrandWaveIcon />
          </span>
          <span className="akai-brand-name">open flow</span>
        </div>

        <nav aria-label="Setup steps">
          <ol className="akai-stepper">
            {ONBOARDING_STEPS.map((item, idx) => {
              const isCurrent = item.id === step;
              const isPast = idx < stepIndex;
              return (
                <li key={item.id} className="akai-step-item">
                  <button
                    type="button"
                    className={`akai-step-pill${isCurrent ? ' is-current' : ''}${isPast ? ' is-done' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => goToStep(item.id)}
                  >
                    <span className="akai-step-dot" aria-hidden="true">
                      {isPast ? <CheckIcon size={10} /> : item.num}
                    </span>
                    <span className="akai-step-label">{item.label}</span>
                  </button>
                  {idx < ONBOARDING_STEPS.length - 1 ? (
                    <span className={`akai-step-sep${isPast ? ' is-done' : ''}`} aria-hidden="true" />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="akai-topbar-right">
          {onSkipToWorkspace ? (
            <button type="button" className="akai-skip-link" onClick={onSkipToWorkspace}>
              Skip
            </button>
          ) : null}
        </div>
      </header>

      {/* Main Centered Single-Focus Card */}
      <main className="akai-center" aria-label="Open Flow Setup">
        {/* Live Bottom Pill / Top Notch Preview on Step 3 */}
        {step === 'test' ? (
          <div
            className={`akai-notch-anchor${overlayPosition === 'top' ? ' is-top-notch' : ' is-bottom-bar'}`}
            aria-live="polite"
          >
            {notchPhase === 'checked' && checkedResult ? (
              <div
                className="akai-pill-outcome-card"
                data-testid="onboarding-checked-popup-card"
              >
                <div className="akai-pill-outcome-head">
                  <div className="akai-pill-outcome-badges">
                    <span className="akai-pill-outcome-status">
                      <CheckIcon size={11} />
                      <span>Cleaned &amp; ready</span>
                    </span>
                    {testWpm > 0 ? (
                      <span className="akai-pill-outcome-speed">
                        ⚡ {testWpm} WPM · {previewMilestone.speedMultiplier}× faster
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="akai-pill-outcome-copy"
                    onClick={() => void handleCopyPreview()}
                  >
                    {copiedPreview ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
                <p className="akai-pill-outcome-text">&ldquo;{checkedResult.cleanedText}&rdquo;</p>
                <div className="akai-pill-outcome-milestone">
                  <span aria-hidden="true">{previewMilestone.current.emoji}</span>
                  <span>
                    {previewMilestone.speedLine} · {previewMilestone.funFact}
                  </span>
                </div>
              </div>
            ) : null}

            <div
              className={`akai-live-notch is-${notchPhase}${overlayPosition === 'top' ? ' is-notch-shape' : ' is-pill-shape'}`}
              data-testid="live-transcription-notch"
              data-notch-state={notchPhase}
            >
              {notchPhase === 'ready' ? (
                overlayPosition === 'top' ? (
                  <>
                    <span className="akai-notch-dot" aria-hidden="true" />
                    <span className="akai-notch-label">Ready</span>
                  </>
                ) : (
                  <>
                    <span className="akai-pill-ctrl is-muted" aria-hidden="true">
                      <CloseSmallIcon />
                    </span>
                    <div className="akai-notch-bars is-white is-idle" aria-hidden="true">
                      {IDLE_BARS.map((level, idx) => (
                        <span
                          key={idx}
                          className="akai-notch-bar"
                          style={{ transform: `scaleY(${level.toFixed(3)})` }}
                        />
                      ))}
                    </div>
                    <span className="akai-pill-ctrl is-muted" aria-hidden="true">
                      <CheckIcon size={11} />
                    </span>
                  </>
                )
              ) : null}

              {notchPhase === 'listening' ? (
                overlayPosition === 'top' ? (
                  <>
                    <span className="akai-notch-dot is-live" aria-hidden="true" />
                    <div className="akai-notch-bars" aria-label="Live microphone waveform">
                      {notchBars.map((level, idx) => (
                        <span
                          key={idx}
                          className="akai-notch-bar"
                          style={{ transform: `scaleY(${level.toFixed(3)})` }}
                        />
                      ))}
                    </div>
                    <span className="akai-notch-time">{formatTimer(listenSeconds)}</span>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="akai-pill-ctrl is-cancel"
                      aria-label="Cancel voice test"
                      onClick={handleCancelVoiceTest}
                    >
                      <CloseSmallIcon />
                    </button>
                    <div className="akai-notch-bars is-white" aria-label="Live microphone waveform">
                      {notchBars.map((level, idx) => (
                        <span
                          key={idx}
                          className="akai-notch-bar"
                          style={{ transform: `scaleY(${level.toFixed(3)})` }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="akai-pill-ctrl is-confirm"
                      aria-label="Finish voice test"
                      onClick={handleFinishVoiceTest}
                    >
                      <CheckIcon size={11} />
                    </button>
                  </>
                )
              ) : null}

              {notchPhase === 'checking' ? (
                <>
                  <div
                    className={`akai-notch-bars is-frozen${overlayPosition !== 'top' ? ' is-white' : ''}`}
                    aria-hidden="true"
                  >
                    {IDLE_BARS.map((level, idx) => (
                      <span
                        key={idx}
                        className="akai-notch-bar"
                        style={{ transform: `scaleY(${(level * 0.72).toFixed(3)})` }}
                      />
                    ))}
                  </div>
                  <EightSpokeSpinner />
                  <span className="akai-notch-label is-mint">Checking &amp; cleaning text…</span>
                </>
              ) : null}

              {notchPhase === 'checked' ? (
                <>
                  <span className="akai-notch-check" aria-hidden="true">
                    <CheckIcon size={12} />
                  </span>
                  <span className="akai-notch-label is-mint">Mistakes fixed ✓</span>
                  {testWpm > 0 ? <span className="akai-notch-wpm">{testWpm} WPM</span> : null}
                </>
              ) : null}
            </div>

            <div className="akai-notch-pos-toggle" role="radiogroup" aria-label="Notch position">
              <button
                type="button"
                role="radio"
                aria-checked={overlayPosition === 'bottom'}
                className={`akai-pos-chip${overlayPosition === 'bottom' ? ' is-active' : ''}`}
                onClick={() => handleSelectOverlayPosition('bottom')}
              >
                Bottom Bar
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={overlayPosition === 'top'}
                className={`akai-pos-chip${overlayPosition === 'top' ? ' is-active' : ''}`}
                onClick={() => handleSelectOverlayPosition('top')}
              >
                Top Notch
              </button>
            </div>
          </div>
        ) : null}

        <section className="akai-card" data-step={step}>
          {/* ==============================================================
              STEP 1: PERMISSIONS
             ============================================================== */}
          {step === 'permissions' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Allow mic &amp; typing</h1>
                <p className="akai-subtitle">
                  Two macOS permissions so Open Flow can hear you and type into any app.
                </p>
              </div>

              <div className="akai-perm-list">
                {/* Row 1: Microphone */}
                <div className="akai-perm-row">
                  <div className="akai-perm-info">
                    <span
                      className={`akai-perm-icon${permissions.microphone === 'granted' ? ' is-granted' : ''}`}
                    >
                      <MicIcon />
                    </span>
                    <div className="akai-perm-text">
                      <span className="akai-perm-name">Microphone</span>
                      <span
                        className={`akai-status-badge${
                          permissions.microphone === 'granted'
                            ? ' is-ok'
                            : permissions.microphone === 'denied'
                              ? ' is-warn'
                              : ''
                        }`}
                      >
                        {permissions.microphone === 'granted'
                          ? 'Allowed ✓'
                          : permissions.microphone === 'denied'
                            ? 'Denied'
                            : 'Needed'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`akai-row-btn${permissions.microphone === 'granted' ? ' is-granted' : ''}`}
                    onClick={() => void handleAllowMicrophone()}
                  >
                    {permissions.microphone === 'granted' ? (
                      <>
                        <CheckIcon size={13} />
                        <span>Allowed</span>
                      </>
                    ) : permissions.microphone === 'denied' ? (
                      <span>{effectiveWebMode ? 'Retry' : 'Open Settings'}</span>
                    ) : (
                      <span>Allow</span>
                    )}
                  </button>
                </div>

                {/* Row 2: Accessibility */}
                <div className="akai-perm-row">
                  <div className="akai-perm-info">
                    <span
                      className={`akai-perm-icon${permissions.accessibility === 'granted' ? ' is-granted' : ''}`}
                    >
                      <AccessibilityIcon />
                    </span>
                    <div className="akai-perm-text">
                      <span className="akai-perm-name">Accessibility</span>
                      {effectiveWebMode ? (
                        <span className="akai-status-badge">macOS typing</span>
                      ) : (
                        <span
                          className={`akai-status-badge${permissions.accessibility === 'granted' ? ' is-ok' : ''}`}
                        >
                          {permissions.accessibility === 'granted' ? 'Allowed ✓' : 'Needed'}
                        </span>
                      )}
                    </div>
                  </div>
                  {effectiveWebMode ? (
                    <span className="akai-web-note-pill">Needed after Mac install</span>
                  ) : (
                    <button
                      type="button"
                      className={`akai-row-btn${permissions.accessibility === 'granted' ? ' is-granted' : ''}`}
                      onClick={() => void handleAllowAccessibility()}
                    >
                      {permissions.accessibility === 'granted' ? (
                        <>
                          <CheckIcon size={13} />
                          <span>Allowed</span>
                        </>
                      ) : (
                        <span>Allow</span>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {permissionNote ? (
                <p className="akai-inline-hint" role="status">
                  {permissionNote}
                </p>
              ) : null}

              <div className="akai-card-footer is-end">
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => goToStep('shortcut')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 2: SHORTCUT (MX KEYS · MACBOOK · MX MOUSE)
             ============================================================== */}
          {step === 'shortcut' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Pick your shortcut</h1>
                <p className="akai-subtitle">Press your key or MX Mouse button to test it.</p>
              </div>

              {/* 3 Device Tabs */}
              <div className="akai-device-tabs" role="tablist" aria-label="Input device">
                <button
                  type="button"
                  role="tab"
                  aria-selected={deviceTab === 'mx-keys'}
                  className={`akai-device-tab${deviceTab === 'mx-keys' ? ' is-active' : ''}`}
                  onClick={() => handleSelectDeviceTab('mx-keys')}
                >
                  MX Keys
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deviceTab === 'macbook'}
                  className={`akai-device-tab${deviceTab === 'macbook' ? ' is-active' : ''}`}
                  onClick={() => handleSelectDeviceTab('macbook')}
                >
                  MacBook
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deviceTab === 'mx-mouse'}
                  className={`akai-device-tab${deviceTab === 'mx-mouse' ? ' is-active' : ''}`}
                  onClick={() => handleSelectDeviceTab('mx-mouse')}
                >
                  MX Mouse
                </button>
              </div>

              {/* Quick Sub-Presets for MX Keys or MacBook */}
              {deviceTab === 'mx-keys' ? (
                <div className="akai-preset-row" role="radiogroup" aria-label="MX Keys shortcuts">
                  {MX_KEYS_PRESETS.map((preset) => {
                    const selected = normalizeTriggerToken(hotkey) === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`akai-preset-chip${selected ? ' is-selected' : ''}`}
                        onClick={() => handleSelectHotkeyPreset(preset.value, 'mx-keys')}
                      >
                        <span>{preset.label}</span>
                        {preset.badge ? <span className="akai-chip-tag">{preset.badge}</span> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {deviceTab === 'macbook' ? (
                <div className="akai-preset-row" role="radiogroup" aria-label="MacBook shortcuts">
                  {MACBOOK_PRESETS.map((preset) => {
                    const selected = normalizeTriggerToken(hotkey) === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`akai-preset-chip${selected ? ' is-selected' : ''}`}
                        onClick={() => handleSelectHotkeyPreset(preset.value, 'macbook')}
                      >
                        <span>{preset.label}</span>
                        {preset.badge ? <span className="akai-chip-tag">{preset.badge}</span> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {/* ONE Big Interactive Wispr-Style Live Test Area */}
              <div
                className={`akai-test-stage${
                  deviceTab === 'mx-mouse'
                    ? activeMouseBtn || mouseVerified
                      ? ' is-lit'
                      : ''
                    : isHoldingTarget || hotkeyVerified
                      ? ' is-lit'
                      : ''
                }${recordingCustom ? ' is-recording' : ''}`}
                data-testid="shortcut-test-stage"
              >
                {deviceTab === 'mx-mouse' ? (
                  <>
                    <MxMasterMouseSvg
                      activeButton={activeMouseBtn}
                      mouse4Enabled={Boolean(mouseButton)}
                      mouse4Detected={mouseVerified}
                      mouse5Enabled={Boolean(mouseSendButton)}
                      mouse5Detected={mouse5Verified}
                      onSimulateButton={flashMouseButton}
                    />
                    <div className="akai-test-feedback" role="status" aria-live="polite">
                      {activeMouseBtn ? (
                        <span className="akai-detected-pill is-live">
                          Holding {formatTriggerLabel(activeMouseBtn)}…
                        </span>
                      ) : mouseVerified && mouseButton ? (
                        <span className="akai-detected-pill">
                          <CheckIcon size={13} />
                          <span>
                            Detected ✓ · {formatTriggerLabel(mouseButton)}
                            {mouse5Verified ? ' + Mouse 5' : ''}
                          </span>
                        </span>
                      ) : !mouseButton ? (
                        <span className="akai-test-prompt">
                          MX Mouse talk button is off — turn it on below or press Mouse 4 to bind.
                        </span>
                      ) : (
                        <span className="akai-test-prompt">
                          Press it now — it lights up mint when detected.
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="akai-keycaps-row" aria-label={`Active shortcut ${hotkeyLabel}`}>
                      {keycaps.map((cap, idx) => {
                        const isLit =
                          isHoldingTarget ||
                          heldTokens.includes(cap.id) ||
                          (cap.id === 'Alt' && heldTokens.includes('RightAlt')) ||
                          hotkeyVerified;
                        const isDepressed =
                          isHoldingTarget ||
                          heldTokens.includes(cap.id) ||
                          (cap.id === 'Alt' && heldTokens.includes('RightAlt'));
                        return (
                          <React.Fragment key={`${cap.id}-${idx}`}>
                            {idx > 0 ? <span className="akai-keycap-plus">+</span> : null}
                            <kbd
                              className={`akai-keycap${isLit ? ' is-lit' : ''}${isDepressed ? ' is-down' : ''}`}
                            >
                              {cap.symbol ? (
                                <span className="akai-keycap-sym">{cap.symbol}</span>
                              ) : null}
                              <span>{cap.label}</span>
                            </kbd>
                          </React.Fragment>
                        );
                      })}
                    </div>

                    <div className="akai-test-feedback" role="status" aria-live="polite">
                      {isHoldingTarget ? (
                        <span className="akai-detected-pill is-live">Holding {hotkeyLabel}…</span>
                      ) : hotkeyVerified ? (
                        <span className="akai-detected-pill">
                          <CheckIcon size={13} />
                          <span>Detected ✓</span>
                        </span>
                      ) : (
                        <span className="akai-test-prompt">
                          Press it now — it lights up mint when detected.
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* MX Mouse Talk Button toggle + Clear & Mouse 5 = Send / Enter toggle */}
              {deviceTab === 'mx-mouse' ? (
                <div className="akai-toggle-stack">
                  <div className="akai-toggle-row">
                    <div className="akai-toggle-text">
                      <span className="akai-toggle-title">Enable MX Mouse Talk Button (Mouse 4)</span>
                      <span className="akai-toggle-sub">
                        {mouseButton
                          ? `Bound to ${formatTriggerLabel(mouseButton)} — hold thumb button to talk`
                          : 'Disabled — keyboard shortcut only'}
                      </span>
                    </div>
                    <div className="akai-toggle-controls">
                      {mouseButton || mouseSendButton || mouseVerified ? (
                        <button
                          type="button"
                          className="akai-clear-btn"
                          onClick={handleClearMouseBindings}
                        >
                          Clear
                        </button>
                      ) : null}
                      <button
                        type="button"
                        role="switch"
                        aria-label="Enable MX Mouse Talk Button (Mouse 4)"
                        aria-checked={Boolean(mouseButton)}
                        className={`akai-switch${mouseButton ? ' is-on' : ''}`}
                        onClick={handleToggleMouseTalk}
                      >
                        <span className="akai-switch-thumb" />
                      </button>
                    </div>
                  </div>

                  <div className="akai-toggle-row">
                    <div className="akai-toggle-text">
                      <span className="akai-toggle-title">Mouse 5 (Forward) = Send / Enter</span>
                      <span className="akai-toggle-sub">Press forward thumb button to send after speaking</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Mouse 5 (Forward) = Send / Enter"
                      aria-checked={Boolean(mouseSendButton)}
                      className={`akai-switch${mouseSendButton ? ' is-on' : ''}`}
                      onClick={handleToggleMouseSend}
                    >
                      <span className="akai-switch-thumb" />
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Compact Custom Recorder */}
              <div className="akai-custom-row">
                <button
                  type="button"
                  className={`akai-ghost-btn${recordingCustom ? ' is-recording' : ''}`}
                  onClick={() => {
                    peakModifiersRef.current.clear();
                    setRecordingCustom((prev) => !prev);
                  }}
                >
                  {recordingCustom ? (
                    <>
                      <span className="akai-rec-dot" aria-hidden="true" />
                      <span>Press any key or mouse button… (Esc to cancel)</span>
                    </>
                  ) : (
                    <span>Record custom key or mouse button</span>
                  )}
                </button>
              </div>

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('permissions')}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => goToStep('test')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 3: TEST YOUR VOICE & LIVE NOTCH
             ============================================================== */}
          {step === 'test' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Try speaking now</h1>
                <p className="akai-subtitle">
                  {overlayPosition === 'top'
                    ? 'Watch the notch check and clean your words.'
                    : 'Watch the bottom pill listen, check, and clean your words.'}
                </p>
              </div>

              {/* ONE Clean Dictation Box */}
              <div
                className={`akai-dictation-box is-${notchPhase}`}
                data-testid="voice-test-box"
              >
                <div className="akai-prompt-strip">
                  <span className="akai-prompt-label">Say aloud</span>
                  <span className="akai-prompt-quote">&ldquo;{VOICE_TEST_PROMPT}&rdquo;</span>
                </div>

                <div className="akai-transcript-surface" aria-live="polite">
                  {notchPhase === 'listening' ? (
                    <p className="akai-transcript-live">
                      {liveTranscript || 'Listening… speak the sentence above'}
                      <span className="akai-caret" aria-hidden="true" />
                    </p>
                  ) : notchPhase === 'checking' ? (
                    <p className="akai-transcript-checking">
                      {liveTranscript || VOICE_TEST_PROMPT}
                    </p>
                  ) : checkedResult ? (
                    <div className="akai-checked-wrap">
                      <p className="akai-transcript-final">{checkedResult.cleanedText}</p>
                      <div className="akai-checked-meta">
                        <span className="akai-checked-badge">
                          <CheckIcon size={12} />
                          <span>Checked ✓</span>
                        </span>
                        {checkedResult.fixes.length > 0 ? (
                          <span className="akai-checked-fixes">
                            {checkedResult.fixes.join(' · ')}
                          </span>
                        ) : null}
                        {testWpm > 0 ? <span className="akai-checked-wpm">{testWpm} WPM</span> : null}
                      </div>
                      {checkedResult.changed ? (
                        <p className="akai-heard-before">Heard: &ldquo;{checkedResult.rawText}&rdquo;</p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="akai-transcript-placeholder">
                      Hold <strong>{hotkeyLabel}</strong>
                      {mouseLabel ? (
                        <>
                          {' '}
                          or <strong>{mouseLabel}</strong>
                        </>
                      ) : null}
                      , or click below to test.
                    </p>
                  )}
                </div>

                <div className="akai-speak-row">
                  <button
                    type="button"
                    className={`akai-speak-btn${notchPhase === 'listening' ? ' is-listening' : ''}`}
                    disabled={notchPhase === 'checking'}
                    onPointerDown={handleSpeakPointerDown}
                    onPointerUp={handleSpeakPointerUp}
                    onPointerCancel={handleSpeakPointerCancel}
                    onClick={handleSpeakClick}
                  >
                    <MicIcon size={16} />
                    <span>
                      {notchPhase === 'listening'
                        ? 'Stop & Check Text'
                        : notchPhase === 'checking'
                          ? 'Checking text…'
                          : 'Hold or Click to Speak'}
                    </span>
                  </button>
                </div>
              </div>

              {voiceError ? (
                <p className="akai-inline-hint is-warn" role="alert">
                  {voiceError}
                </p>
              ) : null}

              {/* Quiet helper row: Simulate Voice Test + Optional API key disclosure */}
              <div className="akai-test-utils">
                <button
                  type="button"
                  className="akai-text-link"
                  onClick={handleSimulateVoiceTest}
                  disabled={notchPhase === 'checking'}
                >
                  Simulate Voice Test
                </button>
                <span className="akai-util-dot" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  className="akai-text-link"
                  aria-expanded={showApiKeyField}
                  onClick={() => setShowApiKeyField((prev) => !prev)}
                >
                  Use my own OpenAI / Groq API key (optional)
                </button>
              </div>

              {showApiKeyField ? (
                <div className="akai-optional-key-box">
                  <label htmlFor={apiKeyId} className="akai-optional-key-label">
                    <span>OpenAI or Groq API Key</span>
                    <span className="akai-optional-key-hint">
                      {apiKeySavedNotice || apiKeyHint}
                    </span>
                  </label>
                  <div className="akai-optional-key-input-row">
                    <input
                      id={apiKeyId}
                      type="password"
                      className="akai-input"
                      placeholder="sk-... or gsk_..."
                      autoComplete="off"
                      value={optionalApiKey}
                      onChange={(e) => {
                        markDirty('apiKey');
                        setApiKeySavedNotice('');
                        setOptionalApiKey(e.target.value);
                      }}
                    />
                    {!effectiveWebMode && buildApiKeySettingsPatch(optionalApiKey) ? (
                      <button
                        type="button"
                        className="akai-key-save-btn"
                        onClick={() => void persistOptionalApiKeyIfNeeded()}
                      >
                        Save Key
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('shortcut')}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => goToStep('ready')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 4: ALL SET (READY)
             ============================================================== */}
          {step === 'ready' ? (
            <>
              <div className="akai-card-head is-centered">
                <span className="akai-ready-check" aria-hidden="true">
                  <CheckIcon size={20} />
                </span>
                <h1 className="akai-title">You&rsquo;re ready to flow</h1>
              </div>

              {/* Clean 3-Stat Summary Strip */}
              <div className="akai-summary-strip" aria-label="Setup summary">
                <div className="akai-summary-tile">
                  <span className="akai-summary-label">Your Speed</span>
                  <strong className="akai-summary-val is-mint">{testWpm || 148} WPM</strong>
                  <span className="akai-summary-sub">~3× faster than typing</span>
                </div>

                <div className="akai-summary-tile">
                  <span className="akai-summary-label">Shortcut</span>
                  <strong className="akai-summary-val">{hotkeyLabel}</strong>
                  <span className="akai-summary-sub">
                    {mouseLabel
                      ? `+ ${mouseLabel}${mouseSendButton ? ' · M5 Send' : ''}`
                      : 'Ready everywhere'}
                  </span>
                </div>

                <div className="akai-summary-tile">
                  <span className="akai-summary-label">Floating Pill</span>
                  <strong className="akai-summary-val">
                    {overlayPosition === 'top' ? 'Top Notch' : 'Bottom Bar'}
                  </strong>
                  <span className="akai-summary-sub">
                    {overlayPosition === 'top' ? 'Live text checking on' : 'Always visible above Dock'}
                  </span>
                </div>
              </div>

              {completionError ? (
                <p className="akai-inline-hint is-warn" role="alert">
                  {completionError}
                </p>
              ) : null}

              {effectiveWebMode ? (
                <div className="akai-ready-actions">
                  <a
                    href={primaryDownloadHref}
                    download={
                      installerInfo.remoteUrl
                        ? undefined
                        : installerInfo.downloadFilename || installerInfo.filename
                    }
                    rel="noopener noreferrer"
                    className="akai-btn-primary is-full"
                    onClick={() => {
                      setInstallerDownloaded(true);
                      persistProgress('ready', { installerDownloaded: true });
                    }}
                  >
                    <DownloadIcon />
                    <span>Download Mac App (v{installerInfo.version || '0.3.0'})</span>
                  </a>

                  <button
                    type="button"
                    className="akai-btn-secondary is-full"
                    disabled={isCompleting}
                    onClick={() => void handleCompleteSetup()}
                  >
                    <span>{isCompleting ? 'Opening…' : 'Open Web Dashboard →'}</span>
                  </button>

                  <details className="akai-terminal-details">
                    <summary>Install via Terminal</summary>
                    <div className="akai-terminal-box">
                      <code>{terminalInstallCommand}</code>
                      <button
                        type="button"
                        className="akai-copy-btn"
                        onClick={() => void handleCopyTerminal()}
                      >
                        {copiedTerminal ? 'Copied ✓' : 'Copy'}
                      </button>
                    </div>
                  </details>
                </div>
              ) : (
                <div className="akai-ready-actions">
                  <button
                    type="button"
                    className="akai-btn-primary is-full"
                    disabled={isCompleting}
                    onClick={() => void handleCompleteSetup()}
                  >
                    <span>{isCompleting ? 'Starting…' : 'Start Using Open Flow →'}</span>
                  </button>
                </div>
              )}

              <div className="akai-card-footer is-ready-foot">
                <button type="button" className="akai-btn-back" onClick={() => goToStep('test')}>
                  Back
                </button>
              </div>
            </>
          ) : null}
        </section>
      </main>
    </div>
  );
}

export default AkaiOnboardingFlow;
