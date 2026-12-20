import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { NativeInputEvent } from '../../../shared/types';

export type ApiProvider = 'openai' | 'groq';
export type SpeechEngineMode = 'whisper-local' | 'groq' | 'openai';
export type ExtendedKeyId = ApiProvider | 'anthropic' | 'deepgram';
export type ToneStyle =
  | 'natural'
  | 'casual'
  | 'formal'
  | 'concise'
  | 'technical'
  | 'email'
  | 'code'
  | 'custom';
export type HotkeyActivationMode = 'hold' | 'toggle';
export type KeyboardPresetMode = 'mx-keys' | 'macbook' | 'custom';
export type OverlayPositionSetting = 'top' | 'bottom' | 'cursor';
export type NotchStyleSetting = 'notch' | 'pill';
export type T3NoteBotSendMode = 'always' | 'trigger';
export type T3NoteKind = 'note' | 'task' | 'idea' | 'bug' | 'meeting-note' | 'command';
export type HotkeyRecordingTarget =
  | 'primary'
  | 'mouse'
  | 'toggle'
  | 'cancel'
  | 'quickT3Note'
  | 'callRecording'
  | 'transformSelection'
  | 'commandMode';

export interface OpenFlowSettings {
  inputDeviceId: string;
  inputDeviceLabel?: string;
  language: string;
  sttEngine: SpeechEngineMode;
  overlayAlwaysVisible: boolean;
  showMilestonePopups: boolean;
  provider: ApiProvider;
  openaiApiKey: string;
  groqApiKey: string;
  anthropicApiKey: string;
  deepgramApiKey: string;
  customEndpointUrl: string;
  t3NoteBotEnabled: boolean;
  t3NoteBotWebhookUrl: string;
  t3NoteBotToken: string;
  t3NoteBotProject: string;
  t3NoteBotKind: T3NoteKind;
  t3NoteBotTags: string;
  t3NoteBotSendMode: T3NoteBotSendMode;
  t3NoteBotTriggerPrefix: string;
  t3NoteBotIncludeMetadata: boolean;
  hotkey: string;
  toggleHotkey: string;
  cancelHotkey: string;
  mouseButton: string;
  mouseSendButton: string;
  keyboardPreset: KeyboardPresetMode;
  overlayPosition: OverlayPositionSetting;
  notchStyle: NotchStyleSetting;
  quickT3NoteHotkey: string;
  callRecordingHotkey: string;
  transformSelectionHotkey: string;
  commandModeHotkey: string;
  hotkeyMode: HotkeyActivationMode;
  autoPaste: boolean;
  restoreClipboard: boolean;
  tone: ToneStyle;
  customTonePrompt: string;
  localAiKeywords: string;
  localAiTranslateTo: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
}

export interface SettingsViewProps {
  /** Initial or controlled settings values from the parent Hub shell. */
  settings?: Partial<OpenFlowSettings>;
  /** Called when the user clicks Save Settings. */
  onSave?: (settings: OpenFlowSettings) => Promise<void> | void;
  /** Called whenever any field changes in the editor. */
  onChange?: (settings: OpenFlowSettings) => void;
  /** Optional handler to test an API key via main process. */
  onTestConnection?: (provider: ApiProvider, apiKey: string) => Promise<ConnectionTestResult>;
  /** Optional handler to test the T3 Note Bot webhook URL. */
  onTestWebhook?: (url: string, token?: string) => Promise<ConnectionTestResult>;
  /** Optional extra CSS class on the root container. */
  className?: string;
}

interface MicDeviceOption {
  deviceId: string;
  label: string;
}

interface BridgeSettingsNamespace {
  get?: () => Promise<Record<string, unknown> | null | undefined>;
  getAll?: () => Promise<Record<string, unknown> | null | undefined>;
  update?: (patch: Record<string, unknown>) => Promise<unknown>;
  reset?: () => Promise<unknown>;
}

interface BridgeShortcutsNamespace {
  getAll?: () => Promise<Record<string, string> | null | undefined>;
  set?: (
    action:
      | 'pushToTalk'
      | 'toggleDictation'
      | 'cancelKey'
      | 'quickT3Note'
      | 'callRecording'
      | 'transformSelection'
      | 'commandMode',
    accelerator: string,
  ) => Promise<unknown>;
}

interface GenericSettingsBridge {
  getSettings?: () => Promise<Record<string, unknown> | null | undefined>;
  saveSettings?: (settings: OpenFlowSettings) => Promise<void>;
  updateSettings?: (settings: Record<string, unknown>) => Promise<void>;
  testApiKey?: (provider: ApiProvider, apiKey: string) => Promise<ConnectionTestResult>;
  testWebhook?: (url: string, token?: string) => Promise<ConnectionTestResult>;
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, cb: (payload: unknown) => void) => (() => void) | void;
  settings?: BridgeSettingsNamespace;
  shortcuts?: BridgeShortcutsNamespace;
  audio?: {
    listDevices?: () => Promise<Array<{ deviceId: string; label: string; isDefault?: boolean }>>;
  };
  input?: {
    setTestMode?: (enabled: boolean) => Promise<{ active: boolean; helperAvailable: boolean }>;
  };
  events?: {
    onNativeInput?: (cb: (event: NativeInputEvent) => void) => (() => void) | void;
    onRecordingStart?: (cb: (payload: unknown) => void) => (() => void) | void;
    onStateChanged?: (cb: (state: unknown) => void) => (() => void) | void;
  };
}

interface BridgeWindow {
  openflow?: GenericSettingsBridge;
  openFlow?: GenericSettingsBridge;
  electronAPI?: GenericSettingsBridge;
  electron?: GenericSettingsBridge;
  api?: GenericSettingsBridge;
  webkitAudioContext?: typeof AudioContext;
}

const STORAGE_KEY = 'open-flow:settings:v1';

export const DEFAULT_SETTINGS: OpenFlowSettings = {
  inputDeviceId: '',
  inputDeviceLabel: '',
  language: 'auto',
  sttEngine: 'whisper-local',
  overlayAlwaysVisible: true,
  showMilestonePopups: true,
  provider: 'groq',
  openaiApiKey: '',
  groqApiKey: '',
  anthropicApiKey: '',
  deepgramApiKey: '',
  customEndpointUrl: '',
  t3NoteBotEnabled: false,
  t3NoteBotWebhookUrl: '',
  t3NoteBotToken: '',
  t3NoteBotProject: '',
  t3NoteBotKind: 'note',
  t3NoteBotTags: '',
  t3NoteBotSendMode: 'always',
  t3NoteBotTriggerPrefix: 'note:',
  t3NoteBotIncludeMetadata: true,
  hotkey: 'Control',
  toggleHotkey: 'DoubleControl',
  cancelHotkey: 'Escape',
  mouseButton: '',
  mouseSendButton: '',
  keyboardPreset: 'custom',
  overlayPosition: 'bottom',
  notchStyle: 'pill',
  quickT3NoteHotkey: '',
  callRecordingHotkey: '',
  transformSelectionHotkey: '',
  commandModeHotkey: '',
  hotkeyMode: 'hold',
  autoPaste: true,
  restoreClipboard: true,
  tone: 'natural',
  customTonePrompt: '',
  localAiKeywords: '',
  localAiTranslateTo: 'none',
};

const LOCAL_TRANSLATE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'none', label: 'Off (Keep spoken language)' },
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch (German)' },
  { value: 'fr', label: 'Français (French)' },
  { value: 'es', label: 'Español (Spanish)' },
  { value: 'it', label: 'Italiano (Italian)' },
] as const;

const LANGUAGE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto (Detect language)' },
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch (German)' },
  { value: 'fr', label: 'Français (French)' },
  { value: 'es', label: 'Español (Spanish)' },
  { value: 'it', label: 'Italiano (Italian)' },
  { value: 'pt', label: 'Português (Portuguese)' },
  { value: 'nl', label: 'Nederlands (Dutch)' },
  { value: 'sq', label: 'Shqip (Albanian)' },
  { value: 'tr', label: 'Türkçe (Turkish)' },
  { value: 'ja', label: '日本語 (Japanese)' },
  { value: 'zh', label: '中文 (Chinese)' },
] as const;

interface ProviderMeta {
  id: ApiProvider;
  name: string;
  placeholder: string;
  prefixHint: string;
  modelsEndpoint: string;
}

const CLOUD_PROVIDERS: readonly ProviderMeta[] = [
  {
    id: 'groq',
    name: 'Groq',
    placeholder: 'gsk_••••••••••••••••••••••••••••',
    prefixHint: 'gsk_',
    modelsEndpoint: 'https://api.groq.com/openai/v1/models',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    placeholder: 'sk-••••••••••••••••••••••••••••',
    prefixHint: 'sk-',
    modelsEndpoint: 'https://api.openai.com/v1/models',
  },
] as const;

const MANUAL_SHORTCUT_FALLBACKS: readonly { value: string; label: string }[] = [
  { value: 'Control', label: 'Control' },
  { value: 'Control+Alt', label: 'Ctrl + Option' },
  { value: 'RightAlt', label: 'Right Option' },
  { value: 'Fn', label: 'Fn' },
  { value: 'Alt+Space', label: 'Option + Space' },
  { value: 'Control+Space', label: 'Ctrl + Space' },
  { value: 'CommandOrControl+Shift+Space', label: '⌘/Ctrl + Shift + Space' },
] as const;

const MOUSE_BUTTON_OPTIONS: readonly { value: string; label: string }[] = [
  { value: '', label: 'None' },
  { value: 'Mouse4', label: 'Mouse 4 (Back)' },
  { value: 'Mouse5', label: 'Mouse 5 (Forward)' },
  { value: 'MouseMiddle', label: 'Middle Click' },
  { value: 'Mouse6', label: 'Mouse 6 (Thumb)' },
] as const;

const MOUSE_SEND_OPTIONS: readonly { value: string; label: string }[] = [
  { value: '', label: 'None' },
  { value: 'Mouse4', label: 'Mouse 4 (Back)' },
  { value: 'Mouse5', label: 'Mouse 5 (Forward)' },
] as const;

const TONE_OPTIONS: readonly { id: ToneStyle; label: string }[] = [
  { id: 'natural', label: 'Natural' },
  { id: 'casual', label: 'Casual' },
  { id: 'formal', label: 'Formal' },
  { id: 'concise', label: 'Concise' },
  { id: 'technical', label: 'Technical' },
  { id: 'email', label: 'Email' },
  { id: 'code', label: 'Code' },
  { id: 'custom', label: 'Custom' },
] as const;

const VALID_TONES = new Set<ToneStyle>(TONE_OPTIONS.map((item) => item.id));
const VALID_T3_KINDS = new Set<T3NoteKind>([
  'note',
  'task',
  'idea',
  'bug',
  'meeting-note',
  'command',
]);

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

const CODE_KEY_MAP: Record<string, string> = {
  Space: 'Space',
  Enter: 'Return',
  NumpadEnter: 'Return',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Tab: 'Tab',
  CapsLock: 'CapsLock',
  Minus: 'Minus',
  Equal: 'Plus',
  NumpadAdd: 'Plus',
  NumpadSubtract: 'Minus',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Insert: 'Insert',
  Period: '.',
  Comma: ',',
  Slash: '/',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getBridge(): GenericSettingsBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as BridgeWindow;
  return win.openflow ?? win.openFlow ?? win.electronAPI ?? win.electron ?? win.api;
}

function cleanMicLabel(raw: string): string {
  return raw
    .replace(/^Default\s*-\s*/i, '')
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '')
    .trim();
}

function normalizeTone(value: unknown): ToneStyle | undefined {
  if (typeof value !== 'string') return undefined;
  if (value === 'professional') return 'formal';
  return VALID_TONES.has(value as ToneStyle) ? (value as ToneStyle) : undefined;
}

function normalizeT3Kind(value: unknown): T3NoteKind | undefined {
  if (typeof value !== 'string') return undefined;
  return VALID_T3_KINDS.has(value as T3NoteKind) ? (value as T3NoteKind) : undefined;
}

function normalizeEngine(value: unknown): SpeechEngineMode | undefined {
  if (typeof value !== 'string') return undefined;
  if (value === 'whisper-local' || value === 'local-whisper') return 'whisper-local';
  if (value === 'groq') return 'groq';
  if (value === 'openai') return 'openai';
  return undefined;
}

function parseTagsString(value: string): string[] {
  return value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function validateHttpUrl(value: string): { valid: boolean; error?: string } {
  const trimmed = value.trim();
  if (!trimmed) return { valid: true };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'URL must start with http:// or https://' };
    }
    return { valid: true };
  } catch {
    return { valid: false, error: 'Enter a valid http:// or https:// URL.' };
  }
}

function normalizeTriggerToken(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase().replace(/\s+/g, '');
  if (lower.startsWith('double') && lower.length > 6) {
    const rest = cleaned
      .replace(/^double[\s+-]*/i, '')
      .trim();
    const baseToken = normalizeTriggerToken(rest);
    if (baseToken && !baseToken.startsWith('Double')) {
      return `Double${baseToken}`;
    }
  }
  if (
    lower === 'ctrl+alt' ||
    lower === 'control+alt' ||
    lower === 'ctrl+option' ||
    lower === 'control+option'
  ) {
    return 'Control+Alt';
  }
  if (lower === 'rightalt' || lower === 'altright' || lower === 'rightoption') return 'RightAlt';
  if (lower === 'leftalt' || lower === 'altleft' || lower === 'leftoption') return 'Alt';
  if (lower === 'rightctrl' || lower === 'rightcontrol' || lower === 'controlright') {
    return 'RightControl';
  }
  if (lower === 'leftctrl' || lower === 'leftcontrol' || lower === 'controlleft') return 'Control';
  if (lower === 'ctrl' || lower === 'control') return 'Control';
  if (lower === 'rightcmd' || lower === 'rightcommand' || lower === 'metaright') {
    return 'RightCommand';
  }
  if (lower === 'rightshift' || lower === 'shiftright') return 'RightShift';
  if (lower === 'fn' || lower === 'globe') return 'Fn';
  if (lower === 'capslock') return 'CapsLock';
  if (lower === 'esc' || lower === 'escape') return 'Escape';
  if (lower === 'alt+space' || lower === 'option+space') return 'Alt+Space';
  if (lower === 'mouse4' || lower === 'mouseback' || lower === 'back' || lower === 'button4') {
    return 'Mouse4';
  }
  if (
    lower === 'mouse5' ||
    lower === 'mouseforward' ||
    lower === 'forward' ||
    lower === 'button5'
  ) {
    return 'Mouse5';
  }
  if (lower === 'mousemiddle' || lower === 'middle' || lower === 'mouse3' || lower === 'button3') {
    return 'MouseMiddle';
  }
  if (lower === 'mouse6' || lower === 'button6') return 'Mouse6';
  const extraMouseMatch = lower.match(/^(?:mouse|button)(\d+)$/);
  if (extraMouseMatch) {
    const num = Number.parseInt(extraMouseMatch[1], 10);
    if (Number.isFinite(num) && num >= 3) {
      return `Mouse${num}`;
    }
  }

  return cleaned
    .split('+')
    .map((part) => {
      const p = part.trim();
      const pl = p.toLowerCase();
      if (pl === 'ctrl' || pl === 'control') return 'Control';
      if (pl === 'rightctrl' || pl === 'rightcontrol' || pl === 'controlright') {
        return 'RightControl';
      }
      if (pl === 'opt' || pl === 'option' || pl === 'alt') return 'Alt';
      if (pl === 'rightalt' || pl === 'altright' || pl === 'rightoption') return 'RightAlt';
      if (pl === 'cmd' || pl === 'command' || pl === 'meta' || pl === 'commandorcontrol') {
        return 'CommandOrControl';
      }
      if (pl === 'rightcmd' || pl === 'rightcommand' || pl === 'metaright') return 'RightCommand';
      if (pl === 'shift') return 'Shift';
      if (pl === 'rightshift' || pl === 'shiftright') return 'RightShift';
      if (pl === 'fn' || pl === 'globe') return 'Fn';
      if (pl === 'capslock') return 'CapsLock';
      if (pl === 'esc' || pl === 'escape') return 'Escape';
      if (pl === 'space' || p === ' ') return 'Space';
      return p.length === 1 ? p.toUpperCase() : p;
    })
    .join('+');
}

