import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  IPC_CHANNELS,
  type AppError,
  type AudioDevice,
  type KeyboardPreset,
  type LocalModelsStatus,
  type NativeInputEvent,
  type OnboardingSettings,
  type OnboardingStepId,
  type OverlayPosition,
  type PartialSettings,
  type PermissionsState,
  type Settings,
  type StyleCategory,
  type Unsubscribe,
  type WritingStyle,
} from '../../../shared/types';
import { buildMilestoneSummary } from '../../../shared/milestones';
import { isWebMode } from '../components/StagingFeedbackBanner';
import './akaiOnboarding.css';

export const ONBOARDING_STORAGE_KEY = 'open-flow:onboarding:v1';

export type ActiveOnboardingStepId =
  | 'permissions'
  | 'keyboard-hold'
  | 'keyboard-tap'
  | 'mouse-setup'
  | 'bar-position'
  | 'test-keyboard'
  | 'test-mouse'
  | 'local-ai'
  | 'style'
  | 'ready';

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
  /** Start directly on a specific step (legacy IDs map cleanly to the 10-step flow). */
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
  { id: 'permissions', num: '1', label: 'Mic & Access' },
  { id: 'keyboard-hold', num: '2', label: 'Hold Key' },
  { id: 'keyboard-tap', num: '3', label: 'Hands-Free' },
  { id: 'mouse-setup', num: '4', label: 'Mouse' },
  { id: 'bar-position', num: '5', label: 'Voice Bar' },
  { id: 'test-keyboard', num: '6', label: 'Try Keys' },
  { id: 'test-mouse', num: '7', label: 'Try Mouse' },
  { id: 'local-ai', num: '8', label: 'Local AI' },
  { id: 'style', num: '9', label: 'Style' },
  { id: 'ready', num: '10', label: 'Done' },
] as const;

type NotchPhase = 'ready' | 'listening' | 'checking' | 'checked';
type KeyboardTestTask = 'hold' | 'hands-free';

interface MicOption {
  deviceId: string;
  label: string;
}

interface LocalAiTestResult {
  ok: boolean;
  input: string;
  output: string;
  engine: 'local-llama' | 'local-rules';
  model: string;
  latencyMs: number;
}

interface StyleCardOption {
  category: StyleCategory;
  defaultStyle: WritingStyle;
  title: string;
  sample: string;
}

const STYLE_CARD_OPTIONS: readonly StyleCardOption[] = [
  {
    category: 'personal',
    defaultStyle: 'casual',
    title: 'Casual & Friendly',
    sample: 'Hey! Are we still on for Friday at 4?',
  },
  {
    category: 'work',
    defaultStyle: 'natural',
    title: 'Clear for Work',
    sample: "Hi team, let's confirm Friday at 4:00 PM.",
  },
  {
    category: 'email',
    defaultStyle: 'email',
    title: 'Polite Email',
    sample: 'Hi there, Would Friday at 4:00 PM work for you? Best,',
  },
  {
    category: 'ai',
    defaultStyle: 'concise',
    title: 'AI Prompts',
    sample: 'Goal: Schedule Friday meeting at 4 PM. Output: short confirmation.',
  },
] as const;

const TRANSLATE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'none', label: 'Keep my language' },
  { value: 'en', label: 'English' },
  { value: 'de', label: 'German' },
  { value: 'fr', label: 'French' },
  { value: 'es', label: 'Spanish' },
  { value: 'it', label: 'Italian' },
] as const;

interface ExtendedOpenFlowBridge {
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, listener: (payload: unknown) => void) => Unsubscribe;
  input?: {
    setTestMode?: (enabled: boolean) => Promise<{ active: boolean; helperAvailable: boolean }>;
  };
  audio?: {
    listDevices?: () => Promise<AudioDevice[]>;
  };
  localAi?: {
    test?: (input: {
      text: string;
      keywords?: string[];
      translateTo?: string;
      style?: string;
    }) => Promise<{
      ok: boolean;
      output: string;
      engine: 'local-llama' | 'local-rules';
      model: string;
      latencyMs: number;
    }>;
  };
  models?: {
    getStatus?: () => Promise<LocalModelsStatus>;
    ensureDownload?: () => Promise<LocalModelsStatus>;
  };
  styles?: {
    setActive?: (category: StyleCategory) => Promise<Settings>;
  };
  events?: {
    onNativeInput?: (listener: (event: NativeInputEvent) => void) => Unsubscribe;
    onPartialTranscript?: (listener: (payload: { text: string; isFinal: boolean }) => void) => Unsubscribe;
    onAudioLevel?: (listener: (payload: { level: number; bands?: number[] }) => void) => Unsubscribe;
    onError?: (listener: (error: AppError) => void) => Unsubscribe;
    onRecordingStart?: (listener: (payload: unknown) => void) => Unsubscribe;
    onModelsStatus?: (listener: (status: LocalModelsStatus) => void) => Unsubscribe;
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
    start?: (options?: { mode?: 'hold' | 'toggle' | 'hands-free' }) => Promise<void>;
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
const HOLD_SPEAK_THRESHOLD_MS = 280;
const DOUBLE_TAP_WINDOW_MS = 520;
const CROSS_SOURCE_DEDUP_MS = 120;
const BELL_CURVE_WEIGHTS = [0.34, 0.56, 0.78, 0.94, 1.0, 1.0, 0.94, 0.78, 0.56, 0.34] as const;
const IDLE_BARS = [0.22, 0.28, 0.36, 0.42, 0.48, 0.48, 0.42, 0.36, 0.28, 0.22] as const;

export const DEFAULT_INSTALLER_INFO: InstallerInfo = {
  available: true,
  filename: 'Open Flow-0.5.3-arm64.dmg',
  downloadFilename: 'Open-Flow-0.5.3-arm64.dmg',
  version: '0.5.3',
  arch: 'arm64',
  platform: 'darwin',
  sizeBytes: 0,
  sizeFormatted: 'Apple Silicon DMG',
  signed: 'developer',
  sha256: null,
  downloadUrl: '/download/mac',
  remoteUrl:
    'https://github.com/Anidorca/open-flow/releases/download/v0.5.3/Open-Flow-0.5.3-arm64.dmg',
};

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
    case 'keyboard-hold':
    case 'shortcut':
      return 'keyboard-hold';
    case 'keyboard-tap':
      return 'keyboard-tap';
    case 'mouse-setup':
      return 'mouse-setup';
    case 'bar-position':
      return 'bar-position';
    case 'test-keyboard':
    case 'test':
      return 'test-keyboard';
    case 'test-mouse':
      return 'test-mouse';
    case 'local-ai':
      return 'local-ai';
    case 'style':
      return 'style';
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
  if (
    routePath === '/shortcut' ||
    routePath === '/keyboard-hold' ||
    cleanHash === 'shortcut' ||
    cleanHash === 'keyboard-hold'
  ) {
    return { forceShow: true, forceHub: false, step: 'keyboard-hold' };
  }
  if (routePath === '/keyboard-tap' || cleanHash === 'keyboard-tap') {
    return { forceShow: true, forceHub: false, step: 'keyboard-tap' };
  }
  if (routePath === '/mouse-setup' || routePath === '/mouse' || cleanHash === 'mouse-setup') {
    return { forceShow: true, forceHub: false, step: 'mouse-setup' };
  }
  if (routePath === '/bar-position' || cleanHash === 'bar-position') {
    return { forceShow: true, forceHub: false, step: 'bar-position' };
  }
  if (
    routePath === '/test' ||
    routePath === '/test-keyboard' ||
    cleanHash === 'test' ||
    cleanHash === 'test-keyboard'
  ) {
    return { forceShow: true, forceHub: false, step: 'test-keyboard' };
  }
  if (routePath === '/test-mouse' || cleanHash === 'test-mouse') {
    return { forceShow: true, forceHub: false, step: 'test-mouse' };
  }
  if (routePath === '/local-ai' || cleanHash === 'local-ai') {
    return { forceShow: true, forceHub: false, step: 'local-ai' };
  }
  if (routePath === '/style' || cleanHash === 'style') {
    return { forceShow: true, forceHub: false, step: 'style' };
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

function normalizeTriggerToken(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';

  // Preserve Double* hands-free prefix (e.g. DoubleControl, DoubleFn) and never produce
  // invalid Double<Combo> strings containing '+' (which hotkey.ts and the Swift helper reject).
  const doubleMatch = /^double[\s_-]*(.+)$/i.exec(cleaned);
  if (doubleMatch && doubleMatch[1]) {
    const stripped = doubleMatch[1].replace(/^(?:double[\s_-]*)+/i, '').trim();
    if (!stripped) return '';
    const inner = normalizeTriggerToken(stripped);
    if (!inner) return '';
    let base = inner;
    if (inner.includes('+')) {
      const parts = inner
        .split('+')
        .map((p) => p.trim())
        .filter(Boolean);
      base = parts.find((part) => MODIFIER_TOKENS.has(part)) || parts[0] || 'Control';
    }
    return `Double${base === 'CommandOrControl' ? 'Command' : base}`;
  }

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
  if (lower === 'capslock' || lower === 'caps') {
    return 'CapsLock';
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
  const extraMouse = /^(?:mouse|button)(\d+)$/.exec(lower);
  if (extraMouse && extraMouse[1]) {
    const num = Number(extraMouse[1]);
    if (num >= 6) return `Mouse${num}`;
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
      if (pl === 'capslock' || pl === 'caps') return 'CapsLock';
      if (pl === 'fn' || pl === 'globe') return 'Fn';
      if (pl === 'esc' || pl === 'escape') return 'Escape';
      if (pl === 'space' || p === ' ') return 'Space';
      return p.length === 1 ? p.toUpperCase() : p;
    })
    .join('+');
}

function getDoublePressBaseKey(holdKey: string): string {
  const norm = unwrapDoubleTrigger(holdKey);
  if (!norm) return 'Control';
  if (!norm.includes('+')) return norm;
  const parts = norm
    .split('+')
    .map((part) => normalizeTriggerToken(part))
    .filter(Boolean);
  const primaryModifier = parts.find((part) => MODIFIER_TOKENS.has(part));
  return primaryModifier || parts[0] || 'Control';
}

function buildDoubleTrigger(holdKey: string): string {
  const base = getDoublePressBaseKey(holdKey);
  if (!base || base.includes('+')) return 'DoubleControl';
  return `Double${base === 'CommandOrControl' ? 'Command' : base}`;
}

function isDoubleTrigger(raw: string): boolean {
  return normalizeTriggerToken(raw).startsWith('Double');
}

function unwrapDoubleTrigger(raw: string): string {
  const norm = normalizeTriggerToken(raw);
  return norm.startsWith('Double') ? normalizeTriggerToken(norm.slice('Double'.length)) : norm;
}

function isWindowFocusedForNativeInput(): boolean {
  if (typeof document === 'undefined' || typeof document.hasFocus !== 'function') {
    return true;
  }
  return document.hasFocus();
}

function resolveDomKeyName(event: KeyboardEvent): string {
  if (event.code === 'Space' || event.key === ' ') {
    return 'Space';
  }
  const keyLetterMatch = /^Key([A-Z])$/.exec(event.code || '');
  if (keyLetterMatch && keyLetterMatch[1]) {
    return keyLetterMatch[1];
  }
  const digitMatch = /^Digit([0-9])$/.exec(event.code || '');
  if (digitMatch && digitMatch[1]) {
    return digitMatch[1];
  }
  return event.key.length === 1 ? event.key.toUpperCase() : event.key;
}

function canonicalizeModifierCombo(tokens: Iterable<string>): string {
  const normalized = new Set<string>();
  for (const raw of tokens) {
    const tok = normalizeTriggerToken(raw);
    if (tok) normalized.add(tok);
  }
  if (normalized.size === 0) return '';
  if (normalized.size === 1) {
    return Array.from(normalized)[0]!;
  }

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
  const targetNorm = unwrapDoubleTrigger(targetRaw);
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
  const targetNorm = unwrapDoubleTrigger(targetRaw);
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

export function formatShortcutLabel(raw: string): string {
  const normalized = normalizeTriggerToken(raw);
  if (!normalized) return 'Not set';
  if (normalized.startsWith('Double')) {
    const inner = normalized.slice('Double'.length);
    return `Double ${formatShortcutLabel(inner)}`;
  }
  if (normalized === 'Control') return 'Control';
  if (normalized === 'RightControl') return 'Right Control';
  if (normalized === 'Control+Alt') return 'Ctrl + Option';
  if (normalized === 'Alt') return 'Option';
  if (normalized === 'RightAlt') return 'Right Option';
  if (normalized === 'Shift') return 'Shift';
  if (normalized === 'RightShift') return 'Right Shift';
  if (normalized === 'CommandOrControl') return 'Command';
  if (normalized === 'RightCommand') return 'Right Command';
  if (normalized === 'CapsLock') return 'Caps Lock';
  if (normalized === 'Fn') return 'Fn (Globe)';
  if (normalized === 'Alt+Space') return 'Option + Space';
  if (normalized === 'Mouse4') return 'Mouse 4 (Back)';
  if (normalized === 'Mouse5') return 'Mouse 5 (Forward)';
  if (normalized === 'MouseMiddle') return 'Middle Click';
  const mouseNum = /^Mouse(\d+)$/.exec(normalized);
  if (mouseNum && mouseNum[1]) {
    return `Mouse ${mouseNum[1]}`;
  }
  return normalized
    .replace(/CommandOrControl/g, '⌘')
    .replace(/RightCommand/g, 'Right ⌘')
    .replace(/RightControl/g, 'Right Ctrl')
    .replace(/RightAlt/g, 'Right Option')
    .replace(/RightShift/g, 'Right Shift')
    .replace(/CapsLock/g, 'Caps Lock')
    .replace(/Control/g, 'Ctrl')
    .replace(/Alt/g, 'Option')
    .replace(/\+/g, ' + ');
}

interface KeycapVisual {
  id: string;
  symbol?: string;
  label: string;
}

function getKeycapsForShortcut(shortcut: string): KeycapVisual[] {
  const normalized = unwrapDoubleTrigger(shortcut);
  if (!normalized) return [];
  if (normalized === 'Control') {
    return [{ id: 'Control', symbol: '⌃', label: 'Control' }];
  }
  if (normalized === 'RightControl') {
    return [{ id: 'RightControl', symbol: '⌃', label: 'Right Ctrl' }];
  }
  if (normalized === 'Control+Alt') {
    return [
      { id: 'Control', symbol: '⌃', label: 'Ctrl' },
      { id: 'Alt', symbol: '⌥', label: 'Option' },
    ];
  }
  if (normalized === 'Alt') {
    return [{ id: 'Alt', symbol: '⌥', label: 'Option' }];
  }
  if (normalized === 'RightAlt') {
    return [{ id: 'RightAlt', symbol: '⌥', label: 'Right Opt' }];
  }
  if (normalized === 'CapsLock') {
    return [{ id: 'CapsLock', symbol: '⇪', label: 'Caps Lock' }];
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
    if (token === 'RightCommand') return { id: 'RightCommand', symbol: '⌘', label: 'Right Cmd' };
    if (token === 'Control') return { id: 'Control', symbol: '⌃', label: 'Ctrl' };
    if (token === 'RightControl') return { id: 'RightControl', symbol: '⌃', label: 'Right Ctrl' };
    if (token === 'Alt') return { id: 'Alt', symbol: '⌥', label: 'Opt' };
    if (token === 'RightAlt') return { id: 'RightAlt', symbol: '⌥', label: 'Right Opt' };
    if (token === 'Shift') return { id: 'Shift', symbol: '⇧', label: 'Shift' };
    if (token === 'RightShift') return { id: 'RightShift', symbol: '⇧', label: 'Right Shift' };
    if (token === 'CapsLock') return { id: 'CapsLock', symbol: '⇪', label: 'Caps Lock' };
    if (token === 'Fn') return { id: 'Fn', symbol: '🌐', label: 'Fn' };
    return { id: token, label: token };
  });
}

function doesKeyboardEventMatchShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const normalized = unwrapDoubleTrigger(shortcut);
  if (!normalized) return false;
  if (normalized === 'Control+Alt') {
    return event.ctrlKey && event.altKey;
  }
  if (normalized === 'RightAlt') {
    return event.code === 'AltRight';
  }
  if (normalized === 'RightControl') {
    return event.code === 'ControlRight';
  }
  if (normalized === 'RightShift') {
    return event.code === 'ShiftRight';
  }
  if (normalized === 'RightCommand') {
    return event.code === 'MetaRight';
  }
  if (normalized === 'CapsLock') {
    return event.key === 'CapsLock' || event.code === 'CapsLock';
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
  const resolvedKey = resolveDomKeyName(event);
  return (
    resolvedKey.toUpperCase() === primary.toUpperCase() ||
    event.key.toUpperCase() === primary.toUpperCase() ||
    event.code === primary
  );
}

function mapDomMouseButton(button: number): string | null {
  if (button === 1) return 'MouseMiddle';
  if (button === 3) return 'Mouse4';
  if (button === 4) return 'Mouse5';
  if (button >= 5) return `Mouse${button + 1}`;
  return null;
}

function mapNativeMouseEvent(evt: NativeInputEvent): { button: string; viaLogi?: boolean } | null {
  const trigger = normalizeTriggerToken(evt.trigger || '');
  if (isMouseTrigger(trigger)) {
    return { button: trigger };
  }
  if (evt.kind === 'mouse' && typeof evt.buttonNumber === 'number' && evt.buttonNumber >= 2) {
    if (evt.buttonNumber === 2) return { button: 'MouseMiddle' };
    if (evt.buttonNumber === 3) return { button: 'Mouse4' };
    if (evt.buttonNumber === 4) return { button: 'Mouse5' };
    return { button: `Mouse${evt.buttonNumber + 1}` };
  }
  // Logi Options+ sometimes remaps side thumb buttons to Cmd+[ (Back) and Cmd+] (Forward)
  const heldNorm = Array.isArray(evt.held)
    ? evt.held.map(normalizeTriggerToken).filter(Boolean)
    : [];
  const hasCmd =
    heldNorm.includes('CommandOrControl') ||
    heldNorm.includes('RightCommand') ||
    trigger.startsWith('CommandOrControl+') ||
    trigger.startsWith('RightCommand+');
  if (hasCmd && (trigger.endsWith('+[') || trigger === '[' || evt.keyCode === 33)) {
    return { button: 'Mouse4', viaLogi: true };
  }
  if (hasCmd && (trigger.endsWith('+]') || trigger === ']' || evt.keyCode === 30)) {
    return { button: 'Mouse5', viaLogi: true };
  }
  return null;
}

function mapLogiDomKeyToMouse(event: KeyboardEvent): string | null {
  if (event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
    if (event.key === '[' || event.code === 'BracketLeft') return 'Mouse4';
    if (event.key === ']' || event.code === 'BracketRight') return 'Mouse5';
  }
  if (event.key === 'BrowserBack') return 'Mouse4';
  if (event.key === 'BrowserForward') return 'Mouse5';
  return null;
}

function isMouseTrigger(trigger: string): boolean {
  return normalizeTriggerToken(trigger).startsWith('Mouse');
}

function inferKeyboardPreset(normalizedKey: string): KeyboardPreset {
  if (normalizedKey === 'Control+Alt' || normalizedKey === 'RightAlt') return 'mx-keys';
  if (normalizedKey === 'Fn' || normalizedKey === 'Alt+Space') return 'macbook';
  return 'custom';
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

  const afterStutters = text.replace(
    /\b(the|to|a|an|i|we|it|is|in|on|at|for|and|let's)\s+\1\b/gi,
    '$1',
  );
  if (afterStutters !== text) {
    fixes.push('Stutter cleaned');
    text = afterStutters;
  }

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

function runLocalAiClientFallback(
  sampleText: string,
  keywords: string[],
  translateTo: string,
): LocalAiTestResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let output = cleanAndCheckTranscript(sampleText).cleanedText;
  const cleanKeywords = keywords.map((k) => k.trim()).filter(Boolean);

  for (const kw of cleanKeywords) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`\\b${escaped}\\b`, 'gi');
    if (rx.test(output)) {
      output = output.replace(rx, kw);
    }
  }

  if (translateTo && translateTo !== 'none' && translateTo !== 'en') {
    const kwNote = cleanKeywords.length > 0 ? ` (${cleanKeywords.slice(0, 3).join(', ')})` : '';
    const translations: Record<string, string> = {
      de: `Hallo, lass uns das Update bis Freitag um 16 Uhr senden${kwNote}.`,
      fr: `Bonjour, envoyons la mise à jour avant vendredi à 16 h${kwNote}.`,
      es: `Hola, enviemos la actualización antes del viernes a las 4:00 PM${kwNote}.`,
      it: `Ciao, inviamo l'aggiornamento entro venerdì alle 16:00${kwNote}.`,
    };
    if (translations[translateTo]) {
      output = translations[translateTo];
    }
  }

  const elapsed =
    typeof performance !== 'undefined' ? Math.round(performance.now() - t0) : 18;
  return {
    ok: true,
    input: sampleText,
    output,
    engine: 'local-rules',
    model: 'Local Mac AI',
    latencyMs: Math.max(14, elapsed + 16),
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

async function openMicStream(deviceId: string): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone unavailable');
  }
  const trimmed = deviceId.trim();
  if (trimmed && trimmed !== 'default') {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: trimmed } },
      });
    } catch {
      // Fall back gracefully if the selected mic was unplugged or overconstrained.
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: true });
}

