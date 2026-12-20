import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

export type ApiProvider = 'openai' | 'groq';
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
  | 'toggle'
  | 'cancel'
  | 'quickT3Note'
  | 'callRecording'
  | 'transformSelection'
  | 'commandMode';

export interface OpenFlowSettings {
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
  settings?: BridgeSettingsNamespace;
  shortcuts?: BridgeShortcutsNamespace;
}

interface BridgeWindow {
  openflow?: GenericSettingsBridge;
  openFlow?: GenericSettingsBridge;
  electronAPI?: GenericSettingsBridge;
  electron?: GenericSettingsBridge;
  api?: GenericSettingsBridge;
}

const STORAGE_KEY = 'open-flow:settings:v1';

export const DEFAULT_SETTINGS: OpenFlowSettings = {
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
  hotkey: 'RightOption',
  toggleHotkey: '',
  cancelHotkey: 'Escape',
  mouseButton: '',
  mouseSendButton: '',
  keyboardPreset: 'mx-keys',
  overlayPosition: 'top',
  notchStyle: 'notch',
  quickT3NoteHotkey: '',
  callRecordingHotkey: '',
  transformSelectionHotkey: '',
  commandModeHotkey: '',
  hotkeyMode: 'hold',
  autoPaste: true,
  restoreClipboard: true,
  tone: 'natural',
  customTonePrompt: '',
};

interface ProviderMeta {
  id: ApiProvider;
  name: string;
  badge: string;
  description: string;
  placeholder: string;
  prefixHint: string;
  modelsEndpoint: string;
}

const PROVIDERS: readonly ProviderMeta[] = [
  {
    id: 'groq',
    name: 'Groq',
    badge: 'Ultra-fast',
    description: 'Low-latency Whisper large-v3 transcription and Llama formatting.',
    placeholder: 'gsk_••••••••••••••••••••••••••••••••',
    prefixHint: 'gsk_',
    modelsEndpoint: 'https://api.groq.com/openai/v1/models',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    badge: 'High accuracy',
    description: 'Whisper / gpt-4o-transcribe with GPT post-processing and tone control.',
    placeholder: 'sk-••••••••••••••••••••••••••••••••',
    prefixHint: 'sk-',
    modelsEndpoint: 'https://api.openai.com/v1/models',
  },
] as const;

interface SecondaryKeyMeta {
  id: 'anthropic' | 'deepgram';
  field: 'anthropicApiKey' | 'deepgramApiKey';
  kind: 'llm' | 'stt';
  name: string;
  badge: string;
  description: string;
  placeholder: string;
  prefixHint?: string;
  verifyAriaLabel: string;
}

const SECONDARY_KEYS: readonly SecondaryKeyMeta[] = [
  {
    id: 'anthropic',
    field: 'anthropicApiKey',
    kind: 'llm',
    name: 'Anthropic',
    badge: 'LLM cleanup',
    description: 'Optional Claude key for nuanced transcript formatting and tone rewrite.',
    placeholder: 'sk-ant-••••••••••••••••••••••••••••',
    prefixHint: 'sk-ant-',
    verifyAriaLabel: 'Verify Anthropic API key',
  },
  {
    id: 'deepgram',
    field: 'deepgramApiKey',
    kind: 'stt',
    name: 'Deepgram',
    badge: 'Nova STT',
    description: 'Optional Deepgram key for Nova-2 / Nova-3 cloud speech recognition.',
    placeholder: 'dg_••••••••••••••••••••••••••••••••',
    verifyAriaLabel: 'Verify Deepgram API key',
  },
] as const;

interface HotkeyPreset {
  value: string;
  label: string;
  hint: string;
}

const HOTKEY_PRESETS: readonly HotkeyPreset[] = [
  { value: 'Control+Alt', label: 'Ctrl + Option (MX Keys)', hint: 'Logitech MX Keys favorite' },
  { value: 'RightOption', label: 'Right Option (⌥)', hint: 'Single thumb key on Mac' },
  { value: 'RightCommand', label: 'Right Command (⌘)', hint: 'Quick right-hand tap/hold' },
  { value: 'Fn', label: 'Fn / Globe', hint: 'Standard dictation key' },
  { value: 'Alt+Space', label: 'Option + Space', hint: 'Cross-app chord' },
  { value: 'CommandOrControl+Shift+Space', label: '⌘/Ctrl + Shift + Space', hint: 'Global shortcut' },
  { value: 'Control+Space', label: 'Ctrl + Space', hint: 'Classic trigger' },
] as const;

const KEYBOARD_PRESET_OPTIONS: readonly {
  id: KeyboardPresetMode;
  label: string;
  hint: string;
  recommendedHotkey?: string;
}[] = [
  { id: 'mx-keys', label: 'MX Keys', hint: 'Ctrl + Option', recommendedHotkey: 'Control+Alt' },
  { id: 'macbook', label: 'MacBook', hint: 'Fn / Globe', recommendedHotkey: 'Fn' },
  { id: 'custom', label: 'Custom', hint: 'Any shortcut' },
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
  { value: 'Mouse5', label: 'Mouse 5 (Forward)' },
] as const;

const OVERLAY_POSITION_OPTIONS: readonly {
  value: OverlayPositionSetting;
  label: string;
  hint: string;
}[] = [
  { value: 'top', label: 'Top Notch', hint: 'Anchored cleanly at top center' },
  { value: 'bottom', label: 'Bottom Bar', hint: 'Floating bar above the Dock' },
  { value: 'cursor', label: 'Follow Cursor', hint: 'Appears near your mouse pointer' },
] as const;

const NOTCH_STYLE_OPTIONS: readonly {
  value: NotchStyleSetting;
  label: string;
  hint: string;
}[] = [
  { value: 'notch', label: 'MacBook Notch', hint: 'Seamless camera-notch island' },
  { value: 'pill', label: 'Floating Pill', hint: 'Rounded floating capsule' },
] as const;

const CANCEL_KEY_PRESETS: readonly { value: string; label: string }[] = [
  { value: 'Escape', label: 'Esc' },
  { value: 'CommandOrControl+.', label: '⌘/Ctrl + .' },
  { value: 'CommandOrControl+Escape', label: '⌘/Ctrl + Esc' },
];

const T3_NOTE_KINDS: readonly { value: T3NoteKind; label: string }[] = [
  { value: 'note', label: 'Note' },
  { value: 'task', label: 'Task' },
  { value: 'idea', label: 'Idea' },
  { value: 'bug', label: 'Bug' },
  { value: 'meeting-note', label: 'Meeting Note' },
  { value: 'command', label: 'Command' },
];

const VALID_T3_KINDS = new Set<T3NoteKind>(T3_NOTE_KINDS.map((item) => item.value));

interface SecondaryHotkeyMeta {
  target: Exclude<HotkeyRecordingTarget, 'primary' | 'cancel'>;
  field:
    | 'toggleHotkey'
    | 'quickT3NoteHotkey'
    | 'callRecordingHotkey'
    | 'transformSelectionHotkey'
    | 'commandModeHotkey';
  label: string;
  description: string;
  buttonLabel: string;
  recommendedHint: string;
}

const SECONDARY_HOTKEYS: readonly SecondaryHotkeyMeta[] = [
  {
    target: 'toggle',
    field: 'toggleHotkey',
    label: 'Hands-Free Toggle Hotkey',
    description: 'Start/stop long-form dictation with a single tap without holding a key.',
    buttonLabel: 'Set Toggle Key',
    recommendedHint: 'CommandOrControl+Shift+Space',
  },
  {
    target: 'quickT3Note',
    field: 'quickT3NoteHotkey',
    label: 'Quick T3 Note Bot Hotkey',
    description: 'Capture a voice note and dispatch it directly to your T3 Note Bot webhook.',
    buttonLabel: 'Set Quick Note Key',
    recommendedHint: 'CommandOrControl+Shift+N',
  },
  {
    target: 'transformSelection',
    field: 'transformSelectionHotkey',
    label: 'Transform Selection Hotkey',
    description: 'Rewrite or transform currently selected text using AI presets.',
    buttonLabel: 'Set Transform Key',
    recommendedHint: 'CommandOrControl+Shift+T',
  },
  {
    target: 'callRecording',
    field: 'callRecordingHotkey',
    label: 'Call Recording Hotkey',
    description: 'Start or stop recording and summarizing an active meeting or call.',
    buttonLabel: 'Set Call Key',
    recommendedHint: 'CommandOrControl+Shift+M',
  },
  {
    target: 'commandMode',
    field: 'commandModeHotkey',
    label: 'Command Mode Hotkey',
    description: 'Issue a spoken instruction instead of inserting literal dictation.',
    buttonLabel: 'Set Command Key',
    recommendedHint: 'CommandOrControl+Shift+K',
  },
] as const;

interface ToneOption {
  id: ToneStyle;
  label: string;
  summary: string;
  sampleOutput: string;
}

const TONE_OPTIONS: readonly ToneOption[] = [
  {
    id: 'natural',
    label: 'Natural',
    summary: 'Removes filler words and fixes punctuation while keeping your exact voice.',
    sampleOutput: 'Hey team, let’s ship the settings update after lunch once tests pass.',
  },
  {
    id: 'casual',
    label: 'Casual',
    summary: 'Warm, conversational phrasing suited for Slack, Discord, and quick DMs.',
    sampleOutput: 'Hey folks! Let’s push the settings update right after lunch once tests look good.',
  },
  {
    id: 'formal',
    label: 'Formal',
    summary: 'Polished, structured prose tailored for client emails and executive docs.',
    sampleOutput: 'Hi team, we will release the settings update this afternoon following final test verification.',
  },
  {
    id: 'concise',
    label: 'Concise',
    summary: 'Distills speech into crisp, direct sentences without extra fluff.',
    sampleOutput: 'Shipping settings update after lunch pending passing tests.',
  },
  {
    id: 'technical',
    label: 'Technical',
    summary: 'Preserves identifiers, CLI flags, API names, and precise engineering terms.',
    sampleOutput: 'Let’s deploy `SettingsView.tsx` post-lunch once `typecheck` and unit tests pass.',
  },
  {
    id: 'email',
    label: 'Email',
    summary: 'Formats spoken thoughts with clear greeting, paragraph flow, and sign-off.',
    sampleOutput: 'Hi team,\n\nLet’s ship the settings update after lunch once tests pass.\n\nBest,',
  },
  {
    id: 'code',
    label: 'Code',
    summary: 'Biased toward inline symbols, camelCase/snake_case, and developer comments.',
    sampleOutput: '// Ship SettingsView update after lunch once CI tests pass',
  },
  {
    id: 'custom',
    label: 'Custom',
    summary: 'Apply your own system prompt instructions to every formatted transcript.',
    sampleOutput: 'Formatted strictly according to your custom style instructions below.',
  },
] as const;