function canonicalizeModifierCombo(tokens: Iterable<string>): string {
  const normalized = new Set<string>();
  for (const raw of tokens) {
    const tok = normalizeTriggerToken(raw);
    if (tok) normalized.add(tok);
  }
  if (normalized.size === 0) return '';
  if (normalized.size === 1) {
    const [only] = Array.from(normalized);
    if (only === 'RightAlt') return 'RightAlt';
    if (only === 'RightControl') return 'RightControl';
    if (only === 'RightCommand') return 'RightCommand';
    if (only === 'RightShift') return 'RightShift';
    if (only === 'Fn') return 'Fn';
    if (only === 'Control') return 'Control';
    return only;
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

function isMouseTrigger(trigger: string): boolean {
  const tok = normalizeTriggerToken(trigger);
  return tok.startsWith('Mouse') && tok !== 'MouseLeft' && tok !== 'MouseRight';
}

function mapNativeMouseButton(buttonNumber: number): string | null {
  if (!Number.isFinite(buttonNumber) || buttonNumber < 2) return null;
  if (buttonNumber === 2) return 'MouseMiddle';
  if (buttonNumber === 3) return 'Mouse4';
  if (buttonNumber === 4) return 'Mouse5';
  if (buttonNumber === 5) return 'Mouse6';
  return `Mouse${Math.round(buttonNumber) + 1}`;
}

function mapDomMouseButton(button: number): string | null {
  if (button === 3) return 'Mouse4';
  if (button === 4) return 'Mouse5';
  if (button === 1) return 'MouseMiddle';
  if (button >= 5) return `Mouse${button + 1}`;
  return null;
}

function resolvePhysicalKeyName(event: KeyboardEvent): string {
  const { code, key } = event;
  if (CODE_KEY_MAP[code]) return CODE_KEY_MAP[code];
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  if (code.startsWith('Arrow')) return code.slice(5);
  if (key === '+') return 'Plus';
  if (key === '-') return 'Minus';
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toUpperCase();
  return key;
}

function formatHotkeyDisplay(accelerator: string): string {
  const trimmed = accelerator.trim();
  if (!trimmed) return 'Not set';
  const doubleMatch = trimmed.match(/^Double(.+)$/);
  if (doubleMatch && doubleMatch[1]) {
    const inner = formatHotkeyDisplay(doubleMatch[1]);
    return `Double ${inner}`;
  }
  if (trimmed === 'Control+Space') return 'Ctrl + Space';
  if (trimmed === 'Control+Alt') return 'Ctrl + Option';
  if (trimmed === 'Alt+Space') return 'Option + Space';
  if (trimmed === 'RightAlt' || trimmed === 'RightOption') return 'Right Option';
  if (trimmed === 'LeftAlt' || trimmed === 'LeftOption') return 'Left Option';
  if (trimmed === 'Control' || trimmed === 'LeftControl') return 'Control';
  if (trimmed === 'RightControl') return 'Right Control';
  if (trimmed === 'RightCommand') return 'Right Command';
  if (trimmed === 'LeftCommand') return 'Left Command';
  if (trimmed === 'CommandOrControl') return '⌘/Ctrl';
  if (trimmed === 'Alt') return 'Option';
  if (trimmed === 'CapsLock') return 'Caps Lock';
  if (trimmed === 'Fn') return 'Fn';
  if (trimmed === 'Mouse4') return 'Mouse 4 (Back)';
  if (trimmed === 'Mouse5') return 'Mouse 5 (Forward)';
  if (trimmed === 'MouseMiddle') return 'Middle Click';
  if (trimmed === 'Mouse6') return 'Mouse 6 (Thumb)';
  const extraMouse = trimmed.match(/^Mouse(\d+)$/);
  if (extraMouse) return `Mouse ${extraMouse[1]}`;
  return trimmed
    .replace(/\bCommandOrControl\b/g, '⌘/Ctrl')
    .replace(/\bRightOption\b/g, 'Right Option')
    .replace(/\bLeftOption\b/g, 'Left Option')
    .replace(/\bRightCommand\b/g, 'Right Command')
    .replace(/\bLeftCommand\b/g, 'Left Command')
    .replace(/\bRightControl\b/g, 'Right Control')
    .replace(/\bLeftControl\b/g, 'Left Control')
    .replace(/\bRightShift\b/g, 'Right Shift')
    .replace(/\bLeftShift\b/g, 'Left Shift')
    .replace(/\bAlt\b/g, 'Option')
    .replace(/\bControl\b/g, 'Ctrl')
    .replace(/\+/g, ' + ');
}

function extractSettingsPayload(
  raw: unknown,
  shortcuts?: Record<string, string> | null,
): Partial<OpenFlowSettings> {
  if (!isRecord(raw)) return {};

  const general = isRecord(raw.general) ? raw.general : undefined;
  const audio = isRecord(raw.audio) ? raw.audio : undefined;
  const transcription = isRecord(raw.transcription) ? raw.transcription : undefined;
  const formatting = isRecord(raw.formatting) ? raw.formatting : undefined;
  const hotkeys = isRecord(raw.hotkeys) ? raw.hotkeys : undefined;
  const apiKeys = isRecord(raw.apiKeys) ? raw.apiKeys : undefined;
  const t3 = isRecord(raw.t3) ? raw.t3 : undefined;
  const t3NoteBot = isRecord(raw.t3NoteBot) ? raw.t3NoteBot : undefined;

  const rawInputDeviceId =
    typeof raw.inputDeviceId === 'string'
      ? raw.inputDeviceId
      : typeof audio?.inputDeviceId === 'string'
        ? audio.inputDeviceId
        : typeof raw.microphoneId === 'string'
          ? raw.microphoneId
          : undefined;
  const inputDeviceId =
    rawInputDeviceId !== undefined
      ? rawInputDeviceId === 'default'
        ? ''
        : rawInputDeviceId
      : undefined;

  const inputDeviceLabel =
    typeof raw.inputDeviceLabel === 'string'
      ? raw.inputDeviceLabel.trim()
      : typeof audio?.inputDeviceLabel === 'string'
        ? audio.inputDeviceLabel.trim()
        : undefined;

  const language =
    typeof raw.language === 'string' && raw.language.trim()
      ? raw.language.trim()
      : typeof transcription?.language === 'string' && transcription.language.trim()
        ? transcription.language.trim()
        : undefined;

  const rawProvider =
    raw.sttEngine ?? transcription?.sttProvider ?? raw.transcriptionProvider ?? raw.provider;
  const sttEngine = normalizeEngine(rawProvider);
  const provider: ApiProvider | undefined =
    rawProvider === 'openai' || rawProvider === 'groq'
      ? rawProvider
      : raw.provider === 'openai' || raw.provider === 'groq'
        ? raw.provider
        : undefined;

  const openaiApiKey =
    typeof raw.openaiApiKey === 'string'
      ? raw.openaiApiKey
      : typeof transcription?.openaiApiKey === 'string'
        ? transcription.openaiApiKey
        : typeof apiKeys?.openai === 'string'
          ? apiKeys.openai
          : undefined;

  const groqApiKey =
    typeof raw.groqApiKey === 'string'
      ? raw.groqApiKey
      : typeof transcription?.groqApiKey === 'string'
        ? transcription.groqApiKey
        : typeof apiKeys?.groq === 'string'
          ? apiKeys.groq
          : undefined;

  const anthropicApiKey =
    typeof raw.anthropicApiKey === 'string'
      ? raw.anthropicApiKey
      : typeof formatting?.anthropicApiKey === 'string'
        ? formatting.anthropicApiKey
        : typeof apiKeys?.anthropic === 'string'
          ? apiKeys.anthropic
          : undefined;

  const deepgramApiKey =
    typeof raw.deepgramApiKey === 'string'
      ? raw.deepgramApiKey
      : typeof transcription?.deepgramApiKey === 'string'
        ? transcription.deepgramApiKey
        : typeof apiKeys?.deepgram === 'string'
          ? apiKeys.deepgram
          : undefined;

  const customEndpointUrl =
    typeof raw.customEndpointUrl === 'string'
      ? raw.customEndpointUrl
      : typeof transcription?.customEndpointUrl === 'string'
        ? transcription.customEndpointUrl
        : typeof formatting?.customLlmEndpointUrl === 'string'
          ? formatting.customLlmEndpointUrl
          : undefined;

  const overlayAlwaysVisible =
    typeof raw.overlayAlwaysVisible === 'boolean'
      ? raw.overlayAlwaysVisible
      : typeof general?.overlayAlwaysVisible === 'boolean'
        ? general.overlayAlwaysVisible
        : undefined;

  const showMilestonePopups =
    typeof raw.showMilestonePopups === 'boolean'
      ? raw.showMilestonePopups
      : typeof general?.showMilestonePopups === 'boolean'
        ? general.showMilestonePopups
        : undefined;

  const rawOverlayPosition = raw.overlayPosition ?? general?.overlayPosition;
  const overlayPosition: OverlayPositionSetting | undefined =
    rawOverlayPosition === 'top' ||
    rawOverlayPosition === 'bottom' ||
    rawOverlayPosition === 'cursor'
      ? rawOverlayPosition
      : undefined;

  const rawNotchStyle = raw.notchStyle ?? general?.notchStyle;
  const notchStyle: NotchStyleSetting | undefined =
    rawNotchStyle === 'notch' || rawNotchStyle === 'pill' ? rawNotchStyle : undefined;

  const rawHotkeyMode = raw.hotkeyMode ?? raw.activationMode;
  const hotkeyMode: HotkeyActivationMode | undefined =
    rawHotkeyMode === 'toggle' || rawHotkeyMode === 'hands-free'
      ? 'toggle'
      : rawHotkeyMode === 'hold' || rawHotkeyMode === 'push-to-talk'
        ? 'hold'
        : undefined;

  const rawHotkey =
    raw.hotkey ||
    shortcuts?.pushToTalk ||
    hotkeys?.pushToTalk ||
    raw.pushToTalkHotkey ||
    shortcuts?.toggleDictation ||
    hotkeys?.toggleDictation;
  const hotkey = typeof rawHotkey === 'string' && rawHotkey.trim() ? rawHotkey.trim() : undefined;

  const rawToggleHotkey =
    typeof raw.toggleHotkey === 'string'
      ? raw.toggleHotkey
      : typeof shortcuts?.toggleDictation === 'string'
        ? shortcuts.toggleDictation
        : typeof hotkeys?.toggleDictation === 'string'
          ? hotkeys.toggleDictation
          : undefined;
  const toggleHotkey = rawToggleHotkey !== undefined ? rawToggleHotkey.trim() : undefined;

  const rawCancelHotkey =
    typeof raw.cancelHotkey === 'string'
      ? raw.cancelHotkey
      : typeof shortcuts?.cancelKey === 'string'
        ? shortcuts.cancelKey
        : typeof hotkeys?.cancelKey === 'string'
          ? hotkeys.cancelKey
          : undefined;
  const cancelHotkey =
    rawCancelHotkey !== undefined && rawCancelHotkey.trim() ? rawCancelHotkey.trim() : undefined;

  const mouseButton =
    typeof raw.mouseButton === 'string'
      ? raw.mouseButton.trim()
      : typeof hotkeys?.mouseButton === 'string'
        ? hotkeys.mouseButton.trim()
        : undefined;

  const mouseSendButton =
    typeof raw.mouseSendButton === 'string'
      ? raw.mouseSendButton.trim()
      : typeof hotkeys?.mouseSendButton === 'string'
        ? hotkeys.mouseSendButton.trim()
        : undefined;

  const rawKeyboardPreset = raw.keyboardPreset ?? hotkeys?.keyboardPreset;
  const keyboardPreset: KeyboardPresetMode | undefined =
    rawKeyboardPreset === 'mx-keys' ||
    rawKeyboardPreset === 'macbook' ||
    rawKeyboardPreset === 'custom'
      ? rawKeyboardPreset
      : undefined;

  const autoPaste = typeof raw.autoPaste === 'boolean' ? raw.autoPaste : undefined;
  const restoreClipboard =
    typeof raw.restoreClipboard === 'boolean'
      ? raw.restoreClipboard
      : typeof raw.restoreClipboardAfterPaste === 'boolean'
        ? raw.restoreClipboardAfterPaste
        : undefined;

  const customTonePrompt =
    typeof raw.customTonePrompt === 'string'
      ? raw.customTonePrompt
      : typeof formatting?.customPrompt === 'string'
        ? formatting.customPrompt
        : typeof raw.customPrompt === 'string'
          ? raw.customPrompt
          : undefined;

  const rawTone = normalizeTone(raw.tone ?? formatting?.defaultStyle);
  const tone: ToneStyle | undefined =
    raw.tone === undefined &&
    rawTone === 'natural' &&
    typeof customTonePrompt === 'string' &&
    customTonePrompt.trim().length > 0
      ? 'custom'
      : rawTone;

  const rawLocalKeywords = raw.localAiKeywords ?? formatting?.localAiKeywords;
  const localAiKeywords =
    typeof rawLocalKeywords === 'string'
      ? rawLocalKeywords
      : Array.isArray(rawLocalKeywords)
        ? rawLocalKeywords
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter(Boolean)
            .join(', ')
        : undefined;

  const rawLocalTranslate = raw.localAiTranslateTo ?? formatting?.localAiTranslateTo;
  const localAiTranslateTo =
    typeof rawLocalTranslate === 'string' && rawLocalTranslate.trim()
      ? rawLocalTranslate.trim()
      : undefined;

  const t3NoteBotEnabled =
    typeof raw.t3NoteBotEnabled === 'boolean'
      ? raw.t3NoteBotEnabled
      : typeof t3?.enabled === 'boolean'
        ? t3.enabled
        : typeof t3NoteBot?.enabled === 'boolean'
          ? t3NoteBot.enabled
          : undefined;

  const t3NoteBotWebhookUrl =
    typeof raw.t3NoteBotWebhookUrl === 'string'
      ? raw.t3NoteBotWebhookUrl
      : typeof t3?.endpointUrl === 'string'
        ? t3.endpointUrl
        : typeof t3NoteBot?.webhookUrl === 'string'
          ? t3NoteBot.webhookUrl
          : undefined;

  const t3NoteBotToken =
    typeof raw.t3NoteBotToken === 'string'
      ? raw.t3NoteBotToken
      : typeof t3?.apiKey === 'string'
        ? t3.apiKey
        : typeof t3NoteBot?.token === 'string'
          ? t3NoteBot.token
          : undefined;

  const t3NoteBotProject =
    typeof raw.t3NoteBotProject === 'string'
      ? raw.t3NoteBotProject
      : typeof t3?.defaultProject === 'string'
        ? t3.defaultProject
        : undefined;

  const t3NoteBotKind = normalizeT3Kind(raw.t3NoteBotKind ?? t3?.defaultKind);
  const rawTags = raw.t3NoteBotTags ?? t3?.defaultTags;
  const t3NoteBotTags =
    typeof rawTags === 'string'
      ? rawTags
      : Array.isArray(rawTags)
        ? rawTags.filter((item): item is string => typeof item === 'string').join(', ')
        : undefined;

  return {
    ...(inputDeviceId !== undefined ? { inputDeviceId } : {}),
    ...(inputDeviceLabel !== undefined ? { inputDeviceLabel } : {}),
    ...(language !== undefined ? { language } : {}),
    ...(sttEngine !== undefined ? { sttEngine } : {}),
    ...(overlayAlwaysVisible !== undefined ? { overlayAlwaysVisible } : {}),
    ...(showMilestonePopups !== undefined ? { showMilestonePopups } : {}),
    ...(provider !== undefined ? { provider } : {}),
    ...(openaiApiKey !== undefined ? { openaiApiKey } : {}),
    ...(groqApiKey !== undefined ? { groqApiKey } : {}),
    ...(anthropicApiKey !== undefined ? { anthropicApiKey } : {}),
    ...(deepgramApiKey !== undefined ? { deepgramApiKey } : {}),
    ...(customEndpointUrl !== undefined ? { customEndpointUrl } : {}),
    ...(t3NoteBotEnabled !== undefined ? { t3NoteBotEnabled } : {}),
    ...(t3NoteBotWebhookUrl !== undefined ? { t3NoteBotWebhookUrl } : {}),
    ...(t3NoteBotToken !== undefined ? { t3NoteBotToken } : {}),
    ...(t3NoteBotProject !== undefined ? { t3NoteBotProject } : {}),
    ...(t3NoteBotKind !== undefined ? { t3NoteBotKind } : {}),
    ...(t3NoteBotTags !== undefined ? { t3NoteBotTags } : {}),
    ...(hotkey !== undefined ? { hotkey } : {}),
    ...(toggleHotkey !== undefined ? { toggleHotkey } : {}),
    ...(cancelHotkey !== undefined ? { cancelHotkey } : {}),
    ...(mouseButton !== undefined ? { mouseButton } : {}),
    ...(mouseSendButton !== undefined ? { mouseSendButton } : {}),
    ...(keyboardPreset !== undefined ? { keyboardPreset } : {}),
    ...(overlayPosition !== undefined ? { overlayPosition } : {}),
    ...(notchStyle !== undefined ? { notchStyle } : {}),
    ...(hotkeyMode !== undefined ? { hotkeyMode } : {}),
    ...(autoPaste !== undefined ? { autoPaste } : {}),
    ...(restoreClipboard !== undefined ? { restoreClipboard } : {}),
    ...(tone !== undefined ? { tone } : {}),
    ...(customTonePrompt !== undefined ? { customTonePrompt } : {}),
    ...(localAiKeywords !== undefined ? { localAiKeywords } : {}),
    ...(localAiTranslateTo !== undefined ? { localAiTranslateTo } : {}),
  };
}

function mergeSettings(
  base: OpenFlowSettings,
  incoming?: Partial<OpenFlowSettings> | null,
): OpenFlowSettings {
  if (!incoming) return base;
  const resolvedProvider: ApiProvider =
    incoming.provider === 'openai' || incoming.provider === 'groq'
      ? incoming.provider
      : base.provider;
  const resolvedEngine: SpeechEngineMode =
    normalizeEngine(incoming.sttEngine) ??
    (incoming.provider === 'openai' || incoming.provider === 'groq'
      ? incoming.provider
      : base.sttEngine);

  return {
    inputDeviceId:
      typeof incoming.inputDeviceId === 'string' ? incoming.inputDeviceId : base.inputDeviceId,
    inputDeviceLabel:
      typeof incoming.inputDeviceLabel === 'string'
        ? incoming.inputDeviceLabel
        : (base.inputDeviceLabel ?? ''),
    language:
      typeof incoming.language === 'string' && incoming.language.trim()
        ? incoming.language.trim()
        : base.language,
    sttEngine: resolvedEngine,
    overlayAlwaysVisible:
      typeof incoming.overlayAlwaysVisible === 'boolean'
        ? incoming.overlayAlwaysVisible
        : base.overlayAlwaysVisible,
    showMilestonePopups:
      typeof incoming.showMilestonePopups === 'boolean'
        ? incoming.showMilestonePopups
        : base.showMilestonePopups,
    provider: resolvedProvider,
    openaiApiKey:
      typeof incoming.openaiApiKey === 'string' ? incoming.openaiApiKey : base.openaiApiKey,
    groqApiKey: typeof incoming.groqApiKey === 'string' ? incoming.groqApiKey : base.groqApiKey,
    anthropicApiKey:
      typeof incoming.anthropicApiKey === 'string'
        ? incoming.anthropicApiKey
        : base.anthropicApiKey,
    deepgramApiKey:
      typeof incoming.deepgramApiKey === 'string' ? incoming.deepgramApiKey : base.deepgramApiKey,
    customEndpointUrl:
      typeof incoming.customEndpointUrl === 'string'
        ? incoming.customEndpointUrl
        : base.customEndpointUrl,
    t3NoteBotEnabled:
      typeof incoming.t3NoteBotEnabled === 'boolean'
        ? incoming.t3NoteBotEnabled
        : base.t3NoteBotEnabled,
    t3NoteBotWebhookUrl:
      typeof incoming.t3NoteBotWebhookUrl === 'string'
        ? incoming.t3NoteBotWebhookUrl
        : base.t3NoteBotWebhookUrl,
    t3NoteBotToken:
      typeof incoming.t3NoteBotToken === 'string' ? incoming.t3NoteBotToken : base.t3NoteBotToken,
    t3NoteBotProject:
      typeof incoming.t3NoteBotProject === 'string'
        ? incoming.t3NoteBotProject
        : base.t3NoteBotProject,
    t3NoteBotKind: normalizeT3Kind(incoming.t3NoteBotKind) ?? base.t3NoteBotKind,
    t3NoteBotTags:
      typeof incoming.t3NoteBotTags === 'string' ? incoming.t3NoteBotTags : base.t3NoteBotTags,
    t3NoteBotSendMode:
      incoming.t3NoteBotSendMode === 'always' || incoming.t3NoteBotSendMode === 'trigger'
        ? incoming.t3NoteBotSendMode
        : base.t3NoteBotSendMode,
    t3NoteBotTriggerPrefix:
      typeof incoming.t3NoteBotTriggerPrefix === 'string'
        ? incoming.t3NoteBotTriggerPrefix
        : base.t3NoteBotTriggerPrefix,
    t3NoteBotIncludeMetadata:
      typeof incoming.t3NoteBotIncludeMetadata === 'boolean'
        ? incoming.t3NoteBotIncludeMetadata
        : base.t3NoteBotIncludeMetadata,
    hotkey:
      typeof incoming.hotkey === 'string' && incoming.hotkey.trim() ? incoming.hotkey : base.hotkey,
    toggleHotkey:
      typeof incoming.toggleHotkey === 'string' ? incoming.toggleHotkey : base.toggleHotkey,
    cancelHotkey:
      typeof incoming.cancelHotkey === 'string' && incoming.cancelHotkey.trim()
        ? incoming.cancelHotkey
        : base.cancelHotkey,
    mouseButton:
      typeof incoming.mouseButton === 'string' ? incoming.mouseButton : base.mouseButton,
    mouseSendButton:
      typeof incoming.mouseSendButton === 'string'
        ? incoming.mouseSendButton
        : base.mouseSendButton,
    keyboardPreset:
      incoming.keyboardPreset === 'mx-keys' ||
      incoming.keyboardPreset === 'macbook' ||
      incoming.keyboardPreset === 'custom'
        ? incoming.keyboardPreset
        : base.keyboardPreset,
    overlayPosition:
      incoming.overlayPosition === 'top' ||
      incoming.overlayPosition === 'bottom' ||
      incoming.overlayPosition === 'cursor'
        ? incoming.overlayPosition
        : base.overlayPosition,
    notchStyle:
      incoming.notchStyle === 'notch' || incoming.notchStyle === 'pill'
        ? incoming.notchStyle
        : base.notchStyle,
    quickT3NoteHotkey:
      typeof incoming.quickT3NoteHotkey === 'string'
        ? incoming.quickT3NoteHotkey
        : base.quickT3NoteHotkey,
    callRecordingHotkey:
      typeof incoming.callRecordingHotkey === 'string'
        ? incoming.callRecordingHotkey
        : base.callRecordingHotkey,
    transformSelectionHotkey:
      typeof incoming.transformSelectionHotkey === 'string'
        ? incoming.transformSelectionHotkey
        : base.transformSelectionHotkey,
    commandModeHotkey:
      typeof incoming.commandModeHotkey === 'string'
        ? incoming.commandModeHotkey
        : base.commandModeHotkey,
    hotkeyMode:
      incoming.hotkeyMode === 'toggle' || incoming.hotkeyMode === 'hold'
        ? incoming.hotkeyMode
        : base.hotkeyMode,
    autoPaste: typeof incoming.autoPaste === 'boolean' ? incoming.autoPaste : base.autoPaste,
    restoreClipboard:
      typeof incoming.restoreClipboard === 'boolean'
        ? incoming.restoreClipboard
        : base.restoreClipboard,
    tone: normalizeTone(incoming.tone) ?? base.tone,
    customTonePrompt:
      typeof incoming.customTonePrompt === 'string'
        ? incoming.customTonePrompt
        : base.customTonePrompt,
    localAiKeywords:
      typeof incoming.localAiKeywords === 'string'
        ? incoming.localAiKeywords
        : base.localAiKeywords,
    localAiTranslateTo:
      typeof incoming.localAiTranslateTo === 'string' && incoming.localAiTranslateTo.trim()
        ? incoming.localAiTranslateTo.trim()
        : base.localAiTranslateTo,
  };
}

function buildBridgePatch(next: OpenFlowSettings): Record<string, unknown> {
  const effectiveStyle = next.tone === 'custom' ? 'natural' : next.tone;
  const pushToTalk = next.hotkeyMode === 'hold' ? next.hotkey : undefined;
  const toggleDictation = next.hotkeyMode === 'toggle' ? next.hotkey : next.toggleHotkey;
  const defaultTags = parseTagsString(next.t3NoteBotTags);

  return {
    ...next,
    microphoneId: next.inputDeviceId || null,
    autoPaste: next.autoPaste,
    restoreClipboardAfterPaste: next.restoreClipboard,
    transcriptionProvider: next.sttEngine,
    ...(pushToTalk !== undefined ? { pushToTalkHotkey: pushToTalk } : {}),
    handsFreeHotkey: toggleDictation,
    activationMode: next.hotkeyMode === 'toggle' ? 'hands-free' : 'push-to-talk',
    customPrompt: next.customTonePrompt,
    apiKeys: {
      openai: next.openaiApiKey,
      groq: next.groqApiKey,
      anthropic: next.anthropicApiKey,
      deepgram: next.deepgramApiKey,
    },
    audio: {
      inputDeviceId: next.inputDeviceId,
      inputDeviceLabel: next.inputDeviceLabel ?? '',
    },
    general: {
      overlayPosition: next.overlayPosition,
      notchStyle: next.notchStyle,
      overlayAlwaysVisible: next.overlayAlwaysVisible,
      showMilestonePopups: next.showMilestonePopups,
    },
    hotkeys: {
      ...(pushToTalk !== undefined ? { pushToTalk } : {}),
      toggleDictation,
      cancelKey: next.cancelHotkey,
      mouseButton: next.mouseButton,
      mouseSendButton: next.mouseSendButton,
      keyboardPreset: next.keyboardPreset,
      commandMode: next.commandModeHotkey,
      callRecording: next.callRecordingHotkey,
      transformSelection: next.transformSelectionHotkey,
      quickT3Note: next.quickT3NoteHotkey,
    },
    transcription: {
      sttProvider: next.sttEngine,
      language: next.language,
      openaiApiKey: next.openaiApiKey,
      groqApiKey: next.groqApiKey,
      deepgramApiKey: next.deepgramApiKey,
      customEndpointUrl: next.customEndpointUrl,
    },
    formatting: {
      llmProvider: next.sttEngine === 'whisper-local' ? 'local' : next.sttEngine,
      anthropicApiKey: next.anthropicApiKey,
      customLlmEndpointUrl: next.customEndpointUrl,
      defaultStyle: effectiveStyle,
      customPrompt: next.tone === 'custom' ? next.customTonePrompt : '',
      localAiKeywords: parseTagsString(next.localAiKeywords),
      localAiTranslateTo: next.localAiTranslateTo.trim() || 'none',
    },
    t3: {
      enabled: next.t3NoteBotEnabled,
      endpointUrl: next.t3NoteBotWebhookUrl,
      apiKey: next.t3NoteBotToken || undefined,
      defaultProject: next.t3NoteBotProject || undefined,
      defaultKind: next.t3NoteBotKind,
      defaultTags,
      autoAttachContext: next.t3NoteBotIncludeMetadata,
    },
  };
}

function readLocalSettings(): Partial<OpenFlowSettings> | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<OpenFlowSettings>;
  } catch {
    return null;
  }
}

