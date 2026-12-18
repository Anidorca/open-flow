/**
 * Shared types and IPC contract for Open Flow (main, preload, and renderer).
 *
 * Uses erasable TypeScript syntax only (string literal unions and `as const`
 * objects instead of `enum` or `namespace`) for compatibility across Node,
 * Vite, Webpack, and TypeScript strict configurations.
 */

// ---------------------------------------------------------------------------
// Utility & Domain Primitives
// ---------------------------------------------------------------------------

/** Recursive partial helper used for incremental settings updates. */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<U>
    : T[K] extends Record<string, unknown>
      ? DeepPartial<T[K]>
      : T[K];
};

/** Current lifecycle state of the dictation pipeline. */
export type DictationStatus =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'injecting'
  | 'error';

/** How a dictation session was triggered. */
export type DictationMode = 'hold' | 'toggle' | 'hands-free' | 'command';

/** Supported speech-to-text transcription providers. */
export type SttProvider =
  | 'whisper-local'
  | 'openai'
  | 'groq'
  | 'deepgram'
  | 'custom';

/** Supported LLM providers for transcript cleanup and style formatting. */
export type LlmProvider =
  | 'none'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'ollama'
  | 'custom';

/** Tone/formatting preset applied during post-processing. */
export type WritingStyle =
  | 'natural'
  | 'formal'
  | 'casual'
  | 'concise'
  | 'technical'
  | 'email'
  | 'code';

/** Operating system permission identifiers required by Open Flow. */
export type PermissionKind = 'microphone' | 'accessibility';

/** Permission resolution state reported by the host OS (matches Electron MediaAccessStatus). */
export type PermissionStatus =
  | 'granted'
  | 'denied'
  | 'not-determined'
  | 'restricted'
  | 'unknown';

export interface PermissionsState {
  microphone: PermissionStatus;
  accessibility: PermissionStatus;
}

/** Focused foreground application metadata for context-aware formatting. */
export interface ActiveAppContext {
  appName: string;
  bundleId: string | null;
  processName: string | null;
  windowTitle: string | null;
  url: string | null;
}

/** Structured error surfaced over IPC and stored in AppState. */
export interface AppError {
  code:
    | 'PERMISSION_DENIED'
    | 'AUDIO_CAPTURE_FAILED'
    | 'STT_FAILED'
    | 'LLM_FAILED'
    | 'TEXT_INJECTION_FAILED'
    | 'INVALID_CONFIG'
    | 'NETWORK_ERROR'
    | 'UNKNOWN';
  message: string;
  details?: string;
  recoverable: boolean;
  timestamp: number;
}

// ---------------------------------------------------------------------------
// Core Entities
// ---------------------------------------------------------------------------

/** Live application state synchronized from main to renderer windows. */
export interface AppState {
  status: DictationStatus;
  mode: DictationMode;
  isRecording: boolean;
  isProcessing: boolean;
  partialTranscript: string;
  /** Normalized input level in the range [0, 1]. */
  audioLevel: number;
  activeApp: ActiveAppContext | null;
  permissions: PermissionsState;
  lastTranscript: TranscriptItem | null;
  error: AppError | null;
  updatedAt: number;
}

/** Persisted record of a completed dictation utterance. */
export interface TranscriptItem {
  id: string;
  rawText: string;
  formattedText: string;
  createdAt: number;
  durationMs: number;
  wordCount: number;
  wpm: number;
  language: string;
  appName: string | null;
  appBundleId: string | null;
  windowTitle: string | null;
  style: WritingStyle;
  sttProvider: SttProvider;
  sttModel: string;
  llmProvider: LlmProvider | null;
  llmModel: string | null;
  appliedDictionaryIds: string[];
  appliedSnippetIds: string[];
  injected: boolean;
  error: string | null;
}

/** Query parameters for filtering persisted transcripts. */
export interface TranscriptListFilter {
  search?: string;
  appName?: string;
  limit?: number;
  offset?: number;
  fromTimestamp?: number;
  toTimestamp?: number;
}