const SAMPLE_RAW_DICTATION =
  'uh hey team so um let us ship the settings update after lunch once the tests pass';

const VALID_TONES = new Set<ToneStyle>(TONE_OPTIONS.map((item) => item.id));

const MODIFIER_CODES: Record<string, string> = {
  AltRight: 'RightOption',
  AltLeft: 'LeftOption',
  MetaRight: 'RightCommand',
  MetaLeft: 'LeftCommand',
  ControlRight: 'RightControl',
  ControlLeft: 'LeftControl',
  ShiftRight: 'RightShift',
  ShiftLeft: 'LeftShift',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getBridge(): GenericSettingsBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as BridgeWindow;
  return win.openflow ?? win.openFlow ?? win.electronAPI ?? win.electron ?? win.api;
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

/**
 * Extracts OpenFlowSettings from flat, nested `shared/types.ts` (`Settings`),
 * or `main/store.ts` (`AppSettings`) payloads.
 */
function extractSettingsPayload(
  raw: unknown,
  shortcuts?: Record<string, string> | null,
): Partial<OpenFlowSettings> {
  if (!isRecord(raw)) return {};

  const general = isRecord(raw.general) ? raw.general : undefined;
  const transcription = isRecord(raw.transcription) ? raw.transcription : undefined;
  const formatting = isRecord(raw.formatting) ? raw.formatting : undefined;
  const hotkeys = isRecord(raw.hotkeys) ? raw.hotkeys : undefined;
  const apiKeys = isRecord(raw.apiKeys) ? raw.apiKeys : undefined;
  const t3 = isRecord(raw.t3) ? raw.t3 : undefined;
  const t3NoteBot = isRecord(raw.t3NoteBot) ? raw.t3NoteBot : undefined;

  const rawProvider =
    raw.provider ?? transcription?.sttProvider ?? raw.transcriptionProvider;
  const provider: ApiProvider | undefined =
    rawProvider === 'openai' || rawProvider === 'groq' ? rawProvider : undefined;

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
          : typeof t3NoteBot?.url === 'string'
            ? t3NoteBot.url
            : undefined;

  const t3NoteBotToken =
    typeof raw.t3NoteBotToken === 'string'
      ? raw.t3NoteBotToken
      : typeof t3?.apiKey === 'string'
        ? t3.apiKey
        : typeof t3NoteBot?.token === 'string'
          ? t3NoteBot.token
          : typeof t3NoteBot?.secret === 'string'
            ? t3NoteBot.secret
            : undefined;

  const t3NoteBotProject =
    typeof raw.t3NoteBotProject === 'string'
      ? raw.t3NoteBotProject
      : typeof t3?.defaultProject === 'string'
        ? t3.defaultProject
        : typeof t3NoteBot?.defaultProject === 'string'
          ? t3NoteBot.defaultProject
          : undefined;

  const t3NoteBotKind = normalizeT3Kind(
    raw.t3NoteBotKind ?? t3?.defaultKind ?? t3NoteBot?.defaultKind,
  );

  const rawTags = raw.t3NoteBotTags ?? t3?.defaultTags ?? t3NoteBot?.defaultTags;
  const t3NoteBotTags =
    typeof rawTags === 'string'
      ? rawTags
      : Array.isArray(rawTags)
        ? rawTags.filter((item): item is string => typeof item === 'string').join(', ')
        : undefined;

  const rawSendMode = raw.t3NoteBotSendMode ?? t3NoteBot?.sendMode;
  const t3NoteBotSendMode: T3NoteBotSendMode | undefined =
    rawSendMode === 'always' || rawSendMode === 'trigger' ? rawSendMode : undefined;

  const t3NoteBotTriggerPrefix =
    typeof raw.t3NoteBotTriggerPrefix === 'string'
      ? raw.t3NoteBotTriggerPrefix
      : typeof t3NoteBot?.triggerPrefix === 'string'
        ? t3NoteBot.triggerPrefix
        : undefined;

  const t3NoteBotIncludeMetadata =
    typeof raw.t3NoteBotIncludeMetadata === 'boolean'
      ? raw.t3NoteBotIncludeMetadata
      : typeof t3?.autoAttachContext === 'boolean'
        ? t3.autoAttachContext
        : typeof t3NoteBot?.includeMetadata === 'boolean'
          ? t3NoteBot.includeMetadata
          : undefined;

  const rawHotkeyMode = raw.hotkeyMode ?? raw.activationMode;
  const hotkeyMode: HotkeyActivationMode | undefined =
    rawHotkeyMode === 'toggle' || rawHotkeyMode === 'hands-free'
      ? 'toggle'
      : rawHotkeyMode === 'hold' || rawHotkeyMode === 'push-to-talk'
        ? 'hold'
        : undefined;

  const rawHotkey =
    raw.hotkey ||
    (hotkeyMode === 'toggle'
      ? (shortcuts?.toggleDictation || hotkeys?.toggleDictation || raw.handsFreeHotkey || shortcuts?.pushToTalk || hotkeys?.pushToTalk || raw.pushToTalkHotkey)
      : (shortcuts?.pushToTalk || hotkeys?.pushToTalk || raw.pushToTalkHotkey || shortcuts?.toggleDictation || hotkeys?.toggleDictation || raw.handsFreeHotkey));

  const hotkey = typeof rawHotkey === 'string' && rawHotkey.trim() ? rawHotkey.trim() : undefined;

  const rawToggleHotkey =
    typeof raw.toggleHotkey === 'string'
      ? raw.toggleHotkey
      : typeof shortcuts?.toggleDictation === 'string'
        ? shortcuts.toggleDictation
        : typeof hotkeys?.toggleDictation === 'string'
          ? hotkeys.toggleDictation
          : typeof raw.handsFreeHotkey === 'string'
            ? raw.handsFreeHotkey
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

  const quickT3NoteHotkey =
    typeof raw.quickT3NoteHotkey === 'string'
      ? raw.quickT3NoteHotkey.trim()
      : typeof shortcuts?.quickT3Note === 'string'
        ? shortcuts.quickT3Note.trim()
        : typeof hotkeys?.quickT3Note === 'string'
          ? hotkeys.quickT3Note.trim()
          : undefined;

  const callRecordingHotkey =
    typeof raw.callRecordingHotkey === 'string'
      ? raw.callRecordingHotkey.trim()
      : typeof shortcuts?.callRecording === 'string'
        ? shortcuts.callRecording.trim()
        : typeof hotkeys?.callRecording === 'string'
          ? hotkeys.callRecording.trim()
          : undefined;

  const transformSelectionHotkey =
    typeof raw.transformSelectionHotkey === 'string'
      ? raw.transformSelectionHotkey.trim()
      : typeof shortcuts?.transformSelection === 'string'
        ? shortcuts.transformSelection.trim()
        : typeof hotkeys?.transformSelection === 'string'
          ? hotkeys.transformSelection.trim()
          : undefined;

  const commandModeHotkey =
    typeof raw.commandModeHotkey === 'string'
      ? raw.commandModeHotkey.trim()
      : typeof shortcuts?.commandMode === 'string'
        ? shortcuts.commandMode.trim()
        : typeof hotkeys?.commandMode === 'string'
          ? hotkeys.commandMode.trim()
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

  return {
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
    ...(t3NoteBotSendMode !== undefined ? { t3NoteBotSendMode } : {}),
    ...(t3NoteBotTriggerPrefix !== undefined ? { t3NoteBotTriggerPrefix } : {}),
    ...(t3NoteBotIncludeMetadata !== undefined ? { t3NoteBotIncludeMetadata } : {}),
    ...(hotkey !== undefined ? { hotkey } : {}),
    ...(toggleHotkey !== undefined ? { toggleHotkey } : {}),
    ...(cancelHotkey !== undefined ? { cancelHotkey } : {}),
    ...(mouseButton !== undefined ? { mouseButton } : {}),
    ...(mouseSendButton !== undefined ? { mouseSendButton } : {}),
    ...(keyboardPreset !== undefined ? { keyboardPreset } : {}),
    ...(overlayPosition !== undefined ? { overlayPosition } : {}),
    ...(notchStyle !== undefined ? { notchStyle } : {}),
    ...(quickT3NoteHotkey !== undefined ? { quickT3NoteHotkey } : {}),
    ...(callRecordingHotkey !== undefined ? { callRecordingHotkey } : {}),
    ...(transformSelectionHotkey !== undefined ? { transformSelectionHotkey } : {}),
    ...(commandModeHotkey !== undefined ? { commandModeHotkey } : {}),
    ...(hotkeyMode !== undefined ? { hotkeyMode } : {}),
    ...(autoPaste !== undefined ? { autoPaste } : {}),
    ...(restoreClipboard !== undefined ? { restoreClipboard } : {}),
    ...(tone !== undefined ? { tone } : {}),
    ...(customTonePrompt !== undefined ? { customTonePrompt } : {}),
  };
}

function mergeSettings(
  base: OpenFlowSettings,
  incoming?: Partial<OpenFlowSettings> | null,
): OpenFlowSettings {
  if (!incoming) return base;
  return {
    provider: incoming.provider === 'openai' || incoming.provider === 'groq' ? incoming.provider : base.provider,
    openaiApiKey: typeof incoming.openaiApiKey === 'string' ? incoming.openaiApiKey : base.openaiApiKey,
    groqApiKey: typeof incoming.groqApiKey === 'string' ? incoming.groqApiKey : base.groqApiKey,
    anthropicApiKey:
      typeof incoming.anthropicApiKey === 'string' ? incoming.anthropicApiKey : base.anthropicApiKey,
    deepgramApiKey:
      typeof incoming.deepgramApiKey === 'string' ? incoming.deepgramApiKey : base.deepgramApiKey,
    customEndpointUrl:
      typeof incoming.customEndpointUrl === 'string' ? incoming.customEndpointUrl : base.customEndpointUrl,
    t3NoteBotEnabled:
      typeof incoming.t3NoteBotEnabled === 'boolean' ? incoming.t3NoteBotEnabled : base.t3NoteBotEnabled,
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
    hotkey: typeof incoming.hotkey === 'string' && incoming.hotkey.trim() ? incoming.hotkey : base.hotkey,
    toggleHotkey: typeof incoming.toggleHotkey === 'string' ? incoming.toggleHotkey : base.toggleHotkey,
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
    hotkeyMode: incoming.hotkeyMode === 'toggle' || incoming.hotkeyMode === 'hold' ? incoming.hotkeyMode : base.hotkeyMode,
    autoPaste: typeof incoming.autoPaste === 'boolean' ? incoming.autoPaste : base.autoPaste,
    restoreClipboard:
      typeof incoming.restoreClipboard === 'boolean' ? incoming.restoreClipboard : base.restoreClipboard,
    tone: normalizeTone(incoming.tone) ?? base.tone,
    customTonePrompt:
      typeof incoming.customTonePrompt === 'string' ? incoming.customTonePrompt : base.customTonePrompt,
  };
}

function buildBridgePatch(next: OpenFlowSettings): Record<string, unknown> {
  const effectiveStyle = next.tone === 'custom' ? 'natural' : next.tone;
  const pushToTalk = next.hotkeyMode === 'hold' ? next.hotkey : undefined;
  const toggleDictation = next.hotkeyMode === 'toggle' ? next.hotkey : next.toggleHotkey;
  const defaultTags = parseTagsString(next.t3NoteBotTags);

  return {
    ...next,
    autoPaste: next.autoPaste,
    restoreClipboardAfterPaste: next.restoreClipboard,
    transcriptionProvider: next.provider,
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
    general: {
      overlayPosition: next.overlayPosition,
      notchStyle: next.notchStyle,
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
      sttProvider: next.provider,
      openaiApiKey: next.openaiApiKey,
      groqApiKey: next.groqApiKey,
      deepgramApiKey: next.deepgramApiKey,
      customEndpointUrl: next.customEndpointUrl,
    },
    formatting: {
      llmProvider: next.provider,
      anthropicApiKey: next.anthropicApiKey,
      customLlmEndpointUrl: next.customEndpointUrl,
      defaultStyle: effectiveStyle,
      customPrompt: next.tone === 'custom' ? next.customTonePrompt : '',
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
    t3NoteBot: {
      enabled: next.t3NoteBotEnabled,
      webhookUrl: next.t3NoteBotWebhookUrl,
      token: next.t3NoteBotToken,
      defaultProject: next.t3NoteBotProject,
      defaultKind: next.t3NoteBotKind,
      defaultTags,
      sendMode: next.t3NoteBotSendMode,
      triggerPrefix: next.t3NoteBotTriggerPrefix,
      includeMetadata: next.t3NoteBotIncludeMetadata,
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
    // Ignore storage quota or private browsing errors.
  }
}

function formatHotkeyDisplay(accelerator: string): string {
  if (accelerator === 'RightAlt') return 'Right Option (⌥)';
  if (accelerator === 'Mouse4') return 'Mouse 4 (Back)';
  if (accelerator === 'Mouse5') return 'Mouse 5 (Forward)';
  if (accelerator === 'MouseMiddle') return 'Middle Click';
  if (accelerator === 'Mouse6') return 'Mouse 6 (Thumb)';
  const preset = HOTKEY_PRESETS.find((item) => item.value === accelerator);
  if (preset) return preset.label;
  return accelerator
    .replace(/\bCommandOrControl\b/g, '⌘/Ctrl')
    .replace(/\bRightOption\b/g, 'Right ⌥')
    .replace(/\bLeftOption\b/g, 'Left ⌥')
    .replace(/\bRightCommand\b/g, 'Right ⌘')
    .replace(/\bLeftCommand\b/g, 'Left ⌘')
    .replace(/\bRightControl\b/g, 'Right ⌃')
    .replace(/\bLeftControl\b/g, 'Left ⌃')
    .replace(/\bRightShift\b/g, 'Right ⇧')
    .replace(/\bLeftShift\b/g, 'Left ⇧')
    .replace(/\bOption\b/g, '⌥')
    .replace(/\bAlt\b/g, '⌥')
    .replace(/\bControl\b/g, '⌃')
    .replace(/\+/g, ' + ');
}

const CODE_KEY_MAP: Record<string, string> = {
  Space: 'Space',
  Enter: 'Return',
  NumpadEnter: 'Return',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Tab: 'Tab',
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

/**
 * Resolves a key event into a stable Electron accelerator using `event.code`
 * so macOS Option-composed dead/accent keys still record cleanly.
 */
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

function formatKeyEventToShortcut(event: KeyboardEvent): string | null {
  if (event.key === 'Escape') return null;
  if (event.key === 'Fn' || event.code === 'Fn') return 'Fn';

  const isBareModifier =
    event.key === 'Meta' ||
    event.key === 'Alt' ||
    event.key === 'Control' ||
    event.key === 'Shift';

  if (isBareModifier) {
    if (event.ctrlKey && event.altKey) {
      return 'Control+Alt';
    }
    return MODIFIER_CODES[event.code] ?? null;
  }

  const parts: string[] = [];
  if (event.metaKey) parts.push('CommandOrControl');
  if (event.ctrlKey) parts.push('Control');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');

  const keyName = resolvePhysicalKeyName(event);
  if (parts.length === 0 && !/^F([1-9]|1[0-9]|2[0-4])$/.test(keyName)) {
    return null;
  }

  parts.push(keyName);
  return parts.join('+');
}

function settingsEqual(a: OpenFlowSettings, b: OpenFlowSettings): boolean {
  return (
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
    a.customTonePrompt === b.customTonePrompt
  );
}

/* Inline icons avoid hard dependencies on external icon packages. */
const IconKey = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
  </svg>
);

const IconWebhook = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2" />
    <path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06" />
    <path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8" />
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

const IconKeyboard = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10" />
  </svg>
);

const IconMouse = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="6" y="3" width="12" height="18" rx="6" />
    <line x1="12" y1="7" x2="12" y2="11" />
  </svg>
);

const IconNotch = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="4" width="20" height="15" rx="3" />
    <path d="M8.5 4v2.5a1.5 1.5 0 0 0 1.5 1.5h4a1.5 1.5 0 0 0 1.5-1.5V4" />
  </svg>
);