function writeLocalSettings(next: OpenFlowSettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
}

function settingsEqual(a: OpenFlowSettings, b: OpenFlowSettings): boolean {
  return (
    a.inputDeviceId === b.inputDeviceId &&
    (a.inputDeviceLabel ?? '') === (b.inputDeviceLabel ?? '') &&
    a.language === b.language &&
    a.sttEngine === b.sttEngine &&
    a.overlayAlwaysVisible === b.overlayAlwaysVisible &&
    a.showMilestonePopups === b.showMilestonePopups &&
    a.provider === b.provider &&
    a.openaiApiKey === b.openaiApiKey &&
    a.groqApiKey === b.groqApiKey &&
    a.anthropicApiKey === b.anthropicApiKey &&
    a.deepgramApiKey === b.deepgramApiKey &&
    a.customEndpointUrl === b.customEndpointUrl &&
    a.t3NoteBotEnabled === b.t3NoteBotEnabled &&
    a.t3NoteBotWebhookUrl === b.t3NoteBotWebhookUrl &&
    a.t3NoteBotToken === b.t3NoteBotToken &&
    a.t3NoteBotProject === b.t3NoteBotProject &&
    a.t3NoteBotKind === b.t3NoteBotKind &&
    a.t3NoteBotTags === b.t3NoteBotTags &&
    a.t3NoteBotSendMode === b.t3NoteBotSendMode &&
    a.t3NoteBotTriggerPrefix === b.t3NoteBotTriggerPrefix &&
    a.t3NoteBotIncludeMetadata === b.t3NoteBotIncludeMetadata &&
    a.hotkey === b.hotkey &&
    a.toggleHotkey === b.toggleHotkey &&
    a.cancelHotkey === b.cancelHotkey &&
    a.mouseButton === b.mouseButton &&
    a.mouseSendButton === b.mouseSendButton &&
    a.keyboardPreset === b.keyboardPreset &&
    a.overlayPosition === b.overlayPosition &&
    a.notchStyle === b.notchStyle &&
    a.quickT3NoteHotkey === b.quickT3NoteHotkey &&
    a.callRecordingHotkey === b.callRecordingHotkey &&
    a.transformSelectionHotkey === b.transformSelectionHotkey &&
    a.commandModeHotkey === b.commandModeHotkey &&
    a.hotkeyMode === b.hotkeyMode &&
    a.autoPaste === b.autoPaste &&
    a.restoreClipboard === b.restoreClipboard &&
    a.tone === b.tone &&
    a.customTonePrompt === b.customTonePrompt &&
    a.localAiKeywords === b.localAiKeywords &&
    a.localAiTranslateTo === b.localAiTranslateTo
  );
}