/** Aggregate usage metrics computed across transcript history. */
export interface TranscriptStats {
  totalTranscripts: number;
  totalWords: number;
  totalDurationMs: number;
  averageWpm: number;
  /** Estimated minutes saved compared against average typing speed. */
  estimatedTimeSavedMs: number;
}

export type TranscriptExportFormat = 'json' | 'txt' | 'csv';

/** Classification tag for custom vocabulary dictionary entries. */
export type DictionaryCategory =
  | 'general'
  | 'name'
  | 'technical'
  | 'acronym'
  | 'custom';

/** Custom pronunciation/vocabulary rule applied to transcripts. */
export interface DictionaryEntry {
  id: string;
  /** Canonical spelling to preserve or insert. */
  phrase: string;
  /** Optional spoken/misheard text to replace with `phrase`. */
  replacement: string | null;
  /** Additional misspellings or phonetic variants mapped to `phrase`. */
  aliases: string[];
  caseSensitive: boolean;
  enabled: boolean;
  category: DictionaryCategory;
  usageCount: number;
  createdAt: number;
  updatedAt: number;
}

export type CreateDictionaryEntryInput = Pick<
  DictionaryEntry,
  'phrase'
> &
  Partial<
    Pick<
      DictionaryEntry,
      'replacement' | 'aliases' | 'caseSensitive' | 'enabled' | 'category'
    >
  >;

export type UpdateDictionaryEntryInput = {
  id: string;
} & Partial<
  Pick<
    DictionaryEntry,
    'phrase' | 'replacement' | 'aliases' | 'caseSensitive' | 'enabled' | 'category'
  >
>;

/** Strategy used to match a spoken trigger phrase for snippet expansion. */
export type SnippetMatchMode = 'exact' | 'prefix' | 'contains';

/** Voice-triggered text expansion rule. */
export interface SnippetEntry {
  id: string;
  trigger: string;
  expansion: string;
  description: string;
  aliases: string[];
  matchMode: SnippetMatchMode;
  enabled: boolean;
  usageCount: number;
  createdAt: number;
  updatedAt: number;
}

export type CreateSnippetEntryInput = Pick<
  SnippetEntry,
  'trigger' | 'expansion'
> &
  Partial<Pick<SnippetEntry, 'description' | 'aliases' | 'matchMode' | 'enabled'>>;

export type UpdateSnippetEntryInput = {
  id: string;
} & Partial<
  Pick<
    SnippetEntry,
    'trigger' | 'expansion' | 'description' | 'aliases' | 'matchMode' | 'enabled'
  >
>;

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export type OverlayPosition = 'top' | 'bottom' | 'cursor';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface GeneralSettings {
  launchAtLogin: boolean;
  showDockIcon: boolean;
  showInMenuBar: boolean;
  overlayPosition: OverlayPosition;
  overlayAlwaysVisible: boolean;
  soundEffects: boolean;
  theme: ThemePreference;
}

export interface HotkeySettings {
  pushToTalk: string;
  toggleDictation: string;
  commandMode: string;
  cancelKey: string;
}

export interface AudioSettings {
  inputDeviceId: string;
  sampleRate: 16000 | 44100 | 48000;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
  silenceTimeoutMs: number;
  minSpeechDurationMs: number;
  muteSystemAudioWhileRecording: boolean;
}

export interface TranscriptionSettings {
  sttProvider: SttProvider;
  sttModel: string;
  /** `'auto'` or an ISO 639-1 language code (e.g. `'en'`, `'de'`). */
  language: string;
  openaiApiKey: string;
  groqApiKey: string;
  deepgramApiKey: string;
  localWhisperModelPath: string;
  customEndpointUrl: string;
}

export interface FormattingSettings {
  enablePostProcessing: boolean;
  llmProvider: LlmProvider;
  llmModel: string;
  anthropicApiKey: string;
  ollamaBaseUrl: string;
  customLlmEndpointUrl: string;
  defaultStyle: WritingStyle;
  removeFillerWords: boolean;
  autoPunctuation: boolean;
  autoCapitalization: boolean;
  smartFormatting: boolean;
  /** Optional per-app bundle ID or app name style overrides. */
  appStyleOverrides: Record<string, WritingStyle>;
  customPrompt: string;
}