/* ==========================================================================
   Clean Minimal SVG Icons & MX Master Mouse Graphic
   ========================================================================== */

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

function MxMasterMouseSvg({
  boundButton,
  activeButton,
}: {
  boundButton: string;
  activeButton: string | null;
}) {
  const norm = normalizeTriggerToken(activeButton || boundButton);
  const connected = Boolean(boundButton);
  const isMouse4 = norm === 'Mouse4';
  const isMouse5 = norm === 'Mouse5';
  const isMiddle = norm === 'MouseMiddle';
  const isExtra = Boolean(norm && !isMouse4 && !isMouse5 && !isMiddle && norm.startsWith('Mouse'));

  return (
    <svg
      className={`akai-mx-mouse-svg${connected ? ' is-connected' : ''}`}
      viewBox="0 0 280 156"
      fill="none"
      role="img"
      aria-label="MX Master mouse side button diagram"
    >
      <defs>
        <filter id="akaiMouseGreenGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Soft ambient ellipse beneath mouse */}
      <ellipse
        cx="142"
        cy="138"
        rx="82"
        ry="10"
        fill={connected ? 'rgba(44, 232, 144, 0.16)' : 'rgba(194, 234, 224, 0.08)'}
      />

      {/* Sculpted MX Master ergonomic body (3/4 side-top silhouette) */}
      <path
        d="M58 98C52 72 68 38 110 26C150 15 198 20 220 44C238 64 236 102 214 118C188 136 122 138 82 126C66 121 61 110 58 98Z"
        fill="#161614"
        stroke={connected ? 'rgba(44, 232, 144, 0.55)' : 'rgba(255, 255, 255, 0.16)'}
        strokeWidth="1.6"
      />

      {/* Thumb rest wing contour */}
      <path
        d="M66 108C80 120 116 124 146 118C152 117 156 110 152 104C144 92 102 86 72 96C65 98 62 104 66 108Z"
        fill="#10100e"
        stroke="rgba(255, 255, 255, 0.08)"
        strokeWidth="1.2"
      />

      {/* Top main button split line */}
      <path
        d="M154 22C176 28 192 42 198 62"
        stroke="rgba(255, 255, 255, 0.12)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* MagSpeed Scroll Wheel (Middle Click) */}
      <rect
        x="170"
        y="30"
        width="16"
        height="34"
        rx="8"
        transform="rotate(24 178 47)"
        fill={isMiddle ? '#2ce890' : '#242421'}
        stroke={isMiddle ? '#a4ffd2' : 'rgba(255, 255, 255, 0.24)'}
        strokeWidth="1.4"
        filter={isMiddle ? 'url(#akaiMouseGreenGlow)' : undefined}
      />

      {/* Horizontal Thumb Wheel */}
      <rect
        x="114"
        y="62"
        width="26"
        height="9"
        rx="4.5"
        transform="rotate(-12 127 66)"
        fill="#242421"
        stroke="rgba(255, 255, 255, 0.22)"
        strokeWidth="1.1"
      />

      {/* Pulsing target ring around side buttons when listening & not yet bound */}
      {!connected ? (
        <ellipse
          className="akai-mouse-target-ring"
          cx="112"
          cy="86"
          rx="36"
          ry="16"
          transform="rotate(-12 112 86)"
          fill="none"
          stroke="#c2eae0"
          strokeWidth="1.4"
          strokeDasharray="4 4"
          opacity="0.72"
        />
      ) : null}

      {/* Side Button 1: Mouse 4 (Back) */}
      <rect
        x="84"
        y="83"
        width="28"
        height="12"
        rx="6"
        transform="rotate(-12 98 89)"
        fill={isMouse4 ? '#2ce890' : !connected ? 'rgba(194, 234, 224, 0.28)' : '#262623'}
        stroke={isMouse4 ? '#b7ffdd' : !connected ? '#c2eae0' : 'rgba(255, 255, 255, 0.25)'}
        strokeWidth="1.5"
        filter={isMouse4 ? 'url(#akaiMouseGreenGlow)' : undefined}
      />

      {/* Side Button 2: Mouse 5 (Forward) */}
      <rect
        x="116"
        y="76"
        width="28"
        height="12"
        rx="6"
        transform="rotate(-12 130 82)"
        fill={isMouse5 ? '#2ce890' : !connected ? 'rgba(194, 234, 224, 0.28)' : '#262623'}
        stroke={isMouse5 ? '#b7ffdd' : !connected ? '#c2eae0' : 'rgba(255, 255, 255, 0.25)'}
        strokeWidth="1.5"
        filter={isMouse5 ? 'url(#akaiMouseGreenGlow)' : undefined}
      />

      {/* Gesture / Extra Thumb Wing Button (Mouse 6+) */}
      <rect
        x="78"
        y="104"
        width="30"
        height="9"
        rx="4.5"
        fill={isExtra ? '#2ce890' : '#20201d'}
        stroke={isExtra ? '#b7ffdd' : 'rgba(255, 255, 255, 0.16)'}
        strokeWidth="1.2"
        filter={isExtra ? 'url(#akaiMouseGreenGlow)' : undefined}
      />

      {/* Callout pointer to side thumb buttons */}
      <path
        d="M42 74L78 86"
        stroke={connected ? '#2ce890' : '#c2eae0'}
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeDasharray={connected ? undefined : '3 3'}
      />
      <circle cx="40" cy="73" r="3" fill={connected ? '#2ce890' : '#c2eae0'} />
      <text
        x="14"
        y="62"
        fill={connected ? '#2ce890' : 'rgba(244, 244, 242, 0.72)'}
        fontSize="10.5"
        fontFamily="var(--akai-font-mono)"
        fontWeight="600"
      >
        {connected ? 'ACTIVE' : 'SIDE'}
      </text>
    </svg>
  );
}

