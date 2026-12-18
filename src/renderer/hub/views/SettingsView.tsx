import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

export type ApiProvider = 'openai' | 'groq';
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

export interface OpenFlowSettings {
  provider: ApiProvider;
  openaiApiKey: string;
  groqApiKey: string;
  hotkey: string;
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
  set?: (action: 'pushToTalk' | 'toggleDictation', accelerator: string) => Promise<unknown>;
}

interface GenericSettingsBridge {
  getSettings?: () => Promise<Record<string, unknown> | null | undefined>;
  saveSettings?: (settings: OpenFlowSettings) => Promise<void>;
  updateSettings?: (settings: Record<string, unknown>) => Promise<void>;
  testApiKey?: (provider: ApiProvider, apiKey: string) => Promise<ConnectionTestResult>;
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
  hotkey: 'RightOption',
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

interface HotkeyPreset {
  value: string;
  label: string;
  hint: string;
}

const HOTKEY_PRESETS: readonly HotkeyPreset[] = [
  { value: 'RightOption', label: 'Right Option (⌥)', hint: 'Single thumb key on Mac' },
  { value: 'RightCommand', label: 'Right Command (⌘)', hint: 'Quick right-hand tap/hold' },
  { value: 'Fn', label: 'Fn / Globe', hint: 'Standard dictation key' },
  { value: 'Alt+Space', label: 'Option + Space', hint: 'Cross-app chord' },
  { value: 'CommandOrControl+Shift+Space', label: '⌘/Ctrl + Shift + Space', hint: 'Global shortcut' },
  { value: 'Control+Space', label: 'Ctrl + Space', hint: 'Classic trigger' },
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

/**
 * Extracts OpenFlowSettings from flat, nested `shared/types.ts` (`Settings`),
 * or `main/store.ts` (`AppSettings`) payloads.
 */
function extractSettingsPayload(
  raw: unknown,
  shortcuts?: Record<string, string> | null,
): Partial<OpenFlowSettings> {
  if (!isRecord(raw)) return {};

  const transcription = isRecord(raw.transcription) ? raw.transcription : undefined;
  const formatting = isRecord(raw.formatting) ? raw.formatting : undefined;
  const hotkeys = isRecord(raw.hotkeys) ? raw.hotkeys : undefined;
  const apiKeys = isRecord(raw.apiKeys) ? raw.apiKeys : undefined;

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
    ...(hotkey !== undefined ? { hotkey } : {}),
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
    hotkey: typeof incoming.hotkey === 'string' && incoming.hotkey.trim() ? incoming.hotkey : base.hotkey,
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
  return {
    ...next,
    autoPaste: next.autoPaste,
    restoreClipboardAfterPaste: next.restoreClipboard,
    transcriptionProvider: next.provider,
    ...(next.hotkeyMode === 'hold'
      ? { pushToTalkHotkey: next.hotkey }
      : { handsFreeHotkey: next.hotkey }),
    activationMode: next.hotkeyMode === 'toggle' ? 'hands-free' : 'push-to-talk',
    customPrompt: next.customTonePrompt,
    apiKeys: {
      openai: next.openaiApiKey,
      groq: next.groqApiKey,
    },
    hotkeys:
      next.hotkeyMode === 'hold'
        ? { pushToTalk: next.hotkey }
        : { toggleDictation: next.hotkey },
    transcription: {
      sttProvider: next.provider,
      openaiApiKey: next.openaiApiKey,
      groqApiKey: next.groqApiKey,
    },
    formatting: {
      llmProvider: next.provider,
      defaultStyle: effectiveStyle,
      customPrompt: next.tone === 'custom' ? next.customTonePrompt : '',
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
    a.hotkey === b.hotkey &&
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

export function SettingsView({
  settings: controlledSettings,
  onSave,
  onChange,
  onTestConnection,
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
  const [revealedKeys, setRevealedKeys] = useState<Record<ApiProvider, boolean>>({
    openai: false,
    groq: false,
  });
  const [keyTests, setKeyTests] = useState<Record<ApiProvider, KeyTestState>>({
    openai: { status: 'idle' },
    groq: { status: 'idle' },
  });
  const [isRecordingHotkey, setIsRecordingHotkey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const formRef = useRef(form);
  formRef.current = form;
  const isMountedRef = useRef(true);
  const testReqSeqRef = useRef<Record<ApiProvider, number>>({ openai: 0, groq: 0 });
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
        const extracted = extractSettingsPayload(rawSettings, rawShortcuts);
        const merged = mergeSettings(DEFAULT_SETTINGS, extracted);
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

  // Global key capture while recording a custom dictation shortcut.
  useEffect(() => {
    if (!isRecordingHotkey) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'Escape') {
        setIsRecordingHotkey(false);
        return;
      }

      const formatted = formatKeyEventToShortcut(event);
      if (formatted) {
        updateForm({ hotkey: formatted });
        setIsRecordingHotkey(false);
      }
    };

    const handleBlur = () => setIsRecordingHotkey(false);

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', handleBlur);
    };
  }, [isRecordingHotkey, updateForm]);

  const handleSave = useCallback(async () => {
    const current = formRef.current;
    const normalized: OpenFlowSettings = {
      ...current,
      openaiApiKey: current.openaiApiKey.trim(),
      groqApiKey: current.groqApiKey.trim(),
      hotkey: current.hotkey.trim() || DEFAULT_SETTINGS.hotkey,
      customTonePrompt: current.customTonePrompt.trim(),
    };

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
            Configure your speech-to-text providers, dictation hotkey, auto-paste behavior, and writing tone.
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
        </section>

        {/* Section 2: Hotkey Selection */}
        <section className="of-card" aria-labelledby={`${baseId}-hotkey-heading`}>
          <div className="of-card-header">
            <div className="of-card-icon">
              <IconKeyboard />
            </div>
            <div>
              <h3 id={`${baseId}-hotkey-heading`} className="of-card-title">
                Dictation Hotkey
              </h3>
              <p className="of-card-subtitle">
                Trigger voice capture from anywhere on your system.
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
                className={`of-btn-secondary ${isRecordingHotkey ? 'is-recording' : ''}`}
                onClick={() => setIsRecordingHotkey((prev) => !prev)}
              >
                {isRecordingHotkey ? 'Press shortcut (Esc to cancel)…' : 'Record Custom Shortcut'}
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
                    setIsRecordingHotkey(false);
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
        </section>

        {/* Section 3: Auto-Paste & Clipboard */}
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

        {/* Section 4: Tone & Writing Style */}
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
            setKeyTests({ openai: { status: 'idle' }, groq: { status: 'idle' } });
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
.of-btn-ghost {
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
  align-items: center;
  gap: 8px;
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