export interface PrivacySettings {
  saveHistory: boolean;
  /** Retention period in days; `0` keeps history indefinitely. */
  historyRetentionDays: number;
  sendAnalytics: boolean;
}

/** Complete persisted user configuration. */
export interface Settings {
  general: GeneralSettings;
  hotkeys: HotkeySettings;
  audio: AudioSettings;
  transcription: TranscriptionSettings;
  formatting: FormattingSettings;
  privacy: PrivacySettings;
}

export type PartialSettings = DeepPartial<Settings>;

// ---------------------------------------------------------------------------
// Audio Streaming & Devices
// ---------------------------------------------------------------------------

export type AudioSampleFormat = 'pcm_s16le' | 'pcm_f32le' | 'opus' | 'wav';

/** Raw or encoded audio frame streamed from renderer capture to main. */
export interface AudioChunk {
  data: ArrayBuffer | Uint8Array | Int16Array | Float32Array;
  sampleRate: number;
  channels: number;
  format: AudioSampleFormat;
  /** Monotonically increasing sequence index within the recording session. */
  sequence: number;
  /** Capture epoch timestamp in milliseconds. */
  timestamp: number;
  durationMs: number;
  /** Normalized RMS amplitude in [0, 1]. */
  rmsLevel: number;
  /** Voice activity detector flag for this chunk. */
  isSpeech: boolean;
  /** Marks the final flush chunk of an utterance. */
  isFinal: boolean;
}

export interface AudioDevice {
  deviceId: string;
  label: string;
  isDefault: boolean;
}

export interface AudioLevelUpdate {
  level: number;
  bands?: number[];
  timestamp: number;
}

export interface PartialTranscriptUpdate {
  text: string;
  isFinal: boolean;
  timestamp: number;
}

export interface DictationStartOptions {
  mode?: DictationMode;
}