async function listConnectedMicrophones(): Promise<{
  defaultLabel: string;
  devices: MicDeviceOption[];
}> {
  const devices: MicDeviceOption[] = [];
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
      // Ignore enumerateDevices errors.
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

const IconMic = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10a7 7 0 0 0 14 0" />
    <line x1="12" y1="17" x2="12" y2="22" />
    <line x1="8" y1="22" x2="16" y2="22" />
  </svg>
);

const IconRefresh = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
);

const IconKeyboard = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10" />
  </svg>
);

const IconPill = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="8" width="18" height="8" rx="4" />
    <line x1="8" y1="12" x2="16" y2="12" />
  </svg>
);

const IconGlobe = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);

const IconEye = ({ open }: { open: boolean }) =>
  open ? (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );

interface ToggleSwitchProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  label: string;
  description?: string;
  onChange: (checked: boolean) => void;
}

function ToggleSwitch({ id, checked, disabled, label, description, onChange }: ToggleSwitchProps) {
  return (
    <div className={`of-toggle-row ${disabled ? 'is-disabled' : ''}`}>
      <div className="of-toggle-copy">
        <label htmlFor={id} className="of-toggle-label">
          {label}
        </label>
        {description ? <p className="of-toggle-desc">{description}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`of-switch ${checked ? 'is-checked' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="of-switch-thumb" />
      </button>
    </div>
  );
}

interface KeyTestState {
  status: 'idle' | 'testing' | 'ok' | 'error';
  message?: string;
}

const INITIAL_KEY_TESTS: Record<ExtendedKeyId, KeyTestState> = {
  openai: { status: 'idle' },
  groq: { status: 'idle' },
  anthropic: { status: 'idle' },
  deepgram: { status: 'idle' },
};

const METER_SEGMENTS = 24;

export function SettingsView({
  settings: controlledSettings,
  onSave,
  onChange,
  onTestConnection,
  onTestWebhook,
  className = '',
}: SettingsViewProps) {
  const baseId = useId();
  const initialMerged = useMemo(
    () => mergeSettings(DEFAULT_SETTINGS, controlledSettings ?? readLocalSettings()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [form, setForm] = useState<OpenFlowSettings>(initialMerged);
  const [savedSnapshot, setSavedSnapshot] = useState<OpenFlowSettings>(initialMerged);
  const [revealedKeys, setRevealedKeys] = useState<Record<ApiProvider | 't3NoteBotToken', boolean>>({
    openai: false,
    groq: false,
    t3NoteBotToken: false,
  });
  const [keyTests, setKeyTests] = useState<Record<ExtendedKeyId, KeyTestState>>(INITIAL_KEY_TESTS);
  const [webhookTest, setWebhookTest] = useState<KeyTestState>({ status: 'idle' });
  const [recordingTarget, setRecordingTarget] = useState<HotkeyRecordingTarget | null>(null);
  const [heldPreview, setHeldPreview] = useState<string>('');
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(
    () => initialMerged.tone === 'custom' || initialMerged.sttEngine !== 'whisper-local',
  );
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Card 1: Real Microphone Picker + Live Audio Level Meter
  const [micDevices, setMicDevices] = useState<MicDeviceOption[]>([]);
  const [defaultMicLabel, setDefaultMicLabel] = useState('Mac Default Microphone');
  const [micLevel, setMicLevel] = useState(0);
  const [micMeterState, setMicMeterState] = useState<'idle' | 'active' | 'denied' | 'unsupported'>(
    'idle',
  );
  const [micMeterEnabled, setMicMeterEnabled] = useState(false);
  const [micSavedFlash, setMicSavedFlash] = useState(false);

  const formRef = useRef(form);
  formRef.current = form;
  const isMountedRef = useRef(true);
  const dirtyFieldsRef = useRef<Set<keyof OpenFlowSettings>>(new Set());
  const peakModifiersRef = useRef<Set<string>>(new Set());
  const micSavedTimerRef = useRef<number | null>(null);
  const testReqSeqRef = useRef<Record<ExtendedKeyId, number>>({
    openai: 0,
    groq: 0,
    anthropic: 0,
    deepgram: 0,
  });
  const webhookTestSeqRef = useRef(0);
  const lastControlledSerializedRef = useRef<string | null>(
    controlledSettings ? JSON.stringify(controlledSettings) : null,
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (micSavedTimerRef.current !== null) window.clearTimeout(micSavedTimerRef.current);
    };
  }, []);

  // Sync controlled settings
  useEffect(() => {
    if (!controlledSettings) return;
    const serialized = JSON.stringify(controlledSettings);
    if (serialized === lastControlledSerializedRef.current) return;
    lastControlledSerializedRef.current = serialized;
    const merged = mergeSettings(DEFAULT_SETTINGS, controlledSettings);
    setForm(merged);
    setSavedSnapshot(merged);
    if (merged.tone === 'custom' || merged.sttEngine !== 'whisper-local') {
      setAdvancedOpen(true);
    }
  }, [controlledSettings]);

  // Hydrate from Electron / WebShim bridge on mount
  useEffect(() => {
    if (controlledSettings) return;
    let cancelled = false;
    const bridge = getBridge();
    if (!bridge) return;

    const loadFromBridge = async () => {
      try {
        const [rawSettings, rawShortcuts] = await Promise.all([
          bridge.settings?.getAll
            ? bridge.settings.getAll()
            : bridge.settings?.get
              ? bridge.settings.get()
              : bridge.getSettings
                ? bridge.getSettings()
                : bridge.invoke
                  ? (bridge.invoke('settings:get') as Promise<Record<string, unknown> | null>)
                  : Promise.resolve(null),
          bridge.shortcuts?.getAll ? bridge.shortcuts.getAll() : Promise.resolve(null),
        ]);

        if (cancelled || (!rawSettings && !rawShortcuts)) return;
        const localBase = mergeSettings(DEFAULT_SETTINGS, readLocalSettings());
        const extracted = extractSettingsPayload(rawSettings, rawShortcuts);
        const merged = mergeSettings(localBase, extracted);
        setSavedSnapshot(merged);
        if (merged.tone === 'custom' || merged.sttEngine !== 'whisper-local') {
          setAdvancedOpen(true);
        }
        setForm((prev) => {
          if (dirtyFieldsRef.current.size === 0) return merged;
          const preserved: OpenFlowSettings = { ...merged };
          for (const key of dirtyFieldsRef.current) {
            (preserved as unknown as Record<string, unknown>)[key] = prev[key];
          }
          return preserved;
        });
      } catch {
        // Keep local defaults.
      }
    };

    void loadFromBridge();
    return () => {
      cancelled = true;
    };
  }, [controlledSettings]);

  // Enumerate connected microphones & auto-update on plug/unplug
  const refreshMicrophones = useCallback(async () => {
    const { defaultLabel, devices } = await listConnectedMicrophones();
    if (!isMountedRef.current) return;
    setDefaultMicLabel(defaultLabel);
    setMicDevices(devices);
  }, []);

  useEffect(() => {
    void refreshMicrophones();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const onChangeDevices = () => {
      void refreshMicrophones();
    };
    md.addEventListener('devicechange', onChangeDevices);
    return () => {
      md.removeEventListener('devicechange', onChangeDevices);
    };
  }, [refreshMicrophones]);

  // Live Green Mic Level Meter (starts ONLY on Test Mic / dropdown change;
  // auto-stops immediately on document.hidden, window blur, EVENT_RECORDING_START, or unmount
  // so it never holds USB mics like RODE NT-USB locked in the background)
  useEffect(() => {
    if (!micMeterEnabled) {
      setMicLevel(0);
      setMicMeterState((prev) => (prev === 'active' ? 'idle' : prev));
      return;
    }

    if (typeof document !== 'undefined' && document.hidden) {
      setMicLevel(0);
      setMicMeterState('idle');
      setMicMeterEnabled(false);
      return;
    }

    const win = typeof window !== 'undefined' ? (window as unknown as BridgeWindow) : undefined;
    const AudioCtx =
      typeof AudioContext !== 'undefined' ? AudioContext : win?.webkitAudioContext;
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;

    if (typeof md?.getUserMedia !== 'function' || !AudioCtx) {
      setMicMeterState('unsupported');
      setMicLevel(0);
      setMicMeterEnabled(false);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let rafId: number | null = null;

    const cleanupAudio = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (stream) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors.
          }
        }
        stream = null;
      }
      if (audioCtx) {
        void audioCtx.close().catch(() => undefined);
        audioCtx = null;
      }
    };

    const stopImmediately = () => {
      if (cancelled) return;
      cancelled = true;
      cleanupAudio();
      if (isMountedRef.current) {
        setMicLevel(0);
        setMicMeterState('idle');
        setMicMeterEnabled(false);
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        stopImmediately();
      }
    };

    const handleWindowBlur = () => {
      stopImmediately();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', handleWindowBlur);
    }

    const bridge = getBridge();
    const bridgeCleanups: Array<() => void> = [];
    const registerBridgeCleanup = (unsub: (() => void) | void) => {
      if (typeof unsub === 'function') bridgeCleanups.push(unsub);
    };

    if (bridge?.events?.onRecordingStart) {
      registerBridgeCleanup(bridge.events.onRecordingStart(() => stopImmediately()));
    } else if (bridge?.on) {
      registerBridgeCleanup(bridge.on('event:recording-start', () => stopImmediately()));
    }
    if (bridge?.events?.onStateChanged) {
      registerBridgeCleanup(
        bridge.events.onStateChanged((state) => {
          if (
            isRecord(state) &&
            (state.isRecording === true || state.status === 'listening')
          ) {
            stopImmediately();
          }
        }),
      );
    }

    const startMeter = async () => {
      try {
        const deviceId = form.inputDeviceId.trim();
        try {
          stream = await md.getUserMedia({
            audio: deviceId
              ? { deviceId: { exact: deviceId }, echoCancellation: false, noiseSuppression: false }
              : { echoCancellation: false, noiseSuppression: false },
          });
        } catch {
          if (cancelled) return;
          // Fallback to ideal / default if exact device is no longer attached
          stream = await md.getUserMedia({
            audio: deviceId ? { deviceId: { ideal: deviceId } } : true,
          });
        }

        if (cancelled) {
          cleanupAudio();
          return;
        }

        // Refresh device list now that mic permission is active so full names appear
        void refreshMicrophones();

        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const data = new Float32Array(analyser.fftSize);
        setMicMeterState('active');

        const tick = () => {
          if (cancelled) return;
          analyser.getFloatTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i += 1) {
            const sample = data[i] ?? 0;
            if (Number.isFinite(sample)) sumSq += sample * sample;
          }
          const rms = Math.sqrt(sumSq / data.length);
          const boosted = Math.min(1, Math.max(0, rms * 5.2));
          setMicLevel(boosted);
          rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
      } catch {
        cleanupAudio();
        if (!cancelled && isMountedRef.current) {
          setMicMeterState('denied');
          setMicLevel(0);
          setMicMeterEnabled(false);
        }
      }
    };

    void startMeter();

    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('blur', handleWindowBlur);
      }
      for (const unsub of bridgeCleanups) {
        try {
          unsub();
        } catch {
          // Ignore cleanup errors.
        }
      }
      cleanupAudio();
    };
  }, [form.inputDeviceId, micMeterEnabled, refreshMicrophones]);

  const isDirty = useMemo(() => !settingsEqual(form, savedSnapshot), [form, savedSnapshot]);

  const persistImmediatePatch = useCallback(
    async (patch: Record<string, unknown>, nextFull: OpenFlowSettings) => {
      writeLocalSettings(nextFull);
      if (onSave) return;
      const bridge = getBridge();
      try {
        if (bridge?.settings?.update) {
          await bridge.settings.update(patch);
        } else if (bridge?.updateSettings) {
          await bridge.updateSettings(patch);
        } else if (bridge?.invoke) {
          await bridge.invoke('settings:update', patch);
        }
        if (isMountedRef.current) {
          setSavedSnapshot(nextFull);
          setSaveBanner({ kind: 'success', text: 'Saved ✓' });
        }
      } catch {
        // Ignore bridge errors; user can still click Save Settings.
      }
    },
    [onSave],
  );

  const updateForm = useCallback(
    (patch: Partial<OpenFlowSettings>, immediateBridgePatch?: Record<string, unknown>) => {
      setSaveBanner(null);
      for (const key of Object.keys(patch) as Array<keyof OpenFlowSettings>) {
        dirtyFieldsRef.current.add(key);
      }
      setForm((prev) => {
        const next = { ...prev, ...patch };
        onChange?.(next);
        if (immediateBridgePatch) {
          void persistImmediatePatch(immediateBridgePatch, next);
        }
        return next;
      });
    },
    [onChange, persistImmediatePatch],
  );

  const applyMouseTalkButton = useCallback(
    (nextMouseBtn: string, saveImmediately: boolean) => {
      const cleaned = nextMouseBtn.trim();
      const shouldClearSend = Boolean(cleaned && formRef.current.mouseSendButton === cleaned);
      const patch: Partial<OpenFlowSettings> = {
        mouseButton: cleaned,
        ...(shouldClearSend ? { mouseSendButton: '' } : {}),
      };
      updateForm(
        patch,
        saveImmediately
          ? {
              hotkeys: {
                mouseButton: cleaned,
                ...(shouldClearSend ? { mouseSendButton: '' } : {}),
              },
            }
          : undefined,
      );
    },
    [updateForm],
  );

  const applyMouseSendButton = useCallback(
    (nextSendBtn: string, saveImmediately: boolean) => {
      const cleaned = nextSendBtn.trim();
      const shouldClearTalk = Boolean(cleaned && formRef.current.mouseButton === cleaned);
      const patch: Partial<OpenFlowSettings> = {
        mouseSendButton: cleaned,
        ...(shouldClearTalk ? { mouseButton: '' } : {}),
      };
      updateForm(
        patch,
        saveImmediately
          ? {
              hotkeys: {
                mouseSendButton: cleaned,
                ...(shouldClearTalk ? { mouseButton: '' } : {}),
              },
            }
          : undefined,
      );
    },
    [updateForm],
  );

  // Press-Any-Key & Click-Any-Mouse-Button Capture (DOM + Native CGEvent via INPUT_SET_TEST_MODE)
  useEffect(() => {
    if (!recordingTarget) {
      peakModifiersRef.current.clear();
      setHeldPreview('');
      return;
    }

    const bridge = getBridge();
    peakModifiersRef.current.clear();
    setHeldPreview('');

    let active = true;
    let pendingSingleTap: { token: string; releasedAt: number; timer: number } | null = null;

    const clearPendingSingleTap = () => {
      if (pendingSingleTap !== null) {
        window.clearTimeout(pendingSingleTap.timer);
        pendingSingleTap = null;
      }
    };

    // Enable native macOS CGEvent test mode so single modifiers, double-taps, Fn, CapsLock, and MX Mouse side buttons stream live!
    const setNativeTestMode = (enabled: boolean) => {
      if (bridge?.input?.setTestMode) {
        void bridge.input.setTestMode(enabled).catch(() => undefined);
      } else if (bridge?.invoke) {
        void bridge.invoke('input:set-test-mode', enabled).catch(() => undefined);
      }
    };
    setNativeTestMode(true);

    const stopRecording = () => {
      active = false;
      clearPendingSingleTap();
      peakModifiersRef.current.clear();
      setHeldPreview('');
      setRecordingTarget(null);
    };

    const commitKeyCombo = (rawCombo: string) => {
      if (!active) return;
      clearPendingSingleTap();
      const normalized = normalizeTriggerToken(rawCombo);
      if (!normalized || normalized === 'Escape') {
        stopRecording();
        return;
      }

      if (isMouseTrigger(normalized)) {
        applyMouseTalkButton(normalized, true);
        stopRecording();
        return;
      }

      if (recordingTarget === 'mouse') {
        // Ignore keyboard keys while waiting for a mouse side button click
        return;
      }

      switch (recordingTarget) {
        case 'primary':
          updateForm(
            { hotkey: normalized, keyboardPreset: 'custom' },
            { hotkeys: { pushToTalk: normalized, keyboardPreset: 'custom' } },
          );
          break;
        case 'toggle':
          updateForm({ toggleHotkey: normalized }, { hotkeys: { toggleDictation: normalized } });
          break;
        case 'cancel':
          updateForm({ cancelHotkey: normalized }, { hotkeys: { cancelKey: normalized } });
          break;
        case 'quickT3Note':
          updateForm({ quickT3NoteHotkey: normalized }, { hotkeys: { quickT3Note: normalized } });
          break;
        case 'callRecording':
          updateForm(
            { callRecordingHotkey: normalized },
            { hotkeys: { callRecording: normalized } },
          );
          break;
        case 'transformSelection':
          updateForm(
            { transformSelectionHotkey: normalized },
            { hotkeys: { transformSelection: normalized } },
          );
          break;
        case 'commandMode':
          updateForm({ commandModeHotkey: normalized }, { hotkeys: { commandMode: normalized } });
          break;
      }
      stopRecording();
    };

    /**
     * When capturing the Hands-Free Key (`toggle`), a quick second tap of the same
     * key within 450ms commits `Double<Key>` (e.g. `DoubleControl`), while a single
     * tap commits `<Key>` cleanly once the brief window elapses.
     */
    const handleToggleSingleTapRelease = (singleToken: string) => {
      if (!active) return;
      const normalized = normalizeTriggerToken(singleToken);
      if (!normalized || normalized === 'Escape') {
        stopRecording();
        return;
      }
      if (normalized.startsWith('Double') || normalized.includes('+')) {
        commitKeyCombo(normalized);
        return;
      }
      clearPendingSingleTap();
      const display = formatHotkeyDisplay(normalized);
      setHeldPreview(`${display} — tap again for Double ${display}`);
      const timer = window.setTimeout(() => {
        pendingSingleTap = null;
        if (active) {
          commitKeyCombo(normalized);
        }
      }, 450);
      pendingSingleTap = { token: normalized, releasedAt: Date.now(), timer };
    };

    const tryCompleteToggleDoubleTap = (candidateToken: string): boolean => {
      if (recordingTarget !== 'toggle' || !pendingSingleTap) return false;
      const normalized = normalizeTriggerToken(candidateToken);
      if (
        normalized &&
        normalized === pendingSingleTap.token &&
        Date.now() - pendingSingleTap.releasedAt >= 45
      ) {
        clearPendingSingleTap();
        peakModifiersRef.current.clear();
        commitKeyCombo(`Double${normalized}`);
        return true;
      }
      return false;
    };

    const handleNativeInput = (evt: NativeInputEvent) => {
      if (!active) return;
      const trigger = normalizeTriggerToken(evt.trigger || '');
      const heldNorm = Array.isArray(evt.held)
        ? evt.held.map(normalizeTriggerToken).filter(Boolean)
        : [];

      if (trigger === 'Escape' || heldNorm.includes('Escape') || evt.keyCode === 53) {
        stopRecording();
        return;
      }

      if (evt.kind === 'mouse' || isMouseTrigger(trigger)) {
        if (evt.action !== 'down') return;
        let resolvedMouse: string | null = null;
        if (typeof evt.buttonNumber === 'number') {
          // Only auto-capture mouse side / middle buttons (buttonNumber >= 2); ignore normal left/right clicks.
          if (evt.buttonNumber < 2) return;
          resolvedMouse = isMouseTrigger(trigger)
            ? trigger
            : mapNativeMouseButton(evt.buttonNumber);
        } else if (isMouseTrigger(trigger)) {
          resolvedMouse = trigger;
        }
        if (resolvedMouse) {
          applyMouseTalkButton(resolvedMouse, true);
          stopRecording();
        }
        return;
      }

      if (recordingTarget === 'mouse') return;

      if (evt.action === 'down') {
        if (trigger.startsWith('Double')) {
          commitKeyCombo(trigger);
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
          const combo = modPrefix ? `${modPrefix}+${nonModifiers[0]}` : nonModifiers[0];
          if (!modPrefix && tryCompleteToggleDoubleTap(combo)) {
            return;
          }
          commitKeyCombo(combo);
        } else {
          const combo = canonicalizeModifierCombo(peakModifiersRef.current);
          if (peakModifiersRef.current.size === 1 && tryCompleteToggleDoubleTap(combo)) {
            return;
          }
          if (pendingSingleTap && combo !== pendingSingleTap.token) {
            clearPendingSingleTap();
          }
          setHeldPreview(formatHotkeyDisplay(combo));
        }
        return;
      }

      // action === 'up': commit single modifier or modifier chord on release
      if (peakModifiersRef.current.size > 0) {
        const isSingle = peakModifiersRef.current.size === 1;
        const combo = canonicalizeModifierCombo(peakModifiersRef.current);
        peakModifiersRef.current.clear();
        if (recordingTarget === 'toggle' && isSingle) {
          handleToggleSingleTapRelease(combo);
        } else {
          commitKeyCombo(combo);
        }
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!active) return;
      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'Escape' || event.code === 'Escape') {
        stopRecording();
        return;
      }

      if (recordingTarget === 'mouse') return;

      if (event.repeat) return;

      if (event.metaKey || event.key === 'Meta') {
        peakModifiersRef.current.add(
          event.code === 'MetaRight' ? 'RightCommand' : 'CommandOrControl',
        );
      }
      if (event.ctrlKey || event.key === 'Control') {
        peakModifiersRef.current.add(event.code === 'ControlRight' ? 'RightControl' : 'Control');
      }
      if (event.altKey || event.key === 'Alt') {
        peakModifiersRef.current.add(event.code === 'AltRight' ? 'RightAlt' : 'Alt');
      }
      if (event.shiftKey || event.key === 'Shift') {
        peakModifiersRef.current.add(event.code === 'ShiftRight' ? 'RightShift' : 'Shift');
      }
      if (event.key === 'Fn' || event.code === 'Fn') {
        peakModifiersRef.current.add('Fn');
      }

      const isBareModifier =
        event.key === 'Meta' ||
        event.key === 'Control' ||
        event.key === 'Alt' ||
        event.key === 'Shift' ||
        event.key === 'Fn' ||
        event.code === 'Fn';

      if (isBareModifier) {
        const combo = canonicalizeModifierCombo(peakModifiersRef.current);
        if (peakModifiersRef.current.size === 1 && tryCompleteToggleDoubleTap(combo)) {
          return;
        }
        if (pendingSingleTap && combo !== pendingSingleTap.token) {
          clearPendingSingleTap();
        }
        setHeldPreview(formatHotkeyDisplay(combo));
        return;
      }

      const keyName = resolvePhysicalKeyName(event);
      const parts: string[] = [];
      if (event.metaKey) parts.push('CommandOrControl');
      if (event.ctrlKey) parts.push('Control');
      if (event.altKey) parts.push('Alt');
      if (event.shiftKey) parts.push('Shift');

      if (parts.length > 0) {
        commitKeyCombo(`${parts.join('+')}+${keyName}`);
        return;
      }

      if (peakModifiersRef.current.size > 0) {
        const modPrefix = canonicalizeModifierCombo(peakModifiersRef.current);
        commitKeyCombo(modPrefix ? `${modPrefix}+${keyName}` : keyName);
        return;
      }

      // Allow single dedicated keys (CapsLock, F1-F24, Backquote, etc.) without breaking regular typing keys
      const isSafeSingleKey =
        keyName === 'CapsLock' ||
        keyName === '`' ||
        keyName === 'Tab' ||
        keyName === 'Insert' ||
        keyName === 'Home' ||
        keyName === 'End' ||
        keyName === 'PageUp' ||
        keyName === 'PageDown' ||
        /^F([1-9]|1[0-9]|2[0-4])$/.test(keyName);
      if (isSafeSingleKey) {
        if (recordingTarget === 'toggle') {
          if (tryCompleteToggleDoubleTap(keyName)) {
            return;
          }
          handleToggleSingleTapRelease(keyName);
        } else {
          commitKeyCombo(keyName);
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (!active || recordingTarget === 'mouse') return;
      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'Escape' || event.code === 'Escape') {
        stopRecording();
        return;
      }

      if (peakModifiersRef.current.size > 0) {
        const isSingle = peakModifiersRef.current.size === 1;
        const combo = canonicalizeModifierCombo(peakModifiersRef.current);
        peakModifiersRef.current.clear();
        if (recordingTarget === 'toggle' && isSingle) {
          handleToggleSingleTapRelease(combo);
        } else {
          commitKeyCombo(combo);
        }
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (!active) return;
      const mapped = mapDomMouseButton(event.button);
      if (!mapped) return;
      event.preventDefault();
      event.stopPropagation();
      applyMouseTalkButton(mapped, true);
      stopRecording();
    };

    const handleAuxClick = (event: MouseEvent) => {
      if (event.button === 1 || event.button >= 3) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    let unsubNative: (() => void) | void;
    if (bridge?.events?.onNativeInput) {
      unsubNative = bridge.events.onNativeInput(handleNativeInput);
    } else if (bridge?.on) {
      unsubNative = bridge.on('event:native-input', (payload) => {
        if (isRecord(payload)) {
          handleNativeInput(payload as unknown as NativeInputEvent);
        }
      });
    }

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('mousedown', handleMouseDown, true);
    window.addEventListener('auxclick', handleAuxClick, true);

    return () => {
      active = false;
      clearPendingSingleTap();
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('mousedown', handleMouseDown, true);
      window.removeEventListener('auxclick', handleAuxClick, true);
      if (typeof unsubNative === 'function') unsubNative();
      setNativeTestMode(false);
    };
  }, [applyMouseTalkButton, recordingTarget, updateForm]);

  const handleSave = useCallback(async () => {
    const current = formRef.current;
    const normalized: OpenFlowSettings = {
      ...current,
      openaiApiKey: current.openaiApiKey.trim(),
      groqApiKey: current.groqApiKey.trim(),
      anthropicApiKey: current.anthropicApiKey.trim(),
      deepgramApiKey: current.deepgramApiKey.trim(),
      customEndpointUrl: current.customEndpointUrl.trim(),
      t3NoteBotWebhookUrl: current.t3NoteBotWebhookUrl.trim(),
      t3NoteBotToken: current.t3NoteBotToken.trim(),
      t3NoteBotProject: current.t3NoteBotProject.trim(),
      t3NoteBotTags: parseTagsString(current.t3NoteBotTags).join(', '),
      t3NoteBotTriggerPrefix: current.t3NoteBotTriggerPrefix.trim() || 'note:',
      hotkey: current.hotkey.trim() || DEFAULT_SETTINGS.hotkey,
      toggleHotkey: current.toggleHotkey.trim(),
      cancelHotkey: current.cancelHotkey.trim() || DEFAULT_SETTINGS.cancelHotkey,
      mouseButton: current.mouseButton.trim(),
      mouseSendButton: current.mouseSendButton.trim(),
      customTonePrompt: current.customTonePrompt.trim(),
      localAiKeywords: parseTagsString(current.localAiKeywords).join(', '),
      localAiTranslateTo: current.localAiTranslateTo.trim() || 'none',
    };

    const customUrlCheck = validateHttpUrl(normalized.customEndpointUrl);
    if (!customUrlCheck.valid) {
      setSaveBanner({ kind: 'error', text: customUrlCheck.error ?? 'Invalid endpoint URL' });
      return;
    }

    const webhookCheck = validateHttpUrl(normalized.t3NoteBotWebhookUrl);
    if (!webhookCheck.valid) {
      setSaveBanner({ kind: 'error', text: webhookCheck.error ?? 'Invalid webhook URL' });
      return;
    }

    setSaving(true);
    setSaveBanner(null);

    try {
      const bridge = getBridge();
      const patch = buildBridgePatch(normalized);

      if (onSave) {
        await onSave(normalized);
      } else if (bridge?.settings?.update) {
        await bridge.settings.update(patch);
        if (bridge.shortcuts?.set) {
          const action = normalized.hotkeyMode === 'toggle' ? 'toggleDictation' : 'pushToTalk';
          await bridge.shortcuts.set(action, normalized.hotkey);
        }
      } else if (bridge?.saveSettings) {
        await bridge.saveSettings(normalized);
      } else if (bridge?.updateSettings) {
        await bridge.updateSettings(patch);
      } else if (bridge?.invoke) {
        await bridge.invoke('settings:update', patch);
      }

      writeLocalSettings(normalized);
      if (!isMountedRef.current) return;
      dirtyFieldsRef.current.clear();
      if (!settingsEqual(normalized, current)) onChange?.(normalized);
      setForm(normalized);
      setSavedSnapshot(normalized);
      setSaveBanner({ kind: 'success', text: 'Settings saved' });
    } catch (error) {
      if (!isMountedRef.current) return;
      const message = error instanceof Error ? error.message : 'Unable to save settings';
      setSaveBanner({ kind: 'error', text: message });
    } finally {
      if (isMountedRef.current) setSaving(false);
    }
  }, [onChange, onSave]);

  // Support Cmd/Ctrl + S
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!saving && isDirty) void handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, isDirty, saving]);

  const persistApiKeyImmediately = useCallback(
    async (providerId: ApiProvider, explicitValue?: string) => {
      const current = formRef.current;
      const rawKey = (
        explicitValue !== undefined
          ? explicitValue
          : providerId === 'openai'
            ? current.openaiApiKey
            : current.groqApiKey
      ).trim();

      const sttProvider: SpeechEngineMode =
        current.sttEngine === 'openai' || current.sttEngine === 'groq'
          ? current.sttEngine
          : providerId;

      const keyField: 'openaiApiKey' | 'groqApiKey' =
        providerId === 'openai' ? 'openaiApiKey' : 'groqApiKey';
      const transcriptionPatch: Record<string, unknown> = {
        sttProvider,
        [keyField]: rawKey,
      };
      const nextFull: OpenFlowSettings = {
        ...current,
        sttEngine: sttProvider,
        provider: providerId,
        [keyField]: rawKey,
      };

      writeLocalSettings(nextFull);
      if (onSave) return;
      const bridge = getBridge();
      try {
        if (bridge?.settings?.update) {
          await bridge.settings.update({ transcription: transcriptionPatch });
        } else if (bridge?.updateSettings) {
          await bridge.updateSettings({ transcription: transcriptionPatch });
        } else if (bridge?.invoke) {
          await bridge.invoke('settings:update', { transcription: transcriptionPatch });
        }
        if (isMountedRef.current) {
          dirtyFieldsRef.current.delete(keyField);
          setSavedSnapshot((prev) => ({
            ...prev,
            sttEngine: sttProvider,
            provider: providerId,
            [keyField]: rawKey,
          }));
          setSaveBanner({ kind: 'success', text: 'Saved ✓' });
        }
      } catch {
        // Non-fatal: user can still click Save Settings.
      }
    },
    [onSave],
  );

  const handleTestKey = useCallback(
    async (meta: ProviderMeta) => {
      const current = formRef.current;
      const rawKey = (meta.id === 'openai' ? current.openaiApiKey : current.groqApiKey).trim();
      const reqSeq = (testReqSeqRef.current[meta.id] += 1);
      if (!rawKey) {
        setKeyTests((prev) => ({
          ...prev,
          [meta.id]: { status: 'error', message: 'Enter an API key first.' },
        }));
        return;
      }

      // Persist immediately on Verify so verified keys are never lost if user navigates away
      void persistApiKeyImmediately(meta.id, rawKey);

      setKeyTests((prev) => ({
        ...prev,
        [meta.id]: { status: 'testing', message: 'Verifying…' },
      }));

      const isStale = () => !isMountedRef.current || testReqSeqRef.current[meta.id] !== reqSeq;

      try {
        const bridge = getBridge();
        if (onTestConnection) {
          const result = await onTestConnection(meta.id, rawKey);
          if (isStale()) return;
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: result.ok ? 'ok' : 'error', message: result.message },
          }));
          return;
        }

        if (bridge?.testApiKey) {
          const result = await bridge.testApiKey(meta.id, rawKey);
          if (isStale()) return;
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: result.ok ? 'ok' : 'error', message: result.message },
          }));
          return;
        }

        if (bridge?.invoke) {
          const result = (await bridge.invoke('provider:test', {
            kind: 'stt',
            provider: meta.id,
            apiKey: rawKey,
          })) as { ok?: boolean; error?: string; latencyMs?: number } | null;
          if (isStale()) return;
          if (result && typeof result.ok === 'boolean') {
            setKeyTests((prev) => ({
              ...prev,
              [meta.id]: {
                status: result.ok ? 'ok' : 'error',
                message: result.ok
                  ? `${meta.name} key verified${result.latencyMs ? ` (${result.latencyMs}ms)` : ''}.`
                  : (result.error ?? 'Key verification failed.'),
              },
            }));
            return;
          }
        }

        const response = await fetch(meta.modelsEndpoint, {
          method: 'GET',
          headers: { Authorization: `Bearer ${rawKey}` },
        });
        if (isStale()) return;
        if (response.ok) {
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: 'ok', message: `${meta.name} key verified.` },
          }));
        } else if (response.status === 401 || response.status === 403) {
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: 'error', message: 'Invalid API key.' },
          }));
        } else {
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: 'error', message: `HTTP ${response.status}` },
          }));
        }
      } catch {
        if (isStale()) return;
        setKeyTests((prev) => ({
          ...prev,
          [meta.id]: { status: 'error', message: 'Network check failed.' },
        }));
      }
    },
    [onTestConnection, persistApiKeyImmediately],
  );

  const handleTestWebhook = useCallback(async () => {
    const url = form.t3NoteBotWebhookUrl.trim();
    const token = form.t3NoteBotToken.trim();
    const reqSeq = (webhookTestSeqRef.current += 1);
    const isStale = () => !isMountedRef.current || webhookTestSeqRef.current !== reqSeq;

    if (!url) {
      setWebhookTest({ status: 'error', message: 'Enter a webhook URL first.' });
      return;
    }

    setWebhookTest({ status: 'testing', message: 'Testing…' });
    try {
      if (onTestWebhook) {
        const result = await onTestWebhook(url, token || undefined);
        if (isStale()) return;
        setWebhookTest({ status: result.ok ? 'ok' : 'error', message: result.message });
        return;
      }
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ event: 'openflow.t3-note.test', createdAt: Date.now() }),
      });
      if (isStale()) return;
      setWebhookTest(
        response.ok
          ? { status: 'ok', message: `Connected (HTTP ${response.status}).` }
          : { status: 'error', message: `HTTP ${response.status}` },
      );
    } catch {
      if (isStale()) return;
      setWebhookTest({ status: 'error', message: 'Could not reach webhook URL.' });
    }
  }, [form.t3NoteBotToken, form.t3NoteBotWebhookUrl, onTestWebhook]);

  const handleMicChange = useCallback(
    (nextId: string) => {
      const selectedDevice = micDevices.find((dev) => dev.deviceId === nextId);
      const nextLabel = nextId ? (selectedDevice?.label ?? '') : '';
      updateForm(
        { inputDeviceId: nextId, inputDeviceLabel: nextLabel },
        { audio: { inputDeviceId: nextId, inputDeviceLabel: nextLabel } },
      );
      setMicMeterState('idle');
      setMicMeterEnabled(true);
      setMicSavedFlash(true);
      if (micSavedTimerRef.current !== null) window.clearTimeout(micSavedTimerRef.current);
      micSavedTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) setMicSavedFlash(false);
      }, 1500);
    },
    [micDevices, updateForm],
  );

  const hasSelectedMicInList =
    form.inputDeviceId === '' || micDevices.some((dev) => dev.deviceId === form.inputDeviceId);

  const activeSegments = Math.round(micLevel * METER_SEGMENTS);
  const hearingVoice = micMeterState === 'active' && micLevel > 0.06;

  return (
    <div className={`of-settings-root ${className}`}>
      <style>{SETTINGS_STYLES}</style>

      <div className="of-settings-stack">
        {/* Card 1: Microphone (Top Priority!) */}
        <section className="of-card" aria-labelledby={`${baseId}-mic-heading`}>
          <div className="of-card-head">
            <div className="of-card-icon">
              <IconMic />
            </div>
            <div className="of-card-head-copy">
              <h2 id={`${baseId}-mic-heading`} className="of-card-title">
                Microphone
              </h2>
              <p className="of-card-subtitle">Pick which microphone listens to you.</p>
            </div>
            {micSavedFlash ? <span className="of-pill-ok">Saved ✓</span> : null}
          </div>

          <div className="of-mic-select-row">
            <select
              id={`${baseId}-mic-select`}
              aria-label="Microphone"
              className="of-select"
              value={form.inputDeviceId}
              onChange={(event) => handleMicChange(event.target.value)}
            >
              <option value="">{defaultMicLabel}</option>
              {!hasSelectedMicInList ? (
                <option value={form.inputDeviceId}>
                  {form.inputDeviceLabel || 'Saved Microphone'}
                </option>
              ) : null}
              {micDevices.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="of-icon-btn"
              aria-label="Refresh microphones"
              title="Refresh microphones"
              onClick={() => void refreshMicrophones()}
            >
              <IconRefresh />
            </button>
          </div>

          {/* Live Green Audio Level Bar */}
          <div className="of-meter-box" aria-label="Live microphone level">
            <div className="of-meter-top">
              <span className="of-meter-label">
                <span
                  className={`of-meter-dot${micMeterState === 'active' ? ' is-live' : ''}`}
                  aria-hidden="true"
                />
                {micMeterState === 'active'
                  ? hearingVoice
                    ? 'Hearing you clearly ✓'
                    : 'Talk now — the green bar jumps when your mic hears you'
                  : micMeterState === 'denied'
                    ? 'Allow microphone access to see the live green bar'
                    : 'Click Test Mic to check your microphone'}
              </span>
              <button
                type="button"
                className="of-btn-ghost"
                onClick={() => {
                  if (micMeterEnabled && micMeterState === 'active') {
                    setMicMeterEnabled(false);
                  } else {
                    setMicMeterState('idle');
                    setMicMeterEnabled(true);
                  }
                }}
              >
                {micMeterEnabled && micMeterState === 'active' ? 'Pause' : 'Test Mic'}
              </button>
            </div>

            <div className="of-meter-bars" role="meter" aria-label="Microphone volume" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(micLevel * 100)}>
              {Array.from({ length: METER_SEGMENTS }, (_, idx) => (
                <span
                  key={idx}
                  className={`of-meter-seg${idx < activeSegments ? ' is-lit' : ''}`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* Card 2: Your Shortcuts — Auto-Capture Any Key, Double-Press, or Mouse Side Button */}
        <section className="of-card" aria-labelledby={`${baseId}-shortcuts-heading`}>
          <div className="of-card-head">
            <div className="of-card-icon">
              <IconKeyboard />
            </div>
            <div className="of-card-head-copy">
              <h2 id={`${baseId}-shortcuts-heading`} className="of-card-title">
                Your Shortcuts
              </h2>
              <p className="of-card-subtitle">
                Click any box and press any key, double-tap, or mouse side button you want.
              </p>
            </div>
          </div>

          {/* Quick Hold Key Capture Box */}
          <div
            className={`of-bind-box${recordingTarget === 'primary' ? ' is-recording' : ''}`}
          >
            <div className="of-bind-meta">
              <div className="of-bind-info">
                <span className="of-bind-label">Quick Hold Key</span>
                <kbd className="of-kbd">
                  {recordingTarget === 'primary' && heldPreview
                    ? heldPreview
                    : formatHotkeyDisplay(form.hotkey)}
                </kbd>
              </div>
              <span className="of-bind-sub">Hold to talk, release to paste.</span>
            </div>
            <button
              type="button"
              aria-label={
                recordingTarget === 'primary'
                  ? 'Listening — press any key (Escape to cancel)'
                  : 'Record custom shortcut'
              }
              className={`of-btn-mint${recordingTarget === 'primary' ? ' is-recording' : ''}`}
              onClick={() =>
                setRecordingTarget((prev) => (prev === 'primary' ? null : 'primary'))
              }
            >
              {recordingTarget === 'primary'
                ? 'Press any key… (Esc)'
                : 'Press any key'}
            </button>
          </div>

          {/* Hands-Free Key Capture Box (Double Control or Press Any Key) */}
          <div
            className={`of-bind-box${recordingTarget === 'toggle' ? ' is-recording' : ''}`}
          >
            <div className="of-bind-meta">
              <div className="of-bind-info">
                <span className="of-bind-label">Hands-Free Key</span>
                <kbd className="of-kbd">
                  {recordingTarget === 'toggle' && heldPreview
                    ? heldPreview
                    : form.toggleHotkey
                      ? formatHotkeyDisplay(form.toggleHotkey)
                      : 'Not set'}
                </kbd>
              </div>
              <span className="of-bind-sub">
                Double-tap (e.g. Double Control) or press any key to toggle hands-free.
              </span>
            </div>
            <div className="of-bind-actions">
              <button
                type="button"
                aria-label={
                  recordingTarget === 'toggle'
                    ? 'Listening — press or double-tap any key (Escape to cancel)'
                    : 'Record hands-free shortcut'
                }
                className={`of-btn-secondary${recordingTarget === 'toggle' ? ' is-recording' : ''}`}
                onClick={() =>
                  setRecordingTarget((prev) => (prev === 'toggle' ? null : 'toggle'))
                }
              >
                {recordingTarget === 'toggle'
                  ? 'Press or double-tap… (Esc)'
                  : 'Press or double-tap key'}
              </button>
              {form.toggleHotkey ? (
                <button
                  type="button"
                  className="of-btn-ghost"
                  onClick={() =>
                    updateForm({ toggleHotkey: '' }, { hotkeys: { toggleDictation: '' } })
                  }
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          {/* MX Mouse Side Button Capture Box (buttonNumber >= 2) */}
          <div className={`of-bind-box${recordingTarget === 'mouse' ? ' is-recording' : ''}`}>
            <div className="of-bind-meta">
              <div className="of-bind-info">
                <span className="of-bind-label">MX Mouse Side Button</span>
                <kbd className="of-kbd">
                  {form.mouseButton ? formatHotkeyDisplay(form.mouseButton) : 'Not set'}
                </kbd>
              </div>
              <span className="of-bind-sub">Click any side or middle button on your mouse.</span>
            </div>
            <div className="of-bind-actions">
              <button
                type="button"
                className={`of-btn-secondary${recordingTarget === 'mouse' ? ' is-recording' : ''}`}
                onClick={() =>
                  setRecordingTarget((prev) => (prev === 'mouse' ? null : 'mouse'))
                }
              >
                {recordingTarget === 'mouse'
                  ? 'Click any mouse button… (Esc)'
                  : 'Click any mouse button'}
              </button>
              {form.mouseButton ? (
                <button
                  type="button"
                  className="of-btn-ghost"
                  onClick={() => applyMouseTalkButton('', true)}
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          {/* Optional Mouse Send (Enter) Picker */}
          <div className="of-row-between">
            <div>
              <span className="of-toggle-label">Mouse Send (Press Enter)</span>
              <p className="of-toggle-desc">Optional: tap a mouse button to press Enter after talking.</p>
            </div>
            <div className="of-segmented" role="radiogroup" aria-label="MX Mouse send button">
              {MOUSE_SEND_OPTIONS.map((opt) => {
                const selected = form.mouseSendButton === opt.value;
                const usedByTalk = Boolean(
                  opt.value &&
                  form.mouseButton &&
                  normalizeTriggerToken(form.mouseButton) === normalizeTriggerToken(opt.value),
                );
                return (
                  <button
                    key={opt.value || 'none'}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={usedByTalk}
                    title={usedByTalk ? `${opt.label} is already used for Mouse Talk` : undefined}
                    className={`of-seg-btn${selected ? ' is-selected' : ''}`}
                    onClick={() => applyMouseSendButton(opt.value, true)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Card 3: Floating Pill */}
        <section className="of-card" aria-labelledby={`${baseId}-pill-heading`}>
          <div className="of-card-head">
            <div className="of-card-icon">
              <IconPill />
            </div>
            <div className="of-card-head-copy">
              <h2 id={`${baseId}-pill-heading`} className="of-card-title">
                Floating Pill
              </h2>
              <p className="of-card-subtitle">
                Pick where the little talking bar sits on your screen.
              </p>
            </div>
          </div>

          <div
            className="of-two-col"
            role="radiogroup"
            aria-label="Transcription notch position"
          >
            <button
              type="button"
              role="radio"
              aria-checked={form.overlayPosition === 'bottom'}
              className={`of-choice-tile${form.overlayPosition === 'bottom' ? ' is-selected' : ''}`}
              onClick={() =>
                updateForm(
                  { overlayPosition: 'bottom', notchStyle: 'pill' },
                  { general: { overlayPosition: 'bottom', notchStyle: 'pill' } },
                )
              }
            >
              <span className="of-choice-title">Bottom Bar</span>
              <span className="of-choice-sub">Sits cleanly above your Dock</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={form.overlayPosition === 'top'}
              className={`of-choice-tile${form.overlayPosition === 'top' ? ' is-selected' : ''}`}
              onClick={() =>
                updateForm(
                  { overlayPosition: 'top', notchStyle: 'notch' },
                  { general: { overlayPosition: 'top', notchStyle: 'notch' } },
                )
              }
            >
              <span className="of-choice-title">Top Notch</span>
              <span className="of-choice-sub">Tucked cleanly at the top center</span>
            </button>
          </div>

          <div
            className={`of-row-between${form.overlayPosition !== 'top' ? ' of-sr-hidden' : ''}`}
            data-hidden={form.overlayPosition !== 'top' ? 'true' : undefined}
          >
            <div>
              <span className="of-toggle-label">Pill Shape</span>
              <p className="of-toggle-desc">Rounded floating capsule or camera-notch bar.</p>
            </div>
            <div className="of-segmented" role="radiogroup" aria-label="Transcription notch style">
              <button
                type="button"
                role="radio"
                tabIndex={form.overlayPosition !== 'top' ? -1 : undefined}
                aria-checked={form.notchStyle === 'pill'}
                className={`of-seg-btn${form.notchStyle === 'pill' ? ' is-selected' : ''}`}
                onClick={() =>
                  updateForm({ notchStyle: 'pill' }, { general: { notchStyle: 'pill' } })
                }
              >
                Floating Pill
              </button>
              <button
                type="button"
                role="radio"
                tabIndex={form.overlayPosition !== 'top' ? -1 : undefined}
                aria-checked={form.notchStyle === 'notch'}
                className={`of-seg-btn${form.notchStyle === 'notch' ? ' is-selected' : ''}`}
                onClick={() =>
                  updateForm({ notchStyle: 'notch' }, { general: { notchStyle: 'notch' } })
                }
              >
                MacBook Notch
              </button>
            </div>
          </div>

          <div className="of-divider-top">
            <ToggleSwitch
              id={`${baseId}-always-show-pill`}
              checked={form.overlayAlwaysVisible}
              label="Always show pill"
              description="Keep the small talking pill ready on screen even when you are not speaking."
              onChange={(checked) =>
                updateForm(
                  { overlayAlwaysVisible: checked },
                  { general: { overlayAlwaysVisible: checked } },
                )
              }
            />
          </div>

          <div className="of-divider-top">
            <ToggleSwitch
              id={`${baseId}-milestone-popups`}
              checked={form.showMilestonePopups}
              label="Milestone popups"
              description="Show a quick celebration popup from below when you hit a new word milestone (Bottom Bar mode)."
              onChange={(checked) =>
                updateForm(
                  { showMilestonePopups: checked },
                  { general: { showMilestonePopups: checked } },
                )
              }
            />
          </div>
        </section>

        {/* Card 4: Local Mac AI (100% Local-First Default) */}
        <section className="of-card" aria-labelledby={`${baseId}-voice-heading`}>
          <div className="of-card-head">
            <div className="of-card-icon">
              <IconGlobe />
            </div>
            <div className="of-card-head-copy">
              <h2 id={`${baseId}-voice-heading`} className="of-card-title">
                Local Mac AI
              </h2>
              <p className="of-card-subtitle">
                Private on-device voice transcription, smart cleanup, and translation.
              </p>
            </div>
          </div>

          {form.sttEngine === 'whisper-local' ? (
            <div className="of-local-pill">
              <span className="of-meter-dot is-live" aria-hidden="true" />
              <span>100% Local · Whisper + Qwen2.5-0.5B · Fast &amp; Private · No API Key</span>
            </div>
          ) : (
            <div className="of-local-pill of-local-pill--cloud">
              <div className="of-local-pill-copy">
                <span className="of-meter-dot is-live" aria-hidden="true" />
                <span>
                  Cloud override active ({form.sttEngine === 'openai' ? 'OpenAI' : 'Groq'}) — manage keys in Advanced.
                </span>
              </div>
              <button
                type="button"
                className="of-btn-ghost"
                onClick={() =>
                  updateForm(
                    { sttEngine: 'whisper-local' },
                    {
                      transcription: { sttProvider: 'whisper-local' },
                      formatting: { llmProvider: 'local' },
                    },
                  )
                }
              >
                Use 100% Local
              </button>
            </div>
          )}

          <div className="of-row-between of-row-between--top">
            <div>
              <label htmlFor={`${baseId}-language`} className="of-toggle-label">
                Spoken Language
              </label>
              <p className="of-toggle-desc">Auto detects whatever language you speak.</p>
            </div>
            <select
              id={`${baseId}-language`}
              aria-label="Language"
              className="of-select of-select--compact"
              value={form.language}
              onChange={(event) =>
                updateForm(
                  { language: event.target.value },
                  { transcription: { language: event.target.value } },
                )
              }
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Short Keywords & Local Translation Row */}
          <div className="of-local-grid">
            <div className="of-local-field">
              <label htmlFor={`${baseId}-local-keywords`} className="of-toggle-label">
                Short Keywords
              </label>
              <p className="of-toggle-desc">
                Names or short words your Local AI always spells right (comma-separated).
              </p>
              <input
                id={`${baseId}-local-keywords`}
                type="text"
                aria-label="Short Keywords"
                value={form.localAiKeywords}
                placeholder="Open Flow, Anid, Orca, T3, Wispr"
                className="of-input of-input--sans"
                onChange={(event) => updateForm({ localAiKeywords: event.target.value })}
                onBlur={(event) => {
                  const normalized = parseTagsString(event.target.value);
                  const joined = normalized.join(', ');
                  if (joined !== savedSnapshot.localAiKeywords) {
                    updateForm(
                      { localAiKeywords: joined },
                      { formatting: { localAiKeywords: normalized } },
                    );
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    const normalized = parseTagsString(event.currentTarget.value);
                    const joined = normalized.join(', ');
                    updateForm(
                      { localAiKeywords: joined },
                      { formatting: { localAiKeywords: normalized } },
                    );
                  }
                }}
              />
              {parseTagsString(form.localAiKeywords).length > 0 ? (
                <div className="of-kw-chips" aria-label="Saved short keywords">
                  {parseTagsString(form.localAiKeywords).map((kw) => (
                    <span key={kw} className="of-kw-chip">
                      {kw}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="of-local-field">
              <label htmlFor={`${baseId}-local-translate`} className="of-toggle-label">
                Local Translation
              </label>
              <p className="of-toggle-desc">
                Translate dictated speech on your Mac automatically.
              </p>
              <select
                id={`${baseId}-local-translate`}
                aria-label="Local Translation"
                className="of-select"
                value={form.localAiTranslateTo}
                onChange={(event) =>
                  updateForm(
                    { localAiTranslateTo: event.target.value },
                    { formatting: { localAiTranslateTo: event.target.value } },
                  )
                }
              >
                {LOCAL_TRANSLATE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Collapsed Advanced Section (Hidden by default — cloud API keys & power options live quietly here!) */}
        <details
          className="of-advanced-details"
          open={advancedOpen}
          onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
        >
          <summary className="of-advanced-summary">Advanced</summary>
          <div className="of-advanced-body">
            {/* Optional Cloud Speech Engine & API Keys (tucked cleanly inside Advanced) */}
            <div className="of-adv-block">
              <div className="of-row-between of-row-between--top">
                <div>
                  <span className="of-field-label">Optional Cloud Engine</span>
                  <p className="of-toggle-desc">
                    Default is 100% Local Mac AI. Switch to Groq or OpenAI only if you want cloud API keys.
                  </p>
                </div>
                <div className="of-segmented" role="radiogroup" aria-label="Speech engine">
                  {(
                    [
                      { id: 'whisper-local', label: 'Local Mac AI' },
                      { id: 'groq', label: 'Groq' },
                      { id: 'openai', label: 'OpenAI' },
                    ] as const
                  ).map((eng) => {
                    const selected = form.sttEngine === eng.id;
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`of-seg-btn${selected ? ' is-selected' : ''}`}
                        onClick={() => {
                          const nextProvider: ApiProvider =
                            eng.id === 'openai' || eng.id === 'groq' ? eng.id : form.provider;
                          updateForm(
                            { sttEngine: eng.id, provider: nextProvider },
                            {
                              transcription: { sttProvider: eng.id },
                              formatting: {
                                llmProvider: eng.id === 'whisper-local' ? 'local' : eng.id,
                              },
                            },
                          );
                        }}
                      >
                        {eng.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="of-keys-stack">
                {CLOUD_PROVIDERS.map((meta) => {
                  const value = meta.id === 'openai' ? form.openaiApiKey : form.groqApiKey;
                  const savedVal =
                    meta.id === 'openai' ? savedSnapshot.openaiApiKey : savedSnapshot.groqApiKey;
                  const isRevealed = revealedKeys[meta.id];
                  const testState = keyTests[meta.id];
                  const inputId = `${baseId}-key-${meta.id}`;
                  const isSelectedCloud = form.sttEngine === meta.id;

                  return (
                    <div
                      key={meta.id}
                      className={`of-key-row${isSelectedCloud ? ' is-active' : ''}`}
                    >
                      <label htmlFor={inputId} className="of-field-label">
                        {meta.name} API Key
                      </label>
                      <div className="of-input-group">
                        <input
                          id={inputId}
                          type={isRevealed ? 'text' : 'password'}
                          value={value}
                          placeholder={meta.placeholder}
                          autoComplete="off"
                          spellCheck={false}
                          className="of-input"
                          onChange={(event) => {
                            const nextVal = event.target.value;
                            setKeyTests((prev) => ({ ...prev, [meta.id]: { status: 'idle' } }));
                            updateForm(
                              meta.id === 'openai'
                                ? { openaiApiKey: nextVal }
                                : { groqApiKey: nextVal },
                            );
                          }}
                          onBlur={(event) => {
                            const trimmed = event.target.value.trim();
                            if (trimmed !== savedVal.trim()) {
                              void persistApiKeyImmediately(meta.id, trimmed);
                            }
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              const trimmed = event.currentTarget.value.trim();
                              void persistApiKeyImmediately(meta.id, trimmed);
                              if (trimmed) {
                                void handleTestKey(meta);
                              }
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="of-icon-btn"
                          aria-label={
                            isRevealed ? `Hide ${meta.name} API key` : `Show ${meta.name} API key`
                          }
                          aria-pressed={isRevealed}
                          onClick={() =>
                            setRevealedKeys((prev) => ({ ...prev, [meta.id]: !prev[meta.id] }))
                          }
                        >
                          <IconEye open={isRevealed} />
                        </button>
                        <button
                          type="button"
                          className="of-btn-secondary"
                          disabled={testState.status === 'testing' || !value.trim()}
                          onClick={() => void handleTestKey(meta)}
                        >
                          {testState.status === 'testing' ? 'Testing…' : 'Verify'}
                        </button>
                      </div>
                      {testState.message ? (
                        <p
                          className={`of-hint ${
                            testState.status === 'ok'
                              ? 'of-hint-ok'
                              : testState.status === 'error'
                                ? 'of-hint-error'
                                : ''
                          }`}
                        >
                          {testState.message}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
            <ToggleSwitch
              id={`${baseId}-autopaste`}
              checked={form.autoPaste}
              label="Auto-paste into active app"
              description="Inserts text right at your cursor when you finish talking."
              onChange={(checked) => updateForm({ autoPaste: checked })}
            />

            <ToggleSwitch
              id={`${baseId}-restore-clip`}
              checked={form.restoreClipboard}
              disabled={!form.autoPaste}
              label="Restore clipboard after pasting"
              description="Puts your previous clipboard text back after auto-pasting."
              onChange={(checked) => updateForm({ restoreClipboard: checked })}
            />

            <div className="of-adv-block">
              <span className="of-field-label">Activation Mode</span>
              <div className="of-segmented" role="radiogroup" aria-label="Hotkey activation mode">
                <button
                  type="button"
                  role="radio"
                  aria-checked={form.hotkeyMode === 'hold'}
                  className={`of-seg-btn${form.hotkeyMode === 'hold' ? ' is-selected' : ''}`}
                  onClick={() => updateForm({ hotkeyMode: 'hold' })}
                >
                  Hold to Talk
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={form.hotkeyMode === 'toggle'}
                  className={`of-seg-btn${form.hotkeyMode === 'toggle' ? ' is-selected' : ''}`}
                  onClick={() => updateForm({ hotkeyMode: 'toggle' })}
                >
                  Tap to Toggle
                </button>
              </div>
            </div>

            <div className="of-adv-block">
              <span className="of-field-label">Manual Shortcut Selection</span>
              <div className="of-chip-row" role="radiogroup" aria-label="Manual keyboard shortcut">
                {MANUAL_SHORTCUT_FALLBACKS.map((item) => {
                  const selected = form.hotkey === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`of-mini-chip${selected ? ' is-selected' : ''}`}
                      onClick={() => updateForm({ hotkey: item.value })}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="of-adv-block">
              <span className="of-field-label">Manual Mouse Button Selection</span>
              <div className="of-chip-row" role="radiogroup" aria-label="MX Mouse dictation button">
                {MOUSE_BUTTON_OPTIONS.map((opt) => {
                  const selected = form.mouseButton === opt.value;
                  return (
                    <button
                      key={opt.value || 'none'}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`of-mini-chip${selected ? ' is-selected' : ''}`}
                      onClick={() => applyMouseTalkButton(opt.value, false)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="of-adv-block">
              <span className="of-field-label">Writing Style</span>
              <div className="of-chip-row" role="radiogroup" aria-label="Tone and writing style">
                {TONE_OPTIONS.map((opt) => {
                  const selected = form.tone === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`of-mini-chip${selected ? ' is-selected' : ''}`}
                      onClick={() => updateForm({ tone: opt.id })}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {form.tone === 'custom' ? (
                <div className="of-adv-field">
                  <label htmlFor={`${baseId}-custom-tone`} className="of-field-label">
                    Custom Style Instructions
                  </label>
                  <textarea
                    id={`${baseId}-custom-tone`}
                    rows={3}
                    maxLength={600}
                    value={form.customTonePrompt}
                    placeholder="Example: Short bullet points in plain English."
                    className="of-textarea"
                    onChange={(event) => updateForm({ customTonePrompt: event.target.value })}
                  />
                </div>
              ) : null}
            </div>

            <div className="of-adv-block">
              <ToggleSwitch
                id={`${baseId}-t3bot-enabled`}
                checked={form.t3NoteBotEnabled}
                label="T3 Note Bot Webhook"
                description="Send voice notes to your T3 webhook URL."
                onChange={(checked) => updateForm({ t3NoteBotEnabled: checked })}
              />
              {form.t3NoteBotEnabled ? (
                <div className="of-adv-field">
                  <label htmlFor={`${baseId}-t3bot-url`} className="of-field-label">
                    Webhook URL
                  </label>
                  <div className="of-input-group">
                    <input
                      id={`${baseId}-t3bot-url`}
                      type="url"
                      value={form.t3NoteBotWebhookUrl}
                      placeholder="https://your-webhook.example.com/notes"
                      className="of-input"
                      onChange={(event) => updateForm({ t3NoteBotWebhookUrl: event.target.value })}
                    />
                    <button
                      type="button"
                      className="of-btn-secondary"
                      disabled={webhookTest.status === 'testing' || !form.t3NoteBotWebhookUrl.trim()}
                      onClick={() => void handleTestWebhook()}
                    >
                      {webhookTest.status === 'testing' ? 'Testing…' : 'Test'}
                    </button>
                  </div>
                  {webhookTest.message ? (
                    <p
                      className={`of-hint ${
                        webhookTest.status === 'ok'
                          ? 'of-hint-ok'
                          : webhookTest.status === 'error'
                            ? 'of-hint-error'
                            : ''
                      }`}
                    >
                      {webhookTest.message}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </details>

        {/* Clean Minimal Footer */}
        <footer className="of-settings-footer">
          <div className="of-footer-left">
            <button
              type="button"
              className="of-btn-ghost"
              disabled={saving || settingsEqual(form, DEFAULT_SETTINGS)}
              onClick={() => {
                setKeyTests(INITIAL_KEY_TESTS);
                setWebhookTest({ status: 'idle' });
                setRecordingTarget(null);
                updateForm(DEFAULT_SETTINGS);
              }}
            >
              Reset
            </button>
            {saveBanner ? (
              <span
                role="status"
                className={`of-status-text${saveBanner.kind === 'error' ? ' is-error' : ''}`}
              >
                {saveBanner.text}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            className="of-btn-mint"
            disabled={saving || !isDirty}
            onClick={() => void handleSave()}
          >
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </footer>
      </div>
    </div>
  );
}

export default SettingsView;

const SETTINGS_STYLES = `
.of-settings-root {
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

  color: var(--of-text);
  font-family: var(--hub-font-sans, 'Geist', 'Inter', -apple-system, sans-serif);
  width: 100%;
  box-sizing: border-box;
}

.of-settings-root *,
.of-settings-root *::before,
.of-settings-root *::after {
  box-sizing: border-box;
}

.of-settings-stack {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.of-card {
  position: relative;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 18px;
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.035);
}

.of-sr-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
  opacity: 0;
  pointer-events: none;
}

.of-card-head {
  display: flex;
  align-items: center;
  gap: 13px;
}

.of-card-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--of-mint-soft);
  border: 1px solid rgba(194, 234, 224, 0.26);
  color: var(--of-mint);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.of-card-head-copy {
  flex: 1;
  min-width: 0;
}

.of-card-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 540;
  letter-spacing: -0.02em;
  color: var(--of-text);
}

.of-card-subtitle {
  margin: 3px 0 0;
  font-family: var(--hub-font-body, 'Inter', sans-serif);
  font-size: 13px;
  color: var(--of-muted);
}

.of-pill-ok {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--of-go-soft);
  color: var(--of-go);
  font-size: 12px;
  font-weight: 550;
}

/* Microphone Select + Live Green Level Meter */
.of-mic-select-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.of-select {
  flex: 1;
  min-width: 0;
  height: 42px;
  padding: 0 14px;
  border-radius: 11px;
  border: 1px solid var(--of-border-strong);
  background: var(--hub-bg-input, #0b0b09);
  color: var(--of-text);
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  outline: none;
  cursor: pointer;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.of-select:focus {
  border-color: var(--of-mint);
  box-shadow: 0 0 0 3px var(--of-mint-soft);
}

.of-select option {
  background: var(--hub-bg-surface, #141413);
  color: var(--hub-text-primary, #f4f4f2);
}

.of-select--compact {
  flex: 0 0 auto;
  min-width: 210px;
  height: 38px;
  font-size: 13.5px;
}

.of-meter-box {
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding: 14px 16px;
  border-radius: 13px;
  background: var(--hub-bg-input, #0b0b09);
  border: 1px solid var(--of-border);
}

.of-meter-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.of-meter-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--of-muted);
}

.of-meter-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.25);
  flex-shrink: 0;
}

.of-meter-dot.is-live {
  background: var(--of-go);
  box-shadow: 0 0 9px rgba(44, 232, 144, 0.65);
}

.of-meter-bars {
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 4px;
  height: 16px;
  align-items: stretch;
}

.of-meter-seg {
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.07);
  transition: background-color 65ms ease, box-shadow 65ms ease;
}

.of-meter-seg.is-lit {
  background: var(--of-go);
  box-shadow: 0 0 8px rgba(44, 232, 144, 0.45);
}

/* Press-Any-Key / Click-Any-Mouse Boxes */
.of-bind-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 15px 18px;
  border-radius: 13px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.of-bind-box.is-recording {
  border-color: var(--of-mint);
  box-shadow: 0 0 0 3px var(--of-mint-soft);
}

.of-bind-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.of-bind-info {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.of-bind-label {
  font-size: 13.5px;
  font-weight: 540;
  color: var(--of-text);
}

.of-bind-sub {
  font-size: 12px;
  color: var(--of-muted);
}

.of-bind-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-kbd {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: 8px;
  background: var(--hub-bg-input, #0b0b09);
  border: 1px solid var(--of-border-strong);
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 13px;
  font-weight: 550;
  color: var(--of-text);
}

/* Choice Tiles (Floating Pill) */
.of-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.of-choice-tile {
  text-align: left;
  padding: 15px 17px;
  border-radius: 13px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-subtle);
  color: var(--of-text);
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
  font-family: inherit;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.of-choice-tile:hover {
  border-color: var(--of-border-strong);
}

.of-choice-tile.is-selected {
  border-color: var(--of-mint);
  background: var(--of-mint-soft);
}

.of-choice-title {
  font-size: 14.5px;
  font-weight: 560;
  color: var(--of-text);
}

.of-choice-sub {
  font-size: 12.5px;
  color: var(--of-muted);
}

/* Rows & Segmented Controls */
.of-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding-top: 14px;
  border-top: 1px solid var(--of-border);
}

.of-row-between--top {
  padding-top: 0;
  border-top: none;
}

.of-divider-top {
  padding-top: 14px;
  border-top: 1px solid var(--of-border);
}

.of-segmented {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--hub-bg-input, #0b0b09);
  border: 1px solid var(--of-border);
}

.of-seg-btn {
  padding: 7px 13px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 520;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.of-seg-btn:hover {
  color: var(--of-text);
}

.of-seg-btn.is-selected {
  background: var(--of-mint);
  color: var(--of-mint-fg);
  font-weight: 600;
}

/* Voice Engine Status, Local Keywords & Keys */
.of-local-pill {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 15px;
  border-radius: 11px;
  background: var(--of-go-soft);
  border: 1px solid rgba(44, 232, 144, 0.28);
  color: var(--of-go);
  font-size: 13px;
  font-weight: 520;
}

.of-local-pill--cloud {
  justify-content: space-between;
  background: var(--of-mint-soft);
  border-color: rgba(194, 234, 224, 0.28);
  color: var(--of-mint);
}

.of-local-pill-copy {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.of-local-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  gap: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--of-border);
}

.of-local-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.of-local-field .of-toggle-desc {
  margin: 0;
}

.of-input--sans {
  font-family: inherit;
  height: 42px;
}

.of-kw-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.of-kw-chip {
  display: inline-flex;
  align-items: center;
  padding: 2.5px 9px;
  border-radius: 999px;
  background: var(--of-mint-soft);
  border: 1px solid rgba(194, 234, 224, 0.28);
  color: var(--of-mint);
  font-size: 11.5px;
  font-weight: 520;
}

.of-keys-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.of-key-row {
  padding: 13px 15px;
  border-radius: 12px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-key-row.is-active {
  border-color: rgba(194, 234, 224, 0.35);
}

.of-field-label {
  display: block;
  font-size: 12.5px;
  font-weight: 520;
  color: var(--of-muted);
  margin-bottom: 7px;
}

.of-input-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-input,
.of-textarea {
  width: 100%;
  background: var(--hub-bg-input, #0b0b09);
  color: var(--of-text);
  border: 1px solid var(--of-border-strong);
  border-radius: 9px;
  padding: 9px 12px;
  font-size: 13px;
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  outline: none;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.of-textarea {
  font-family: inherit;
  resize: vertical;
  line-height: 1.48;
}

.of-input:focus,
.of-textarea:focus {
  border-color: var(--of-mint);
  box-shadow: 0 0 0 3px var(--of-mint-soft);
}

/* Buttons */
.of-btn-mint {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 38px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid var(--of-mint);
  background: var(--of-mint);
  color: var(--of-mint-fg);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 150ms ease, transform 120ms ease;
}

.of-btn-mint:hover:not(:disabled) {
  filter: brightness(1.06);
}

.of-btn-mint:active:not(:disabled) {
  transform: scale(0.985);
}

.of-btn-mint.is-recording {
  background: var(--of-mint-soft);
  color: var(--of-mint);
}

.of-btn-secondary {
  height: 38px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--of-border-strong);
  background: rgba(255, 255, 255, 0.055);
  color: var(--of-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 520;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.of-btn-secondary:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
}

.of-btn-secondary.is-recording {
  border-color: var(--of-mint);
  background: var(--of-mint-soft);
  color: var(--of-mint);
}

.of-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  border: 1px solid var(--of-border-strong);
  background: rgba(255, 255, 255, 0.045);
  color: var(--of-muted);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 140ms ease, background-color 140ms ease;
}

.of-icon-btn:hover {
  color: var(--of-text);
  background: rgba(255, 255, 255, 0.09);
}

.of-btn-ghost {
  height: 32px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: color 140ms ease, background-color 140ms ease;
}

.of-btn-ghost:hover:not(:disabled) {
  color: var(--of-text);
  background: var(--of-surface-hover);
}

.of-settings-root button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Switches */
.of-toggle-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.of-toggle-row.is-disabled {
  opacity: 0.5;
}

.of-toggle-copy {
  flex: 1;
  min-width: 0;
}

.of-toggle-label {
  display: block;
  font-size: 14px;
  font-weight: 520;
  color: var(--of-text);
  cursor: pointer;
}

.of-toggle-desc {
  margin: 3px 0 0;
  font-family: var(--hub-font-body, 'Inter', sans-serif);
  font-size: 12.5px;
  color: var(--of-muted);
}

.of-switch {
  position: relative;
  width: 42px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid var(--of-border-strong);
  background: rgba(255, 255, 255, 0.08);
  padding: 0;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 160ms ease, border-color 160ms ease;
}

.of-switch.is-checked {
  background: var(--of-mint);
  border-color: var(--of-mint);
}

.of-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: #f4f4f2;
  transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), background-color 160ms ease;
}

.of-switch.is-checked .of-switch-thumb {
  transform: translateX(18px);
  background: #090802;
}

/* Collapsed Advanced Section */
.of-advanced-details {
  border-radius: 14px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  padding: 14px 20px;
}

.of-advanced-summary {
  font-size: 13.5px;
  font-weight: 520;
  color: var(--of-muted);
  cursor: pointer;
  user-select: none;
  outline: none;
}

.of-advanced-summary:hover {
  color: var(--of-text);
}

.of-advanced-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--of-border);
}

.of-adv-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-adv-field {
  margin-top: 8px;
}

.of-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.of-mini-chip {
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-subtle);
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.of-mini-chip:hover {
  color: var(--of-text);
  border-color: var(--of-border-strong);
}

.of-mini-chip.is-selected {
  border-color: var(--of-mint);
  background: var(--of-mint-soft);
  color: var(--of-mint);
}

.of-hint {
  margin: 7px 0 0;
  font-size: 12px;
  color: var(--of-muted);
}

.of-hint-ok {
  color: var(--of-go);
}

.of-hint-error {
  color: var(--of-danger);
}

/* Footer */
.of-settings-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 4px;
}

.of-footer-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.of-status-text {
  font-size: 12.5px;
  font-weight: 520;
  color: var(--of-go);
}

.of-status-text.is-error {
  color: var(--of-danger);
}

@media (max-width: 640px) {
  .of-two-col,
  .of-local-grid {
    grid-template-columns: 1fr;
  }

  .of-card {
    padding: 20px;
  }
}
`;