const IconClipboard = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="2" width="6" height="4" rx="1" />
    <path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2" />
    <path d="M9 14l2 2 4-4" />
  </svg>
);

const IconSparkles = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
    <path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z" />
  </svg>
);

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

interface ToggleSwitchProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  label: string;
  description: string;
  onChange: (checked: boolean) => void;
}

function ToggleSwitch({ id, checked, disabled, label, description, onChange }: ToggleSwitchProps) {
  return (
    <div className={`of-toggle-row ${disabled ? 'is-disabled' : ''}`}>
      <div className="of-toggle-copy">
        <label htmlFor={id} className="of-toggle-label">
          {label}
        </label>
        <p className="of-toggle-desc">{description}</p>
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
    // Initial snapshot on mount only; updates are synced explicitly below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [form, setForm] = useState<OpenFlowSettings>(initialMerged);
  const [savedSnapshot, setSavedSnapshot] = useState<OpenFlowSettings>(initialMerged);
  const [revealedKeys, setRevealedKeys] = useState<Record<ExtendedKeyId | 't3NoteBotToken', boolean>>({
    openai: false,
    groq: false,
    anthropic: false,
    deepgram: false,
    t3NoteBotToken: false,
  });
  const [keyTests, setKeyTests] = useState<Record<ExtendedKeyId, KeyTestState>>(INITIAL_KEY_TESTS);
  const [webhookTest, setWebhookTest] = useState<KeyTestState>({ status: 'idle' });
  const [recordingTarget, setRecordingTarget] = useState<HotkeyRecordingTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const formRef = useRef(form);
  formRef.current = form;
  const isMountedRef = useRef(true);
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
    };
  }, []);

  // Sync controlled settings only when the serialized value changes externally.
  useEffect(() => {
    if (!controlledSettings) return;
    const serialized = JSON.stringify(controlledSettings);
    if (serialized === lastControlledSerializedRef.current) return;
    lastControlledSerializedRef.current = serialized;

    const merged = mergeSettings(DEFAULT_SETTINGS, controlledSettings);
    setForm(merged);
    setSavedSnapshot(merged);
  }, [controlledSettings]);

  // Load persisted settings from Electron preload bridge when uncontrolled.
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
        setForm(merged);
        setSavedSnapshot(merged);
      } catch {
        // Local storage fallback remains active.
      }
    };

    void loadFromBridge();
    return () => {
      cancelled = true;
    };
  }, [controlledSettings]);

  const isDirty = useMemo(() => !settingsEqual(form, savedSnapshot), [form, savedSnapshot]);

  const updateForm = useCallback(
    (patch: Partial<OpenFlowSettings>) => {
      setSaveBanner(null);
      setForm((prev) => {
        const next = { ...prev, ...patch };
        onChange?.(next);
        return next;
      });
    },
    [onChange],
  );

  // Global key capture while recording any custom shortcut.
  useEffect(() => {
    if (!recordingTarget) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'Escape') {
        setRecordingTarget(null);
        return;
      }

      const formatted = formatKeyEventToShortcut(event);
      if (!formatted) return;

      switch (recordingTarget) {
        case 'primary':
          updateForm({ hotkey: formatted });
          break;
        case 'toggle':
          updateForm({ toggleHotkey: formatted });
          break;
        case 'cancel':
          updateForm({ cancelHotkey: formatted });
          break;
        case 'quickT3Note':
          updateForm({ quickT3NoteHotkey: formatted });
          break;
        case 'callRecording':
          updateForm({ callRecordingHotkey: formatted });
          break;
        case 'transformSelection':
          updateForm({ transformSelectionHotkey: formatted });
          break;
        case 'commandMode':
          updateForm({ commandModeHotkey: formatted });
          break;
      }
      setRecordingTarget(null);
    };

    const handleBlur = () => setRecordingTarget(null);

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', handleBlur);
    };
  }, [recordingTarget, updateForm]);

  const customEndpointValidation = useMemo(
    () => validateHttpUrl(form.customEndpointUrl),
    [form.customEndpointUrl],
  );

  const webhookUrlValidation = useMemo(
    () => validateHttpUrl(form.t3NoteBotWebhookUrl),
    [form.t3NoteBotWebhookUrl],
  );

  const hotkeyConflicts = useMemo(() => {
    const entries: Array<{ label: string; value: string }> = [
      { label: 'Primary dictation', value: form.hotkey.trim() },
      { label: 'Hands-free toggle', value: form.toggleHotkey.trim() },
      { label: 'Cancel dictation', value: form.cancelHotkey.trim() },
      { label: 'MX Mouse dictation', value: form.mouseButton.trim() },
      { label: 'MX Mouse send', value: form.mouseSendButton.trim() },
      { label: 'Quick T3 Note', value: form.quickT3NoteHotkey.trim() },
      { label: 'Call recording', value: form.callRecordingHotkey.trim() },
      { label: 'Transform selection', value: form.transformSelectionHotkey.trim() },
      { label: 'Command mode', value: form.commandModeHotkey.trim() },
    ].filter((entry) => entry.value.length > 0);

    const byShortcut = new Map<string, string[]>();
    for (const entry of entries) {
      const list = byShortcut.get(entry.value) ?? [];
      list.push(entry.label);
      byShortcut.set(entry.value, list);
    }

    const conflicts: string[] = [];
    for (const [shortcut, labels] of byShortcut.entries()) {
      if (labels.length > 1) {
        conflicts.push(`${labels.join(' and ')} share the same shortcut (${formatHotkeyDisplay(shortcut)}).`);
      }
    }
    return conflicts;
  }, [
    form.callRecordingHotkey,
    form.cancelHotkey,
    form.commandModeHotkey,
    form.hotkey,
    form.mouseButton,
    form.mouseSendButton,
    form.quickT3NoteHotkey,
    form.toggleHotkey,
    form.transformSelectionHotkey,
  ]);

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
      quickT3NoteHotkey: current.quickT3NoteHotkey.trim(),
      callRecordingHotkey: current.callRecordingHotkey.trim(),
      transformSelectionHotkey: current.transformSelectionHotkey.trim(),
      commandModeHotkey: current.commandModeHotkey.trim(),
      customTonePrompt: current.customTonePrompt.trim(),
    };

    const customUrlCheck = validateHttpUrl(normalized.customEndpointUrl);
    if (!customUrlCheck.valid) {
      setSaveBanner({ kind: 'error', text: `Custom endpoint URL invalid: ${customUrlCheck.error}` });
      return;
    }

    const webhookCheck = validateHttpUrl(normalized.t3NoteBotWebhookUrl);
    if (!webhookCheck.valid) {
      setSaveBanner({ kind: 'error', text: `T3 Note Bot URL invalid: ${webhookCheck.error}` });
      return;
    }

    if (normalized.t3NoteBotEnabled && !normalized.t3NoteBotWebhookUrl) {
      setSaveBanner({
        kind: 'error',
        text: 'Enter a T3 Note Bot webhook URL before enabling the integration.',
      });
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
          if (normalized.hotkeyMode === 'hold' && normalized.toggleHotkey) {
            await bridge.shortcuts.set('toggleDictation', normalized.toggleHotkey);
          }
          if (normalized.quickT3NoteHotkey) {
            await bridge.shortcuts.set('quickT3Note', normalized.quickT3NoteHotkey);
          }
          if (normalized.callRecordingHotkey) {
            await bridge.shortcuts.set('callRecording', normalized.callRecordingHotkey);
          }
          if (normalized.transformSelectionHotkey) {
            await bridge.shortcuts.set('transformSelection', normalized.transformSelectionHotkey);
          }
          if (normalized.commandModeHotkey) {
            await bridge.shortcuts.set('commandMode', normalized.commandModeHotkey);
          }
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
      if (!settingsEqual(normalized, current)) {
        onChange?.(normalized);
      }
      setForm(normalized);
      setSavedSnapshot(normalized);
      setSaveBanner({ kind: 'success', text: 'Settings saved' });
    } catch (error) {
      if (!isMountedRef.current) return;
      const message = error instanceof Error ? error.message : 'Unable to save settings';
      setSaveBanner({ kind: 'error', text: message });
    } finally {
      if (isMountedRef.current) {
        setSaving(false);
      }
    }
  }, [onChange, onSave]);

  // Support Cmd/Ctrl + S while the view is mounted.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!saving && isDirty) {
          void handleSave();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, isDirty, saving]);

  const handleTestKey = useCallback(
    async (meta: ProviderMeta) => {
      const rawKey = meta.id === 'openai' ? form.openaiApiKey.trim() : form.groqApiKey.trim();
      const reqSeq = (testReqSeqRef.current[meta.id] += 1);
      if (!rawKey) {
        setKeyTests((prev) => ({
          ...prev,
          [meta.id]: { status: 'error', message: 'Enter an API key first.' },
        }));
        return;
      }

      setKeyTests((prev) => ({
        ...prev,
        [meta.id]: { status: 'testing', message: 'Verifying key…' },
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
            [meta.id]: { status: 'error', message: 'Authentication rejected (invalid key).' },
          }));
        } else {
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: 'error', message: `Verification returned HTTP ${response.status}.` },
          }));
        }
      } catch {
        if (isStale()) return;
        setKeyTests((prev) => ({
          ...prev,
          [meta.id]: {
            status: 'error',
            message: 'Network check failed. Verify connectivity or save to test on dictation.',
          },
        }));
      }
    },
    [form.groqApiKey, form.openaiApiKey, onTestConnection],
  );

  const handleTestSecondaryKey = useCallback(
    async (meta: SecondaryKeyMeta) => {
      const rawKey = form[meta.field].trim();
      const reqSeq = (testReqSeqRef.current[meta.id] += 1);
      if (!rawKey) {
        setKeyTests((prev) => ({
          ...prev,
          [meta.id]: { status: 'error', message: 'Enter an API key first.' },
        }));
        return;
      }

      setKeyTests((prev) => ({
        ...prev,
        [meta.id]: { status: 'testing', message: 'Verifying key…' },
      }));

      const isStale = () => !isMountedRef.current || testReqSeqRef.current[meta.id] !== reqSeq;

      try {
        const bridge = getBridge();
        if (bridge?.invoke) {
          const result = (await bridge.invoke('provider:test', {
            kind: meta.kind,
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

        const endpoint =
          meta.id === 'anthropic'
            ? 'https://api.anthropic.com/v1/models'
            : 'https://api.deepgram.com/v1/projects';
        const headers: Record<string, string> =
          meta.id === 'anthropic'
            ? { 'x-api-key': rawKey, 'anthropic-version': '2023-06-01' }
            : { Authorization: `Token ${rawKey}` };

        const response = await fetch(endpoint, { method: 'GET', headers });
        if (isStale()) return;
        if (response.ok) {
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: 'ok', message: `${meta.name} key verified.` },
          }));
        } else if (response.status === 401 || response.status === 403) {
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: 'error', message: 'Authentication rejected (invalid key).' },
          }));
        } else {
          setKeyTests((prev) => ({
            ...prev,
            [meta.id]: { status: 'error', message: `Verification returned HTTP ${response.status}.` },
          }));
        }
      } catch {
        if (isStale()) return;
        setKeyTests((prev) => ({
          ...prev,
          [meta.id]: {
            status: 'error',
            message: 'Network check failed. Save settings and test directly during dictation.',
          },
        }));
      }
    },
    [form],
  );

  const handleTestWebhook = useCallback(async () => {
    const url = form.t3NoteBotWebhookUrl.trim();
    const token = form.t3NoteBotToken.trim();
    const reqSeq = (webhookTestSeqRef.current += 1);
    const isStale = () => !isMountedRef.current || webhookTestSeqRef.current !== reqSeq;

    if (!url) {
      setWebhookTest({ status: 'error', message: 'Enter a T3 Note Bot webhook URL first.' });
      return;
    }

    const check = validateHttpUrl(url);
    if (!check.valid) {
      setWebhookTest({ status: 'error', message: check.error ?? 'Invalid webhook URL.' });
      return;
    }

    setWebhookTest({ status: 'testing', message: 'Sending test ping…' });

    try {
      const bridge = getBridge();
      if (onTestWebhook) {
        const result = await onTestWebhook(url, token || undefined);
        if (isStale()) return;
        setWebhookTest({
          status: result.ok ? 'ok' : 'error',
          message: result.message,
        });
        return;
      }

      if (bridge?.testWebhook) {
        const result = await bridge.testWebhook(url, token || undefined);
        if (isStale()) return;
        setWebhookTest({
          status: result.ok ? 'ok' : 'error',
          message: result.message,
        });
        return;
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
        headers['X-Webhook-Secret'] = token;
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: `test-${Date.now()}`,
          event: 'openflow.t3-note.test',
          source: 'open-flow',
          kind: form.t3NoteBotKind,
          project: form.t3NoteBotProject.trim() || null,
          tags: parseTagsString(form.t3NoteBotTags),
          body: 'Test note ping from Open Flow Settings.',
          createdAt: Date.now(),
        }),
      });

      if (isStale()) return;
      if (response.ok) {
        setWebhookTest({
          status: 'ok',
          message: `Webhook reachable (HTTP ${response.status}).`,
        });
      } else {
        setWebhookTest({
          status: 'error',
          message: `Webhook returned HTTP ${response.status}.`,
        });
      }
    } catch {
      if (isStale()) return;
      setWebhookTest({
        status: 'error',
        message: 'Could not reach webhook URL. Check host availability or network rules.',
      });
    }
  }, [
    form.t3NoteBotKind,
    form.t3NoteBotProject,
    form.t3NoteBotTags,
    form.t3NoteBotToken,
    form.t3NoteBotWebhookUrl,
    onTestWebhook,
  ]);

  const activeToneMeta = useMemo(
    () => TONE_OPTIONS.find((item) => item.id === form.tone) ?? TONE_OPTIONS[0],
    [form.tone],
  );

  const activeKeyMissing =
    form.provider === 'openai' ? !form.openaiApiKey.trim() : !form.groqApiKey.trim();

  return (
    <div className={`of-settings-root ${className}`}>
      <style>{SETTINGS_STYLES}</style>

      <header className="of-settings-header">
        <div>
          <h2 className="of-settings-title">Dictation &amp; Engine Settings</h2>
          <p className="of-settings-subtitle">
            Configure API keys, T3 Note Bot webhook forwarding, dictation hotkeys, auto-paste behavior, and writing tone.
          </p>
        </div>
        <div className="of-header-status">
          {saveBanner && (
            <span
              role="status"
              className={`of-status-pill ${saveBanner.kind === 'error' ? 'is-error' : 'is-success'}`}
            >
              {saveBanner.text}
            </span>
          )}
          {!saveBanner && isDirty && <span className="of-status-pill is-dirty">Unsaved changes</span>}
        </div>
      </header>

      <div className="of-settings-sections">
        {/* Section 1: API Keys & Provider */}
        <section className="of-card" aria-labelledby={`${baseId}-api-heading`}>
          <div className="of-card-header">
            <div className="of-card-icon">
              <IconKey />
            </div>
            <div>
              <h3 id={`${baseId}-api-heading`} className="of-card-title">
                AI Providers &amp; API Keys
              </h3>
              <p className="of-card-subtitle">
                Select your active transcription &amp; formatting engine and manage local API keys.
              </p>
            </div>
          </div>

          <div className="of-provider-grid" role="radiogroup" aria-label="Active AI provider">
            {PROVIDERS.map((meta) => {
              const selected = form.provider === meta.id;
              const value = meta.id === 'openai' ? form.openaiApiKey : form.groqApiKey;
              const isRevealed = revealedKeys[meta.id];
              const testState = keyTests[meta.id];
              const hasPrefixMismatch =
                value.trim().length > 0 && !value.trim().startsWith(meta.prefixHint);
              const inputId = `${baseId}-key-${meta.id}`;

              return (
                <div
                  key={meta.id}
                  className={`of-provider-card ${selected ? 'is-selected' : ''}`}
                >
                  <div className="of-provider-top">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className="of-provider-select"
                      onClick={() => updateForm({ provider: meta.id })}
                    >
                      <span className={`of-radio-dot ${selected ? 'is-selected' : ''}`} />
                      <span className="of-provider-name">{meta.name}</span>
                      <span className="of-badge">{meta.badge}</span>
                    </button>
                    {selected && <span className="of-active-tag">Active</span>}
                  </div>

                  <p className="of-provider-desc">{meta.description}</p>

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
                          meta.id === 'openai' ? { openaiApiKey: nextVal } : { groqApiKey: nextVal },
                        );
                      }}
                    />
                    <button
                      type="button"
                      className="of-icon-btn"
                      aria-label={isRevealed ? `Hide ${meta.name} API key` : `Show ${meta.name} API key`}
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

                  {hasPrefixMismatch && (
                    <p className="of-hint of-hint-warn">
                      Typical {meta.name} keys begin with <code>{meta.prefixHint}</code>.
                    </p>
                  )}
                  {testState.message && (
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
                  )}
                </div>
              );
            })}
          </div>

          {activeKeyMissing && (
            <div className="of-callout-warn" role="alert">
              Add an API key for{' '}
              <strong>{form.provider === 'openai' ? 'OpenAI' : 'Groq'}</strong> to enable dictation.
            </div>
          )}

          <div className="of-subsection">
            <div className="of-subsection-header">
              <span className="of-toggle-label">Optional Provider Keys &amp; Custom Endpoint</span>
              <p className="of-toggle-desc">
                Configure secondary LLM/STT credentials or route requests through a self-hosted Open Flow proxy server.
              </p>
            </div>

            <div className="of-provider-grid">
              {SECONDARY_KEYS.map((meta) => {
                const value = form[meta.field];
                const isRevealed = revealedKeys[meta.id];
                const testState = keyTests[meta.id];
                const hasPrefixMismatch =
                  Boolean(meta.prefixHint) &&
                  value.trim().length > 0 &&
                  !value.trim().startsWith(meta.prefixHint!);
                const inputId = `${baseId}-key-${meta.id}`;

                return (
                  <div key={meta.id} className="of-provider-card">
                    <div className="of-provider-top">
                      <div className="of-provider-select">
                        <span className="of-provider-name">{meta.name}</span>
                        <span className="of-badge">{meta.badge}</span>
                      </div>
                    </div>
                    <p className="of-provider-desc">{meta.description}</p>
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
                          updateForm({ [meta.field]: nextVal });
                        }}
                      />
                      <button
                        type="button"
                        className="of-icon-btn"
                        aria-label={isRevealed ? `Hide ${meta.name} API key` : `Show ${meta.name} API key`}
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
                        aria-label={meta.verifyAriaLabel}
                        disabled={testState.status === 'testing' || !value.trim()}
                        onClick={() => void handleTestSecondaryKey(meta)}
                      >
                        {testState.status === 'testing' ? 'Testing…' : 'Test Key'}
                      </button>
                    </div>
                    {hasPrefixMismatch && (
                      <p className="of-hint of-hint-warn">
                        Typical {meta.name} keys begin with <code>{meta.prefixHint}</code>.
                      </p>
                    )}
                    {testState.message && (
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
                    )}
                  </div>
                );
              })}
            </div>

            <div className="of-field-block">
              <label htmlFor={`${baseId}-custom-endpoint`} className="of-field-label">
                Custom Proxy / Server Endpoint URL (Optional)
              </label>
              <input
                id={`${baseId}-custom-endpoint`}
                type="url"
                value={form.customEndpointUrl}
                placeholder="https://open-flow-server.example.com or http://127.0.0.1:3001"
                autoComplete="off"
                spellCheck={false}
                className="of-input"
                onChange={(event) => updateForm({ customEndpointUrl: event.target.value })}
              />
              {!customEndpointValidation.valid ? (
                <p className="of-hint of-hint-error">{customEndpointValidation.error}</p>
              ) : (
                <p className="of-hint">
                  Leave empty to connect directly to Groq or OpenAI APIs.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: T3 Note Bot Webhook / URL Config */}
        <section className="of-card" aria-labelledby={`${baseId}-t3bot-heading`}>
          <div className="of-card-header">
            <div className="of-card-icon">
              <IconWebhook />
            </div>
            <div>
              <h3 id={`${baseId}-t3bot-heading`} className="of-card-title">
                T3 Note Bot Webhook &amp; URL
              </h3>
              <p className="of-card-subtitle">
                Forward dictated notes, tasks, and meeting summaries directly to your T3 Note Bot endpoint.
              </p>
            </div>
          </div>

          <div className="of-toggle-stack">
            <ToggleSwitch
              id={`${baseId}-t3bot-enabled`}
              checked={form.t3NoteBotEnabled}
              label="Enable T3 Note Bot integration"
              description="Dispatch voice notes and triggered transcripts to your T3 Note Bot webhook URL."
              onChange={(checked) => {
                setWebhookTest({ status: 'idle' });
                updateForm({ t3NoteBotEnabled: checked });
              }}
            />
          </div>

          <div className="of-field-grid">
            <div className="of-field-block">
              <label htmlFor={`${baseId}-t3bot-url`} className="of-field-label">
                T3 Note Bot Webhook URL
              </label>
              <div className="of-input-group">
                <input
                  id={`${baseId}-t3bot-url`}
                  type="url"
                  value={form.t3NoteBotWebhookUrl}
                  placeholder="https://your-t3-note-bot.example.com/webhook/notes"
                  autoComplete="off"
                  spellCheck={false}
                  className="of-input"
                  onChange={(event) => {
                    setWebhookTest({ status: 'idle' });
                    updateForm({ t3NoteBotWebhookUrl: event.target.value });
                  }}
                />
                <button
                  type="button"
                  className="of-btn-secondary"
                  disabled={webhookTest.status === 'testing' || !form.t3NoteBotWebhookUrl.trim()}
                  onClick={() => void handleTestWebhook()}
                >
                  {webhookTest.status === 'testing' ? 'Testing…' : 'Test Webhook'}
                </button>
              </div>
              {!webhookUrlValidation.valid && (
                <p className="of-hint of-hint-error">{webhookUrlValidation.error}</p>
              )}
              {webhookTest.message && (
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
              )}
            </div>

            <div className="of-field-block">
              <label htmlFor={`${baseId}-t3bot-token`} className="of-field-label">
                Webhook Secret / API Key (Optional)
              </label>
              <div className="of-input-group">
                <input
                  id={`${baseId}-t3bot-token`}
                  type={revealedKeys.t3NoteBotToken ? 'text' : 'password'}
                  value={form.t3NoteBotToken}
                  placeholder="Optional Bearer token or webhook secret"
                  autoComplete="off"
                  spellCheck={false}
                  className="of-input"
                  onChange={(event) => {
                    setWebhookTest({ status: 'idle' });
                    updateForm({ t3NoteBotToken: event.target.value });
                  }}
                />
                <button
                  type="button"
                  className="of-icon-btn"
                  aria-label={
                    revealedKeys.t3NoteBotToken
                      ? 'Hide T3 Note Bot token'
                      : 'Show T3 Note Bot token'
                  }
                  aria-pressed={revealedKeys.t3NoteBotToken}
                  onClick={() =>
                    setRevealedKeys((prev) => ({
                      ...prev,
                      t3NoteBotToken: !prev.t3NoteBotToken,
                    }))
                  }
                >
                  <IconEye open={revealedKeys.t3NoteBotToken} />
                </button>
              </div>
              <p className="of-hint">
                Sent in <code>Authorization: Bearer</code> and <code>X-Webhook-Secret</code> headers.
              </p>
            </div>

            <div className="of-field-block">
              <label htmlFor={`${baseId}-t3bot-project`} className="of-field-label">
                Default Project / Workspace (Optional)
              </label>
              <input
                id={`${baseId}-t3bot-project`}
                type="text"
                value={form.t3NoteBotProject}
                placeholder="e.g. inbox, engineering, personal"
                autoComplete="off"
                spellCheck={false}
                className="of-input"
                onChange={(event) => updateForm({ t3NoteBotProject: event.target.value })}
              />
            </div>

            <div className="of-field-block">
              <label htmlFor={`${baseId}-t3bot-tags`} className="of-field-label">
                Default Tags (Comma-separated)
              </label>
              <input
                id={`${baseId}-t3bot-tags`}
                type="text"
                value={form.t3NoteBotTags}
                placeholder="e.g. voice, inbox, open-flow"
                autoComplete="off"
                spellCheck={false}
                className="of-input"
                onChange={(event) => updateForm({ t3NoteBotTags: event.target.value })}
              />
            </div>
          </div>

          <div className="of-subsection">
            <span className="of-field-label">Default Note Classification</span>
            <div className="of-chip-row" role="radiogroup" aria-label="Default T3 note kind">
              {T3_NOTE_KINDS.map((kind) => {
                const selected = form.t3NoteBotKind === kind.value;
                return (
                  <button
                    key={kind.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`of-mini-chip ${selected ? 'is-selected' : ''}`}
                    onClick={() => updateForm({ t3NoteBotKind: kind.value })}
                  >
                    {kind.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="of-segmented-row of-subsection">
            <div>
              <span className="of-toggle-label">Note Dispatch Rule</span>
              <p className="of-toggle-desc">
                Send every dictation or only utterances beginning with a spoken note trigger.
              </p>
            </div>
            <div className="of-segmented" role="radiogroup" aria-label="T3 Note Bot dispatch rule">
              <button
                type="button"
                role="radio"
                aria-checked={form.t3NoteBotSendMode === 'always'}
                className={`of-seg-btn ${form.t3NoteBotSendMode === 'always' ? 'is-selected' : ''}`}
                onClick={() => updateForm({ t3NoteBotSendMode: 'always' })}
              >
                Every Dictation
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={form.t3NoteBotSendMode === 'trigger'}
                className={`of-seg-btn ${form.t3NoteBotSendMode === 'trigger' ? 'is-selected' : ''}`}
                onClick={() => updateForm({ t3NoteBotSendMode: 'trigger' })}
              >
                Trigger Prefix
              </button>
            </div>
          </div>

          {form.t3NoteBotSendMode === 'trigger' && (
            <div className="of-field-block">
              <label htmlFor={`${baseId}-t3bot-prefix`} className="of-field-label">
                Note Trigger Prefix
              </label>
              <input
                id={`${baseId}-t3bot-prefix`}
                type="text"
                value={form.t3NoteBotTriggerPrefix}
                placeholder="note:"
                autoComplete="off"
                spellCheck={false}
                className="of-input"
                onChange={(event) => updateForm({ t3NoteBotTriggerPrefix: event.target.value })}
              />
              <p className="of-hint">
                Only dictations starting with <code>{form.t3NoteBotTriggerPrefix.trim() || 'note:'}</code> will be forwarded to T3 Note Bot.
              </p>
            </div>
          )}

          <div className="of-subsection">
            <ToggleSwitch
              id={`${baseId}-t3bot-metadata`}
              checked={form.t3NoteBotIncludeMetadata}
              disabled={!form.t3NoteBotEnabled}
              label="Auto-attach active app &amp; context metadata"
              description="Includes source app name, window title, raw transcript, and timestamp in the T3 payload."
              onChange={(checked) => updateForm({ t3NoteBotIncludeMetadata: checked })}
            />
          </div>

          {form.t3NoteBotEnabled && !form.t3NoteBotWebhookUrl.trim() && (
            <div className="of-callout-warn" role="alert">
              T3 Note Bot is enabled, but no webhook URL is configured yet.
            </div>
          )}
        </section>

        {/* Section 3: Hotkey Selection */}
        <section className="of-card" aria-labelledby={`${baseId}-hotkey-heading`}>
          <div className="of-card-header">
            <div className="of-card-icon">
              <IconKeyboard />
            </div>
            <div>
              <h3 id={`${baseId}-hotkey-heading`} className="of-card-title">
                Dictation Hotkeys
              </h3>
              <p className="of-card-subtitle">
                Configure your primary dictation trigger, quick T3 note shortcut, call recording, and cancel key.
              </p>
            </div>
          </div>

          <div className="of-hotkey-bar">
            <div className="of-hotkey-current">
              <span className="of-field-label">Current Shortcut</span>
              <kbd className="of-kbd">{formatHotkeyDisplay(form.hotkey)}</kbd>
            </div>
            <div className="of-hotkey-actions">
              <button
                type="button"
                className={`of-btn-secondary ${recordingTarget === 'primary' ? 'is-recording' : ''}`}
                onClick={() =>
                  setRecordingTarget((prev) => (prev === 'primary' ? null : 'primary'))
                }
              >
                {recordingTarget === 'primary'
                  ? 'Press shortcut (Esc to cancel)…'
                  : 'Record Custom Shortcut'}
              </button>
              {form.hotkey !== DEFAULT_SETTINGS.hotkey && (
                <button
                  type="button"
                  className="of-btn-ghost"
                  onClick={() => updateForm({ hotkey: DEFAULT_SETTINGS.hotkey })}
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="of-preset-grid" role="radiogroup" aria-label="Hotkey presets">
            {HOTKEY_PRESETS.map((preset) => {
              const active = form.hotkey === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`of-preset-chip ${active ? 'is-selected' : ''}`}
                  onClick={() => {
                    setRecordingTarget(null);
                    updateForm({ hotkey: preset.value });
                  }}
                >
                  <span className="of-preset-label">{preset.label}</span>
                  <span className="of-preset-hint">{preset.hint}</span>
                </button>
              );
            })}
          </div>

          <div className="of-segmented-row">
            <div>
              <span className="of-toggle-label">Activation Mode</span>
              <p className="of-toggle-desc">
                Hold for quick phrases, or tap once to start and tap again to finish.
              </p>
            </div>
            <div className="of-segmented" role="radiogroup" aria-label="Hotkey activation mode">
              <button
                type="button"
                role="radio"
                aria-checked={form.hotkeyMode === 'hold'}
                className={`of-seg-btn ${form.hotkeyMode === 'hold' ? 'is-selected' : ''}`}
                onClick={() => updateForm({ hotkeyMode: 'hold' })}
              >
                Push-to-Talk
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={form.hotkeyMode === 'toggle'}
                className={`of-seg-btn ${form.hotkeyMode === 'toggle' ? 'is-selected' : ''}`}
                onClick={() => updateForm({ hotkeyMode: 'toggle' })}
              >
                Tap to Toggle
              </button>
            </div>
          </div>

          <div className="of-subsection of-secondary-hotkeys">
            {SECONDARY_HOTKEYS.map((item) => {
              const currentValue = form[item.field];
              const isRecording = recordingTarget === item.target;

              return (
                <div key={item.target} className="of-hotkey-subrow">
                  <div className="of-hotkey-subcopy">
                    <span className="of-toggle-label">{item.label}</span>
                    <p className="of-toggle-desc">{item.description}</p>
                  </div>
                  <div className="of-hotkey-actions">
                    <kbd className="of-kbd">
                      {currentValue ? formatHotkeyDisplay(currentValue) : 'Not set'}
                    </kbd>
                    <button
                      type="button"
                      className={`of-btn-secondary ${isRecording ? 'is-recording' : ''}`}
                      onClick={() =>
                        setRecordingTarget((prev) => (prev === item.target ? null : item.target))
                      }
                    >
                      {isRecording ? 'Press keys (Esc to cancel)…' : item.buttonLabel}
                    </button>
                    {!currentValue ? (
                      <button
                        type="button"
                        className="of-mini-chip"
                        onClick={() => {
                          setRecordingTarget(null);
                          updateForm({ [item.field]: item.recommendedHint });
                        }}
                      >
                        Use {formatHotkeyDisplay(item.recommendedHint)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="of-btn-ghost"
                        onClick={() => updateForm({ [item.field]: '' })}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="of-hotkey-subrow">
              <div className="of-hotkey-subcopy">
                <span className="of-toggle-label">Cancel Dictation Key</span>
                <p className="of-toggle-desc">
                  Immediately discard the active recording without pasting or saving.
                </p>
              </div>
              <div className="of-hotkey-actions">
                <kbd className="of-kbd">{formatHotkeyDisplay(form.cancelHotkey)}</kbd>
                {CANCEL_KEY_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    className={`of-mini-chip ${form.cancelHotkey === preset.value ? 'is-selected' : ''}`}
                    onClick={() => {
                      setRecordingTarget(null);
                      updateForm({ cancelHotkey: preset.value });
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  className={`of-btn-secondary ${recordingTarget === 'cancel' ? 'is-recording' : ''}`}
                  onClick={() =>
                    setRecordingTarget((prev) => (prev === 'cancel' ? null : 'cancel'))
                  }
                >
                  {recordingTarget === 'cancel'
                    ? 'Press key (Esc to cancel)…'
                    : 'Set Cancel Key'}
                </button>
              </div>
            </div>

            {hotkeyConflicts.length > 0 && (
              <div className="of-callout-warn" role="alert">
                {hotkeyConflicts.map((msg) => (
                  <div key={msg}>{msg}</div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Section 3b: MX Keys & MX Mouse Shortcuts */}
        <section className="of-card" aria-labelledby={`${baseId}-mx-heading`}>
          <div className="of-card-header">
            <div className="of-card-icon">
              <IconMouse />
            </div>
            <div>
              <h3 id={`${baseId}-mx-heading`} className="of-card-title">
                MX Keys &amp; MX Mouse Shortcuts
              </h3>
              <p className="of-card-subtitle">
                Tailor keyboard presets and Logitech MX Master thumb buttons for effortless hands-on dictation.
              </p>
            </div>
          </div>

          <div className="of-segmented-row" style={{ borderTop: 'none', paddingTop: 0 }}>
            <div>
              <span className="of-toggle-label">Keyboard Preset</span>
              <p className="of-toggle-desc">
                Choose your hardware layout to apply the most ergonomic hold-to-talk trigger.
              </p>
            </div>
            <div className="of-segmented" role="radiogroup" aria-label="Keyboard hardware preset">
              {KEYBOARD_PRESET_OPTIONS.map((preset) => {
                const selected = form.keyboardPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`of-seg-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => {
                      setRecordingTarget(null);
                      updateForm({
                        keyboardPreset: preset.id,
                        ...(preset.recommendedHotkey ? { hotkey: preset.recommendedHotkey } : {}),
                      });
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="of-subsection">
            <span className="of-field-label">MX Mouse Dictation Button</span>
            <p className="of-toggle-desc" style={{ marginBottom: 10 }}>
              Hold a side or middle mouse button to dictate alongside your keyboard shortcut.
            </p>
            <div className="of-chip-row" role="radiogroup" aria-label="MX Mouse dictation button">
              {MOUSE_BUTTON_OPTIONS.map((option) => {
                const selected = form.mouseButton === option.value;
                return (
                  <button
                    key={option.value || 'none'}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`of-mini-chip ${selected ? 'is-selected' : ''}`}
                    onClick={() => updateForm({ mouseButton: option.value })}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="of-subsection">
            <span className="of-field-label">MX Mouse Send / Enter Button</span>
            <p className="of-toggle-desc" style={{ marginBottom: 10 }}>
              Optionally tap your forward thumb button to press Enter and send right after speaking.
            </p>
            <div className="of-chip-row" role="radiogroup" aria-label="MX Mouse send button">
              {MOUSE_SEND_OPTIONS.map((option) => {
                const selected = form.mouseSendButton === option.value;
                return (
                  <button
                    key={option.value || 'none'}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`of-mini-chip ${selected ? 'is-selected' : ''}`}
                    onClick={() => updateForm({ mouseSendButton: option.value })}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 3c: Transcription Notch */}
        <section className="of-card" aria-labelledby={`${baseId}-notch-heading`}>
          <div className="of-card-header">
            <div className="of-card-icon">
              <IconNotch />
            </div>
            <div>
              <h3 id={`${baseId}-notch-heading`} className="of-card-title">
                Transcription Notch
              </h3>
              <p className="of-card-subtitle">
                Choose where the live listening waveform and text checker appear while you dictate.
              </p>
            </div>
          </div>

          <div className="of-preset-grid" role="radiogroup" aria-label="Transcription notch position">
            {OVERLAY_POSITION_OPTIONS.map((option) => {
              const selected = form.overlayPosition === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`of-preset-chip ${selected ? 'is-selected' : ''}`}
                  onClick={() => updateForm({ overlayPosition: option.value })}
                >
                  <span className="of-preset-label">{option.label}</span>
                  <span className="of-preset-hint">{option.hint}</span>
                </button>
              );
            })}
          </div>

          <div className="of-segmented-row">
            <div>
              <span className="of-toggle-label">Notch Style</span>
              <p className="of-toggle-desc">
                Extend seamlessly from the MacBook camera notch or float as a rounded pill.
              </p>
            </div>
            <div className="of-segmented" role="radiogroup" aria-label="Transcription notch style">
              {NOTCH_STYLE_OPTIONS.map((option) => {
                const selected = form.notchStyle === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`of-seg-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => updateForm({ notchStyle: option.value })}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 4: Auto-Paste & Clipboard */}
        <section className="of-card" aria-labelledby={`${baseId}-paste-heading`}>
          <div className="of-card-header">
            <div className="of-card-icon">
              <IconClipboard />
            </div>
            <div>
              <h3 id={`${baseId}-paste-heading`} className="of-card-title">
                Output &amp; Auto-Paste
              </h3>
              <p className="of-card-subtitle">
                Control how completed transcriptions are inserted into your active application.
              </p>
            </div>
          </div>

          <div className="of-toggle-stack">
            <ToggleSwitch
              id={`${baseId}-autopaste`}
              checked={form.autoPaste}
              label="Auto-paste into active app"
              description="Automatically inserts transcribed text at your cursor. When disabled, text is copied to your clipboard instead."
              onChange={(checked) => updateForm({ autoPaste: checked })}
            />

            <ToggleSwitch
              id={`${baseId}-restore-clip`}
              checked={form.restoreClipboard}
              disabled={!form.autoPaste}
              label="Restore previous clipboard contents"
              description="Restores whatever was on your clipboard before dictation right after auto-pasting."
              onChange={(checked) => updateForm({ restoreClipboard: checked })}
            />
          </div>
        </section>

        {/* Section 5: Tone & Writing Style */}
        <section className="of-card" aria-labelledby={`${baseId}-tone-heading`}>
          <div className="of-card-header">
            <div className="of-card-icon">
              <IconSparkles />
            </div>
            <div>
              <h3 id={`${baseId}-tone-heading`} className="of-card-title">
                Tone &amp; Writing Style
              </h3>
              <p className="of-card-subtitle">
                Choose how Open Flow cleans up filler words, grammar, and phrasing.
              </p>
            </div>
          </div>

          <div className="of-tone-grid" role="radiogroup" aria-label="Tone and writing style">
            {TONE_OPTIONS.map((option) => {
              const selected = form.tone === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`of-tone-card ${selected ? 'is-selected' : ''}`}
                  onClick={() => updateForm({ tone: option.id })}
                >
                  <div className="of-tone-card-top">
                    <span className="of-tone-name">{option.label}</span>
                    {selected && (
                      <span className="of-tone-check">
                        <IconCheck />
                      </span>
                    )}
                  </div>
                  <p className="of-tone-desc">{option.summary}</p>
                </button>
              );
            })}
          </div>

          {form.tone === 'custom' && (
            <div className="of-custom-tone">
              <label htmlFor={`${baseId}-custom-tone`} className="of-field-label">
                Custom Style Instructions
              </label>
              <textarea
                id={`${baseId}-custom-tone`}
                rows={3}
                maxLength={600}
                value={form.customTonePrompt}
                placeholder="Example: Format as concise bullet points in British English with no emojis."
                className="of-textarea"
                onChange={(event) => updateForm({ customTonePrompt: event.target.value })}
              />
              <div className="of-textarea-meta">
                <span>Applied as formatting instructions after speech transcription.</span>
                <span>{form.customTonePrompt.length}/600</span>
              </div>
            </div>
          )}

          <div className="of-preview-box">
            <div className="of-preview-col">
              <span className="of-preview-label">Spoken</span>
              <p className="of-preview-text is-raw">“{SAMPLE_RAW_DICTATION}”</p>
            </div>
            <div className="of-preview-col">
              <span className="of-preview-label">{activeToneMeta.label} Output</span>
              <p className="of-preview-text">“{activeToneMeta.sampleOutput}”</p>
            </div>
          </div>
        </section>
      </div>

      <footer className="of-settings-footer">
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
          Reset to Defaults
        </button>

        <div className="of-footer-right">
          {isDirty && (
            <button
              type="button"
              className="of-btn-secondary"
              disabled={saving}
              onClick={() => {
                setSaveBanner(null);
                setRecordingTarget(null);
                setForm(savedSnapshot);
                onChange?.(savedSnapshot);
              }}
            >
              Discard
            </button>
          )}
          <button
            type="button"
            className="of-btn-primary"
            disabled={saving || !isDirty}
            onClick={() => void handleSave()}
          >
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </footer>
    </div>
  );
}

export default SettingsView;

const SETTINGS_STYLES = `
.of-settings-root {
  --of-bg: var(--hub-bg-surface-subtle, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-elevated: var(--hub-bg-surface-subtle, #f4f4f7);
  --of-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-accent: var(--hub-accent, #007aff);
  --of-accent-hover: var(--hub-accent-hover, #0066dc);
  --of-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.11));
  --of-accent-fg: var(--hub-accent-fg, #ffffff);
  --of-success: #15803d;
  --of-success-bg: rgba(21, 128, 61, 0.11);
  --of-warn: #b45309;
  --of-warn-bg: rgba(217, 119, 6, 0.12);
  --of-danger: #b91c1c;
  --of-danger-bg: rgba(220, 38, 38, 0.11);

  color: var(--of-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  width: 100%;
  box-sizing: border-box;
}

@media (prefers-color-scheme: dark) {
  .of-settings-root {
    --of-bg: var(--hub-bg-canvas, #131316);
    --of-surface: var(--hub-bg-surface, #1b1b1f);
    --of-surface-elevated: var(--hub-bg-surface-subtle, #222227);
    --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.09));
    --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.18));
    --of-text: var(--hub-text-primary, #f5f5f7);
    --of-text-muted: var(--hub-text-secondary, #a1a1aa);
    --of-accent: var(--hub-accent, #0a84ff);
    --of-accent-hover: var(--hub-accent-hover, #3399ff);
    --of-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --of-success: #4ade80;
    --of-success-bg: rgba(34, 197, 94, 0.14);
    --of-warn: #fbbf24;
    --of-warn-bg: rgba(245, 158, 11, 0.14);
    --of-danger: #f87171;
    --of-danger-bg: rgba(239, 68, 68, 0.15);
  }
}

[data-theme="light"] .of-settings-root {
  --of-bg: var(--hub-bg-surface-subtle, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-elevated: var(--hub-bg-surface-subtle, #f4f4f7);
  --of-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-accent: var(--hub-accent, #007aff);
  --of-accent-hover: var(--hub-accent-hover, #0066dc);
  --of-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.11));
  --of-success: #15803d;
  --of-success-bg: rgba(21, 128, 61, 0.11);
  --of-warn: #b45309;
  --of-warn-bg: rgba(217, 119, 6, 0.12);
  --of-danger: #b91c1c;
  --of-danger-bg: rgba(220, 38, 38, 0.11);
}

[data-theme="dark"] .of-settings-root {
  --of-bg: var(--hub-bg-canvas, #131316);
  --of-surface: var(--hub-bg-surface, #1b1b1f);
  --of-surface-elevated: var(--hub-bg-surface-subtle, #222227);
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.09));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.18));
  --of-text: var(--hub-text-primary, #f5f5f7);
  --of-text-muted: var(--hub-text-secondary, #a1a1aa);
  --of-accent: var(--hub-accent, #0a84ff);
  --of-accent-hover: var(--hub-accent-hover, #3399ff);
  --of-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --of-success: #4ade80;
  --of-success-bg: rgba(34, 197, 94, 0.14);
  --of-warn: #fbbf24;
  --of-warn-bg: rgba(245, 158, 11, 0.14);
  --of-danger: #f87171;
  --of-danger-bg: rgba(239, 68, 68, 0.15);
}

.of-settings-root *,
.of-settings-root *::before,
.of-settings-root *::after {
  box-sizing: border-box;
}

.of-settings-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 18px;
}

.of-settings-title {
  margin: 0;
  font-size: 19px;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.of-settings-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--of-text-muted);
  line-height: 1.45;
}

.of-header-status {
  flex-shrink: 0;
}

.of-status-pill {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 550;
  border: 1px solid var(--of-border);
}

.of-status-pill.is-dirty {
  background: var(--of-warn-bg);
  border-color: rgba(245, 158, 11, 0.35);
  color: var(--of-warn);
}

.of-status-pill.is-success {
  background: var(--of-success-bg);
  border-color: rgba(34, 197, 94, 0.35);
  color: var(--of-success);
}

.of-status-pill.is-error {
  background: var(--of-danger-bg);
  border-color: rgba(239, 68, 68, 0.35);
  color: var(--of-danger);
}

.of-settings-sections {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.of-card {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 14px;
  padding: 20px;
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.04));
}

.of-card-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.of-card-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--of-accent-soft);
  color: var(--of-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.of-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.of-card-subtitle {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
}

.of-subsection {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--of-border);
}

.of-subsection-header {
  margin-bottom: 12px;
}

.of-field-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 14px;
  margin-top: 14px;
}

.of-field-block {
  margin-top: 12px;
}

.of-field-grid .of-field-block {
  margin-top: 0;
}

.of-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.of-provider-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
  gap: 12px;
}

.of-provider-card {
  background: var(--of-surface-elevated);
  border: 1px solid var(--of-border);
  border-radius: 11px;
  padding: 15px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.of-provider-card.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-provider-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.of-provider-select {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  padding: 0;
  color: inherit;
  cursor: pointer;
  font: inherit;
}

.of-radio-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid var(--of-border-strong);
  position: relative;
}

.of-radio-dot.is-selected {
  border-color: var(--of-accent);
}

.of-radio-dot.is-selected::after {
  content: '';
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  background: var(--of-accent);
}

.of-provider-name {
  font-weight: 600;
  font-size: 14px;
}

.of-badge {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--of-border);
  color: var(--of-text-muted);
}

.of-active-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--of-accent);
}

.of-provider-desc {
  margin: 0 0 12px;
  font-size: 12.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-field-label {
  display: block;
  font-size: 12px;
  font-weight: 550;
  color: var(--of-text-muted);
  margin-bottom: 6px;
}

.of-input-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.of-input,
.of-textarea {
  width: 100%;
  background: var(--of-surface);
  color: var(--of-text);
  border: 1px solid var(--of-border-strong);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  font-family: var(--hub-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  outline: none;
  transition: border-color 0.15s ease;
}

.of-textarea {
  font-family: inherit;
  resize: vertical;
  line-height: 1.45;
}

.of-input:focus,
.of-textarea:focus {
  border-color: var(--of-accent);
}

.of-icon-btn,
.of-btn-secondary,
.of-btn-primary,
.of-btn-ghost,
.of-mini-chip {
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
  font-family: inherit;
}

.of-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  background: var(--of-surface);
  color: var(--of-text-muted);
  border: 1px solid var(--of-border-strong);
}

.of-icon-btn:hover {
  color: var(--of-text);
}

.of-btn-secondary {
  height: 34px;
  padding: 0 12px;
  flex-shrink: 0;
  background: var(--of-surface);
  color: var(--of-text);
  border: 1px solid var(--of-border-strong);
}

.of-btn-secondary:hover:not(:disabled) {
  background: var(--of-surface-elevated);
}

.of-btn-secondary.is-recording {
  border-color: var(--of-warn);
  background: var(--of-warn-bg);
  color: var(--of-warn);
}

.of-mini-chip {
  height: 28px;
  padding: 0 9px;
  font-size: 12px;
  background: var(--of-surface-elevated);
  color: var(--of-text-muted);
  border: 1px solid var(--of-border);
}

.of-mini-chip:hover {
  color: var(--of-text);
  border-color: var(--of-border-strong);
}

.of-mini-chip.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
  color: var(--of-accent);
}

.of-btn-primary {
  height: 36px;
  padding: 0 16px;
  background: var(--of-accent);
  color: var(--of-accent-fg);
  border: 1px solid transparent;
}

.of-btn-primary:hover:not(:disabled) {
  background: var(--of-accent-hover);
}

.of-btn-ghost {
  height: 34px;
  padding: 0 10px;
  background: transparent;
  color: var(--of-text-muted);
  border: 1px solid transparent;
}

.of-btn-ghost:hover:not(:disabled) {
  color: var(--of-text);
  background: var(--of-surface-elevated);
}

.of-settings-root button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.of-settings-root button:focus-visible {
  outline: 2px solid var(--of-accent);
  outline-offset: 2px;
}

.of-hint {
  margin: 7px 0 0;
  font-size: 12px;
  color: var(--of-text-muted);
}

.of-hint-warn {
  color: var(--of-warn);
}

.of-hint-ok {
  color: var(--of-success);
}

.of-hint-error {
  color: var(--of-danger);
}

.of-callout-warn {
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--of-warn-bg);
  border: 1px solid rgba(245, 158, 11, 0.35);
  color: var(--of-warn);
  font-size: 12.5px;
}

.of-hotkey-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: var(--of-surface-elevated);
  border: 1px solid var(--of-border);
  border-radius: 10px;
  margin-bottom: 14px;
}

.of-hotkey-current {
  display: flex;
  align-items: center;
  gap: 10px;
}

.of-hotkey-current .of-field-label {
  margin: 0;
}

.of-kbd {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 7px;
  background: var(--of-surface);
  border: 1px solid var(--of-border-strong);
  font-family: var(--hub-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--of-text);
}

.of-hotkey-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.of-secondary-hotkeys {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.of-hotkey-subrow {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.of-hotkey-subcopy {
  min-width: 220px;
  flex: 1 1 240px;
}

.of-preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.of-preset-chip {
  text-align: left;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-elevated);
  color: var(--of-text);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-family: inherit;
}

.of-preset-chip:hover {
  border-color: var(--of-border-strong);
}

.of-preset-chip.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-preset-label {
  font-size: 13px;
  font-weight: 600;
}

.of-preset-hint {
  font-size: 11.5px;
  color: var(--of-text-muted);
}

.of-segmented-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--of-border);
}

.of-segmented {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: var(--of-surface-elevated);
  border: 1px solid var(--of-border);
}

.of-seg-btn {
  padding: 6px 12px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--of-text-muted);
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  font-family: inherit;
}

.of-seg-btn.is-selected {
  background: var(--of-surface);
  color: var(--of-text);
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.08));
}

.of-toggle-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.of-toggle-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.of-toggle-row.is-disabled {
  opacity: 0.55;
}

.of-toggle-label {
  display: block;
  font-size: 13.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-toggle-desc {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-switch {
  width: 42px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface-elevated);
  padding: 2px;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.of-switch.is-checked {
  background: var(--of-accent);
  border-color: var(--of-accent);
}

.of-switch-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transform: translateX(0);
  transition: transform 0.15s ease;
}

.of-switch.is-checked .of-switch-thumb {
  transform: translateX(18px);
}

.of-tone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
}

.of-tone-card {
  text-align: left;
  padding: 12px 13px;
  border-radius: 10px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-elevated);
  color: var(--of-text);
  cursor: pointer;
  font-family: inherit;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.of-tone-card:hover {
  border-color: var(--of-border-strong);
}

.of-tone-card.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-tone-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 5px;
}

.of-tone-name {
  font-size: 13.5px;
  font-weight: 600;
}

.of-tone-check {
  color: var(--of-accent);
  display: inline-flex;
}

.of-tone-desc {
  margin: 0;
  font-size: 12px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-custom-tone {
  margin-top: 14px;
}

.of-textarea-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--of-text-muted);
}

.of-preview-box {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--of-surface-elevated);
  border: 1px solid var(--of-border);
}

.of-preview-label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--of-text-muted);
  margin-bottom: 4px;
}

.of-preview-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--of-text);
  white-space: pre-line;
}

.of-preview-text.is-raw {
  color: var(--of-text-muted);
}

.of-settings-footer {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--of-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.of-footer-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
`;