/* ==========================================================================
   Main 10-Step Calm Setup Wizard
   ========================================================================== */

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

  // Step 1: Permissions + Choose Your Microphone + Live Sound Meter
  const [permissions, setPermissions] = useState<PermissionsState>({
    microphone: stored?.micVerified ? 'granted' : 'not-determined',
    accessibility: 'not-determined',
  });
  const [permissionNote, setPermissionNote] = useState<string>('');
  const [micVerified, setMicVerified] = useState<boolean>(Boolean(stored?.micVerified));
  const [micDevices, setMicDevices] = useState<MicOption[]>([
    { deviceId: 'default', label: 'Default Microphone' },
  ]);
  const [selectedMicId, setSelectedMicId] = useState<string>('default');
  const [micSavedFlash, setMicSavedFlash] = useState<boolean>(false);
  const [micMeterActive, setMicMeterActive] = useState<boolean>(false);
  const [micMeterPausedByUser, setMicMeterPausedByUser] = useState<boolean>(false);
  const [micMeterLevel, setMicMeterLevel] = useState<number>(0);
  const [micHeardVoice, setMicHeardVoice] = useState<boolean>(false);

  // Step 2: Quick Hold Key
  const [keyboardPreset, setKeyboardPreset] = useState<KeyboardPreset>('custom');
  const [hotkey, setHotkey] = useState<string>('Control');
  const [hotkeyCapturedNow, setHotkeyCapturedNow] = useState<boolean>(false);
  const [hotkeyVerified, setHotkeyVerified] = useState<boolean>(Boolean(stored?.hotkeyVerified));
  const [heldTokens, setHeldTokens] = useState<string[]>([]);
  const peakModifiersRef = useRef<Set<string>>(new Set());

  // Step 3: Hands-Free Shortcut (Double-press hold key OR custom key)
  const [handsFreeMode, setHandsFreeMode] = useState<'double' | 'custom'>('double');
  const [customTapKey, setCustomTapKey] = useState<string>('');
  const [capturingTapKey, setCapturingTapKey] = useState<boolean>(false);
  const [tapCapturedNow, setTapCapturedNow] = useState<boolean>(false);
  const [tapHeldTokens, setTapHeldTokens] = useState<string[]>([]);

  // Step 4: Mouse Side Button (auto-armed!)
  const [mouseButton, setMouseButton] = useState<string>('');
  const [mouseSendButton, setMouseSendButton] = useState<string>('');
  const [mouseVerified, setMouseVerified] = useState<boolean>(Boolean(stored?.mouseVerified));
  const [activeMouseBtn, setActiveMouseBtn] = useState<string | null>(null);
  const [mouseLogiHint, setMouseLogiHint] = useState<string>('');

  // Step 5: Voice Bar Position (Bottom Bar default or Top Notch)
  const [overlayPosition, setOverlayPosition] = useState<OverlayPosition>('bottom');

  // Steps 6 & 7: Live Voice Tests (Keyboard Quick Hold + Hands-Free, then Mouse)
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
  const [copiedPreview, setCopiedPreview] = useState<boolean>(false);
  const [quickHoldVerified, setQuickHoldVerified] = useState<boolean>(false);
  const [handsFreeVerified, setHandsFreeVerified] = useState<boolean>(false);
  const [mouseTestVerified, setMouseTestVerified] = useState<boolean>(false);
  const [activeTestTask, setActiveTestTask] = useState<KeyboardTestTask | 'mouse' | null>(null);
  const [testModeHint, setTestModeHint] = useState<string>('');

  // Step 8: Local AI & Short Keywords (100% On Mac)
  const [localAiKeywords, setLocalAiKeywords] = useState<string[]>([]);
  const [keywordDraft, setKeywordDraft] = useState<string>('');
  const [localAiTranslateTo, setLocalAiTranslateTo] = useState<string>('none');
  const [localAiTesting, setLocalAiTesting] = useState<boolean>(false);
  const [localAiResult, setLocalAiResult] = useState<LocalAiTestResult | null>(null);
  const [modelsStatus, setModelsStatus] = useState<LocalModelsStatus | null>(null);
  const [sawModelsDownload, setSawModelsDownload] = useState<boolean>(false);

  // Step 9: Writing Style
  const [styleCategory, setStyleCategory] = useState<StyleCategory>('work');

  // Step 10: Ready / Download
  const [installerInfo, setInstallerInfo] = useState<InstallerInfo>(DEFAULT_INSTALLER_INFO);
  const [installerDownloaded, setInstallerDownloaded] = useState<boolean>(
    Boolean(stored?.installerDownloaded),
  );
  const [copiedTerminal, setCopiedTerminal] = useState<boolean>(false);
  const [isCompleting, setIsCompleting] = useState<boolean>(false);
  const [completionError, setCompletionError] = useState<string | null>(null);

  const micSelectId = useId();
  const keywordInputId = useId();
  const translateSelectId = useId();
  const dirtyFieldsRef = useRef(new Set<string>());
  const markDirty = useCallback((field: string) => {
    dirtyFieldsRef.current.add(field);
  }, []);

  // Step 1 live mic meter refs
  const meterStreamRef = useRef<MediaStream | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const micSavedTimerRef = useRef<number | null>(null);

  // Audio / speech capture refs for Steps 6 & 7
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
  const notchPhaseRef = useRef<NotchPhase>('ready');
  const activeTestTaskRef = useRef<KeyboardTestTask | 'mouse' | null>(null);
  const keyDownAtRef = useRef<number>(0);
  const pendingDoubleTapUntilRef = useRef<number>(0);
  const handsFreeLockedRef = useRef<boolean>(false);
  const mouseDownAtRef = useRef<number>(0);
  const mouseToggleLockedRef = useRef<boolean>(false);
  const lastMouseCommitRef = useRef<{
    button: string;
    viaLogi: boolean;
    at: number;
  } | null>(null);
  const lastCrossSourceEventRef = useRef<{
    action: 'down' | 'up';
    trigger: string;
    source: 'native' | 'dom' | 'logi';
    at: number;
  } | null>(null);
  const usingNativeDictationRef = useRef<boolean>(false);
  const nativeDictationErrorRef = useRef<string | null>(null);
  const nativeDictationUnsubsRef = useRef<Unsubscribe[]>([]);
  const receivedNativeAudioLevelRef = useRef<boolean>(false);
  const speakPointerDownAtRef = useRef<number | null>(null);
  const speakStartedOnDownRef = useRef<boolean>(false);
  const suppressSpeakClickAtRef = useRef<number | null>(null);

  const effectiveTapShortcut = useMemo(() => {
    if (handsFreeMode === 'custom' && customTapKey.trim()) {
      return normalizeTriggerToken(customTapKey);
    }
    return buildDoubleTrigger(hotkey);
  }, [customTapKey, handsFreeMode, hotkey]);

  const isDuplicateCrossSource = useCallback(
    (action: 'down' | 'up', trigger: string, source: 'native' | 'dom' | 'logi'): boolean => {
      const now = Date.now();
      const prev = lastCrossSourceEventRef.current;
      if (
        prev &&
        prev.action === action &&
        prev.trigger === trigger &&
        prev.source !== source &&
        now - prev.at < CROSS_SOURCE_DEDUP_MS
      ) {
        return true;
      }
      lastCrossSourceEventRef.current = { action, trigger, source, at: now };
      return false;
    },
    [],
  );

  const getNotchPhase = useCallback((): NotchPhase => notchPhaseRef.current, []);

  const updateNotchPhase = useCallback((next: NotchPhase) => {
    notchPhaseRef.current = next;
    setNotchPhase(next);
  }, []);

  const setActiveTask = useCallback((next: KeyboardTestTask | 'mouse' | null) => {
    activeTestTaskRef.current = next;
    setActiveTestTask(next);
  }, []);

  const stopStep1MicMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (meterStreamRef.current) {
      for (const track of meterStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track cleanup errors.
        }
      }
      meterStreamRef.current = null;
    }
    if (meterCtxRef.current) {
      const ctx = meterCtxRef.current;
      meterCtxRef.current = null;
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => undefined);
      }
    }
    setMicMeterActive(false);
    setMicMeterLevel(0);
  }, []);

  const refreshMicDevices = useCallback(async () => {
    const collected: MicOption[] = [{ deviceId: 'default', label: 'Default Microphone' }];
    const seenIds = new Set<string>(['default']);

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        let unnamedIdx = 1;
        for (const dev of list) {
          if (dev.kind !== 'audioinput') continue;
          const id = (dev.deviceId || '').trim();
          const rawLabel = (dev.label || '').trim();
          if (!id || id === 'default') {
            if (rawLabel) {
              collected[0] = {
                deviceId: 'default',
                label: rawLabel.startsWith('Default') ? rawLabel : `Default (${rawLabel})`,
              };
            }
            continue;
          }
          if (seenIds.has(id)) continue;
          seenIds.add(id);
          collected.push({
            deviceId: id,
            label: rawLabel || `Microphone ${unnamedIdx++}`,
          });
        }
      } catch {
        // Ignore enumerateDevices errors in restricted browsers.
      }
    }

    if (collected.length <= 1) {
      const bridge = getBridge();
      try {
        const bridgeDevs = await bridge?.audio?.listDevices?.();
        if (Array.isArray(bridgeDevs)) {
          for (const dev of bridgeDevs) {
            const id = (dev.deviceId || '').trim();
            const label = (dev.label || '').trim();
            if (!id || seenIds.has(id)) continue;
            seenIds.add(id);
            collected.push({ deviceId: id, label: label || id });
          }
        }
      } catch {
        // Non-fatal.
      }
    }

    setMicDevices(collected);
  }, []);

  const persistMicSelection = useCallback((deviceId: string, deviceLabel?: string) => {
    const bridge = getBridge();
    if (bridge?.settings?.update) {
      const normalizedLabel =
        deviceId && deviceId !== 'default' ? (deviceLabel ?? '').trim() : '';
      const patch = {
        audio: {
          inputDeviceId: deviceId,
          inputDeviceLabel: normalizedLabel,
        },
      } as unknown as PartialSettings;
      void Promise.resolve(bridge.settings.update(patch)).catch(() => undefined);
    }
    setMicSavedFlash(true);
    if (micSavedTimerRef.current !== null) {
      window.clearTimeout(micSavedTimerRef.current);
    }
    micSavedTimerRef.current = window.setTimeout(() => setMicSavedFlash(false), 1800);
  }, []);

  const handleSelectMicrophone = useCallback(
    (nextId: string) => {
      markDirty('inputDeviceId');
      setSelectedMicId(nextId);
      setMicHeardVoice(false);
      const matched = micDevices.find((dev) => dev.deviceId === nextId);
      const label = nextId && nextId !== 'default' ? (matched?.label ?? '') : '';
      persistMicSelection(nextId, label);
    },
    [markDirty, micDevices, persistMicSelection],
  );

  const persistHotkeysNow = useCallback(
    (next: {
      pushToTalk: string;
      toggleDictation: string;
      keyboardPreset: KeyboardPreset;
      mouseButton: string;
      mouseSendButton: string;
    }) => {
      const safeSend =
        next.mouseSendButton &&
        next.mouseButton &&
        normalizeTriggerToken(next.mouseSendButton) === normalizeTriggerToken(next.mouseButton)
          ? ''
          : next.mouseSendButton;

      const bridge = getBridge();
      if (bridge?.settings?.update) {
        const patch = {
          hotkeys: {
            pushToTalk: next.pushToTalk,
            toggleDictation: next.toggleDictation,
            keyboardPreset: next.keyboardPreset,
            mouseButton: next.mouseButton,
            mouseSendButton: safeSend,
          },
        } as unknown as PartialSettings;
        void Promise.resolve(bridge.settings.update(patch)).catch(() => undefined);
      }
    },
    [],
  );

  const persistLocalAiNow = useCallback((keywords: string[], translateTo: string) => {
    const bridge = getBridge();
    if (bridge?.settings?.update) {
      const patch = {
        formatting: {
          enablePostProcessing: true,
          llmProvider: 'local',
          localAiKeywords: keywords,
          localAiTranslateTo: translateTo,
        },
      } as unknown as PartialSettings;
      void Promise.resolve(bridge.settings.update(patch)).catch(() => undefined);
    }
  }, []);

  const persistStyleNow = useCallback((option: StyleCardOption) => {
    const bridge = getBridge();
    if (bridge?.settings?.update) {
      const patch = {
        formatting: {
          activeStyleCategory: option.category,
          defaultStyle: option.defaultStyle,
        },
        styles: {
          activeCategory: option.category,
        },
      } as unknown as PartialSettings;
      void Promise.resolve(bridge.settings.update(patch)).catch(() => undefined);
    }
    if (bridge?.styles?.setActive) {
      void Promise.resolve(bridge.styles.setActive(option.category)).catch(() => undefined);
    }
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

  // Hydrate persisted settings, permissions, microphones, and installer info
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      const bridge = getBridge();
      try {
        const currentSettings = await bridge?.settings?.get?.();
        if (!cancelled && currentSettings) {
          const dirty = dirtyFieldsRef.current;
          if (!dirty.has('inputDeviceId') && typeof currentSettings.audio?.inputDeviceId === 'string') {
            setSelectedMicId(currentSettings.audio.inputDeviceId || 'default');
          }
          if (!dirty.has('hotkey') && currentSettings.hotkeys?.pushToTalk) {
            const loadedKey = normalizeTriggerToken(currentSettings.hotkeys.pushToTalk);
            if (loadedKey) {
              setHotkey(loadedKey);
              setKeyboardPreset(
                currentSettings.hotkeys.keyboardPreset ?? inferKeyboardPreset(loadedKey),
              );
            }
          }
          if (!dirty.has('toggleDictation') && currentSettings.hotkeys?.toggleDictation) {
            const loadedTap = normalizeTriggerToken(currentSettings.hotkeys.toggleDictation);
            if (
              loadedTap &&
              !isDoubleTrigger(loadedTap) &&
              loadedTap !== 'CommandOrControl+Shift+Space'
            ) {
              setHandsFreeMode('custom');
              setCustomTapKey(loadedTap);
            } else {
              setHandsFreeMode('double');
            }
          }
          if (!dirty.has('mouseButton') && typeof currentSettings.hotkeys?.mouseButton === 'string') {
            setMouseButton(normalizeTriggerToken(currentSettings.hotkeys.mouseButton));
          }
          if (
            !dirty.has('mouseSendButton') &&
            typeof currentSettings.hotkeys?.mouseSendButton === 'string'
          ) {
            setMouseSendButton(normalizeTriggerToken(currentSettings.hotkeys.mouseSendButton));
          }
          if (
            !dirty.has('overlayPosition') &&
            (currentSettings.general?.overlayPosition === 'top' ||
              currentSettings.general?.overlayPosition === 'bottom')
          ) {
            setOverlayPosition(currentSettings.general.overlayPosition);
          }
          if (
            !dirty.has('localAiKeywords') &&
            Array.isArray(currentSettings.formatting?.localAiKeywords)
          ) {
            setLocalAiKeywords(
              currentSettings.formatting.localAiKeywords
                .filter((k): k is string => typeof k === 'string')
                .map((k) => k.trim())
                .filter(Boolean),
            );
          }
          if (
            !dirty.has('localAiTranslateTo') &&
            typeof currentSettings.formatting?.localAiTranslateTo === 'string' &&
            currentSettings.formatting.localAiTranslateTo.trim()
          ) {
            setLocalAiTranslateTo(currentSettings.formatting.localAiTranslateTo.trim());
          }
          if (!dirty.has('styleCategory')) {
            const loadedCat =
              currentSettings.formatting?.activeStyleCategory ??
              currentSettings.styles?.activeCategory;
            if (
              loadedCat === 'personal' ||
              loadedCat === 'work' ||
              loadedCat === 'email' ||
              loadedCat === 'ai'
            ) {
              setStyleCategory(loadedCat);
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

      if (!cancelled) {
        await refreshMicDevices();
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
  }, [effectiveWebMode, refreshMicDevices]);

  // Keep microphone list fresh when devices are plugged/unplugged or permission changes
  useEffect(() => {
    void refreshMicDevices();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) {
      return undefined;
    }
    const onChange = () => {
      void refreshMicDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', onChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', onChange);
    };
  }, [permissions.microphone, refreshMicDevices]);

  // Step 1: Live green sound meter on chosen microphone once mic permission is allowed
  // Auto-pauses immediately on document.hidden, window blur, or recording start so mic is never held locked.
  useEffect(() => {
    if (step !== 'permissions' || permissions.microphone !== 'granted' || micMeterPausedByUser) {
      stopStep1MicMeter();
      return undefined;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      stopStep1MicMeter();
      setMicMeterPausedByUser(true);
      return undefined;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return undefined;
    }
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) {
      return undefined;
    }

    let cancelled = false;

    const pauseOnHideOrBlur = () => {
      if (cancelled) return;
      cancelled = true;
      stopStep1MicMeter();
      setMicMeterPausedByUser(true);
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        pauseOnHideOrBlur();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', pauseOnHideOrBlur);
    }

    const bridge = getBridge();
    let unsubRecStart: Unsubscribe | undefined;
    try {
      if (typeof bridge?.events?.onRecordingStart === 'function') {
        unsubRecStart = bridge.events.onRecordingStart(() => pauseOnHideOrBlur());
      } else if (typeof bridge?.on === 'function') {
        unsubRecStart = bridge.on(IPC_CHANNELS.EVENT_RECORDING_START, () => pauseOnHideOrBlur());
      }
    } catch {
      // Ignore if event channel unavailable in web mode.
    }

    const startMeter = async () => {
      stopStep1MicMeter();
      try {
        const stream = await openMicStream(selectedMicId);
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        meterStreamRef.current = stream;
        const ctx = new AudioCtx();
        meterCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);

        setMicMeterActive(true);
        void refreshMicDevices();

        const samples = new Uint8Array(analyser.fftSize);
        const loop = () => {
          if (cancelled) return;
          analyser.getByteTimeDomainData(samples);
          let sumSq = 0;
          for (let i = 0; i < samples.length; i += 1) {
            const norm = (samples[i]! - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / samples.length);
          const boosted = Math.min(1, rms * 4.2);
          setMicMeterLevel(boosted);
          if (boosted > 0.08) {
            setMicHeardVoice(true);
          }
          meterRafRef.current = window.requestAnimationFrame(loop);
        };
        meterRafRef.current = window.requestAnimationFrame(loop);
      } catch {
        setMicMeterActive(false);
      }
    };

    void startMeter();

    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('blur', pauseOnHideOrBlur);
      }
      if (typeof unsubRecStart === 'function') unsubRecStart();
      stopStep1MicMeter();
    };
  }, [micMeterPausedByUser, permissions.microphone, refreshMicDevices, selectedMicId, step, stopStep1MicMeter]);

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

  // Enable native CGEvent test mode on key/mouse capture and live test steps
  useEffect(() => {
    const needsNativeTestMode =
      step === 'keyboard-hold' ||
      step === 'keyboard-tap' ||
      step === 'mouse-setup' ||
      step === 'test-keyboard' ||
      step === 'test-mouse';

    if (needsNativeTestMode) {
      setNativeTestMode(true);
      return () => {
        setNativeTestMode(false);
      };
    }
    peakModifiersRef.current.clear();
    setHeldTokens([]);
    setTapHeldTokens([]);
    setCapturingTapKey(false);
    setActiveMouseBtn(null);
    return undefined;
  }, [step]);

  // Stop any running audio/simulation when switching away from test steps
  useEffect(() => {
    const isTestStep = step === 'test-keyboard' || step === 'test-mouse';
    if (!isTestStep) {
      clearSimulationTimers();
      stopAudioHardware();
      handsFreeLockedRef.current = false;
      mouseToggleLockedRef.current = false;
      pendingDoubleTapUntilRef.current = 0;
      setActiveTask(null);
      setTestModeHint('');
      if (notchPhaseRef.current === 'listening' || notchPhaseRef.current === 'checking') {
        updateNotchPhase('ready');
        setNotchBars([...IDLE_BARS]);
      }
    } else {
      // Reset transient voice UI cleanly when switching between Step 6 and Step 7
      clearSimulationTimers();
      stopAudioHardware();
      handsFreeLockedRef.current = false;
      mouseToggleLockedRef.current = false;
      pendingDoubleTapUntilRef.current = 0;
      setActiveTask(null);
      setVoiceError(null);
      setTestModeHint('');
      setLiveTranscript('');
      setListenSeconds(0);
      setNotchBars([...IDLE_BARS]);
      updateNotchPhase('ready');
    }
  }, [clearSimulationTimers, setActiveTask, step, stopAudioHardware, updateNotchPhase]);

  // Unmount cleanup
  useEffect(() => {
    return () => {
      stopStep1MicMeter();
      clearSimulationTimers();
      stopAudioHardware();
      setNativeTestMode(false);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (previewCopyTimerRef.current !== null) window.clearTimeout(previewCopyTimerRef.current);
      if (micSavedTimerRef.current !== null) window.clearTimeout(micSavedTimerRef.current);
    };
  }, [clearSimulationTimers, stopAudioHardware, stopStep1MicMeter]);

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
      setCapturingTapKey(false);
      peakModifiersRef.current.clear();
      setHeldTokens([]);
      setTapHeldTokens([]);
      persistProgress(target);
      setStep(target);
    },
    [persistProgress],
  );

  /* ------------------------------------------------------------------------
     Step 1 Handlers: Microphone & Accessibility
     ------------------------------------------------------------------------ */
  const handleAllowMicrophone = useCallback(async () => {
    setPermissionNote('');
    const bridge = getBridge();
    try {
      if (!effectiveWebMode && bridge?.app?.requestPermission) {
        const granted = await bridge.app.requestPermission('microphone');
        setPermissions((prev) => ({ ...prev, microphone: granted ? 'granted' : 'denied' }));
        if (granted) {
          setMicVerified(true);
          setMicMeterPausedByUser(false);
          await refreshMicDevices();
        } else {
          setPermissionNote('Turn on Open Flow in Mac Privacy & Security → Microphone.');
        }
        return;
      }

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function'
      ) {
        const stream = await openMicStream(selectedMicId);
        for (const track of stream.getTracks()) {
          track.stop();
        }
        setPermissions((prev) => ({ ...prev, microphone: 'granted' }));
        setMicVerified(true);
        setMicMeterPausedByUser(false);
        await refreshMicDevices();
        return;
      }

      setPermissions((prev) => ({ ...prev, microphone: 'granted' }));
      setMicVerified(true);
    } catch {
      setPermissions((prev) => ({ ...prev, microphone: 'denied' }));
      setPermissionNote('Browser blocked mic access. Allow it in your browser bar or continue.');
    }
  }, [effectiveWebMode, refreshMicDevices, selectedMicId]);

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
          setPermissionNote('Toggle Open Flow on in System Settings → Accessibility.');
        }
      }
    } catch {
      // Non-fatal.
    }
  }, [effectiveWebMode]);

  /* ------------------------------------------------------------------------
     Step 2: Quick Hold Key Capture (Auto-Armed!)
     ------------------------------------------------------------------------ */
  const commitHoldKey = useCallback(
    (rawCombo: string) => {
      const normalized = unwrapDoubleTrigger(rawCombo);
      if (!normalized || normalized === 'Escape' || isMouseTrigger(normalized)) {
        peakModifiersRef.current.clear();
        setHeldTokens([]);
        return;
      }
      const nextPreset = inferKeyboardPreset(normalized);
      peakModifiersRef.current.clear();
      setHeldTokens([]);
      markDirty('hotkey');
      setHotkey(normalized);
      setKeyboardPreset(nextPreset);
      setHotkeyCapturedNow(true);
      setHotkeyVerified(true);

      const nextToggle =
        handsFreeMode === 'custom' && customTapKey.trim()
          ? normalizeTriggerToken(customTapKey)
          : buildDoubleTrigger(normalized);

      persistHotkeysNow({
        pushToTalk: normalized,
        toggleDictation: nextToggle,
        keyboardPreset: nextPreset,
        mouseButton,
        mouseSendButton,
      });
    },
    [
      customTapKey,
      handsFreeMode,
      markDirty,
      mouseButton,
      mouseSendButton,
      persistHotkeysNow,
    ],
  );

  useEffect(() => {
    if (step !== 'keyboard-hold') return;

    const resetHoldCapture = () => {
      peakModifiersRef.current.clear();
      setHeldTokens([]);
    };

    const isInteractiveNavControl = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.closest('[data-testid="shortcut-test-stage"]')) return false;
      return Boolean(target.closest('button, summary, a, input, select, textarea'));
    };

    const handleNativeInput = (evt: NativeInputEvent) => {
      if (!isWindowFocusedForNativeInput()) return;
      if (evt.kind === 'mouse' || isMouseTrigger(evt.trigger || '')) return;
      const trigger = normalizeTriggerToken(evt.trigger || '');
      const heldNorm = Array.isArray(evt.held)
        ? evt.held.map(normalizeTriggerToken).filter(Boolean)
        : [];

      if (trigger === 'Escape' || heldNorm.includes('Escape') || evt.keyCode === 53) {
        resetHoldCapture();
        return;
      }

      if (evt.action === 'down') {
        if (trigger === 'CapsLock' || evt.keyCode === 57) {
          commitHoldKey('CapsLock');
          return;
        }
        const rawTokens =
          heldNorm.length > 0
            ? heldNorm
            : trigger
              ? trigger.split('+').map(normalizeTriggerToken).filter(Boolean)
              : [];
        if (rawTokens.includes('Escape')) {
          resetHoldCapture();
          return;
        }

        const hasModifier =
          peakModifiersRef.current.size > 0 || rawTokens.some((tok) => MODIFIER_TOKENS.has(tok));
        const hasNonShiftModifier =
          Array.from(peakModifiersRef.current).some((m) => m !== 'Shift' && m !== 'RightShift') ||
          rawTokens.some(
            (tok) => MODIFIER_TOKENS.has(tok) && tok !== 'Shift' && tok !== 'RightShift',
          );
        const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
        const isTabKey = trigger === 'Tab' || rawTokens.includes('Tab') || evt.keyCode === 48;
        if (isTabKey && !hasNonShiftModifier) {
          resetHoldCapture();
          return;
        }
        if (!hasModifier) {
          const isBareReturn =
            trigger === 'Return' ||
            trigger === 'Enter' ||
            rawTokens.includes('Return') ||
            rawTokens.includes('Enter') ||
            evt.keyCode === 36 ||
            evt.keyCode === 76;
          const isBareSpace =
            trigger === 'Space' || rawTokens.includes('Space') || evt.keyCode === 49;
          if ((isBareReturn || isBareSpace) && isInteractiveNavControl(activeEl)) {
            return;
          }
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
          const combo = modPrefix ? `${modPrefix}+${nonModifiers[0]}` : nonModifiers[0]!;
          commitHoldKey(combo);
        } else {
          setHeldTokens(Array.from(peakModifiersRef.current));
        }
        return;
      }

      if (peakModifiersRef.current.size > 0) {
        commitHoldKey(canonicalizeModifierCombo(peakModifiersRef.current));
      } else {
        setHeldTokens([]);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.code === 'Escape') {
        resetHoldCapture();
        return;
      }
      if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) {
        resetHoldCapture();
        return;
      }
      if (
        isInteractiveNavControl(event.target) &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        !event.shiftKey &&
        (event.key === 'Enter' || event.key === ' ')
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'CapsLock' || event.code === 'CapsLock') {
        commitHoldKey('CapsLock');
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

      if (['Meta', 'Control', 'Alt', 'Shift', 'Fn'].includes(event.key) || event.code === 'Fn') {
        setHeldTokens(Array.from(peakModifiersRef.current));
        return;
      }

      const keyName = resolveDomKeyName(event);
      const modPrefix =
        peakModifiersRef.current.size > 0
          ? canonicalizeModifierCombo(peakModifiersRef.current)
          : '';
      commitHoldKey(modPrefix ? `${modPrefix}+${keyName}` : keyName);
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.code === 'Escape') {
        resetHoldCapture();
        return;
      }
      if (peakModifiersRef.current.size > 0) {
        event.preventDefault();
        event.stopPropagation();
        commitHoldKey(canonicalizeModifierCombo(peakModifiersRef.current));
      } else {
        setHeldTokens([]);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);

    let unsubNative: Unsubscribe | undefined;
    const bridge = getBridge();
    try {
      if (typeof bridge?.events?.onNativeInput === 'function') {
        unsubNative = bridge.events.onNativeInput(handleNativeInput);
      } else if (typeof bridge?.on === 'function') {
        unsubNative = bridge.on(IPC_CHANNELS.EVENT_NATIVE_INPUT, (payload) => {
          if (isRecord(payload)) handleNativeInput(payload as unknown as NativeInputEvent);
        });
      }
    } catch {
      // Ignore in web mode.
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, [commitHoldKey, step]);

  /* ------------------------------------------------------------------------
     Step 3: Hands-Free Shortcut (Option A: Double-press Hold Key | Option B: Custom Key)
     ------------------------------------------------------------------------ */
  const handleSelectDoubleHandsFree = useCallback(() => {
    markDirty('toggleDictation');
    peakModifiersRef.current.clear();
    setTapHeldTokens([]);
    setCapturingTapKey(false);
    setHandsFreeMode('double');
    const dbl = buildDoubleTrigger(hotkey);
    persistHotkeysNow({
      pushToTalk: hotkey,
      toggleDictation: dbl,
      keyboardPreset,
      mouseButton,
      mouseSendButton,
    });
  }, [hotkey, keyboardPreset, markDirty, mouseButton, mouseSendButton, persistHotkeysNow]);

  const commitCustomTapKey = useCallback(
    (rawCombo: string) => {
      const normalized = unwrapDoubleTrigger(rawCombo);
      if (!normalized || normalized === 'Escape' || isMouseTrigger(normalized)) {
        peakModifiersRef.current.clear();
        setTapHeldTokens([]);
        setCapturingTapKey(false);
        return;
      }
      peakModifiersRef.current.clear();
      setTapHeldTokens([]);
      markDirty('toggleDictation');
      setHandsFreeMode('custom');
      setCustomTapKey(normalized);
      setCapturingTapKey(false);
      setTapCapturedNow(true);
      persistHotkeysNow({
        pushToTalk: hotkey,
        toggleDictation: normalized,
        keyboardPreset,
        mouseButton,
        mouseSendButton,
      });
    },
    [hotkey, keyboardPreset, markDirty, mouseButton, mouseSendButton, persistHotkeysNow],
  );

  useEffect(() => {
    if (step !== 'keyboard-tap' || !capturingTapKey) return;

    const cancelTapCapture = () => {
      peakModifiersRef.current.clear();
      setTapHeldTokens([]);
      setCapturingTapKey(false);
    };

    const handleNativeInput = (evt: NativeInputEvent) => {
      if (!isWindowFocusedForNativeInput()) return;
      if (evt.kind === 'mouse' || isMouseTrigger(evt.trigger || '')) return;
      const trigger = normalizeTriggerToken(evt.trigger || '');
      const heldNorm = Array.isArray(evt.held)
        ? evt.held.map(normalizeTriggerToken).filter(Boolean)
        : [];

      if (trigger === 'Escape' || heldNorm.includes('Escape') || evt.keyCode === 53) {
        cancelTapCapture();
        return;
      }

      if (evt.action === 'down') {
        if (trigger === 'CapsLock' || evt.keyCode === 57) {
          commitCustomTapKey('CapsLock');
          return;
        }
        const rawTokens =
          heldNorm.length > 0
            ? heldNorm
            : trigger
              ? trigger.split('+').map(normalizeTriggerToken).filter(Boolean)
              : [];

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
          commitCustomTapKey(modPrefix ? `${modPrefix}+${nonModifiers[0]}` : nonModifiers[0]!);
        } else {
          setTapHeldTokens(Array.from(peakModifiersRef.current));
        }
        return;
      }

      if (peakModifiersRef.current.size > 0) {
        commitCustomTapKey(canonicalizeModifierCombo(peakModifiersRef.current));
      } else {
        setTapHeldTokens([]);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancelTapCapture();
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'CapsLock' || event.code === 'CapsLock') {
        commitCustomTapKey('CapsLock');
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

      if (['Meta', 'Control', 'Alt', 'Shift', 'Fn'].includes(event.key) || event.code === 'Fn') {
        setTapHeldTokens(Array.from(peakModifiersRef.current));
        return;
      }

      const keyName = resolveDomKeyName(event);
      const modPrefix =
        peakModifiersRef.current.size > 0
          ? canonicalizeModifierCombo(peakModifiersRef.current)
          : '';
      commitCustomTapKey(modPrefix ? `${modPrefix}+${keyName}` : keyName);
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.code === 'Escape') {
        cancelTapCapture();
        return;
      }
      if (peakModifiersRef.current.size > 0) {
        event.preventDefault();
        event.stopPropagation();
        commitCustomTapKey(canonicalizeModifierCombo(peakModifiersRef.current));
      } else {
        setTapHeldTokens([]);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);

    let unsubNative: Unsubscribe | undefined;
    const bridge = getBridge();
    try {
      if (typeof bridge?.events?.onNativeInput === 'function') {
        unsubNative = bridge.events.onNativeInput(handleNativeInput);
      } else if (typeof bridge?.on === 'function') {
        unsubNative = bridge.on(IPC_CHANNELS.EVENT_NATIVE_INPUT, (payload) => {
          if (isRecord(payload)) handleNativeInput(payload as unknown as NativeInputEvent);
        });
      }
    } catch {
      // Ignore in web mode.
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, [capturingTapKey, commitCustomTapKey, step]);

  /* ------------------------------------------------------------------------
     Step 4: Mouse Side Button Capture (AUTO-ARMED IMMEDIATELY!)
     Listens to Native Swift onNativeInput + DOM mousedown/auxclick + Logi Cmd+[ / Cmd+]
     ------------------------------------------------------------------------ */
  const commitMouseButton = useCallback(
    (rawBtn: string, options?: { viaLogi?: boolean }) => {
      const normalized = normalizeTriggerToken(rawBtn);
      if (!normalized || !isMouseTrigger(normalized)) return;

      const now = Date.now();
      const viaLogi = Boolean(options?.viaLogi);
      const prevCommit = lastMouseCommitRef.current;
      if (prevCommit && prevCommit.button === normalized && now - prevCommit.at < 300) {
        if (viaLogi && !prevCommit.viaLogi) {
          prevCommit.viaLogi = true;
          setMouseLogiHint(
            `Detected via Logi Options+ (${normalized === 'Mouse4' ? '⌘[' : '⌘]'})`,
          );
        }
        return;
      }
      lastMouseCommitRef.current = { button: normalized, viaLogi, at: now };

      markDirty('mouseButton');
      setMouseButton(normalized);
      setMouseVerified(true);
      setActiveMouseBtn(normalized);
      setMouseLogiHint(
        viaLogi
          ? `Detected via Logi Options+ (${normalized === 'Mouse4' ? '⌘[' : '⌘]'})`
          : '',
      );

      // Never auto-conflict mouseSendButton!
      const nextSend =
        mouseSendButton && normalizeTriggerToken(mouseSendButton) === normalized
          ? ''
          : mouseSendButton;
      if (nextSend !== mouseSendButton) {
        markDirty('mouseSendButton');
        setMouseSendButton(nextSend);
      }

      persistHotkeysNow({
        pushToTalk: hotkey,
        toggleDictation: effectiveTapShortcut,
        keyboardPreset,
        mouseButton: normalized,
        mouseSendButton: nextSend,
      });
    },
    [
      effectiveTapShortcut,
      hotkey,
      keyboardPreset,
      markDirty,
      mouseSendButton,
      persistHotkeysNow,
    ],
  );

  const handleClearMouseButton = useCallback(() => {
    lastMouseCommitRef.current = null;
    markDirty('mouseButton');
    markDirty('mouseSendButton');
    setMouseButton('');
    setMouseSendButton('');
    setMouseVerified(false);
    setActiveMouseBtn(null);
    setMouseLogiHint('');
    persistHotkeysNow({
      pushToTalk: hotkey,
      toggleDictation: effectiveTapShortcut,
      keyboardPreset,
      mouseButton: '',
      mouseSendButton: '',
    });
  }, [effectiveTapShortcut, hotkey, keyboardPreset, markDirty, persistHotkeysNow]);

  useEffect(() => {
    if (step !== 'mouse-setup') return;

    const handleNativeInput = (evt: NativeInputEvent) => {
      if (!isWindowFocusedForNativeInput()) return;
      const mapped = mapNativeMouseEvent(evt);
      if (!mapped) return;
      if (evt.action === 'down') {
        commitMouseButton(mapped.button, { viaLogi: mapped.viaLogi });
      } else if (evt.action === 'up') {
        setActiveMouseBtn(null);
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped) return;
      event.preventDefault();
      event.stopPropagation();
      commitMouseButton(mapped);
    };

    const handleMouseUp = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped) return;
      event.preventDefault();
      event.stopPropagation();
      setActiveMouseBtn(null);
    };

    const handleAuxClick = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped) return;
      // Only suppress browser middle-click auto-scroll/navigation; mousedown & onNativeInput already commit.
      event.preventDefault();
      event.stopPropagation();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const logiMapped = mapLogiDomKeyToMouse(event);
      if (!logiMapped) return;
      event.preventDefault();
      event.stopPropagation();
      commitMouseButton(logiMapped, { viaLogi: true });
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (
        event.key === '[' ||
        event.key === ']' ||
        event.code === 'BracketLeft' ||
        event.code === 'BracketRight'
      ) {
        setActiveMouseBtn(null);
      }
    };

    window.addEventListener('mousedown', handleMouseDown, true);
    window.addEventListener('mouseup', handleMouseUp, true);
    window.addEventListener('auxclick', handleAuxClick, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);

    let unsubNative: Unsubscribe | undefined;
    const bridge = getBridge();
    try {
      if (typeof bridge?.events?.onNativeInput === 'function') {
        unsubNative = bridge.events.onNativeInput(handleNativeInput);
      } else if (typeof bridge?.on === 'function') {
        unsubNative = bridge.on(IPC_CHANNELS.EVENT_NATIVE_INPUT, (payload) => {
          if (isRecord(payload)) handleNativeInput(payload as unknown as NativeInputEvent);
        });
      }
    } catch {
      // Ignore in web mode.
    }

    return () => {
      lastMouseCommitRef.current = null;
      window.removeEventListener('mousedown', handleMouseDown, true);
      window.removeEventListener('mouseup', handleMouseUp, true);
      window.removeEventListener('auxclick', handleAuxClick, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, [commitMouseButton, step]);

  /* ------------------------------------------------------------------------
     Step 5: Voice Bar Position (Bottom Bar vs Top Notch)
     ------------------------------------------------------------------------ */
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

  /* ------------------------------------------------------------------------
     Steps 6 & 7: Real Local Voice Capture & Live Preview
     ------------------------------------------------------------------------ */
  const markTaskVerified = useCallback(
    (task: KeyboardTestTask | 'mouse' | null) => {
      if (step === 'test-mouse' || task === 'mouse') {
        setMouseTestVerified(true);
        setMouseVerified(true);
        return;
      }
      if (task === 'hands-free') {
        setHandsFreeVerified(true);
        setHotkeyVerified(true);
      } else {
        setQuickHoldVerified(true);
        setHotkeyVerified(true);
      }
    },
    [step],
  );

  const finalizeVoiceTest = useCallback(
    async (
      rawSpoken: string,
      elapsedMs: number,
      audioBlob: Blob | null,
      extra?: {
        preformattedText?: string;
        reportedWpm?: number;
        nativeError?: string | null;
        taskOverride?: KeyboardTestTask | 'mouse' | null;
      },
    ) => {
      const completedTask = extra?.taskOverride ?? activeTestTaskRef.current;
      updateNotchPhase('checking');
      const startCheck = Date.now();

      let transcript = rawSpoken.trim();
      let transcribeErrorMessage: string | null = extra?.nativeError ?? null;

      if (
        effectiveWebMode &&
        !transcript &&
        audioBlob &&
        audioBlob.size > 0 &&
        typeof fetch === 'function'
      ) {
        try {
          const form = new FormData();
          form.append('file', audioBlob, 'voice-test.webm');
          const res = await fetch('/api/transcribe', {
            method: 'POST',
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
                error?: { message?: string };
              };
              transcribeErrorMessage = errPayload?.error?.message ?? null;
            } catch {
              // Ignore non-JSON error body.
            }
          }
        } catch {
          // Fall back cleanly below.
        }
      }

      const remaining = Math.max(0, 520 - (Date.now() - startCheck));
      if (remaining > 0) {
        await new Promise<void>((resolve) => {
          const id = window.setTimeout(resolve, remaining);
          simTimersRef.current.push(id);
        });
      }

      if (!transcript) {
        updateNotchPhase('ready');
        setNotchBars([...IDLE_BARS]);
        setActiveTask(null);

        if (transcribeErrorMessage) {
          setVoiceError(
            `${transcribeErrorMessage} — try speaking again or click "Simulate Voice Test".`,
          );
          return;
        }
        setVoiceError(
          'No words heard yet — speak a short phrase or click "Simulate Voice Test" below.',
        );
        return;
      }

      const checked = cleanAndCheckTranscript(transcript);
      const result: CheckedTranscriptResult =
        extra?.preformattedText && extra.preformattedText.trim()
          ? {
              rawText: transcript,
              cleanedText: extra.preformattedText.trim(),
              fixes: checked.fixes.length > 0 ? checked.fixes : ['Cleaned locally'],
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
      markTaskVerified(completedTask);
      setActiveTask(null);
      setTestModeHint('');
      updateNotchPhase('checked');
      setNotchBars([...IDLE_BARS]);
      persistProgress(step, {
        micVerified: true,
        hotkeyVerified: step === 'test-keyboard' ? true : hotkeyVerified,
        mouseVerified: step === 'test-mouse' ? true : mouseVerified,
        testWpm: computedWpm,
        testedTranscript: result.cleanedText,
      });
    },
    [
      effectiveWebMode,
      hotkeyVerified,
      markTaskVerified,
      mouseVerified,
      persistProgress,
      setActiveTask,
      step,
      updateNotchPhase,
    ],
  );

  const stopLiveVoiceTest = useCallback(() => {
    if (notchPhaseRef.current !== 'listening') return;
    handsFreeLockedRef.current = false;
    mouseToggleLockedRef.current = false;
    const elapsedMs = Math.max(1200, Date.now() - listenStartRef.current);
    const spokenSoFar = capturedSpeechRef.current;
    const taskSnapshot = activeTestTaskRef.current;

    if (!effectiveWebMode || usingNativeDictationRef.current) {
      usingNativeDictationRef.current = false;
      const bridge = getBridge();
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
              taskOverride: taskSnapshot,
            });
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : nativeDictationErrorRef.current;
            cleanupNativeDictationListeners();
            void finalizeVoiceTest(spokenSoFar, elapsedMs, null, {
              nativeError: msg || null,
              taskOverride: taskSnapshot,
            });
          });
        return;
      }
      cleanupNativeDictationListeners();
      void finalizeVoiceTest(spokenSoFar, elapsedMs, null, {
        nativeError: nativeDictationErrorRef.current,
        taskOverride: taskSnapshot,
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
        void finalizeVoiceTest(capturedSpeechRef.current || spokenSoFar, elapsedMs, blob, {
          taskOverride: taskSnapshot,
        });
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
    void finalizeVoiceTest(spokenSoFar, elapsedMs, null, { taskOverride: taskSnapshot });
  }, [
    cleanupNativeDictationListeners,
    effectiveWebMode,
    finalizeVoiceTest,
    stopAudioHardware,
    updateNotchPhase,
  ]);

  const startLiveVoiceTest = useCallback(
    async (task: KeyboardTestTask | 'mouse' = step === 'test-mouse' ? 'mouse' : 'hold') => {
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
      setActiveTask(task);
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

      // Electron Desktop Mode: real local IPC dictation bridge
      if (!effectiveWebMode) {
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
          const ipcMode = task === 'hands-free' ? 'toggle' : 'hold';
          void Promise.resolve(bridge.dictation.start({ mode: ipcMode })).catch((err: unknown) => {
            usingNativeDictationRef.current = false;
            if (err instanceof Error && err.message) {
              nativeDictationErrorRef.current = err.message;
            }
          });
        }
        return;
      }

      // Web Mode: Real microphone using the EXACT chosen selectedMicId
      let micStarted = false;
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function'
      ) {
        try {
          const stream = await openMicStream(selectedMicId);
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
            'Microphone unavailable in this browser — click "Simulate Voice Test" to preview.',
          );
        }
      }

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
            // Keep audio recorder running.
          };
          recognition.start();
          recognitionRef.current = recognition;
        } catch {
          // Ignore SpeechRecognition start failures.
        }
      }
    },
    [
      clearSimulationTimers,
      effectiveWebMode,
      getNotchPhase,
      selectedMicId,
      setActiveTask,
      step,
      stopAudioHardware,
      stopLiveVoiceTest,
      updateNotchPhase,
    ],
  );

  const handleCancelVoiceTest = useCallback(() => {
    clearSimulationTimers();
    stopAudioHardware();
    handsFreeLockedRef.current = false;
    mouseToggleLockedRef.current = false;
    setActiveTask(null);
    setLiveTranscript('');
    setListenSeconds(0);
    setNotchBars([...IDLE_BARS]);
    updateNotchPhase('ready');
  }, [clearSimulationTimers, setActiveTask, stopAudioHardware, updateNotchPhase]);

  const handleSimulateVoiceTest = useCallback(
    (explicitTask?: KeyboardTestTask | 'mouse') => {
      const targetTask: KeyboardTestTask | 'mouse' =
        explicitTask ??
        (step === 'test-mouse'
          ? 'mouse'
          : quickHoldVerified && !handsFreeVerified
            ? 'hands-free'
            : 'hold');

      clearSimulationTimers();
      stopAudioHardware();
      isSimulatingRef.current = true;
      setVoiceError(null);
      setTestModeHint('');
      setCheckedResult(null);
      setLiveTranscript('');
      setListenSeconds(0);
      setActiveTask(targetTask);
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
          markTaskVerified(targetTask);
          setActiveTask(null);
          updateNotchPhase('checked');
          setNotchBars([...IDLE_BARS]);
          persistProgress(step, {
            micVerified: true,
            hotkeyVerified: step === 'test-keyboard' ? true : hotkeyVerified,
            mouseVerified: step === 'test-mouse' ? true : mouseVerified,
            testWpm: wpm,
            testedTranscript: result.cleanedText,
          });
        }, 620);
        simTimersRef.current.push(doneId);
      }, 1300);
      simTimersRef.current.push(checkId);
    },
    [
      clearSimulationTimers,
      handsFreeVerified,
      hotkeyVerified,
      markTaskVerified,
      mouseVerified,
      persistProgress,
      quickHoldVerified,
      setActiveTask,
      step,
      stopAudioHardware,
      updateNotchPhase,
    ],
  );

  const handleFinishVoiceTest = useCallback(() => {
    if (notchPhaseRef.current !== 'listening') return;
    if (isSimulatingRef.current) {
      const targetTask = activeTestTaskRef.current;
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
        markTaskVerified(targetTask);
        setActiveTask(null);
        updateNotchPhase('checked');
        setNotchBars([...IDLE_BARS]);
        persistProgress(step, {
          micVerified: true,
          testWpm: wpm,
          testedTranscript: result.cleanedText,
        });
      }, 540);
      simTimersRef.current.push(doneId);
      return;
    }
    stopLiveVoiceTest();
  }, [
    clearSimulationTimers,
    markTaskVerified,
    persistProgress,
    setActiveTask,
    step,
    stopLiveVoiceTest,
    updateNotchPhase,
  ]);

  const handleSpeakPointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (notchPhaseRef.current === 'checking') return;

      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // Ignore where pointer capture is unavailable.
      }

      if (notchPhaseRef.current !== 'listening') {
        speakPointerDownAtRef.current = Date.now();
        speakStartedOnDownRef.current = true;
        const defaultTask: KeyboardTestTask | 'mouse' =
          step === 'test-mouse'
            ? 'mouse'
            : quickHoldVerified && !handsFreeVerified
              ? 'hands-free'
              : 'hold';
        void startLiveVoiceTest(defaultTask);
      } else {
        speakPointerDownAtRef.current = Date.now();
        speakStartedOnDownRef.current = false;
      }
    },
    [handsFreeVerified, quickHoldVerified, startLiveVoiceTest, step],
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
      if (delta >= 0 && delta < 80) return;
    }
    if (notchPhaseRef.current === 'checking') return;
    if (notchPhaseRef.current === 'listening') {
      stopLiveVoiceTest();
    } else {
      const defaultTask: KeyboardTestTask | 'mouse' =
        step === 'test-mouse'
          ? 'mouse'
          : quickHoldVerified && !handsFreeVerified
            ? 'hands-free'
            : 'hold';
      void startLiveVoiceTest(defaultTask);
    }
  }, [handsFreeVerified, quickHoldVerified, startLiveVoiceTest, step, stopLiveVoiceTest]);

  const handleCopyPreview = useCallback(async () => {
    const text = checkedResult?.cleanedText;
    if (!text) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Ignore clipboard failures.
    }
    setCopiedPreview(true);
    if (previewCopyTimerRef.current !== null) {
      window.clearTimeout(previewCopyTimerRef.current);
    }
    previewCopyTimerRef.current = window.setTimeout(() => setCopiedPreview(false), 1800);
  }, [checkedResult?.cleanedText]);

  /* ------------------------------------------------------------------------
     Step 6 Listener: Try Keyboard Shortcuts (Quick Hold + Hands-Free!)
     ------------------------------------------------------------------------ */
  useEffect(() => {
    if (step !== 'test-keyboard') return;

    const holdKeyNorm = unwrapDoubleTrigger(hotkey);
    const tapIsDouble = isDoubleTrigger(effectiveTapShortcut);
    const doubleKeyNorm = tapIsDouble ? unwrapDoubleTrigger(effectiveTapShortcut) : '';
    const hasSeparateDoubleKey =
      tapIsDouble && Boolean(doubleKeyNorm) && doubleKeyNorm !== holdKeyNorm;
    const customTapNorm = tapIsDouble ? '' : unwrapDoubleTrigger(effectiveTapShortcut);
    let separateDoubleDownAt = 0;
    let separateDoubleChorded = false;

    const isTextInputFocused = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      return (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      );
    };

    const handleHoldKeyDown = (source: 'native' | 'dom') => {
      if (isDuplicateCrossSource('down', holdKeyNorm, source)) return;
      if (notchPhaseRef.current === 'checking') return;

      if (hasSeparateDoubleKey) {
        separateDoubleChorded = true;
        separateDoubleDownAt = 0;
        pendingDoubleTapUntilRef.current = 0;
      }

      // If Hands-Free is currently locked ON, pressing the key stops & verifies Hands-Free!
      if (notchPhaseRef.current === 'listening' && handsFreeLockedRef.current) {
        stopLiveVoiceTest();
        return;
      }

      const now = Date.now();
      // Second fast tap within window -> Lock Hands-Free ON!
      if (tapIsDouble && !hasSeparateDoubleKey && now <= pendingDoubleTapUntilRef.current) {
        pendingDoubleTapUntilRef.current = 0;
        handsFreeLockedRef.current = true;
        setTestModeHint(`Hands-Free ON — speak freely, then press ${formatShortcutLabel(hotkey)} to stop`);
        void startLiveVoiceTest('hands-free');
        return;
      }

      if (notchPhaseRef.current !== 'listening') {
        keyDownAtRef.current = now;
        handsFreeLockedRef.current = false;
        setTestModeHint(`Holding ${formatShortcutLabel(hotkey)}… keep holding while speaking`);
        void startLiveVoiceTest('hold');
      }
    };

    const handleHoldKeyUp = (source: 'native' | 'dom') => {
      if (isDuplicateCrossSource('up', holdKeyNorm, source)) return;
      if (handsFreeLockedRef.current) return; // Stay locked ON in hands-free mode!
      if (notchPhaseRef.current !== 'listening') return;
      if (activeTestTaskRef.current !== 'hold') return;

      const heldMs = Date.now() - keyDownAtRef.current;
      if (tapIsDouble && !hasSeparateDoubleKey && heldMs < HOLD_SPEAK_THRESHOLD_MS) {
        // Quick tap 1: cancel tiny recording quietly and listen for tap 2!
        pendingDoubleTapUntilRef.current = Date.now() + DOUBLE_TAP_WINDOW_MS;
        clearSimulationTimers();
        stopAudioHardware();
        setActiveTask(null);
        setLiveTranscript('');
        setListenSeconds(0);
        setNotchBars([...IDLE_BARS]);
        updateNotchPhase('ready');
        setTestModeHint(
          `Tap ${formatShortcutLabel(hotkey)} once more for Hands-Free, or hold longer for Quick Hold`,
        );
        return;
      }

      stopLiveVoiceTest();
    };

    const handleSeparateDoubleKeyDown = (source: 'native' | 'dom') => {
      if (!hasSeparateDoubleKey) return;
      if (isDuplicateCrossSource('down', doubleKeyNorm, source)) return;
      if (notchPhaseRef.current === 'checking') return;

      if (notchPhaseRef.current === 'listening' && handsFreeLockedRef.current) {
        stopLiveVoiceTest();
        return;
      }

      const now = Date.now();
      if (now <= pendingDoubleTapUntilRef.current) {
        pendingDoubleTapUntilRef.current = 0;
        separateDoubleDownAt = 0;
        separateDoubleChorded = false;
        handsFreeLockedRef.current = true;
        setTestModeHint(
          `Hands-Free ON — speak freely, then press ${formatShortcutLabel(doubleKeyNorm)} to stop`,
        );
        void startLiveVoiceTest('hands-free');
        return;
      }

      if (notchPhaseRef.current !== 'listening') {
        separateDoubleDownAt = now;
        separateDoubleChorded = false;
      }
    };

    const handleSeparateDoubleKeyUp = (source: 'native' | 'dom') => {
      if (!hasSeparateDoubleKey) return;
      if (isDuplicateCrossSource('up', doubleKeyNorm, source)) return;
      if (separateDoubleDownAt <= 0) return;
      const heldMs = Date.now() - separateDoubleDownAt;
      const wasChorded = separateDoubleChorded;
      separateDoubleDownAt = 0;
      separateDoubleChorded = false;

      if (
        !wasChorded &&
        !handsFreeLockedRef.current &&
        notchPhaseRef.current !== 'listening' &&
        heldMs < HOLD_SPEAK_THRESHOLD_MS
      ) {
        pendingDoubleTapUntilRef.current = Date.now() + DOUBLE_TAP_WINDOW_MS;
        setTestModeHint(
          `Tap ${formatShortcutLabel(doubleKeyNorm)} once more for Hands-Free, or hold ${formatShortcutLabel(hotkey)} for Quick Hold`,
        );
      }
    };

    const handleCustomTapDown = (source: 'native' | 'dom') => {
      if (!customTapNorm) return;
      if (isDuplicateCrossSource('down', customTapNorm, source)) return;
      if (notchPhaseRef.current === 'checking') return;

      if (notchPhaseRef.current === 'listening') {
        stopLiveVoiceTest();
      } else {
        handsFreeLockedRef.current = true;
        setTestModeHint(
          `Hands-Free ON — speak freely, then press ${formatShortcutLabel(customTapNorm)} to stop`,
        );
        void startLiveVoiceTest('hands-free');
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTextInputFocused(event.target)) return;
      if (event.repeat) return;

      if (event.key === 'Escape' && notchPhaseRef.current === 'listening') {
        event.preventDefault();
        handleCancelVoiceTest();
        return;
      }

      if (customTapNorm && doesKeyboardEventMatchShortcut(event, customTapNorm)) {
        event.preventDefault();
        handleCustomTapDown('dom');
        return;
      }
      if (doesKeyboardEventMatchShortcut(event, holdKeyNorm)) {
        event.preventDefault();
        handleHoldKeyDown('dom');
        return;
      }
      if (hasSeparateDoubleKey && doesKeyboardEventMatchShortcut(event, doubleKeyNorm)) {
        event.preventDefault();
        handleSeparateDoubleKeyDown('dom');
        return;
      }
      if (hasSeparateDoubleKey && separateDoubleDownAt > 0) {
        separateDoubleChorded = true;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (isTextInputFocused(event.target)) return;

      if (
        hasSeparateDoubleKey &&
        separateDoubleDownAt > 0 &&
        !doesKeyboardEventMatchShortcut(event, doubleKeyNorm)
      ) {
        handleSeparateDoubleKeyUp('dom');
      }

      if (notchPhaseRef.current !== 'listening' || handsFreeLockedRef.current) return;

      const releasedHold =
        (holdKeyNorm === 'Control' && !event.ctrlKey) ||
        (holdKeyNorm === 'RightControl' && event.code === 'ControlRight') ||
        (holdKeyNorm === 'Control+Alt' && (!event.ctrlKey || !event.altKey)) ||
        (holdKeyNorm === 'RightAlt' && event.code === 'AltRight') ||
        (holdKeyNorm === 'Alt' && !event.altKey) ||
        (holdKeyNorm === 'Alt+Space' && (event.code === 'Space' || !event.altKey)) ||
        (holdKeyNorm === 'Fn' && (event.key === 'Fn' || event.code === 'Fn')) ||
        (holdKeyNorm === 'CapsLock' && (event.key === 'CapsLock' || event.code === 'CapsLock')) ||
        !doesKeyboardEventMatchShortcut(event, holdKeyNorm);

      if (releasedHold) {
        handleHoldKeyUp('dom');
      }
    };

    const onNative = (evt: NativeInputEvent) => {
      if (!isWindowFocusedForNativeInput()) return;
      if (evt.kind === 'mouse' || isMouseTrigger(evt.trigger || '')) return;
      if (evt.action === 'down') {
        if (evt.trigger === 'Escape' || evt.keyCode === 53) {
          if (notchPhaseRef.current === 'listening') handleCancelVoiceTest();
          return;
        }
        if (customTapNorm && doesNativeDownMatchTarget(evt, customTapNorm)) {
          handleCustomTapDown('native');
          return;
        }
        if (holdKeyNorm && doesNativeDownMatchTarget(evt, holdKeyNorm)) {
          handleHoldKeyDown('native');
          return;
        }
        if (hasSeparateDoubleKey && doesNativeDownMatchTarget(evt, doubleKeyNorm)) {
          handleSeparateDoubleKeyDown('native');
          return;
        }
        if (hasSeparateDoubleKey && separateDoubleDownAt > 0) {
          separateDoubleChorded = true;
        }
        return;
      }
      if (hasSeparateDoubleKey && doesNativeUpReleaseTarget(evt, doubleKeyNorm)) {
        handleSeparateDoubleKeyUp('native');
      }
      if (holdKeyNorm && doesNativeUpReleaseTarget(evt, holdKeyNorm)) {
        handleHoldKeyUp('native');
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

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, [
    clearSimulationTimers,
    effectiveTapShortcut,
    handleCancelVoiceTest,
    hotkey,
    isDuplicateCrossSource,
    setActiveTask,
    startLiveVoiceTest,
    step,
    stopAudioHardware,
    stopLiveVoiceTest,
    updateNotchPhase,
  ]);

  /* ------------------------------------------------------------------------
     Step 7 Listener: Try Mouse Button (Native + DOM + Logi Options+ Cmd+[/])
     ------------------------------------------------------------------------ */
  useEffect(() => {
    if (step !== 'test-mouse' || !mouseButton) return;
    const targetMouse = normalizeTriggerToken(mouseButton);

    const handleMouseTriggerDown = (source: 'native' | 'dom' | 'logi') => {
      if (isDuplicateCrossSource('down', targetMouse, source)) return;
      if (notchPhaseRef.current === 'checking') return;

      // Second press while toggled ON -> stop & transcribe!
      if (notchPhaseRef.current === 'listening' && mouseToggleLockedRef.current) {
        stopLiveVoiceTest();
        return;
      }

      if (notchPhaseRef.current !== 'listening') {
        mouseDownAtRef.current = Date.now();
        mouseToggleLockedRef.current = source === 'logi'; // Logi synthetic Cmd+[ fires down+up immediately
        setTestModeHint(
          source === 'logi'
            ? `Listening via ${formatShortcutLabel(targetMouse)} — press again to finish`
            : `Listening via ${formatShortcutLabel(targetMouse)} — let go or press again to finish`,
        );
        void startLiveVoiceTest('mouse');
      }
    };

    const handleMouseTriggerUp = (source: 'native' | 'dom' | 'logi') => {
      if (isDuplicateCrossSource('up', targetMouse, source)) return;
      if (notchPhaseRef.current !== 'listening') return;
      if (mouseToggleLockedRef.current) return;

      const heldMs = Date.now() - mouseDownAtRef.current;
      if (heldMs >= HOLD_SPEAK_THRESHOLD_MS) {
        stopLiveVoiceTest();
      } else {
        // Quick click keeps listening hands-free until pressed again
        mouseToggleLockedRef.current = true;
        setTestModeHint(
          `Listening via ${formatShortcutLabel(targetMouse)} — press again to finish`,
        );
      }
    };

    const onMouseDown = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped || mapped !== targetMouse) return;
      event.preventDefault();
      event.stopPropagation();
      handleMouseTriggerDown('dom');
    };

    const onMouseUp = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (!mapped || mapped !== targetMouse) return;
      event.preventDefault();
      event.stopPropagation();
      handleMouseTriggerUp('dom');
    };

    const onAuxClick = (event: MouseEvent) => {
      const mapped = mapDomMouseButton(event.button);
      if (mapped) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && notchPhaseRef.current === 'listening') {
        event.preventDefault();
        handleCancelVoiceTest();
        return;
      }
      const logiMapped = mapLogiDomKeyToMouse(event);
      if (!logiMapped || logiMapped !== targetMouse) return;
      event.preventDefault();
      event.stopPropagation();
      handleMouseTriggerDown('logi');
    };

    const onNative = (evt: NativeInputEvent) => {
      if (!isWindowFocusedForNativeInput()) return;
      const mapped = mapNativeMouseEvent(evt);
      if (!mapped || mapped.button !== targetMouse) return;
      if (evt.action === 'down') {
        handleMouseTriggerDown(mapped.viaLogi ? 'logi' : 'native');
      } else if (evt.action === 'up') {
        handleMouseTriggerUp(mapped.viaLogi ? 'logi' : 'native');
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

    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('mouseup', onMouseUp, true);
    window.addEventListener('auxclick', onAuxClick, true);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('mouseup', onMouseUp, true);
      window.removeEventListener('auxclick', onAuxClick, true);
      window.removeEventListener('keydown', onKeyDown, true);
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, [
    handleCancelVoiceTest,
    isDuplicateCrossSource,
    mouseButton,
    startLiveVoiceTest,
    step,
    stopLiveVoiceTest,
  ]);

  /* ------------------------------------------------------------------------
     Step 8 Handlers: Local AI Keywords, Translation & 1-Click Test
     ------------------------------------------------------------------------ */
  const handleAddKeyword = useCallback(() => {
    const rawParts = keywordDraft
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (rawParts.length === 0) return;

    markDirty('localAiKeywords');
    setLocalAiKeywords((prev) => {
      const lowerSet = new Set(prev.map((k) => k.toLowerCase()));
      const merged = [...prev];
      for (const item of rawParts) {
        if (!lowerSet.has(item.toLowerCase())) {
          lowerSet.add(item.toLowerCase());
          merged.push(item);
        }
      }
      persistLocalAiNow(merged, localAiTranslateTo);
      return merged;
    });
    setKeywordDraft('');
  }, [keywordDraft, localAiTranslateTo, markDirty, persistLocalAiNow]);

  const handleRemoveKeyword = useCallback(
    (target: string) => {
      markDirty('localAiKeywords');
      setLocalAiKeywords((prev) => {
        const next = prev.filter((item) => item !== target);
        persistLocalAiNow(next, localAiTranslateTo);
        return next;
      });
    },
    [localAiTranslateTo, markDirty, persistLocalAiNow],
  );

  const handleSelectTranslateTo = useCallback(
    (nextLang: string) => {
      markDirty('localAiTranslateTo');
      setLocalAiTranslateTo(nextLang);
      persistLocalAiNow(localAiKeywords, nextLang);
    },
    [localAiKeywords, markDirty, persistLocalAiNow],
  );

  const handleTestLocalAi = useCallback(async () => {
    if (localAiTesting) return;
    setLocalAiTesting(true);
    const firstKw = localAiKeywords[0];
    const sampleSentence = firstKw
      ? `umm hey let's send the ${firstKw.toLowerCase()} update on friday at 3, no actually 4`
      : "umm hey let's send the orca follow-up before friday at 3, no actually 4";

    const payload = {
      text: sampleSentence,
      keywords: localAiKeywords,
      translateTo: localAiTranslateTo,
      style: styleCategory,
    };

    try {
      const bridge = getBridge();
      let res:
        | {
            ok: boolean;
            output: string;
            engine: 'local-llama' | 'local-rules';
            model: string;
            latencyMs: number;
          }
        | undefined;

      if (typeof bridge?.localAi?.test === 'function') {
        res = await bridge.localAi.test(payload);
      } else if (!effectiveWebMode && typeof bridge?.invoke === 'function') {
        const raw = await bridge.invoke(IPC_CHANNELS.LOCAL_AI_TEST, payload);
        if (isRecord(raw) && typeof raw.output === 'string') {
          res = {
            ok: raw.ok !== false,
            output: raw.output,
            engine: raw.engine === 'local-llama' ? 'local-llama' : 'local-rules',
            model: typeof raw.model === 'string' ? raw.model : 'Local Mac AI',
            latencyMs: typeof raw.latencyMs === 'number' ? raw.latencyMs : 120,
          };
        }
      }

      if (res && res.output.trim()) {
        setLocalAiResult({
          ok: res.ok,
          input: sampleSentence,
          output: res.output.trim(),
          engine: res.engine,
          model: res.model,
          latencyMs: res.latencyMs,
        });
      } else {
        setLocalAiResult(
          runLocalAiClientFallback(sampleSentence, localAiKeywords, localAiTranslateTo),
        );
      }
    } catch {
      setLocalAiResult(
        runLocalAiClientFallback(sampleSentence, localAiKeywords, localAiTranslateTo),
      );
    } finally {
      setLocalAiTesting(false);
    }
  }, [effectiveWebMode, localAiKeywords, localAiTesting, localAiTranslateTo, styleCategory]);

  /* ------------------------------------------------------------------------
     Step 9 Handler: Pick Your Style
     ------------------------------------------------------------------------ */
  const handleSelectStyle = useCallback(
    (option: StyleCardOption) => {
      markDirty('styleCategory');
      setStyleCategory(option.category);
      persistStyleNow(option);
    },
    [markDirty, persistStyleNow],
  );

  /* ------------------------------------------------------------------------
     Step 10: Download & Complete Setup
     ------------------------------------------------------------------------ */
  const primaryDownloadHref =
    installerInfo.remoteUrl || installerInfo.downloadUrl || '/download/mac';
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
  const terminalInstallCommand = `curl -fL "${terminalDownloadUrl}" -o ~/Downloads/${installerInfo.downloadFilename || 'Open-Flow-0.5.3-arm64.dmg'} && open ~/Downloads/${installerInfo.downloadFilename || 'Open-Flow-0.5.3-arm64.dmg'}`;

  // Track one-time local voice & AI model auto-download status in Desktop mode.
  useEffect(() => {
    if (effectiveWebMode) {
      return;
    }
    const bridge = getBridge();
    if (!bridge) {
      return;
    }
    let cancelled = false;
    const applyStatus = (next: LocalModelsStatus | null | undefined) => {
      if (cancelled || !next) return;
      setModelsStatus(next);
      if (next.downloading || !next.ready) {
        setSawModelsDownload(true);
      }
    };

    const loadInitial = async () => {
      try {
        const res = bridge.models?.getStatus
          ? await bridge.models.getStatus()
          : ((await bridge.invoke?.(IPC_CHANNELS.MODELS_GET_STATUS)) as LocalModelsStatus | undefined);
        applyStatus(res);
        if (res && (!res.ready || !res.allReady) && !res.downloading) {
          const started = bridge.models?.ensureDownload
            ? await bridge.models.ensureDownload()
            : ((await bridge.invoke?.(IPC_CHANNELS.MODELS_ENSURE_DOWNLOAD)) as
                | LocalModelsStatus
                | undefined);
          applyStatus(started);
        }
      } catch {
        // Ignore bridge errors when models IPC is unavailable in older mocks.
      }
    };
    void loadInitial();

    let unsub: Unsubscribe | undefined;
    try {
      if (bridge.events?.onModelsStatus) {
        unsub = bridge.events.onModelsStatus((status) => applyStatus(status));
      } else if (bridge.on) {
        unsub = bridge.on(IPC_CHANNELS.EVENT_MODELS_STATUS, (payload) =>
          applyStatus(payload as LocalModelsStatus),
        );
      }
    } catch {
      // Ignore subscription errors in partial test mocks.
    }

    const onOnline = () => {
      const run = bridge.models?.ensureDownload
        ? bridge.models.ensureDownload()
        : (bridge.invoke?.(IPC_CHANNELS.MODELS_ENSURE_DOWNLOAD) as
            | Promise<LocalModelsStatus | undefined>
            | undefined);
      void Promise.resolve(run)
        .then((next) => applyStatus(next))
        .catch(() => undefined);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
    }

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
      try {
        unsub?.();
      } catch {
        // Ignore cleanup errors.
      }
    };
  }, [effectiveWebMode]);

  const handleRetryModelDownload = useCallback(() => {
    const bridge = getBridge();
    if (!bridge) return;
    const run = bridge.models?.ensureDownload
      ? bridge.models.ensureDownload()
      : (bridge.invoke?.(IPC_CHANNELS.MODELS_ENSURE_DOWNLOAD) as Promise<LocalModelsStatus | undefined>);
    void Promise.resolve(run)
      .then((next) => {
        if (next) setModelsStatus(next);
      })
      .catch(() => undefined);
  }, []);

  const renderModelStatusStrip = (focus: 'whisper' | 'llm' = 'whisper'): React.ReactNode => {
    if (effectiveWebMode || !modelsStatus) {
      return null;
    }
    const target = focus === 'llm' && modelsStatus.whisper.state === 'ready'
      ? modelsStatus.llm
      : modelsStatus.whisper;

    if (target.state === 'ready') {
      if (!sawModelsDownload) {
        return null;
      }
      return (
        <div className="akai-model-strip is-ready" data-testid="model-download-strip" role="status">
          <span className="akai-model-dot is-ok" aria-hidden="true" />
          <span>
            {focus === 'llm'
              ? 'On-device AI brain ready ✓'
              : 'On-device voice engine ready ✓'}
          </span>
        </div>
      );
    }

    if (target.state === 'error') {
      return (
        <div className="akai-model-strip is-error" data-testid="model-download-strip" role="alert">
          <div className="akai-model-strip-row">
            <span className="akai-model-strip-label">
              {target.error || 'Voice engine download paused. Check Wi-Fi and retry.'}
            </span>
            <button
              type="button"
              className="akai-model-retry-btn"
              onClick={handleRetryModelDownload}
            >
              Retry
            </button>
          </div>
        </div>
      );
    }

    const label =
      target.id === 'whisper'
        ? `Setting up on-device voice engine… ${target.percent}%`
        : `Downloading local AI polish model… ${target.percent}%`;

    return (
      <div className="akai-model-strip is-downloading" data-testid="model-download-strip" role="status">
        <div className="akai-model-strip-row">
          <span className="akai-model-strip-label">{label}</span>
          <span className="akai-model-strip-pct">{target.percent}%</span>
        </div>
        <div className="akai-model-bar-track" aria-hidden="true">
          <div
            className="akai-model-bar-fill"
            style={{ width: `${Math.max(4, target.percent)}%` }}
          />
        </div>
      </div>
    );
  };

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

  const selectedStyleOption = useMemo(
    () =>
      STYLE_CARD_OPTIONS.find((opt) => opt.category === styleCategory) ?? STYLE_CARD_OPTIONS[1]!,
    [styleCategory],
  );

  const handleCompleteSetup = useCallback(async () => {
    if (isCompleting) return;
    setIsCompleting(true);
    setCompletionError(null);

    const now = Date.now();
    const safeMouseSend =
      mouseSendButton &&
      mouseButton &&
      normalizeTriggerToken(mouseSendButton) === normalizeTriggerToken(mouseButton)
        ? ''
        : mouseSendButton;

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
        const chosenMicLabel =
          selectedMicId && selectedMicId !== 'default'
            ? (micDevices.find((dev) => dev.deviceId === selectedMicId)?.label ?? '')
            : '';
        const patch = {
          audio: {
            inputDeviceId: selectedMicId || 'default',
            inputDeviceLabel: chosenMicLabel,
          },
          general: {
            overlayPosition,
            notchStyle: overlayPosition === 'top' ? 'notch' : 'pill',
            overlayAlwaysVisible: true,
          },
          hotkeys: {
            pushToTalk: hotkey,
            toggleDictation: effectiveTapShortcut,
            mouseButton,
            mouseSendButton: safeMouseSend,
            keyboardPreset,
          },
          transcription: {
            sttProvider: 'whisper-local',
          },
          formatting: {
            enablePostProcessing: true,
            llmProvider: 'local',
            removeFillerWords: true,
            activeStyleCategory: selectedStyleOption.category,
            defaultStyle: selectedStyleOption.defaultStyle,
            localAiKeywords,
            localAiTranslateTo,
          },
          styles: {
            activeCategory: selectedStyleOption.category,
          },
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
        styleCategory: selectedStyleOption.category,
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
    effectiveTapShortcut,
    effectiveWebMode,
    hotkey,
    hotkeyVerified,
    installerDownloaded,
    isCompleting,
    keyboardPreset,
    localAiKeywords,
    localAiTranslateTo,
    micDevices,
    micVerified,
    mouseButton,
    mouseSendButton,
    mouseVerified,
    onComplete,
    overlayPosition,
    selectedMicId,
    selectedStyleOption,
    testWpm,
  ]);

  /* ------------------------------------------------------------------------
     Derived Labels & Helpers
     ------------------------------------------------------------------------ */
  const stepIndex = Math.max(
    0,
    ONBOARDING_STEPS.findIndex((item) => item.id === step),
  );
  const currentStepDef = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0]!;
  const holdKeycaps = useMemo(() => getKeycapsForShortcut(hotkey), [hotkey]);
  const hotkeyLabel = formatShortcutLabel(hotkey);
  const isComboHoldKey = useMemo(() => normalizeTriggerToken(hotkey).includes('+'), [hotkey]);
  const doubleBaseKey = useMemo(() => getDoublePressBaseKey(hotkey), [hotkey]);
  const doubleBaseLabel = formatShortcutLabel(doubleBaseKey);
  const tapLabel = formatShortcutLabel(effectiveTapShortcut);
  const doubleTapTargetLabel = formatShortcutLabel(unwrapDoubleTrigger(effectiveTapShortcut));
  const customTapLabel = customTapKey ? formatShortcutLabel(customTapKey) : '';
  const mouseLabel = mouseButton ? formatShortcutLabel(mouseButton) : '';
  const selectedMicLabel = useMemo(() => {
    const match = micDevices.find((d) => d.deviceId === selectedMicId);
    return match?.label || 'Default Microphone';
  }, [micDevices, selectedMicId]);

  const heldPreviewLabel = useMemo(() => {
    if (heldTokens.length === 0) return '';
    return formatShortcutLabel(canonicalizeModifierCombo(heldTokens));
  }, [heldTokens]);

  const tapHeldPreviewLabel = useMemo(() => {
    if (tapHeldTokens.length === 0) return '';
    return formatShortcutLabel(canonicalizeModifierCombo(tapHeldTokens));
  }, [tapHeldTokens]);

  const translateLabel = useMemo(
    () =>
      TRANSLATE_OPTIONS.find((opt) => opt.value === localAiTranslateTo)?.label ??
      'Keep my language',
    [localAiTranslateTo],
  );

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

  const showLivePreviewBar =
    step === 'test-keyboard' || (step === 'test-mouse' && Boolean(mouseButton));

  return (
    <div
      className={`akai-flow${!effectiveWebMode ? ' is-desktop' : ''}`}
      data-testid="akai-onboarding-flow"
    >
      <div className="akai-backdrop" aria-hidden="true">
        <div className="akai-backdrop-glow" />
      </div>

      {/* Minimal Top Bar: Brand · Compact Step X of 10 Progress Bar · Quiet Skip */}
      <header className="akai-topbar">
        <div className="akai-brand">
          <span className="akai-brand-mark">
            <BrandWaveIcon />
          </span>
          <span className="akai-brand-name">open flow</span>
        </div>

        <nav className="akai-progress-nav" aria-label="Setup steps">
          <div className="akai-progress-meta">
            <span className="akai-progress-count" data-testid="onboarding-step-counter">
              Step {stepIndex + 1} of {ONBOARDING_STEPS.length}
            </span>
            <span className="akai-progress-sep" aria-hidden="true">
              ·
            </span>
            <span className="akai-progress-name">{currentStepDef.label}</span>
          </div>
          <div className="akai-progress-track" role="list">
            {ONBOARDING_STEPS.map((item, idx) => {
              const isCurrent = item.id === step;
              const isPast = idx < stepIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="listitem"
                  aria-label={`Step ${idx + 1} of ${ONBOARDING_STEPS.length}: ${item.label}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`akai-progress-seg${isCurrent ? ' is-current' : ''}${isPast ? ' is-done' : ''}`}
                  onClick={() => goToStep(item.id)}
                />
              );
            })}
          </div>
        </nav>

        <div className="akai-topbar-right">
          {onSkipToWorkspace ? (
            <button type="button" className="akai-skip-link" onClick={onSkipToWorkspace}>
              Skip
            </button>
          ) : null}
        </div>
      </header>

      {/* Main Centered Single-Focus Calm Stage */}
      <main className="akai-center" aria-label="Open Flow Setup">
        {/* Live Bottom Bar / Top Notch Preview on Steps 6 & 7 */}
        {showLivePreviewBar ? (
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
                  <span className="akai-notch-label is-mint">Cleaned locally ✓</span>
                  {testWpm > 0 ? <span className="akai-notch-wpm">{testWpm} WPM</span> : null}
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        <section className="akai-card" data-step={step}>
          {/* ==============================================================
              STEP 1: MIC & ACCESSIBILITY
             ============================================================== */}
          {step === 'permissions' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Allow mic &amp; typing</h1>
                <p className="akai-subtitle">
                  Pick your microphone and allow typing so Open Flow works everywhere.
                </p>
              </div>

              <div className="akai-perm-list">
                {/* Row 1: Microphone Permission */}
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

                {/* Choose Your Microphone + Live Green Sound Meter */}
                <div className="akai-mic-picker" data-testid="onboarding-mic-picker">
                  <div className="akai-mic-picker-head">
                    <label htmlFor={micSelectId} className="akai-mic-picker-label">
                      Choose Your Microphone
                    </label>
                    {micSavedFlash ? (
                      <span className="akai-mic-saved-pill">Saved ✓</span>
                    ) : null}
                  </div>

                  <div className="akai-mic-select-row">
                    <select
                      id={micSelectId}
                      aria-label="Choose microphone"
                      className="akai-mic-select"
                      value={selectedMicId}
                      onChange={(e) => handleSelectMicrophone(e.target.value)}
                    >
                      {micDevices.map((dev) => (
                        <option key={dev.deviceId} value={dev.deviceId}>
                          {dev.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className={`akai-mic-test-btn${micMeterActive ? ' is-active' : ''}`}
                      onClick={() => {
                        if (permissions.microphone !== 'granted') {
                          void handleAllowMicrophone();
                        } else {
                          setMicMeterPausedByUser((prev) => !prev);
                        }
                      }}
                    >
                      {micMeterActive ? 'Listening ●' : 'Test Mic'}
                    </button>
                  </div>

                  <div className="akai-mic-meter-wrap">
                    <div
                      className="akai-mic-meter-track"
                      role="meter"
                      aria-label="Microphone input level"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(micMeterLevel * 100)}
                    >
                      <div
                        className="akai-mic-meter-fill"
                        style={{
                          width: `${Math.max(micMeterActive ? 4 : 0, Math.round(micMeterLevel * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="akai-mic-meter-meta">
                      <span>
                        {permissions.microphone !== 'granted'
                          ? 'Allow mic above to see the green sound bar move.'
                          : micMeterActive
                            ? 'Talk normally to check your microphone.'
                            : 'Click Test Mic to check your voice level.'}
                      </span>
                      {micHeardVoice ? (
                        <span className="akai-mic-meter-heard">Voice heard ✓</span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Row 2: Accessibility Permission */}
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

              {renderModelStatusStrip('whisper')}

              <div className="akai-card-footer is-end">
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => goToStep('keyboard-hold')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 2: QUICK HOLD KEY (AUTO-ARMED, ZERO PUSHY SUGGESTIONS)
             ============================================================== */}
          {step === 'keyboard-hold' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Pick your hold key</h1>
                <p className="akai-subtitle">Hold this key to talk. Let go to finish.</p>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Press any key you want"
                data-testid="shortcut-test-stage"
                className={`akai-capture-zone is-capturing${
                  hotkeyCapturedNow ? ' is-green-ok' : ''
                }${heldTokens.length > 0 ? ' is-lit' : ''}`}
              >
                {hotkeyCapturedNow || heldTokens.length > 0 ? (
                  <div className="akai-keycaps-row" aria-label={`Active shortcut ${hotkeyLabel}`}>
                    {(heldTokens.length > 0
                      ? getKeycapsForShortcut(canonicalizeModifierCombo(heldTokens))
                      : holdKeycaps
                    ).map((cap, idx) => (
                      <React.Fragment key={`${cap.id}-${idx}`}>
                        {idx > 0 ? <span className="akai-keycap-plus">+</span> : null}
                        <kbd
                          className={`akai-keycap${
                            hotkeyCapturedNow && heldTokens.length === 0
                              ? ' is-green'
                              : ' is-lit is-down'
                          }`}
                        >
                          {cap.symbol ? <span className="akai-keycap-sym">{cap.symbol}</span> : null}
                          <span>{cap.label}</span>
                        </kbd>
                      </React.Fragment>
                    ))}
                  </div>
                ) : (
                  <div className="akai-press-any-prompt">
                    <span className="akai-rec-dot" aria-hidden="true" />
                    <span>Press any key you want</span>
                  </div>
                )}

                <div className="akai-test-feedback" role="status" aria-live="polite">
                  {heldPreviewLabel ? (
                    <span className="akai-capture-status-pill is-live">
                      Holding {heldPreviewLabel}… let go to save
                    </span>
                  ) : hotkeyCapturedNow ? (
                    <span className="akai-green-badge" data-testid="hold-key-captured-badge">
                      <CheckIcon size={13} />
                      <span>Got it ✓ · {hotkeyLabel}</span>
                    </span>
                  ) : (
                    <span className="akai-capture-hint">
                      Current hold key: <strong>{hotkeyLabel}</strong> · press any key or combo to
                      set yours
                    </span>
                  )}
                </div>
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
                  onClick={() => goToStep('keyboard-tap')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 3: HANDS-FREE SHORTCUT (FIXED USAGE)
             ============================================================== */}
          {step === 'keyboard-tap' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Pick your hands-free shortcut</h1>
                <p className="akai-subtitle">
                  Lock talking ON without holding. Press again to finish.
                </p>
              </div>

              <div className="akai-option-stack" role="radiogroup" aria-label="Hands-free shortcut">
                {/* Option A: Double-press Hold Key (Recommended, Pre-selected) */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={handsFreeMode === 'double'}
                  data-testid="handsfree-option-double"
                  className={`akai-option-card${handsFreeMode === 'double' ? ' is-selected' : ''}`}
                  onClick={handleSelectDoubleHandsFree}
                >
                  <div className="akai-option-head">
                    <span
                      className={`akai-radio-dot${handsFreeMode === 'double' ? ' is-checked' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="akai-option-title">Double-press {doubleBaseLabel}</span>
                    <span className="akai-chip-tag">Recommended</span>
                  </div>
                  <p className="akai-option-sub">
                    {isComboHoldKey
                      ? `Tap ${doubleBaseLabel} twice fast to start, tap once to stop.`
                      : 'Tap it twice fast to start, tap once to stop.'}
                  </p>
                </button>

                {/* Option B: Press any other key you want */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={handsFreeMode === 'custom'}
                  data-testid="handsfree-option-custom"
                  className={`akai-option-card${
                    handsFreeMode === 'custom' ? ' is-selected' : ''
                  }${capturingTapKey ? ' is-capturing' : ''}${
                    handsFreeMode === 'custom' && tapCapturedNow && !capturingTapKey
                      ? ' is-green-ok'
                      : ''
                  }`}
                  onClick={() => {
                    peakModifiersRef.current.clear();
                    setTapHeldTokens([]);
                    setHandsFreeMode('custom');
                    setCapturingTapKey(true);
                  }}
                >
                  <div className="akai-option-head">
                    <span
                      className={`akai-radio-dot${handsFreeMode === 'custom' ? ' is-checked' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="akai-option-title">Press any other key you want</span>
                    {handsFreeMode === 'custom' && customTapLabel && !capturingTapKey ? (
                      <span className="akai-green-badge is-compact">
                        <CheckIcon size={11} />
                        <span>{customTapLabel}</span>
                      </span>
                    ) : null}
                  </div>
                  <p className="akai-option-sub" role="status" aria-live="polite">
                    {capturingTapKey
                      ? tapHeldPreviewLabel
                        ? `Holding ${tapHeldPreviewLabel}… let go to save`
                        : 'Listening… press any key or combo now (Esc to cancel)'
                      : handsFreeMode === 'custom' && customTapLabel
                        ? `Got it ✓ · Tap ${customTapLabel} to start and stop. Click to change.`
                        : 'Click here to pick your own custom key or shortcut.'}
                  </p>
                </button>
              </div>

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('keyboard-hold')}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => {
                    persistHotkeysNow({
                      pushToTalk: hotkey,
                      toggleDictation: effectiveTapShortcut,
                      keyboardPreset,
                      mouseButton,
                      mouseSendButton,
                    });
                    goToStep('mouse-setup');
                  }}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 4: SET UP YOUR MOUSE (SIDE BUTTON — AUTO-ARMED + BRIGHT GREEN!)
             ============================================================== */}
          {step === 'mouse-setup' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Press a button on the side of your mouse</h1>
                <p className="akai-subtitle">Use your mouse thumb button to talk anytime.</p>
              </div>

              <div
                data-testid="mouse-capture-stage"
                className={`akai-mouse-capture-box${mouseButton ? ' is-mouse-connected' : ''}${
                  activeMouseBtn ? ' is-pressing' : ''
                }`}
              >
                <div className="akai-mx-mouse-stage">
                  <MxMasterMouseSvg boundButton={mouseButton} activeButton={activeMouseBtn} />
                </div>

                <div className="akai-test-feedback" role="status" aria-live="polite">
                  {mouseButton ? (
                    <span className="akai-mouse-connected-badge" data-testid="mouse-connected-badge">
                      <CheckIcon size={14} />
                      <span>Mouse Connected ✓ ({mouseLabel})</span>
                    </span>
                  ) : (
                    <span className="akai-capture-status-pill">
                      <span className="akai-rec-dot" aria-hidden="true" />
                      <span>Listening right now… click a side button on your mouse</span>
                    </span>
                  )}
                </div>

                {mouseLogiHint ? (
                  <p className="akai-mouse-subnote">{mouseLogiHint}</p>
                ) : !mouseButton ? (
                  <p className="akai-mouse-subnote">
                    Works with MX Master thumb buttons, middle click, and Logi Options+.
                  </p>
                ) : null}

                {mouseButton ? (
                  <button
                    type="button"
                    className="akai-clear-btn"
                    onClick={handleClearMouseButton}
                  >
                    Clear
                  </button>
                ) : null}
              </div>

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('keyboard-tap')}
                >
                  Back
                </button>
                <div className="akai-footer-right-group">
                  {!mouseButton ? (
                    <button
                      type="button"
                      className="akai-btn-back"
                      onClick={() => goToStep('bar-position')}
                    >
                      Skip mouse
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="akai-btn-primary"
                    onClick={() => goToStep('bar-position')}
                  >
                    <span>Continue</span>
                    <ArrowRightIcon />
                  </button>
                </div>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 5: BOTTOM BAR OR TOP NOTCH?
             ============================================================== */}
          {step === 'bar-position' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Where should your voice bar live?</h1>
                <p className="akai-subtitle">
                  Pick the spot that feels calmest while you talk.
                </p>
              </div>

              <div
                className="akai-pos-grid"
                role="radiogroup"
                aria-label="Voice bar position"
              >
                {/* Bottom Bar Card (Default) */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={overlayPosition === 'bottom'}
                  data-testid="bar-pos-bottom"
                  className={`akai-pos-card${overlayPosition === 'bottom' ? ' is-selected' : ''}`}
                  onClick={() => handleSelectOverlayPosition('bottom')}
                >
                  <div className="akai-mini-screen" aria-hidden="true">
                    <div className="akai-mini-menubar" />
                    <div className="akai-mini-pill">
                      <span className="akai-mini-wave" />
                      <span className="akai-mini-wave is-tall" />
                      <span className="akai-mini-wave is-mid" />
                      <span className="akai-mini-wave is-tall" />
                      <span className="akai-mini-wave" />
                    </div>
                    <div className="akai-mini-dock" />
                  </div>
                  <div className="akai-pos-card-foot">
                    <span className="akai-pos-card-title">Bottom Bar</span>
                    {overlayPosition === 'bottom' ? (
                      <span className="akai-pos-check">
                        <CheckIcon size={12} />
                      </span>
                    ) : null}
                  </div>
                  <p className="akai-pos-card-sub">Sleek black pill floating above your Dock.</p>
                </button>

                {/* Top Notch Card */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={overlayPosition === 'top'}
                  data-testid="bar-pos-top"
                  className={`akai-pos-card${overlayPosition === 'top' ? ' is-selected' : ''}`}
                  onClick={() => handleSelectOverlayPosition('top')}
                >
                  <div className="akai-mini-screen" aria-hidden="true">
                    <div className="akai-mini-menubar" />
                    <div className="akai-mini-notch">
                      <span className="akai-mini-dot" />
                      <span className="akai-mini-wave" />
                      <span className="akai-mini-wave is-tall" />
                      <span className="akai-mini-wave" />
                    </div>
                    <div className="akai-mini-dock is-faint" />
                  </div>
                  <div className="akai-pos-card-foot">
                    <span className="akai-pos-card-title">Top Notch</span>
                    {overlayPosition === 'top' ? (
                      <span className="akai-pos-check">
                        <CheckIcon size={12} />
                      </span>
                    ) : null}
                  </div>
                  <p className="akai-pos-card-sub">Compact black notch at top center.</p>
                </button>
              </div>

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('mouse-setup')}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => goToStep('test-keyboard')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 6: TRY YOUR KEYBOARD SHORTCUTS (LONG & SHORT)
             ============================================================== */}
          {step === 'test-keyboard' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Try your keyboard shortcuts</h1>
                <p className="akai-subtitle">
                  Test both quick hold and hands-free with your microphone.
                </p>
              </div>

              {/* Active Mic Strip */}
              <div className="akai-active-mic-strip">
                <span className="akai-active-mic-name">
                  <span className="akai-active-mic-dot" aria-hidden="true" />
                  <span>Mic: {selectedMicLabel}</span>
                </span>
                <button
                  type="button"
                  className="akai-text-link"
                  onClick={() => goToStep('permissions')}
                >
                  Change mic
                </button>
              </div>

              {renderModelStatusStrip('whisper')}

              {/* Two Crystal-Clear Live Mini-Tasks */}
              <div className="akai-task-grid">
                <div
                  className={`akai-task-card${quickHoldVerified ? ' is-done' : ''}${
                    activeTestTask === 'hold' && notchPhase === 'listening' ? ' is-active' : ''
                  }`}
                  data-testid="task-quick-hold"
                >
                  <div className="akai-task-head">
                    <span className="akai-task-num">1. Long (Quick Hold)</span>
                    <span className={`akai-task-badge${quickHoldVerified ? ' is-ok' : ''}`}>
                      {quickHoldVerified
                        ? 'Quick Hold ✓'
                        : activeTestTask === 'hold' && notchPhase === 'listening'
                          ? 'Listening…'
                          : 'Try it'}
                    </span>
                  </div>
                  <p className="akai-task-desc">
                    Hold <strong>{hotkeyLabel}</strong>, say a few words, then let go.
                  </p>
                </div>

                <div
                  className={`akai-task-card${handsFreeVerified ? ' is-done' : ''}${
                    activeTestTask === 'hands-free' && notchPhase === 'listening'
                      ? ' is-active'
                      : ''
                  }`}
                  data-testid="task-hands-free"
                >
                  <div className="akai-task-head">
                    <span className="akai-task-num">2. Short (Hands-Free)</span>
                    <span className={`akai-task-badge${handsFreeVerified ? ' is-ok' : ''}`}>
                      {handsFreeVerified
                        ? 'Hands-Free ✓'
                        : activeTestTask === 'hands-free' && notchPhase === 'listening'
                          ? 'Locked ON'
                          : 'Try it'}
                    </span>
                  </div>
                  <p className="akai-task-desc">
                    {isDoubleTrigger(effectiveTapShortcut) ? (
                      <>
                        Double-press <strong>{doubleTapTargetLabel}</strong>, speak, then press
                        again.
                      </>
                    ) : (
                      <>
                        Tap <strong>{tapLabel}</strong>, speak, then press again.
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Clean Live Test Box */}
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
                      {liveTranscript || testModeHint || 'Listening… speak the sentence above'}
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
                        <p className="akai-heard-before">
                          Heard: &ldquo;{checkedResult.rawText}&rdquo;
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="akai-transcript-placeholder">
                      {testModeHint || (
                        <>
                          Hold <strong>{hotkeyLabel}</strong> or try{' '}
                          <strong>{tapLabel}</strong>, or click below to test.
                        </>
                      )}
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

              <div className="akai-test-utils">
                <button
                  type="button"
                  className="akai-text-link"
                  onClick={() => handleSimulateVoiceTest()}
                  disabled={notchPhase === 'checking'}
                >
                  Simulate Voice Test
                </button>
              </div>

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('bar-position')}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => goToStep('test-mouse')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 7: TRY YOUR MOUSE BUTTON
             ============================================================== */}
          {step === 'test-mouse' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Now try your mouse button</h1>
                {mouseButton ? (
                  <p className="akai-subtitle">
                    Press <strong>{mouseLabel}</strong> on the side of your mouse, speak, and let go
                    (or press again).
                  </p>
                ) : null}
              </div>

              {!mouseButton ? (
                <div className="akai-empty-mouse-card" data-testid="no-mouse-set-card">
                  <p className="akai-empty-mouse-text">
                    No mouse button set — skip or go back to add one
                  </p>
                  <button
                    type="button"
                    className="akai-ghost-btn"
                    onClick={() => goToStep('mouse-setup')}
                  >
                    Add mouse button
                  </button>
                </div>
              ) : (
                <>
                  <div className="akai-mouse-test-status">
                    {mouseTestVerified ? (
                      <span className="akai-green-badge" data-testid="mouse-works-badge">
                        <CheckIcon size={13} />
                        <span>Mouse Works ✓</span>
                      </span>
                    ) : notchPhase === 'listening' ? (
                      <span className="akai-capture-status-pill is-live">
                        Listening via {mouseLabel}…
                      </span>
                    ) : (
                      <span className="akai-capture-status-pill">
                        <span className="akai-rec-dot" aria-hidden="true" />
                        <span>Ready · Press {mouseLabel} on your mouse</span>
                      </span>
                    )}
                  </div>

                  <div
                    className={`akai-dictation-box is-${notchPhase}`}
                    data-testid="mouse-test-box"
                  >
                    <div className="akai-prompt-strip">
                      <span className="akai-prompt-label">Say aloud</span>
                      <span className="akai-prompt-quote">&ldquo;{VOICE_TEST_PROMPT}&rdquo;</span>
                    </div>

                    <div className="akai-transcript-surface" aria-live="polite">
                      {notchPhase === 'listening' ? (
                        <p className="akai-transcript-live">
                          {liveTranscript || testModeHint || `Listening via ${mouseLabel}…`}
                          <span className="akai-caret" aria-hidden="true" />
                        </p>
                      ) : notchPhase === 'checking' ? (
                        <p className="akai-transcript-checking">
                          {liveTranscript || VOICE_TEST_PROMPT}
                        </p>
                      ) : checkedResult && mouseTestVerified ? (
                        <div className="akai-checked-wrap">
                          <p className="akai-transcript-final">{checkedResult.cleanedText}</p>
                          <div className="akai-checked-meta">
                            <span className="akai-checked-badge">
                              <CheckIcon size={12} />
                              <span>Mouse Works ✓</span>
                            </span>
                            {testWpm > 0 ? (
                              <span className="akai-checked-wpm">{testWpm} WPM</span>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <p className="akai-transcript-placeholder">
                          Press <strong>{mouseLabel}</strong> on your mouse, say a sentence, and
                          let go (or press again).
                        </p>
                      )}
                    </div>
                  </div>

                  {voiceError ? (
                    <p className="akai-inline-hint is-warn" role="alert">
                      {voiceError}
                    </p>
                  ) : null}

                  <div className="akai-test-utils">
                    <button
                      type="button"
                      className="akai-text-link"
                      onClick={() => handleSimulateVoiceTest('mouse')}
                      disabled={notchPhase === 'checking'}
                    >
                      Simulate Mouse Test
                    </button>
                  </div>
                </>
              )}

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('test-keyboard')}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => goToStep('local-ai')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 8: LOCAL AI & SHORT KEYWORDS (100% ON YOUR MAC — ZERO CLOUD!)
             ============================================================== */}
          {step === 'local-ai' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">Local AI &amp; short keywords</h1>
                <div className="akai-local-pill" data-testid="local-ai-privacy-pill">
                  <span className="akai-local-dot" aria-hidden="true" />
                  <span>100% Local on Your Mac · Fast &amp; Private · No API Key Needed</span>
                </div>
              </div>

              {renderModelStatusStrip('llm')}

              {/* Short Keywords Editor */}
              <div className="akai-local-block">
                <label htmlFor={keywordInputId} className="akai-field-label">
                  Short keywords
                </label>
                <p className="akai-field-help">
                  Open Flow&apos;s local AI will include and spell these right when they fit.
                </p>
                <div className="akai-keyword-row">
                  <input
                    id={keywordInputId}
                    type="text"
                    className="akai-input"
                    placeholder="e.g. Orca, Kazaar, deadline, follow-up"
                    value={keywordDraft}
                    onChange={(e) => setKeywordDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddKeyword();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="akai-key-save-btn"
                    onClick={handleAddKeyword}
                  >
                    Add
                  </button>
                </div>

                {localAiKeywords.length > 0 ? (
                  <div className="akai-chip-list" aria-label="Added keywords">
                    {localAiKeywords.map((kw) => (
                      <span key={kw} className="akai-mint-chip">
                        <span>{kw}</span>
                        <button
                          type="button"
                          className="akai-mint-chip-x"
                          aria-label={`Remove ${kw}`}
                          onClick={() => handleRemoveKeyword(kw)}
                        >
                          <CloseSmallIcon size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Optional Local Translation */}
              <div className="akai-local-block">
                <label htmlFor={translateSelectId} className="akai-field-label">
                  Translate my voice locally to:
                </label>
                <select
                  id={translateSelectId}
                  aria-label="Translate my voice locally to"
                  className="akai-mic-select"
                  value={localAiTranslateTo}
                  onChange={(e) => handleSelectTranslateTo(e.target.value)}
                >
                  {TRANSLATE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* 1-Click Local AI Test */}
              <div className="akai-local-test-wrap">
                <button
                  type="button"
                  className="akai-btn-secondary is-full"
                  disabled={localAiTesting}
                  onClick={() => void handleTestLocalAi()}
                >
                  <span>{localAiTesting ? 'Running Local AI…' : 'Test Local AI'}</span>
                </button>

                {localAiResult ? (
                  <div className="akai-local-result" data-testid="local-ai-test-result">
                    <div className="akai-local-result-head">
                      <span className="akai-green-badge is-compact">
                        <CheckIcon size={11} />
                        <span>{localAiResult.latencyMs}ms · Local</span>
                      </span>
                      <span className="akai-local-model-tag">{localAiResult.model}</span>
                    </div>
                    <p className="akai-local-before">
                      Before: &ldquo;{localAiResult.input}&rdquo;
                    </p>
                    <p className="akai-local-after">
                      After: &ldquo;{localAiResult.output}&rdquo;
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('test-mouse')}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="akai-btn-primary"
                  onClick={() => goToStep('style')}
                >
                  <span>Continue</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STEP 9: PICK YOUR STYLE
             ============================================================== */}
          {step === 'style' ? (
            <>
              <div className="akai-card-head">
                <h1 className="akai-title">How should your text sound?</h1>
                <p className="akai-subtitle">Pick your default tone. You can change it anytime.</p>
              </div>

              <div className="akai-style-grid" role="radiogroup" aria-label="Writing style">
                {STYLE_CARD_OPTIONS.map((opt) => {
                  const selected = styleCategory === opt.category;
                  return (
                    <button
                      key={opt.category}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`style-card-${opt.category}`}
                      className={`akai-style-card${selected ? ' is-selected' : ''}`}
                      onClick={() => handleSelectStyle(opt)}
                    >
                      <div className="akai-style-card-head">
                        <span className="akai-style-card-title">{opt.title}</span>
                        {selected ? (
                          <span className="akai-pos-check">
                            <CheckIcon size={12} />
                          </span>
                        ) : null}
                      </div>
                      <p className="akai-style-card-sample">&ldquo;{opt.sample}&rdquo;</p>
                    </button>
                  );
                })}
              </div>

              <div className="akai-card-footer">
                <button
                  type="button"
                  className="akai-btn-back"
                  onClick={() => goToStep('local-ai')}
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
              STEP 10: ALL SET! (READY)
             ============================================================== */}
          {step === 'ready' ? (
            <>
              <div className="akai-card-head is-centered">
                <span className="akai-ready-check" aria-hidden="true">
                  <CheckIcon size={20} />
                </span>
                <h1 className="akai-title">You&rsquo;re ready to flow</h1>
              </div>

              <div className="akai-ready-pills" aria-label="Setup summary">
                <div className="akai-ready-pill">
                  <span className="akai-ready-pill-k">Mic</span>
                  <strong className="akai-ready-pill-v is-mint">{selectedMicLabel}</strong>
                </div>
                <div className="akai-ready-pill">
                  <span className="akai-ready-pill-k">Hold Key</span>
                  <strong className="akai-ready-pill-v">{hotkeyLabel}</strong>
                </div>
                <div className="akai-ready-pill">
                  <span className="akai-ready-pill-k">Hands-Free</span>
                  <strong className="akai-ready-pill-v">{tapLabel}</strong>
                </div>
                <div className="akai-ready-pill">
                  <span className="akai-ready-pill-k">Mouse Button</span>
                  <strong className="akai-ready-pill-v">
                    {mouseLabel || 'Not set'}
                  </strong>
                </div>
                <div className="akai-ready-pill">
                  <span className="akai-ready-pill-k">Bar Position</span>
                  <strong className="akai-ready-pill-v">
                    {overlayPosition === 'top' ? 'Top Notch' : 'Bottom Bar'}
                  </strong>
                </div>
                <div className="akai-ready-pill">
                  <span className="akai-ready-pill-k">Local AI</span>
                  <strong className="akai-ready-pill-v is-green">
                    100% Local
                    {localAiKeywords.length > 0 ? ` · ${localAiKeywords.length} kw` : ''}
                    {localAiTranslateTo !== 'none' ? ` · ${translateLabel}` : ''}
                  </strong>
                </div>
                <div className="akai-ready-pill">
                  <span className="akai-ready-pill-k">Style</span>
                  <strong className="akai-ready-pill-v">{selectedStyleOption.title}</strong>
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
                    <span>Download Mac App (v{installerInfo.version || '0.5.3'})</span>
                  </a>

                  <p className="akai-install-note">
                    Apple Silicon Mac (M1–M4). First open: if Mac shows a notice, open{' '}
                    <strong>System Settings → Privacy &amp; Security → Open Anyway</strong>.
                  </p>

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
                <button type="button" className="akai-btn-back" onClick={() => goToStep('style')}>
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