export interface ProviderTestInput {
  kind: 'stt' | 'llm';
  provider: SttProvider | LlmProvider;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

export interface ProviderTestResult {
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

// ---------------------------------------------------------------------------
// IPC Channels & Typed Contract
// ---------------------------------------------------------------------------

/** Canonical registry of all Electron IPC channel names. */
export const IPC_CHANNELS = {
  // App & Window lifecycle
  APP_GET_STATE: 'app:get-state',
  APP_GET_VERSION: 'app:get-version',
  APP_OPEN_HUB: 'app:open-hub',
  APP_CLOSE_HUB: 'app:close-hub',
  APP_TOGGLE_OVERLAY: 'app:toggle-overlay',
  APP_CHECK_PERMISSIONS: 'app:check-permissions',
  APP_REQUEST_PERMISSION: 'app:request-permission',
  APP_OPEN_PERMISSION_SETTINGS: 'app:open-permission-settings',

  // Dictation & Audio
  DICTATION_START: 'dictation:start',
  DICTATION_STOP: 'dictation:stop',
  DICTATION_CANCEL: 'dictation:cancel',
  DICTATION_TOGGLE: 'dictation:toggle',
  AUDIO_CHUNK: 'audio:chunk',
  AUDIO_DEVICES: 'audio:devices',

  // Transcripts / History
  TRANSCRIPTS_LIST: 'transcripts:list',
  TRANSCRIPTS_GET: 'transcripts:get',
  TRANSCRIPTS_DELETE: 'transcripts:delete',
  TRANSCRIPTS_CLEAR: 'transcripts:clear',
  TRANSCRIPTS_COPY: 'transcripts:copy',
  TRANSCRIPTS_EXPORT: 'transcripts:export',
  TRANSCRIPTS_STATS: 'transcripts:stats',

  // Dictionary
  DICTIONARY_LIST: 'dictionary:list',
  DICTIONARY_ADD: 'dictionary:add',
  DICTIONARY_UPDATE: 'dictionary:update',
  DICTIONARY_DELETE: 'dictionary:delete',

  // Snippets
  SNIPPETS_LIST: 'snippets:list',
  SNIPPETS_ADD: 'snippets:add',
  SNIPPETS_UPDATE: 'snippets:update',
  SNIPPETS_DELETE: 'snippets:delete',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_RESET: 'settings:reset',

  // Providers, Context & Injection
  PROVIDER_TEST: 'provider:test',
  CONTEXT_ACTIVE_APP: 'context:active-app',
  TEXT_INJECT: 'text:inject',

  // Main -> Renderer push events
  EVENT_STATE_CHANGED: 'event:state-changed',
  EVENT_AUDIO_LEVEL: 'event:audio-level',
  EVENT_PARTIAL_TRANSCRIPT: 'event:partial-transcript',
  EVENT_TRANSCRIPT_CREATED: 'event:transcript-created',
  EVENT_SETTINGS_CHANGED: 'event:settings-changed',
  EVENT_ERROR: 'event:error',
  EVENT_RECORDING_START: 'event:recording-start',
  EVENT_RECORDING_STOP: 'event:recording-stop',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

/** Request/response (`ipcRenderer.invoke` / `ipcMain.handle`) channel signatures. */
export interface IpcInvokeMap {
  [IPC_CHANNELS.APP_GET_STATE]: {
    args: [];
    result: AppState;
  };
  [IPC_CHANNELS.APP_GET_VERSION]: {
    args: [];
    result: string;
  };
  [IPC_CHANNELS.APP_OPEN_HUB]: {
    args: [];
    result: void;
  };
  [IPC_CHANNELS.APP_CLOSE_HUB]: {
    args: [];
    result: void;
  };
  [IPC_CHANNELS.APP_TOGGLE_OVERLAY]: {
    args: [visible?: boolean];
    result: boolean;
  };
  [IPC_CHANNELS.APP_CHECK_PERMISSIONS]: {
    args: [];
    result: PermissionsState;
  };
  [IPC_CHANNELS.APP_REQUEST_PERMISSION]: {
    args: [kind: PermissionKind];
    result: boolean;
  };
  [IPC_CHANNELS.APP_OPEN_PERMISSION_SETTINGS]: {
    args: [kind: PermissionKind];
    result: boolean;
  };

  [IPC_CHANNELS.DICTATION_START]: {
    args: [options?: DictationStartOptions];
    result: void;
  };
  [IPC_CHANNELS.DICTATION_STOP]: {
    args: [];
    result: TranscriptItem | null;
  };
  [IPC_CHANNELS.DICTATION_CANCEL]: {
    args: [];
    result: void;
  };
  [IPC_CHANNELS.DICTATION_TOGGLE]: {
    args: [options?: DictationStartOptions];
    result: void;
  };
  [IPC_CHANNELS.AUDIO_DEVICES]: {
    args: [];
    result: AudioDevice[];
  };

  [IPC_CHANNELS.TRANSCRIPTS_LIST]: {
    args: [filter?: TranscriptListFilter];
    result: TranscriptItem[];
  };
  [IPC_CHANNELS.TRANSCRIPTS_GET]: {
    args: [id: string];
    result: TranscriptItem | null;
  };
  [IPC_CHANNELS.TRANSCRIPTS_DELETE]: {
    args: [id: string];
    result: boolean;
  };
  [IPC_CHANNELS.TRANSCRIPTS_CLEAR]: {
    args: [];
    result: void;
  };
  [IPC_CHANNELS.TRANSCRIPTS_COPY]: {
    args: [id: string];
    result: boolean;
  };
  [IPC_CHANNELS.TRANSCRIPTS_EXPORT]: {
    args: [format?: TranscriptExportFormat];
    result: string;
  };
  [IPC_CHANNELS.TRANSCRIPTS_STATS]: {
    args: [];
    result: TranscriptStats;
  };

  [IPC_CHANNELS.DICTIONARY_LIST]: {
    args: [];
    result: DictionaryEntry[];
  };
  [IPC_CHANNELS.DICTIONARY_ADD]: {
    args: [entry: CreateDictionaryEntryInput];
    result: DictionaryEntry;
  };
  [IPC_CHANNELS.DICTIONARY_UPDATE]: {
    args: [entry: UpdateDictionaryEntryInput];
    result: DictionaryEntry;
  };
  [IPC_CHANNELS.DICTIONARY_DELETE]: {
    args: [id: string];
    result: boolean;
  };

  [IPC_CHANNELS.SNIPPETS_LIST]: {
    args: [];
    result: SnippetEntry[];
  };
  [IPC_CHANNELS.SNIPPETS_ADD]: {
    args: [entry: CreateSnippetEntryInput];
    result: SnippetEntry;
  };
  [IPC_CHANNELS.SNIPPETS_UPDATE]: {
    args: [entry: UpdateSnippetEntryInput];
    result: SnippetEntry;
  };
  [IPC_CHANNELS.SNIPPETS_DELETE]: {
    args: [id: string];
    result: boolean;
  };

  [IPC_CHANNELS.SETTINGS_GET]: {
    args: [];
    result: Settings;
  };
  [IPC_CHANNELS.SETTINGS_UPDATE]: {
    args: [patch: PartialSettings];
    result: Settings;
  };
  [IPC_CHANNELS.SETTINGS_RESET]: {
    args: [];
    result: Settings;
  };

  [IPC_CHANNELS.PROVIDER_TEST]: {
    args: [input: ProviderTestInput];
    result: ProviderTestResult;
  };
  [IPC_CHANNELS.CONTEXT_ACTIVE_APP]: {
    args: [];
    result: ActiveAppContext | null;
  };
  [IPC_CHANNELS.TEXT_INJECT]: {
    args: [text: string];
    result: boolean;
  };
}

export type IpcInvokeChannel = keyof IpcInvokeMap;

/** Fire-and-forget (`ipcRenderer.send` / `ipcMain.on`) channel signatures. */
export interface IpcSendMap {
  [IPC_CHANNELS.AUDIO_CHUNK]: AudioChunk;
}

export type IpcSendChannel = keyof IpcSendMap;

/** Main-to-renderer (`webContents.send` / `ipcRenderer.on`) event signatures. */
export interface IpcEventMap {
  [IPC_CHANNELS.EVENT_STATE_CHANGED]: AppState;
  [IPC_CHANNELS.EVENT_AUDIO_LEVEL]: AudioLevelUpdate;
  [IPC_CHANNELS.EVENT_PARTIAL_TRANSCRIPT]: PartialTranscriptUpdate;
  [IPC_CHANNELS.EVENT_TRANSCRIPT_CREATED]: TranscriptItem;
  [IPC_CHANNELS.EVENT_SETTINGS_CHANGED]: Settings;
  [IPC_CHANNELS.EVENT_ERROR]: AppError;
  [IPC_CHANNELS.EVENT_RECORDING_START]: { mode: DictationMode; timestamp: number };
  [IPC_CHANNELS.EVENT_RECORDING_STOP]: { reason: 'completed' | 'cancelled' | 'timeout'; timestamp: number };
}

export type IpcEventChannel = keyof IpcEventMap;

/** Unsubscribe callback returned by preload event subscriptions. */
export type Unsubscribe = () => void;

/** Typed preload bridge exposed to the renderer via `contextBridge`. */
export interface OpenFlowApi {
  invoke<C extends IpcInvokeChannel>(
    channel: C,
    ...args: IpcInvokeMap[C]['args']
  ): Promise<IpcInvokeMap[C]['result']>;

  send<C extends IpcSendChannel>(
    channel: C,
    payload: IpcSendMap[C]
  ): void;

  on<C extends IpcEventChannel>(
    channel: C,
    listener: (payload: IpcEventMap[C]) => void
  ): Unsubscribe;
}
