import {
  IPC_CHANNELS,
  type ActiveAppContext,
  type AppError,
  type AppState,
  type AudioChunk,
  type AudioDevice,
  type CallRecording,
  type CallTranscript,
  type CallTranscriptSegment,
  type CreateDictionaryEntryInput,
  type CreateSnippetEntryInput,
  type DeepPartial,
  type DictationMode,
  type DictationStartOptions,
  type DictionaryCategory,
  type DictionaryEntry,
  type IpcEventChannel,
  type IpcEventMap,
  type IpcInvokeChannel,
  type IpcInvokeMap,
  type IpcSendChannel,
  type IpcSendMap,
  type KeywordRule,
  type LastDictationOutcome,
  type LlmProvider,
  type PartialSettings,
  type PermissionKind,
  type PermissionsState,
  type PermissionStatus,
  type ProviderTestInput,
  type ProviderTestResult,
  type Settings,
  type SnippetEntry,
  type SnippetMatchMode,
  type SttProvider,
  type StyleCategory,
  type StyleProfile,
  type T3NoteSendResult,
  type ThemePreference,
  type TranscriptExportFormat,
  type TranscriptItem,
  type TranscriptListFilter,
  type TranscriptStats,
  type TransformExecutionResult,
  type TransformPreset,
  type Unsubscribe,
  type UpdateDictionaryEntryInput,
  type UpdateSnippetEntryInput,
  type WritingStyle,
} from '../../shared/types';
import type { WindowOpenFlowApi } from '../../preload/index';
import { detectNewlyUnlockedMilestone } from '../../shared/milestones';
import {
  AudioRecorder,
  checkMicrophonePermission,
  encodeWav,
  isAudioRecordingSupported,
  listAudioInputDevices,
  type AudioRecordingResult,
} from './audioRecorder';

const APP_VERSION = '0.5.3';
const BROADCAST_CHANNEL_NAME = 'open-flow:web-shim:v1';

const STORAGE_KEYS = {
  SETTINGS: 'open-flow:shim:settings:v1',
  LEGACY_SETTINGS: 'open-flow:settings:v1',
  HUB_THEME: 'open-flow:hub-theme',
  TRANSCRIPTS: 'open-flow:transcripts:v1',
  DICTIONARY: 'open-flow:dictionary:v1',
  SNIPPETS: 'open-flow:snippets:v1',
  API_BASE_URL: 'open-flow:api-base-url',
  PROXY_TOKEN: 'open-flow:proxy-token',
  SYNC_KEY: 'open-flow:sync-key',
} as const;

const VALID_INVOKE_CHANNELS = new Set<string>([
  IPC_CHANNELS.APP_GET_STATE,
  IPC_CHANNELS.APP_GET_VERSION,
  IPC_CHANNELS.APP_OPEN_HUB,
  IPC_CHANNELS.APP_CLOSE_HUB,
  IPC_CHANNELS.APP_TOGGLE_OVERLAY,
  IPC_CHANNELS.OVERLAY_SET_INTERACTIVE,
  IPC_CHANNELS.APP_CHECK_PERMISSIONS,
  IPC_CHANNELS.APP_REQUEST_PERMISSION,
  IPC_CHANNELS.APP_OPEN_PERMISSION_SETTINGS,
  IPC_CHANNELS.DICTATION_START,
  IPC_CHANNELS.DICTATION_STOP,
  IPC_CHANNELS.DICTATION_CANCEL,
  IPC_CHANNELS.DICTATION_TOGGLE,
  IPC_CHANNELS.AUDIO_DEVICES,
  IPC_CHANNELS.TRANSCRIPTS_LIST,
  IPC_CHANNELS.TRANSCRIPTS_GET,
  IPC_CHANNELS.TRANSCRIPTS_UPDATE,
  IPC_CHANNELS.TRANSCRIPTS_DELETE,
  IPC_CHANNELS.TRANSCRIPTS_CLEAR,
  IPC_CHANNELS.TRANSCRIPTS_COPY,
  IPC_CHANNELS.TRANSCRIPTS_EXPORT,
  IPC_CHANNELS.TRANSCRIPTS_STATS,
  IPC_CHANNELS.CALLS_LIST,
  IPC_CHANNELS.CALLS_GET,
  IPC_CHANNELS.CALLS_START,
  IPC_CHANNELS.CALLS_STOP,
  IPC_CHANNELS.CALLS_UPDATE,
  IPC_CHANNELS.CALLS_DELETE,
  IPC_CHANNELS.CALLS_EXPORT,
  IPC_CHANNELS.CALLS_GET_TRANSCRIPT,
  IPC_CHANNELS.CALLS_SUMMARIZE,
  IPC_CHANNELS.CALLS_TRANSCRIBE_CHUNK,
  IPC_CHANNELS.STYLE_LIST,
  IPC_CHANNELS.STYLE_GET,
  IPC_CHANNELS.STYLE_UPDATE,
  IPC_CHANNELS.STYLE_SET_ACTIVE,
  IPC_CHANNELS.STYLE_RESOLVE_FOR_APP,
  IPC_CHANNELS.TRANSFORM_LIST_PRESETS,
  IPC_CHANNELS.TRANSFORM_ADD_PRESET,
  IPC_CHANNELS.TRANSFORM_UPDATE_PRESET,
  IPC_CHANNELS.TRANSFORM_DELETE_PRESET,
  IPC_CHANNELS.TRANSFORM_RUN,
  IPC_CHANNELS.KEYWORD_RULES_LIST,
  IPC_CHANNELS.KEYWORD_RULES_ADD,
  IPC_CHANNELS.KEYWORD_RULES_UPDATE,
  IPC_CHANNELS.KEYWORD_RULES_DELETE,
  IPC_CHANNELS.T3_NOTE_SEND,
  IPC_CHANNELS.DICTIONARY_LIST,
  IPC_CHANNELS.DICTIONARY_ADD,
  IPC_CHANNELS.DICTIONARY_UPDATE,
  IPC_CHANNELS.DICTIONARY_DELETE,
  IPC_CHANNELS.SNIPPETS_LIST,
  IPC_CHANNELS.SNIPPETS_ADD,
  IPC_CHANNELS.SNIPPETS_UPDATE,
  IPC_CHANNELS.SNIPPETS_DELETE,
  IPC_CHANNELS.SETTINGS_GET,
  IPC_CHANNELS.SETTINGS_UPDATE,
  IPC_CHANNELS.SETTINGS_RESET,
  IPC_CHANNELS.PROVIDER_TEST,
  IPC_CHANNELS.CONTEXT_ACTIVE_APP,
  IPC_CHANNELS.TEXT_INJECT,
  IPC_CHANNELS.INPUT_SET_TEST_MODE,
  IPC_CHANNELS.LOCAL_AI_TEST,
  IPC_CHANNELS.MODELS_GET_STATUS,
  IPC_CHANNELS.MODELS_ENSURE_DOWNLOAD,
]);

const VALID_SEND_CHANNELS = new Set<string>([IPC_CHANNELS.AUDIO_CHUNK]);

const VALID_EVENT_CHANNELS = new Set<string>([
  IPC_CHANNELS.EVENT_STATE_CHANGED,
  IPC_CHANNELS.EVENT_AUDIO_LEVEL,
  IPC_CHANNELS.EVENT_PARTIAL_TRANSCRIPT,
  IPC_CHANNELS.EVENT_TRANSCRIPT_CREATED,
  IPC_CHANNELS.EVENT_SETTINGS_CHANGED,
  IPC_CHANNELS.EVENT_ERROR,
  IPC_CHANNELS.EVENT_RECORDING_START,
  IPC_CHANNELS.EVENT_RECORDING_STOP,
  IPC_CHANNELS.EVENT_CALL_UPDATED,
  IPC_CHANNELS.EVENT_NATIVE_INPUT,
  IPC_CHANNELS.EVENT_MODELS_STATUS,
]);

const VALID_DICT_CATEGORIES = new Set<DictionaryCategory>([
  'general',
  'name',
  'technical',
  'acronym',
  'custom',
]);

const VALID_SNIPPET_MODES = new Set<SnippetMatchMode>(['exact', 'prefix', 'contains']);

const VALID_WRITING_STYLES = new Set<WritingStyle>([
  'natural',
  'formal',
  'casual',
  'concise',
  'technical',
  'email',
  'code',
]);

const VALID_STT_PROVIDERS = new Set<SttProvider>([
  'whisper-local',
  'openai',
  'groq',
  'deepgram',
  'custom',
]);

const VALID_LLM_PROVIDERS = new Set<string>([
  'none',
  'local',
  'openai',
  'anthropic',
  'groq',
  'ollama',
  'custom',
]);

const LOCAL_WHISPER_MODELS = new Set([
  'tiny',
  'tiny.en',
  'base',
  'base.en',
  'small',
  'small.en',
  'medium',
  'medium.en',
  'large',
  'large-v1',
  'large-v2',
  'large-v3',
]);

export interface WebShimStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface WebShimOptions {
  /** Base URL for the Open Flow backend API (defaults to env/localStorage/same-origin). */
  apiBaseUrl?: string;
  /** Optional proxy auth token sent via `X-Proxy-Token`. */
  proxyToken?: string;
  /** Optional sync namespace key sent via `X-Sync-Key` when backend sync is enabled. */
  syncKey?: string;
  /** Enable automatic background pull/push against `/api/sync`. */
  enableSync?: boolean;
  /** Custom `fetch` implementation (useful in tests). */
  fetchFn?: typeof fetch;
  /** Custom synchronous storage backend (defaults to `window.localStorage` with memory fallback). */
  storage?: WebShimStorage;
  /** Overwrite an already-installed `window.openflow` when calling `installWebShim`. */
  force?: boolean;
}

export type WebOpenFlowApi = WindowOpenFlowApi & {
  readonly isWebShim: true;
  dispose(): void;
};

function createMemoryStorage(): WebShimStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function createSafeStorage(preferred?: WebShimStorage): WebShimStorage {
  const fallback = createMemoryStorage();
  const primary =
    preferred ??
    (typeof window !== 'undefined' && window.localStorage ? window.localStorage : fallback);

  return {
    getItem(key: string): string | null {
      try {
        return primary.getItem(key);
      } catch {
        return fallback.getItem(key);
      }
    },
    setItem(key: string, value: string): void {
      try {
        primary.setItem(key, value);
      } catch {
        fallback.setItem(key, value);
      }
    },
    removeItem(key: string): void {
      try {
        primary.removeItem(key);
      } catch {
        fallback.removeItem(key);
      }
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function computeWebStreakDays(items: readonly TranscriptItem[], now = Date.now()): number {
  if (items.length === 0) return 0;
  const toKey = (ts: number): string => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const dayKeys = new Set<string>();
  for (const item of items) {
    if (Number.isFinite(item.createdAt) && item.createdAt > 0) {
      dayKeys.add(toKey(item.createdAt));
    }
  }
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  if (!dayKeys.has(toKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (dayKeys.has(toKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function detectBrowserPlatform(): NodeJS.Platform {
  if (typeof navigator === 'undefined') {
    return 'darwin';
  }
  const source = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`.toLowerCase();
  if (source.includes('win')) return 'win32';
  if (source.includes('linux')) return 'linux';
  return 'darwin';
}

function createDefaultSettings(): Settings {
  return {
    general: {
      launchAtLogin: false,
      showDockIcon: true,
      showInMenuBar: true,
      overlayPosition: 'bottom',
      notchStyle: 'pill',
      overlayAlwaysVisible: true,
      showMilestonePopups: true,
      soundEffects: true,
      theme: 'system',
    },
    hotkeys: {
      pushToTalk: 'Control',
      toggleDictation: 'DoubleControl',
      commandMode: '',
      cancelKey: 'Escape',
      mouseButton: '',
      mouseSendButton: '',
      keyboardPreset: 'mx-keys',
    },
    audio: {
      inputDeviceId: '',
      sampleRate: 16000,
      noiseSuppression: true,
      echoCancellation: true,
      autoGainControl: true,
      silenceTimeoutMs: 1500,
      minSpeechDurationMs: 250,
      muteSystemAudioWhileRecording: true,
    },
    transcription: {
      sttProvider: 'whisper-local',
      sttModel: '',
      language: 'auto',
      openaiApiKey: '',
      groqApiKey: '',
      deepgramApiKey: '',
      localWhisperModelPath: '',
      customEndpointUrl: '',
    },
    formatting: {
      enablePostProcessing: true,
      llmProvider: 'local' as unknown as LlmProvider,
      llmModel: '',
      anthropicApiKey: '',
      ollamaBaseUrl: 'http://127.0.0.1:11434',
      customLlmEndpointUrl: '',
      defaultStyle: 'natural',
      removeFillerWords: true,
      autoPunctuation: true,
      autoCapitalization: true,
      smartFormatting: true,
      appStyleOverrides: {},
      customPrompt: '',
      localAiKeywords: [],
      localAiTranslateTo: 'none',
    },
    privacy: {
      saveHistory: true,
      historyRetentionDays: 0,
      sendAnalytics: false,
    },
  };
}

function cloneSettings(settings: Settings): Settings {
  return JSON.parse(JSON.stringify(settings)) as Settings;
}

function normalizeTheme(value: unknown, fallback: ThemePreference): ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark' ? value : fallback;
}

function normalizeWritingStyle(value: unknown, fallback: WritingStyle): WritingStyle {
  if (value === 'professional') return 'formal';
  return typeof value === 'string' && VALID_WRITING_STYLES.has(value as WritingStyle)
    ? (value as WritingStyle)
    : fallback;
}

function mergeSettingsWithPatch(base: Settings, rawPatch: unknown): Settings {
  const next = cloneSettings(base);
  if (!isRecord(rawPatch)) {
    return next;
  }

  const patch = rawPatch as DeepPartial<Settings> & Record<string, unknown>;

  if (isRecord(patch.general)) {
    const g = patch.general;
    if (typeof g.launchAtLogin === 'boolean') next.general.launchAtLogin = g.launchAtLogin;
    if (typeof g.showDockIcon === 'boolean') next.general.showDockIcon = g.showDockIcon;
    if (typeof g.showInMenuBar === 'boolean') next.general.showInMenuBar = g.showInMenuBar;
    if (
      g.overlayPosition === 'top' ||
      g.overlayPosition === 'bottom' ||
      g.overlayPosition === 'cursor'
    ) {
      next.general.overlayPosition = g.overlayPosition;
    }
    if (g.notchStyle === 'notch' || g.notchStyle === 'pill') {
      next.general.notchStyle = g.notchStyle;
    }
    if (typeof g.overlayAlwaysVisible === 'boolean') {
      next.general.overlayAlwaysVisible = g.overlayAlwaysVisible;
    }
    if (typeof g.showMilestonePopups === 'boolean') {
      next.general.showMilestonePopups = g.showMilestonePopups;
    }
    if (typeof g.soundEffects === 'boolean') next.general.soundEffects = g.soundEffects;
    if (g.theme !== undefined) next.general.theme = normalizeTheme(g.theme, next.general.theme);
  }
  if (typeof patch.theme === 'string') {
    next.general.theme = normalizeTheme(patch.theme, next.general.theme);
  }

  if (isRecord(patch.hotkeys)) {
    const h = patch.hotkeys;
    if (typeof h.pushToTalk === 'string') next.hotkeys.pushToTalk = h.pushToTalk;
    if (typeof h.toggleDictation === 'string') next.hotkeys.toggleDictation = h.toggleDictation;
    if (typeof h.commandMode === 'string') next.hotkeys.commandMode = h.commandMode;
    if (typeof h.cancelKey === 'string') next.hotkeys.cancelKey = h.cancelKey;
    if (typeof h.mouseButton === 'string') next.hotkeys.mouseButton = h.mouseButton;
    if (typeof h.mouseSendButton === 'string') next.hotkeys.mouseSendButton = h.mouseSendButton;
    if (
      h.keyboardPreset === 'macbook' ||
      h.keyboardPreset === 'mx-keys' ||
      h.keyboardPreset === 'custom'
    ) {
      next.hotkeys.keyboardPreset = h.keyboardPreset;
    }
    if (typeof h.callRecording === 'string') next.hotkeys.callRecording = h.callRecording;
    if (typeof h.transformSelection === 'string') {
      next.hotkeys.transformSelection = h.transformSelection;
    }
    if (typeof h.quickT3Note === 'string') next.hotkeys.quickT3Note = h.quickT3Note;
  } else if (typeof patch.hotkey === 'string' && patch.hotkey.trim()) {
    if (patch.hotkeyMode === 'toggle' || patch.activationMode === 'hands-free') {
      next.hotkeys.toggleDictation = patch.hotkey.trim();
    } else {
      next.hotkeys.pushToTalk = patch.hotkey.trim();
    }
  }

  if (isRecord(patch.audio)) {
    const a = patch.audio;
    if (typeof a.inputDeviceId === 'string') next.audio.inputDeviceId = a.inputDeviceId;
    if (typeof a.inputDeviceLabel === 'string') next.audio.inputDeviceLabel = a.inputDeviceLabel;
    if (a.sampleRate === 16000 || a.sampleRate === 44100 || a.sampleRate === 48000) {
      next.audio.sampleRate = a.sampleRate;
    }
    if (typeof a.noiseSuppression === 'boolean') next.audio.noiseSuppression = a.noiseSuppression;
    if (typeof a.echoCancellation === 'boolean') next.audio.echoCancellation = a.echoCancellation;
    if (typeof a.autoGainControl === 'boolean') next.audio.autoGainControl = a.autoGainControl;
    if (typeof a.silenceTimeoutMs === 'number' && Number.isFinite(a.silenceTimeoutMs)) {
      next.audio.silenceTimeoutMs = Math.max(0, a.silenceTimeoutMs);
    }
    if (typeof a.minSpeechDurationMs === 'number' && Number.isFinite(a.minSpeechDurationMs)) {
      next.audio.minSpeechDurationMs = Math.max(0, a.minSpeechDurationMs);
    }
    if (typeof a.muteSystemAudioWhileRecording === 'boolean') {
      next.audio.muteSystemAudioWhileRecording = a.muteSystemAudioWhileRecording;
    }
  }

  if (isRecord(patch.transcription)) {
    const t = patch.transcription;
    if (typeof t.sttProvider === 'string' && VALID_STT_PROVIDERS.has(t.sttProvider as SttProvider)) {
      next.transcription.sttProvider = t.sttProvider as SttProvider;
    }
    if (typeof t.sttModel === 'string') next.transcription.sttModel = t.sttModel;
    if (typeof t.language === 'string') next.transcription.language = t.language;
    if (typeof t.openaiApiKey === 'string') next.transcription.openaiApiKey = t.openaiApiKey;
    if (typeof t.groqApiKey === 'string') next.transcription.groqApiKey = t.groqApiKey;
    if (typeof t.deepgramApiKey === 'string') next.transcription.deepgramApiKey = t.deepgramApiKey;
    if (typeof t.localWhisperModelPath === 'string') {
      next.transcription.localWhisperModelPath = t.localWhisperModelPath;
    }
    if (typeof t.customEndpointUrl === 'string') {
      next.transcription.customEndpointUrl = t.customEndpointUrl;
    }
  } else {
    const flatProvider = patch.provider ?? patch.transcriptionProvider;
    if (
      typeof flatProvider === 'string' &&
      VALID_STT_PROVIDERS.has(flatProvider as SttProvider)
    ) {
      next.transcription.sttProvider = flatProvider as SttProvider;
    }
    if (typeof patch.openaiApiKey === 'string') {
      next.transcription.openaiApiKey = patch.openaiApiKey;
    }
    if (typeof patch.groqApiKey === 'string') {
      next.transcription.groqApiKey = patch.groqApiKey;
    }
    if (typeof patch.deepgramApiKey === 'string') {
      next.transcription.deepgramApiKey = patch.deepgramApiKey;
    }
  }

  if (isRecord(patch.formatting)) {
    const f = patch.formatting;
    if (typeof f.enablePostProcessing === 'boolean') {
      next.formatting.enablePostProcessing = f.enablePostProcessing;
    }
    if (typeof f.llmProvider === 'string' && VALID_LLM_PROVIDERS.has(f.llmProvider as LlmProvider)) {
      next.formatting.llmProvider = f.llmProvider as LlmProvider;
    }
    if (typeof f.llmModel === 'string') next.formatting.llmModel = f.llmModel;
    if (typeof f.anthropicApiKey === 'string') next.formatting.anthropicApiKey = f.anthropicApiKey;
    if (typeof f.ollamaBaseUrl === 'string') next.formatting.ollamaBaseUrl = f.ollamaBaseUrl;
    if (typeof f.customLlmEndpointUrl === 'string') {
      next.formatting.customLlmEndpointUrl = f.customLlmEndpointUrl;
    }
    if (f.defaultStyle !== undefined) {
      next.formatting.defaultStyle = normalizeWritingStyle(
        f.defaultStyle,
        next.formatting.defaultStyle,
      );
    }
    if (typeof f.removeFillerWords === 'boolean') {
      next.formatting.removeFillerWords = f.removeFillerWords;
    }
    if (typeof f.autoPunctuation === 'boolean') next.formatting.autoPunctuation = f.autoPunctuation;
    if (typeof f.autoCapitalization === 'boolean') {
      next.formatting.autoCapitalization = f.autoCapitalization;
    }
    if (typeof f.smartFormatting === 'boolean') next.formatting.smartFormatting = f.smartFormatting;
    if (isRecord(f.appStyleOverrides)) {
      const overrides: Record<string, WritingStyle> = {};
      for (const [k, v] of Object.entries(f.appStyleOverrides)) {
        if (typeof v === 'string' && VALID_WRITING_STYLES.has(v as WritingStyle)) {
          overrides[k] = v as WritingStyle;
        }
      }
      next.formatting.appStyleOverrides = overrides;
    }
    if (typeof f.customPrompt === 'string') next.formatting.customPrompt = f.customPrompt;
    if (typeof f.activeStyleCategory === 'string') {
      next.formatting.activeStyleCategory = f.activeStyleCategory as typeof next.formatting.activeStyleCategory;
    }
    if (typeof f.autoSwitchStyleByApp === 'boolean') {
      next.formatting.autoSwitchStyleByApp = f.autoSwitchStyleByApp;
    }
    if (Array.isArray(f.localAiKeywords)) {
      next.formatting.localAiKeywords = f.localAiKeywords
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean);
    }
    if (typeof f.localAiTranslateTo === 'string') {
      next.formatting.localAiTranslateTo = f.localAiTranslateTo.trim() || 'none';
    }
  } else {
    if (patch.tone !== undefined) {
      if (patch.tone === 'custom') {
        next.formatting.defaultStyle = 'natural';
      } else {
        next.formatting.defaultStyle = normalizeWritingStyle(
          patch.tone,
          next.formatting.defaultStyle,
        );
      }
    }
    if (typeof patch.customTonePrompt === 'string') {
      next.formatting.customPrompt = patch.customTonePrompt;
    } else if (typeof patch.customPrompt === 'string') {
      next.formatting.customPrompt = patch.customPrompt;
    }
  }

  if (isRecord(patch.privacy)) {
    const p = patch.privacy;
    if (typeof p.saveHistory === 'boolean') next.privacy.saveHistory = p.saveHistory;
    if (typeof p.historyRetentionDays === 'number' && Number.isFinite(p.historyRetentionDays)) {
      next.privacy.historyRetentionDays = Math.max(0, Math.round(p.historyRetentionDays));
    }
    if (typeof p.sendAnalytics === 'boolean') next.privacy.sendAnalytics = p.sendAnalytics;
  } else if (typeof patch.saveHistory === 'boolean') {
    next.privacy.saveHistory = patch.saveHistory;
  }

  if (isRecord(patch.styles)) {
    const incomingStyles = patch.styles as unknown as Record<string, unknown>;
    const currentStyles = (next.styles ?? {}) as unknown as Record<string, unknown>;
    const mergedProfiles =
      isRecord(incomingStyles.profiles)
        ? {
            ...(isRecord(currentStyles.profiles) ? currentStyles.profiles : {}),
            ...incomingStyles.profiles,
          }
        : currentStyles.profiles;
    next.styles = {
      ...currentStyles,
      ...incomingStyles,
      ...(mergedProfiles ? { profiles: mergedProfiles } : {}),
    } as Settings['styles'];
  }

  if (isRecord(patch.calls)) {
    next.calls = {
      ...(next.calls ?? {}),
      ...(patch.calls as Record<string, unknown>),
    } as Settings['calls'];
  }

  if (isRecord(patch.transforms)) {
    next.transforms = {
      ...(next.transforms ?? {}),
      ...(patch.transforms as Record<string, unknown>),
    } as Settings['transforms'];
  }

  if (isRecord(patch.t3)) {
    next.t3 = {
      ...(next.t3 ?? {}),
      ...(patch.t3 as Record<string, unknown>),
    } as Settings['t3'];
  }

  if (isRecord(patch.onboarding)) {
    const incomingOnboarding = patch.onboarding as Record<string, unknown>;
    const currentOnboarding = (next.onboarding ?? {}) as Record<string, unknown>;
    const mergedAccount = isRecord(incomingOnboarding.account)
      ? {
          ...(isRecord(currentOnboarding.account) ? currentOnboarding.account : {}),
          ...incomingOnboarding.account,
        }
      : incomingOnboarding.account === null
        ? null
        : currentOnboarding.account;
    next.onboarding = {
      ...currentOnboarding,
      ...incomingOnboarding,
      ...(mergedAccount !== undefined ? { account: mergedAccount } : {}),
    } as Settings['onboarding'];
  }

  return next;
}

function normalizeDictionaryEntry(raw: unknown): DictionaryEntry | null {
  if (!isRecord(raw)) return null;
  const rawPhrase =
    typeof raw.phrase === 'string'
      ? raw.phrase
      : typeof raw.word === 'string'
        ? raw.word
        : typeof raw.term === 'string'
          ? raw.term
          : '';
  const phrase = rawPhrase.trim();
  if (!phrase) return null;

  const replacement =
    typeof raw.replacement === 'string' && raw.replacement.trim().length > 0
      ? raw.replacement.trim()
      : null;

  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  const category =
    typeof raw.category === 'string' && VALID_DICT_CATEGORIES.has(raw.category as DictionaryCategory)
      ? (raw.category as DictionaryCategory)
      : 'general';

  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('dict'),
    phrase,
    replacement,
    aliases,
    caseSensitive: typeof raw.caseSensitive === 'boolean' ? raw.caseSensitive : false,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    category,
    usageCount:
      typeof raw.usageCount === 'number' && Number.isFinite(raw.usageCount)
        ? Math.max(0, Math.round(raw.usageCount))
        : 0,
    createdAt,
    updatedAt,
  };
}

function normalizeSnippetEntry(raw: unknown): SnippetEntry | null {
  if (!isRecord(raw)) return null;
  const rawTrigger =
    typeof raw.trigger === 'string'
      ? raw.trigger
      : typeof raw.phrase === 'string'
        ? raw.phrase
        : '';
  const trigger = rawTrigger.trim();

  const expansion =
    typeof raw.expansion === 'string'
      ? raw.expansion
      : typeof raw.content === 'string'
        ? raw.content
        : typeof raw.replacement === 'string'
          ? raw.replacement
          : '';

  if (!trigger || expansion.trim().length === 0) return null;

  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  const matchMode =
    typeof raw.matchMode === 'string' && VALID_SNIPPET_MODES.has(raw.matchMode as SnippetMatchMode)
      ? (raw.matchMode as SnippetMatchMode)
      : 'exact';

  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('snip'),
    trigger,
    expansion,
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    aliases,
    matchMode,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    usageCount:
      typeof raw.usageCount === 'number' && Number.isFinite(raw.usageCount)
        ? Math.max(0, Math.round(raw.usageCount))
        : 0,
    createdAt,
    updatedAt,
  };
}

function normalizeTranscriptItem(raw: unknown): TranscriptItem | null {
  if (!isRecord(raw)) return null;
  const rawText = typeof raw.rawText === 'string' ? raw.rawText : '';
  const formattedText =
    typeof raw.formattedText === 'string'
      ? raw.formattedText
      : typeof raw.text === 'string'
        ? raw.text
        : rawText;

  const durationMs =
    typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs)
      ? Math.max(0, Math.round(raw.durationMs))
      : 0;
  const wordCount =
    typeof raw.wordCount === 'number' && Number.isFinite(raw.wordCount)
      ? Math.max(0, Math.round(raw.wordCount))
      : countWords(formattedText || rawText);
  const wpm =
    typeof raw.wpm === 'number' && Number.isFinite(raw.wpm)
      ? Math.max(0, Math.round(raw.wpm))
      : durationMs > 0
        ? Math.round(wordCount / (durationMs / 60_000))
        : 0;

  const sttProvider =
    typeof raw.sttProvider === 'string' && VALID_STT_PROVIDERS.has(raw.sttProvider as SttProvider)
      ? (raw.sttProvider as SttProvider)
      : 'openai';
  const llmProvider =
    typeof raw.llmProvider === 'string' && VALID_LLM_PROVIDERS.has(raw.llmProvider as LlmProvider)
      ? (raw.llmProvider as LlmProvider)
      : null;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('tr'),
    rawText,
    formattedText,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now(),
    durationMs,
    wordCount,
    wpm,
    language: typeof raw.language === 'string' && raw.language.trim() ? raw.language.trim() : 'en',
    appName: typeof raw.appName === 'string' ? raw.appName : null,
    appBundleId: typeof raw.appBundleId === 'string' ? raw.appBundleId : null,
    windowTitle: typeof raw.windowTitle === 'string' ? raw.windowTitle : null,
    style: normalizeWritingStyle(raw.style, 'natural'),
    sttProvider,
    sttModel: typeof raw.sttModel === 'string' ? raw.sttModel : 'whisper-1',
    llmProvider,
    llmModel: typeof raw.llmModel === 'string' ? raw.llmModel : null,
    appliedDictionaryIds: Array.isArray(raw.appliedDictionaryIds)
      ? raw.appliedDictionaryIds.filter((v): v is string => typeof v === 'string')
      : [],
    appliedSnippetIds: Array.isArray(raw.appliedSnippetIds)
      ? raw.appliedSnippetIds.filter((v): v is string => typeof v === 'string')
      : [],
    injected: typeof raw.injected === 'boolean' ? raw.injected : false,
    error: typeof raw.error === 'string' ? raw.error : null,
  };
}

function resolveApiBaseUrl(options: WebShimOptions, storage: WebShimStorage): string {
  const globalApiUrl = (
    globalThis as typeof globalThis & { __OPENFLOW_API_URL__?: string }
  ).__OPENFLOW_API_URL__;

  let viteApiUrl = '';
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    viteApiUrl = env?.VITE_OPENFLOW_API_URL ?? env?.VITE_API_URL ?? '';
  } catch {
    viteApiUrl = '';
  }

  const storedApiUrl = storage.getItem(STORAGE_KEYS.API_BASE_URL) ?? '';
  const explicit = (options.apiBaseUrl ?? globalApiUrl ?? viteApiUrl ?? storedApiUrl).trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && window.location) {
    const { hostname, port } = window.location;
    if ((hostname === 'localhost' || hostname === '127.0.0.1') && port === '5173') {
      return 'http://localhost:3001';
    }
  }

  return '';
}

function resolveOptionalToken(
  explicit: string | undefined,
  envKey: string,
  storageKey: string,
  storage: WebShimStorage,
): string {
  if (typeof explicit === 'string' && explicit.trim()) {
    return explicit.trim();
  }
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const fromEnv = env?.[envKey];
    if (typeof fromEnv === 'string' && fromEnv.trim()) {
      return fromEnv.trim();
    }
  } catch {
    // Ignore when import.meta.env is unavailable.
  }
  return (storage.getItem(storageKey) ?? '').trim();
}

function chunkDataToUint8Array(data: AudioChunk['data']): Uint8Array {
  if (data instanceof Uint8Array) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

function concatUint8Arrays(arrays: readonly Uint8Array[]): Uint8Array {
  let totalLength = 0;
  for (const arr of arrays) {
    totalLength += arr.byteLength;
  }
  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.byteLength;
  }
  return out;
}

function isWavBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  );
}

function encodePcmS16LeBytesToWavBlob(
  pcmBytes: Uint8Array,
  sampleRate: number,
  channels: number,
): Blob {
  const safeRate = Math.max(8000, Math.round(sampleRate || 16000));
  const safeChannels = Math.max(1, Math.round(channels || 1));
  const bitsPerSample = 16;
  const blockAlign = safeChannels * (bitsPerSample / 8);
  const byteRate = safeRate * blockAlign;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, safeChannels, true);
  view.setUint32(24, safeRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, pcmBytes.byteLength, true);

  const pcmCopy = new Uint8Array(pcmBytes.byteLength);
  pcmCopy.set(pcmBytes);
  return new Blob([header, pcmCopy], { type: 'audio/wav' });
}

function chunksToAudioBlob(chunks: readonly AudioChunk[]): {
  blob: Blob;
  filename: string;
  durationMs: number;
} | null {
  if (chunks.length === 0) {
    return null;
  }

  const byteParts = chunks.map((chunk) => chunkDataToUint8Array(chunk.data));
  const combined = concatUint8Arrays(byteParts);
  if (combined.byteLength === 0) {
    return null;
  }

  const first = chunks[0]!;
  const durationMs = chunks.reduce((sum, c) => sum + (Number.isFinite(c.durationMs) ? c.durationMs : 0), 0);
  const sampleRate = first.sampleRate || 16000;
  const channels = first.channels || 1;

  if (first.format === 'opus') {
    const copy = new Uint8Array(combined.byteLength);
    copy.set(combined);
    return {
      blob: new Blob([copy], { type: 'audio/ogg' }),
      filename: 'dictation.ogg',
      durationMs,
    };
  }

  if (isWavBytes(combined)) {
    const copy = new Uint8Array(combined.byteLength);
    copy.set(combined);
    return {
      blob: new Blob([copy], { type: 'audio/wav' }),
      filename: 'dictation.wav',
      durationMs,
    };
  }

  if (first.format === 'pcm_f32le') {
    const alignedLength = Math.floor(combined.byteLength / 4) * 4;
    const floatBuffer = new ArrayBuffer(alignedLength);
    new Uint8Array(floatBuffer).set(combined.subarray(0, alignedLength));
    const floats = new Float32Array(floatBuffer);
    return {
      blob: encodeWav(floats, sampleRate),
      filename: 'dictation.wav',
      durationMs,
    };
  }

  return {
    blob: encodePcmS16LeBytesToWavBlob(combined, sampleRate, channels),
    filename: 'dictation.wav',
    durationMs,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyLocalCleanupFallback(
  rawText: string,
  settings: Settings,
  dictionary: readonly DictionaryEntry[],
  snippets: readonly SnippetEntry[],
): {
  text: string;
  appliedDictionaryIds: string[];
  appliedSnippetIds: string[];
} {
  let result = rawText.trim();
  const appliedDictionaryIds: string[] = [];
  const appliedSnippetIds: string[] = [];

  if (!result) {
    return { text: '', appliedDictionaryIds, appliedSnippetIds };
  }

  if (settings.formatting.enablePostProcessing && settings.formatting.removeFillerWords) {
    result = result
      .replace(/(?<![A-Za-z0-9_'-])(?:u+h+|u+m+|e+r+m+|h+m+)(?![A-Za-z0-9_'-])(?:\s*,)?/gi, ' ')
      .replace(/\s+,/g, ',')
      .replace(/,\s*,+/g, ',')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  for (const snippet of snippets) {
    if (!snippet.enabled) continue;
    const candidates = [snippet.trigger, ...snippet.aliases].filter(Boolean);
    for (const candidate of candidates) {
      const normalizedUtterance = result.toLowerCase().trim();
      const normalizedTrigger = candidate.toLowerCase().trim();
      if (!normalizedTrigger) continue;

      if (snippet.matchMode === 'exact' && normalizedUtterance === normalizedTrigger) {
        result = snippet.expansion;
        appliedSnippetIds.push(snippet.id);
        break;
      }
      if (
        snippet.matchMode === 'prefix' &&
        (normalizedUtterance === normalizedTrigger ||
          normalizedUtterance.startsWith(`${normalizedTrigger} `))
      ) {
        const remainder = result.slice(candidate.length).trim();
        result = remainder ? `${snippet.expansion} ${remainder}` : snippet.expansion;
        appliedSnippetIds.push(snippet.id);
        break;
      }
      if (snippet.matchMode === 'contains') {
        const regex = new RegExp(`\\b${escapeRegExp(candidate)}\\b`, 'gi');
        if (regex.test(result)) {
          result = result.replace(regex, () => snippet.expansion);
          appliedSnippetIds.push(snippet.id);
          break;
        }
      }
    }
  }

  for (const entry of dictionary) {
    if (!entry.enabled) continue;
    const variants = [entry.replacement, ...entry.aliases, entry.phrase].filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0,
    );
    let matched = false;
    for (const variant of variants) {
      const flags = entry.caseSensitive ? 'g' : 'gi';
      const regex = new RegExp(`\\b${escapeRegExp(variant)}\\b`, flags);
      if (regex.test(result)) {
        result = result.replace(regex, () => entry.phrase);
        matched = true;
      }
    }
    if (matched) {
      appliedDictionaryIds.push(entry.id);
    }
  }

  if (settings.formatting.enablePostProcessing && settings.formatting.autoCapitalization && result) {
    result = result.charAt(0).toUpperCase() + result.slice(1);
  }

  return {
    text: result.trim(),
    appliedDictionaryIds,
    appliedSnippetIds,
  };
}

function runWebLocalAiTest(
  input: IpcInvokeMap[typeof IPC_CHANNELS.LOCAL_AI_TEST]['args'][0],
  settings: Settings,
): IpcInvokeMap[typeof IPC_CHANNELS.LOCAL_AI_TEST]['result'] {
  const startedAt = Date.now();
  const raw = typeof input?.text === 'string' ? input.text.trim() : '';
  if (!raw) {
    return {
      ok: true,
      output: '',
      engine: 'local-rules',
      model: 'local-rules-web',
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  }

  const style = (input?.style || settings.formatting.defaultStyle || 'natural').trim().toLowerCase();
  const rawKeywords = Array.isArray(input?.keywords)
    ? input.keywords
    : (settings.formatting.localAiKeywords ?? []);
  const keywords = rawKeywords
    .filter((kw): kw is string => typeof kw === 'string')
    .map((kw) => kw.trim())
    .filter(Boolean);

  let text = raw
    // Strip spoken filler interjections (um, uh, erm, hmm)
    .replace(/(?<![A-Za-z0-9_'-])(?:u+h+|u+m+|e+r+m+|h+m+)(?![A-Za-z0-9_'-])(?:\s*,)?/gi, ' ')
    // Strip filler pauses ("you know,", "i mean,")
    .replace(/(?:,\s*|\b)(?:you know|i mean)\b\s*,?/gi, ' ')
    // Tidy whitespace and punctuation spacing
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/,\s*,+/g, ',')
    .replace(/^[,;:\s]+/, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (!text) {
    text = raw;
  }

  // Capitalize sentence starts and standalone English "I"
  text = text
    .replace(/(^|[.!?]\s+)([a-z])/g, (_match, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`)
    .replace(/\bi(?=(?:'(?:m|ll|ve|d))?\b)/g, 'I');

  // Apply style-specific local formatting rules
  if (style === 'concise') {
    text = text
      .replace(/\b(?:actually|basically|literally|really|very|kind of|sort of|just)\s+/gi, '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    if (text) {
      text = text.charAt(0).toUpperCase() + text.slice(1);
    }
  } else if (style === 'formal' || style === 'professional') {
    const expansions: ReadonlyArray<readonly [RegExp, string]> = [
      [/\bcan't\b/gi, 'cannot'],
      [/\bwon't\b/gi, 'will not'],
      [/\bdon't\b/gi, 'do not'],
      [/\bdoesn't\b/gi, 'does not'],
      [/\bdidn't\b/gi, 'did not'],
      [/\bisn't\b/gi, 'is not'],
      [/\baren't\b/gi, 'are not'],
      [/\bwe're\b/gi, 'we are'],
      [/\bit's\b/gi, 'it is'],
      [/\bthat's\b/gi, 'that is'],
      [/\bI'm\b/g, 'I am'],
      [/\bgonna\b/gi, 'going to'],
      [/\bwanna\b/gi, 'want to'],
    ];
    for (const [pattern, replacement] of expansions) {
      text = text.replace(pattern, (match) =>
        match.charAt(0) === match.charAt(0).toUpperCase()
          ? replacement.charAt(0).toUpperCase() + replacement.slice(1)
          : replacement,
      );
    }
  } else if (style === 'bullets' || style === 'bullet-points') {
    const parts = text
      .split(/(?<=[.!?])\s+|\s*;\s*|\n+/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      text = parts
        .map((part) => `- ${part.charAt(0).toUpperCase()}${part.slice(1)}`)
        .join('\n');
    }
  }

  // Ensure ending punctuation for prose styles
  if (
    style !== 'code' &&
    style !== 'bullets' &&
    style !== 'bullet-points' &&
    text.length > 0 &&
    !/[.!?]$/.test(text)
  ) {
    if (style === 'casual' && countWords(text) <= 6) {
      // Casual short phrases stay relaxed without forced trailing period
    } else {
      text = `${text}.`;
    }
  }

  // Preserve exact canonical casing/spelling of every user keyword
  for (const kw of keywords) {
    const exactRegex = new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(kw)}(?![A-Za-z0-9_])`, 'gi');
    if (exactRegex.test(text)) {
      text = text.replace(exactRegex, () => kw);
    } else if (/[\s-]/.test(kw)) {
      const compact = kw.replace(/[\s-]+/g, '[\\s-]*');
      const fuzzyRegex = new RegExp(`(?<![A-Za-z0-9_])${compact}(?![A-Za-z0-9_])`, 'gi');
      if (fuzzyRegex.test(text)) {
        text = text.replace(fuzzyRegex, () => kw);
      }
    }
  }

  if (style === 'email' && text && !/^(?:hi|hello|hey|dear)\b/i.test(text)) {
    text = `Hi,\n\n${text}\n\nBest,`;
  }

  const translateTo = (input?.translateTo ?? settings.formatting.localAiTranslateTo ?? 'none')
    .trim()
    .toLowerCase();
  if (translateTo && translateTo !== 'none' && translateTo !== 'auto') {
    // Web mode has no native llama binary; keep cleaned text with preserved keywords intact.
    text = text.trim();
  }

  return {
    ok: true,
    output: text,
    engine: 'local-rules',
    model: 'local-rules-web',
    latencyMs: Math.max(1, Date.now() - startedAt),
  };
}

function buildVocabularyPrompt(dictionary: readonly DictionaryEntry[]): string | undefined {
  const canonicals = Array.from(
    new Set(
      dictionary
        .filter((entry) => entry.enabled)
        .map((entry) => entry.phrase.trim())
        .filter(Boolean),
    ),
  ).slice(0, 30);

  if (canonicals.length === 0) {
    return undefined;
  }
  return `Vocabulary: ${canonicals.join(', ')}`.slice(0, 800);
}

function resolveBackendSttProvider(settings: Settings): 'openai' | 'groq' | 'deepgram' | undefined {
  const configured = settings.transcription.sttProvider;
  if (configured === 'openai' || configured === 'groq' || configured === 'deepgram') {
    return configured;
  }
  if (settings.transcription.groqApiKey.trim()) return 'groq';
  if (settings.transcription.openaiApiKey.trim()) return 'openai';
  if (settings.transcription.deepgramApiKey.trim()) return 'deepgram';
  return undefined;
}

function resolveBackendSttModel(
  settings: Settings,
  provider: 'openai' | 'groq' | 'deepgram' | undefined,
): string | undefined {
  const model = settings.transcription.sttModel.trim();
  if (!model) return undefined;
  if (LOCAL_WHISPER_MODELS.has(model.toLowerCase())) {
    return undefined;
  }
  if (provider === 'openai' && model.includes('large-v3')) {
    return undefined;
  }
  return model;
}

function mapWritingStyleToCleanupTone(style: WritingStyle): {
  tone: string;
  extraInstruction?: string;
} {
  switch (style) {
    case 'natural':
      return { tone: 'default' };
    case 'technical':
      return {
        tone: 'default',
        extraInstruction: 'Preserve technical identifiers, API names, and exact code casing.',
      };
    case 'casual':
    case 'formal':
    case 'concise':
    case 'code':
    case 'email':
      return { tone: style };
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback.
    }
  }

  if (typeof document !== 'undefined' && document.body) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      document.body.removeChild(textarea);
    }
  }

  return false;
}

function mapBrowserPermissionStatus(state: PermissionState | 'unknown'): PermissionStatus {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  if (state === 'prompt') return 'not-determined';
  return 'unknown';
}

function mapErrorCode(status: number | undefined, fallback: AppError['code']): AppError['code'] {
  if (status === 401 || status === 403) return 'INVALID_CONFIG';
  if (status !== undefined && status >= 500) return 'NETWORK_ERROR';
  return fallback;
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: { message?: string }; message?: string };
    if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
      return data.error.message.trim();
    }
    if (typeof data?.message === 'string' && data.message.trim()) {
      return data.message.trim();
    }
  } catch {
    // Ignore JSON parse failures on error responses.
  }
  return `${fallback} (HTTP ${response.status})`;
}

/**
 * Returns true when running inside an Electron renderer process.
 */
export function isElectronEnvironment(): boolean {
  if (typeof process !== 'undefined' && Boolean(process.versions?.electron)) {
    return true;
  }
  if (typeof navigator !== 'undefined' && /\bElectron\b/i.test(navigator.userAgent ?? '')) {
    return true;
  }
  return false;
}

/**
 * Creates a browser-compatible `WindowOpenFlowApi` implementation backed by
 * `localStorage`, WebAudio `AudioRecorder`, and Open Flow HTTP backend endpoints.
 */
export function createWebOpenFlowApi(options: WebShimOptions = {}): WebOpenFlowApi {
  const storage = createSafeStorage(options.storage);
  const apiBaseUrl = resolveApiBaseUrl(options, storage);
  const proxyToken = resolveOptionalToken(
    options.proxyToken,
    'VITE_OPENFLOW_PROXY_TOKEN',
    STORAGE_KEYS.PROXY_TOKEN,
    storage,
  );
  const syncKey = resolveOptionalToken(
    options.syncKey,
    'VITE_OPENFLOW_SYNC_KEY',
    STORAGE_KEYS.SYNC_KEY,
    storage,
  );
  const syncEnabled = options.enableSync ?? syncKey.length > 0;
  const fetchImpl = options.fetchFn ?? globalThis.fetch.bind(globalThis);

  const eventListeners = new Map<IpcEventChannel, Set<(payload: unknown) => void>>();
  const webCalls = new Map<string, CallRecording>();
  let micPermissionCache: PermissionStatus | null = null;
  let overlayVisible = true;
  let disposed = false;

  let activeRecorder: AudioRecorder | null = null;
  let manualChunks: AudioChunk[] = [];
  let recordingStartedAt: number | null = null;
  let activeSessionId = 0;
  let activeFetchController: AbortController | null = null;
  let activeRecorderCleanup: (() => void) | null = null;

  const broadcastChannel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(BROADCAST_CHANNEL_NAME)
      : null;

  let appState: AppState = {
    status: 'idle',
    mode: 'toggle',
    isRecording: false,
    isProcessing: false,
    partialTranscript: '',
    audioLevel: 0,
    activeApp: null,
    permissions: {
      microphone: 'unknown',
      accessibility: 'unknown',
    },
    lastTranscript: null,
    lastOutcome: null,
    error: null,
    updatedAt: Date.now(),
  };

  function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...(extra ?? {}) };
    if (proxyToken) {
      headers['X-Proxy-Token'] = proxyToken;
    }
    return headers;
  }

  function emitLocalEvent<C extends IpcEventChannel>(
    channel: C,
    payload: IpcEventMap[C],
    propagate = true,
  ): void {
    const listeners = eventListeners.get(channel);
    if (listeners) {
      for (const listener of Array.from(listeners)) {
        try {
          listener(payload);
        } catch {
          // Isolate listener failures from the event bus.
        }
      }
    }
    if (propagate && broadcastChannel) {
      try {
        broadcastChannel.postMessage({ type: 'ipc-event', channel, payload });
      } catch {
        // Ignore non-cloneable payloads or closed channel errors.
      }
    }
  }

  function updateAppState(patch: Partial<AppState>, propagate = true): AppState {
    appState = {
      ...appState,
      ...patch,
      updatedAt: Date.now(),
    };
    emitLocalEvent(IPC_CHANNELS.EVENT_STATE_CHANGED, { ...appState }, propagate);
    return { ...appState };
  }

  function readJsonArray<T>(key: string, normalize: (raw: unknown) => T | null): T[] {
    const raw = storage.getItem(key);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalize).filter((item): item is T => item !== null);
    } catch {
      return [];
    }
  }

  function writeJsonArray<T>(key: string, items: T[]): void {
    storage.setItem(key, JSON.stringify(items));
  }

  function loadSettings(): Settings {
    let base = createDefaultSettings();

    const hubTheme = storage.getItem(STORAGE_KEYS.HUB_THEME);
    if (hubTheme) {
      base.general.theme = normalizeTheme(hubTheme, base.general.theme);
    }

    const legacyRaw = storage.getItem(STORAGE_KEYS.LEGACY_SETTINGS);
    if (legacyRaw) {
      try {
        base = mergeSettingsWithPatch(base, JSON.parse(legacyRaw));
      } catch {
        // Ignore malformed legacy settings.
      }
    }

    const canonicalRaw = storage.getItem(STORAGE_KEYS.SETTINGS);
    if (canonicalRaw) {
      try {
        base = mergeSettingsWithPatch(base, JSON.parse(canonicalRaw));
      } catch {
        // Ignore malformed canonical settings.
      }
    }

    return base;
  }

  function persistSettings(next: Settings): void {
    storage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
    storage.setItem(STORAGE_KEYS.HUB_THEME, next.general.theme);
  }

  function loadDictionary(): DictionaryEntry[] {
    return readJsonArray(STORAGE_KEYS.DICTIONARY, normalizeDictionaryEntry);
  }

  function saveDictionary(entries: DictionaryEntry[]): void {
    writeJsonArray(STORAGE_KEYS.DICTIONARY, entries);
  }

  function loadSnippets(): SnippetEntry[] {
    return readJsonArray(STORAGE_KEYS.SNIPPETS, normalizeSnippetEntry);
  }

  function saveSnippets(entries: SnippetEntry[]): void {
    writeJsonArray(STORAGE_KEYS.SNIPPETS, entries);
  }

  function loadTranscripts(): TranscriptItem[] {
    const items = readJsonArray(STORAGE_KEYS.TRANSCRIPTS, normalizeTranscriptItem);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }

  function saveTranscripts(items: TranscriptItem[]): void {
    writeJsonArray(STORAGE_KEYS.TRANSCRIPTS, items);
  }

  async function pushSyncSnapshot(): Promise<void> {
    if (!syncEnabled || typeof fetchImpl !== 'function') return;
    try {
      const headers = buildAuthHeaders({
        'Content-Type': 'application/json',
        ...(syncKey ? { 'X-Sync-Key': syncKey } : {}),
      });
      const settings = loadSettings();
      const dictionary = loadDictionary().map((d) => d.phrase);
      const snippets = loadSnippets().map((s) => ({
        trigger: s.trigger,
        replacement: s.expansion,
      }));
      const history = loadTranscripts().slice(0, 500);
      await fetchImpl(`${apiBaseUrl}/api/sync`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ settings, dictionary, snippets, history }),
      });
    } catch {
      // Backend sync is best-effort in staging mode.
    }
  }

  async function pullSyncSnapshot(): Promise<void> {
    if (!syncEnabled || typeof fetchImpl !== 'function') return;
    try {
      const headers = buildAuthHeaders(syncKey ? { 'X-Sync-Key': syncKey } : undefined);
      const response = await fetchImpl(`${apiBaseUrl}/api/sync`, { method: 'GET', headers });
      if (!response.ok) return;
      const data = (await response.json()) as {
        settings?: unknown;
        history?: unknown[];
      };
      if (isRecord(data.settings) && Object.keys(data.settings).length > 0) {
        const merged = mergeSettingsWithPatch(loadSettings(), data.settings);
        persistSettings(merged);
        emitLocalEvent(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, merged);
      }
      if (Array.isArray(data.history) && data.history.length > 0 && loadTranscripts().length === 0) {
        const normalized = data.history
          .map(normalizeTranscriptItem)
          .filter((item): item is TranscriptItem => item !== null);
        if (normalized.length > 0) {
          saveTranscripts(normalized);
        }
      }
    } catch {
      // Ignore sync pull errors when offline.
    }
  }

  async function refreshPermissions(): Promise<PermissionsState> {
    const queried = await checkMicrophonePermission();
    let micStatus = mapBrowserPermissionStatus(queried);
    if (micStatus === 'unknown' && micPermissionCache) {
      micStatus = micPermissionCache;
    } else if (micStatus === 'granted') {
      micPermissionCache = 'granted';
    }

    const permissions: PermissionsState = {
      microphone: micStatus,
      accessibility: 'unknown',
    };
    appState = { ...appState, permissions };
    return { ...permissions };
  }

  function cleanupRecorderListeners(): void {
    if (activeRecorderCleanup) {
      activeRecorderCleanup();
      activeRecorderCleanup = null;
    }
  }

  async function startDictation(opts?: DictationStartOptions): Promise<void> {
    if (appState.isRecording || appState.isProcessing) {
      return;
    }

    const mode: DictationMode = opts?.mode ?? 'toggle';
    const settings = loadSettings();
    const sessionId = ++activeSessionId;

    manualChunks = [];
    recordingStartedAt = Date.now();

    if (isAudioRecordingSupported()) {
      const recorder = new AudioRecorder({
        format: 'wav',
        sampleRate: settings.audio.sampleRate,
        channelCount: 1,
        deviceId: settings.audio.inputDeviceId || undefined,
        echoCancellation: settings.audio.echoCancellation,
        noiseSuppression: settings.audio.noiseSuppression,
        autoGainControl: settings.audio.autoGainControl,
      });

      const unsubLevel = recorder.on('level', (lvl) => {
        if (sessionId !== activeSessionId || !appState.isRecording) return;
        appState.audioLevel = lvl.rms;
        emitLocalEvent(IPC_CHANNELS.EVENT_AUDIO_LEVEL, {
          level: lvl.rms,
          bands: lvl.bars,
          timestamp: lvl.timestamp,
        });
      });

      const unsubError = recorder.on('error', (recErr) => {
        if (sessionId !== activeSessionId) return;
        const appError: AppError = {
          code: recErr.code === 'PERMISSION_DENIED' ? 'PERMISSION_DENIED' : 'AUDIO_CAPTURE_FAILED',
          message: recErr.message,
          recoverable: true,
          timestamp: Date.now(),
        };
        cleanupRecorderListeners();
        activeRecorder = null;
        emitLocalEvent(IPC_CHANNELS.EVENT_ERROR, appError);
        updateAppState({
          status: 'error',
          isRecording: false,
          isProcessing: false,
          audioLevel: 0,
          error: appError,
        });
      });

      activeRecorderCleanup = () => {
        unsubLevel();
        unsubError();
      };
      activeRecorder = recorder;

      try {
        await recorder.start();
        if (sessionId !== activeSessionId) {
          await recorder.cancel().catch(() => undefined);
          cleanupRecorderListeners();
          activeRecorder = null;
          return;
        }
        micPermissionCache = 'granted';
      } catch (err) {
        cleanupRecorderListeners();
        activeRecorder = null;
        const code: AppError['code'] =
          isRecord(err) && err.code === 'PERMISSION_DENIED'
            ? 'PERMISSION_DENIED'
            : 'AUDIO_CAPTURE_FAILED';
        if (code === 'PERMISSION_DENIED') {
          micPermissionCache = 'denied';
        }
        const message = err instanceof Error ? err.message : 'Failed to access microphone.';
        const appError: AppError = {
          code,
          message,
          recoverable: true,
          timestamp: Date.now(),
        };
        emitLocalEvent(IPC_CHANNELS.EVENT_ERROR, appError);
        updateAppState({
          status: 'error',
          isRecording: false,
          isProcessing: false,
          audioLevel: 0,
          permissions: {
            ...appState.permissions,
            microphone: micPermissionCache ?? appState.permissions.microphone,
          },
          error: appError,
        });
        throw err;
      }
    }

    const permissions = await refreshPermissions();
    if (sessionId !== activeSessionId) return;

    updateAppState({
      status: 'listening',
      mode,
      isRecording: true,
      isProcessing: false,
      partialTranscript: '',
      audioLevel: 0,
      permissions,
      error: null,
    });
    emitLocalEvent(IPC_CHANNELS.EVENT_RECORDING_START, {
      mode,
      timestamp: recordingStartedAt,
    });
  }

  async function stopDictation(): Promise<TranscriptItem | null> {
    if (!appState.isRecording) {
      return null;
    }

    const sessionId = activeSessionId;
    const startedAt = recordingStartedAt ?? Date.now();
    const recorder = activeRecorder;
    const capturedManualChunks = manualChunks;

    activeRecorder = null;
    manualChunks = [];
    recordingStartedAt = null;

    let recordedAudio: AudioRecordingResult | null = null;
    if (recorder) {
      try {
        recordedAudio = await recorder.stop();
      } finally {
        cleanupRecorderListeners();
      }
    }

    if (sessionId !== activeSessionId) {
      return null;
    }

    emitLocalEvent(IPC_CHANNELS.EVENT_RECORDING_STOP, {
      reason: 'completed',
      timestamp: Date.now(),
    });
    updateAppState({
      status: 'processing',
      isRecording: false,
      isProcessing: true,
      audioLevel: 0,
    });

    const chunkBlobResult = recordedAudio ? null : chunksToAudioBlob(capturedManualChunks);
    const audioBlob = recordedAudio?.blob ?? chunkBlobResult?.blob ?? null;
    const filename = recordedAudio ? 'dictation.wav' : (chunkBlobResult?.filename ?? 'dictation.wav');
    const durationMs = Math.max(
      Date.now() - startedAt,
      recordedAudio?.durationMs ?? chunkBlobResult?.durationMs ?? 0,
    );

    if (!audioBlob || audioBlob.size === 0) {
      updateAppState({
        status: 'idle',
        isRecording: false,
        isProcessing: false,
        audioLevel: 0,
      });
      return null;
    }

    const fetchController = new AbortController();
    activeFetchController = fetchController;

    try {
      const settings = loadSettings();
      const dictionary = loadDictionary();
      const snippets = loadSnippets();

      const sttProvider = resolveBackendSttProvider(settings);
      const sttModel = resolveBackendSttModel(settings, sttProvider);
      const vocabPrompt = buildVocabularyPrompt(dictionary);

      const form = new FormData();
      form.append('file', audioBlob, filename);
      if (sttProvider) {
        form.append('provider', sttProvider);
      }
      if (sttModel) {
        form.append('model', sttModel);
      }
      if (settings.transcription.language && settings.transcription.language !== 'auto') {
        form.append('language', settings.transcription.language);
      }
      if (vocabPrompt) {
        form.append('prompt', vocabPrompt);
      }

      const transcribeHeaders = buildAuthHeaders();
      if (settings.transcription.openaiApiKey.trim()) {
        transcribeHeaders['X-OpenAI-API-Key'] = settings.transcription.openaiApiKey.trim();
      }
      if (settings.transcription.groqApiKey.trim()) {
        transcribeHeaders['X-Groq-API-Key'] = settings.transcription.groqApiKey.trim();
      }
      if (settings.transcription.deepgramApiKey.trim()) {
        transcribeHeaders['X-Deepgram-API-Key'] = settings.transcription.deepgramApiKey.trim();
      }

      const transcribeResponse = await fetchImpl(`${apiBaseUrl}/api/transcribe`, {
        method: 'POST',
        headers: transcribeHeaders,
        body: form,
        signal: fetchController.signal,
      });

      if (!transcribeResponse.ok) {
        const message = await parseErrorMessage(transcribeResponse, 'Transcription request failed');
        const errorCode = mapErrorCode(transcribeResponse.status, 'STT_FAILED');
        throw Object.assign(new Error(message), { code: errorCode });
      }

      const transcribeData = (await transcribeResponse.json()) as {
        text?: string;
        provider?: string;
        model?: string;
        language?: string | null;
        duration?: number | null;
      };

      if (sessionId !== activeSessionId) {
        return null;
      }

      const rawText = typeof transcribeData.text === 'string' ? transcribeData.text.trim() : '';
      let formattedText = rawText;
      let llmProviderUsed: LlmProvider | null = null;
      let llmModelUsed: string | null = null;
      let appliedDictionaryIds: string[] = [];
      let appliedSnippetIds: string[] = [];

      if (rawText && settings.formatting.enablePostProcessing) {
        const { tone, extraInstruction } = mapWritingStyleToCleanupTone(
          settings.formatting.defaultStyle,
        );
        const customPromptParts = [
          settings.formatting.customPrompt.trim(),
          extraInstruction ?? '',
        ].filter(Boolean);

        const cleanupProvider =
          settings.formatting.llmProvider === 'openai' ||
          settings.formatting.llmProvider === 'anthropic' ||
          settings.formatting.llmProvider === 'groq'
            ? settings.formatting.llmProvider
            : '';

        const cleanupHeaders = buildAuthHeaders({ 'Content-Type': 'application/json' });
        if (settings.transcription.openaiApiKey.trim()) {
          cleanupHeaders['X-OpenAI-API-Key'] = settings.transcription.openaiApiKey.trim();
        }
        if (settings.transcription.groqApiKey.trim()) {
          cleanupHeaders['X-Groq-API-Key'] = settings.transcription.groqApiKey.trim();
        }
        if (settings.formatting.anthropicApiKey.trim()) {
          cleanupHeaders['X-Anthropic-API-Key'] = settings.formatting.anthropicApiKey.trim();
        }

        const enabledDict = dictionary.filter((d) => d.enabled);
        const enabledSnippets = snippets.filter((s) => s.enabled);

        let backendCleanupSucceeded = false;
        try {
          const cleanupResponse = await fetchImpl(`${apiBaseUrl}/api/cleanup`, {
            method: 'POST',
            headers: cleanupHeaders,
            body: JSON.stringify({
              text: rawText,
              tone,
              language: settings.transcription.language,
              customPrompt: customPromptParts.join('\n'),
              removeFillers: settings.formatting.removeFillerWords,
              fixSelfCorrections: settings.formatting.smartFormatting,
              allowFallback: true,
              provider: cleanupProvider || undefined,
              model: settings.formatting.llmModel.trim() || undefined,
              dictionary: enabledDict.map((d) => d.phrase),
              snippets: enabledSnippets.map((s) => ({
                trigger: s.trigger,
                replacement: s.expansion,
              })),
            }),
            signal: fetchController.signal,
          });

          if (cleanupResponse.ok) {
            const cleanupData = (await cleanupResponse.json()) as {
              text?: string;
              provider?: string;
              model?: string | null;
            };
            if (typeof cleanupData.text === 'string' && cleanupData.text.trim()) {
              formattedText = cleanupData.text.trim();
              backendCleanupSucceeded = true;
              if (
                cleanupData.provider &&
                VALID_LLM_PROVIDERS.has(cleanupData.provider as LlmProvider)
              ) {
                llmProviderUsed = cleanupData.provider as LlmProvider;
              }
              llmModelUsed = cleanupData.model ?? null;
            }
          }
        } catch (cleanupErr) {
          if (cleanupErr instanceof Error && cleanupErr.name === 'AbortError') {
            throw cleanupErr;
          }
          // Fall back to deterministic local cleanup when /api/cleanup is unreachable.
        }

        if (!backendCleanupSucceeded || llmProviderUsed === null) {
          const fallback = applyLocalCleanupFallback(
            backendCleanupSucceeded ? formattedText : rawText,
            settings,
            dictionary,
            snippets,
          );
          if (!backendCleanupSucceeded) {
            formattedText = fallback.text || rawText;
          }
          appliedDictionaryIds = fallback.appliedDictionaryIds;
          appliedSnippetIds = fallback.appliedSnippetIds;
        }
      }

      if (sessionId !== activeSessionId) {
        return null;
      }

      const resolvedDurationMs =
        typeof transcribeData.duration === 'number' && transcribeData.duration > 0
          ? Math.round(transcribeData.duration * 1000)
          : durationMs;
      const wordCount = countWords(formattedText || rawText);
      const wpm =
        resolvedDurationMs > 0 ? Math.round(wordCount / (resolvedDurationMs / 60_000)) : 0;

      const resolvedSttProvider: SttProvider =
        typeof transcribeData.provider === 'string' &&
        VALID_STT_PROVIDERS.has(transcribeData.provider as SttProvider)
          ? (transcribeData.provider as SttProvider)
          : (sttProvider ?? settings.transcription.sttProvider);

      const transcriptItem: TranscriptItem = {
        id: generateId('tr'),
        rawText,
        formattedText,
        createdAt: Date.now(),
        durationMs: resolvedDurationMs,
        wordCount,
        wpm,
        language: transcribeData.language || settings.transcription.language || 'en',
        appName: null,
        appBundleId: null,
        windowTitle: typeof document !== 'undefined' && document.title ? document.title : null,
        style: settings.formatting.defaultStyle,
        sttProvider: resolvedSttProvider,
        sttModel: transcribeData.model || sttModel || 'whisper-1',
        llmProvider: llmProviderUsed,
        llmModel: llmModelUsed,
        appliedDictionaryIds,
        appliedSnippetIds,
        injected: false,
        error: null,
      };

      const existingTranscripts = loadTranscripts();
      const previousTotalWords = existingTranscripts.reduce((sum, item) => sum + item.wordCount, 0);
      const updatedTranscripts = [transcriptItem, ...existingTranscripts];
      if (settings.privacy.saveHistory) {
        saveTranscripts(updatedTranscripts);
        void pushSyncSnapshot();
      }

      let totalWords = 0;
      let totalDurationMs = 0;
      for (const item of updatedTranscripts) {
        totalWords += item.wordCount;
        totalDurationMs += item.durationMs;
      }
      const totalMinutes = totalDurationMs > 0 ? totalDurationMs / 60_000 : 0;
      const averageWpm = totalMinutes > 0 ? Math.round(totalWords / totalMinutes) : wpm;
      const streakDays = Math.max(
        1,
        computeWebStreakDays(updatedTranscripts, transcriptItem.createdAt),
      );

      const showMilestonePopups =
        settings.general.showMilestonePopups !== false && settings.privacy.saveHistory !== false;
      const milestoneUnlocked = showMilestonePopups
        ? detectNewlyUnlockedMilestone({
            previousTotalWords,
            newTotalWords: totalWords,
            sessionWpm: wpm,
            streakDays,
            sessionCount: updatedTranscripts.length,
          })
        : null;

      const lastOutcome: LastDictationOutcome = {
        text: formattedText || rawText,
        injected: false,
        reason: 'Ready to copy in web staging',
        wpm,
        wordCount,
        totalWords,
        averageWpm: averageWpm || wpm,
        streakDays,
        milestoneUnlocked,
        timestamp: transcriptItem.createdAt,
      };

      emitLocalEvent(IPC_CHANNELS.EVENT_TRANSCRIPT_CREATED, transcriptItem);
      updateAppState({
        status: 'idle',
        isRecording: false,
        isProcessing: false,
        partialTranscript: '',
        audioLevel: 0,
        lastTranscript: transcriptItem,
        lastOutcome,
        error: null,
      });

      return transcriptItem;
    } catch (err) {
      if (sessionId !== activeSessionId || (err instanceof Error && err.name === 'AbortError')) {
        return null;
      }

      const rawCode = isRecord(err) && typeof err.code === 'string' ? err.code : undefined;
      const code: AppError['code'] =
        rawCode === 'INVALID_CONFIG'
          ? 'INVALID_CONFIG'
          : err instanceof TypeError
            ? 'NETWORK_ERROR'
            : 'STT_FAILED';

      const appError: AppError = {
        code,
        message: err instanceof Error ? err.message : 'Transcription failed.',
        recoverable: true,
        timestamp: Date.now(),
      };
      emitLocalEvent(IPC_CHANNELS.EVENT_ERROR, appError);
      updateAppState({
        status: 'error',
        isRecording: false,
        isProcessing: false,
        audioLevel: 0,
        error: appError,
      });
      return null;
    } finally {
      if (activeFetchController === fetchController) {
        activeFetchController = null;
      }
    }
  }

  async function cancelDictation(): Promise<void> {
    if (!appState.isRecording && !appState.isProcessing) {
      return;
    }

    activeSessionId += 1;
    activeFetchController?.abort();
    activeFetchController = null;

    const recorder = activeRecorder;
    activeRecorder = null;
    manualChunks = [];
    recordingStartedAt = null;
    cleanupRecorderListeners();

    if (recorder) {
      await recorder.cancel().catch(() => undefined);
    }

    emitLocalEvent(IPC_CHANNELS.EVENT_RECORDING_STOP, {
      reason: 'cancelled',
      timestamp: Date.now(),
    });
    updateAppState({
      status: 'idle',
      isRecording: false,
      isProcessing: false,
      partialTranscript: '',
      audioLevel: 0,
      error: null,
    });
  }

  async function testProvider(input: ProviderTestInput): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      if (input.kind === 'stt' && input.provider === 'whisper-local') {
        return {
          ok: false,
          latencyMs: Date.now() - start,
          error: 'Local Whisper is unavailable in web staging. Use OpenAI, Groq, or Deepgram.',
        };
      }

      if (input.kind === 'llm' && (input.provider === 'none' || String(input.provider) === 'local')) {
        return { ok: true, latencyMs: Date.now() - start };
      }

      const apiKey = input.apiKey?.trim() ?? '';
      if (!apiKey) {
        try {
          const healthRes = await fetchImpl(`${apiBaseUrl}/api/health`, {
            headers: buildAuthHeaders(),
          });
          if (healthRes.ok) {
            const health = (await healthRes.json()) as {
              providers?: Record<string, boolean>;
            };
            if (health.providers?.[input.provider] === true) {
              return { ok: true, latencyMs: Date.now() - start };
            }
          }
        } catch {
          // Fall through to missing key error.
        }
        return { ok: false, latencyMs: Date.now() - start, error: 'API key is required.' };
      }

      if (input.provider === 'openai') {
        const res = await fetchImpl('https://api.openai.com/v1/models', {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `OpenAI returned HTTP ${res.status}.`,
        };
      }

      if (input.provider === 'groq') {
        const res = await fetchImpl('https://api.groq.com/openai/v1/models', {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Groq returned HTTP ${res.status}.`,
        };
      }

      if (input.provider === 'deepgram') {
        const res = await fetchImpl('https://api.deepgram.com/v1/projects', {
          method: 'GET',
          headers: { Authorization: `Token ${apiKey}` },
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Deepgram returned HTTP ${res.status}.`,
        };
      }

      if (input.provider === 'ollama') {
        const baseUrl = (input.baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
        const res = await fetchImpl(`${baseUrl}/api/tags`);
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Ollama returned HTTP ${res.status}.`,
        };
      }

      return { ok: true, latencyMs: Date.now() - start };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  function filterTranscripts(
    items: TranscriptItem[],
    filter?: TranscriptListFilter,
  ): TranscriptItem[] {
    let result = items;
    if (filter?.search && filter.search.trim()) {
      const needle = filter.search.trim().toLowerCase();
      result = result.filter((item) =>
        [
          item.formattedText,
          item.rawText,
          item.appName ?? '',
          item.windowTitle ?? '',
          item.language,
        ]
          .join('\n')
          .toLowerCase()
          .includes(needle),
      );
    }
    if (filter?.appName) {
      result = result.filter((item) => item.appName === filter.appName);
    }
    if (typeof filter?.fromTimestamp === 'number') {
      result = result.filter((item) => item.createdAt >= filter.fromTimestamp!);
    }
    if (typeof filter?.toTimestamp === 'number') {
      result = result.filter((item) => item.createdAt <= filter.toTimestamp!);
    }

    const offset =
      typeof filter?.offset === 'number' && filter.offset > 0 ? Math.floor(filter.offset) : 0;
    const limit =
      typeof filter?.limit === 'number' && filter.limit >= 0
        ? Math.floor(filter.limit)
        : undefined;

    return limit !== undefined ? result.slice(offset, offset + limit) : result.slice(offset);
  }

  async function invoke<C extends IpcInvokeChannel>(
    channel: C,
    ...args: IpcInvokeMap[C]['args']
  ): Promise<IpcInvokeMap[C]['result']> {
    if (typeof channel !== 'string' || !VALID_INVOKE_CHANNELS.has(channel)) {
      throw new Error(`Unauthorized IPC invoke channel: ${String(channel)}`);
    }

    switch (channel) {
      case IPC_CHANNELS.APP_GET_STATE: {
        const permissions = await refreshPermissions();
        return { ...appState, permissions } as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.APP_GET_VERSION:
        return APP_VERSION as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.APP_OPEN_HUB:
        if (typeof window !== 'undefined' && typeof window.focus === 'function') {
          window.focus();
        }
        return undefined as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.APP_CLOSE_HUB:
        return undefined as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.APP_TOGGLE_OVERLAY: {
        const [visible] = args as IpcInvokeMap[typeof IPC_CHANNELS.APP_TOGGLE_OVERLAY]['args'];
        overlayVisible = typeof visible === 'boolean' ? visible : !overlayVisible;
        return overlayVisible as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.OVERLAY_SET_INTERACTIVE:
        return undefined as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.APP_CHECK_PERMISSIONS: {
        const perms = await refreshPermissions();
        return perms as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.APP_REQUEST_PERMISSION: {
        const [kind] = args as IpcInvokeMap[typeof IPC_CHANNELS.APP_REQUEST_PERMISSION]['args'];
        if (kind === 'microphone' && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            for (const track of stream.getTracks()) {
              track.stop();
            }
            micPermissionCache = 'granted';
            updateAppState({
              permissions: { ...appState.permissions, microphone: 'granted' },
            });
            return true as IpcInvokeMap[C]['result'];
          } catch {
            micPermissionCache = 'denied';
            updateAppState({
              permissions: { ...appState.permissions, microphone: 'denied' },
            });
            return false as IpcInvokeMap[C]['result'];
          }
        }
        return false as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.APP_OPEN_PERMISSION_SETTINGS:
        return false as IpcInvokeMap[C]['result'];

      case IPC_CHANNELS.DICTATION_START: {
        const [opts] = args as IpcInvokeMap[typeof IPC_CHANNELS.DICTATION_START]['args'];
        await startDictation(opts);
        return undefined as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.DICTATION_STOP:
        return (await stopDictation()) as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.DICTATION_CANCEL:
        await cancelDictation();
        return undefined as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.DICTATION_TOGGLE: {
        const [opts] = args as IpcInvokeMap[typeof IPC_CHANNELS.DICTATION_TOGGLE]['args'];
        if (appState.isRecording) {
          await stopDictation();
        } else {
          await startDictation(opts);
        }
        return undefined as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.AUDIO_DEVICES: {
        try {
          const devices = await listAudioInputDevices();
          return devices.map(
            (d): AudioDevice => ({
              deviceId: d.deviceId,
              label: d.label,
              isDefault: d.isDefault,
            }),
          ) as IpcInvokeMap[C]['result'];
        } catch {
          return [] as AudioDevice[] as IpcInvokeMap[C]['result'];
        }
      }

      case IPC_CHANNELS.TRANSCRIPTS_LIST: {
        const [filter] = args as IpcInvokeMap[typeof IPC_CHANNELS.TRANSCRIPTS_LIST]['args'];
        return filterTranscripts(loadTranscripts(), filter) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.TRANSCRIPTS_GET: {
        const [id] = args as IpcInvokeMap[typeof IPC_CHANNELS.TRANSCRIPTS_GET]['args'];
        const found = loadTranscripts().find((item) => item.id === id) ?? null;
        return found as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.TRANSCRIPTS_UPDATE: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.TRANSCRIPTS_UPDATE]['args'];
        const current = loadTranscripts();
        const idx = current.findIndex((item) => item.id === input.id);
        if (idx === -1) {
          throw new Error(`Transcript not found: ${input.id}`);
        }
        const existing = current[idx]!;
        const updated: TranscriptItem = {
          ...existing,
          ...(typeof input.rawText === 'string' ? { rawText: input.rawText } : {}),
          ...(typeof input.formattedText === 'string'
            ? { formattedText: input.formattedText, wordCount: countWords(input.formattedText) }
            : {}),
          ...(typeof input.starred === 'boolean' ? { starred: input.starred } : {}),
          ...(input.style ? { style: input.style } : {}),
          ...(input.styleCategory ? { styleCategory: input.styleCategory } : {}),
          ...(typeof input.t3NoteSent === 'boolean' ? { t3NoteSent: input.t3NoteSent } : {}),
          ...(input.error !== undefined ? { error: input.error } : {}),
          updatedAt: Date.now(),
        };
        const next = [...current];
        next[idx] = updated;
        saveTranscripts(next);
        void pushSyncSnapshot();
        return updated as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.TRANSCRIPTS_DELETE: {
        const [id] = args as IpcInvokeMap[typeof IPC_CHANNELS.TRANSCRIPTS_DELETE]['args'];
        const current = loadTranscripts();
        const next = current.filter((item) => item.id !== id);
        if (next.length === current.length) {
          return false as IpcInvokeMap[C]['result'];
        }
        saveTranscripts(next);
        void pushSyncSnapshot();
        return true as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.TRANSCRIPTS_CLEAR:
        saveTranscripts([]);
        void pushSyncSnapshot();
        return undefined as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.TRANSCRIPTS_COPY: {
        const [id] = args as IpcInvokeMap[typeof IPC_CHANNELS.TRANSCRIPTS_COPY]['args'];
        const found = loadTranscripts().find((item) => item.id === id);
        if (!found) {
          return false as IpcInvokeMap[C]['result'];
        }
        const ok = await copyTextToClipboard(found.formattedText || found.rawText);
        return ok as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.TRANSCRIPTS_EXPORT: {
        const [format = 'json'] = args as IpcInvokeMap[typeof IPC_CHANNELS.TRANSCRIPTS_EXPORT]['args'];
        const items = loadTranscripts();
        if (format === 'txt') {
          return items
            .map((item) => item.formattedText || item.rawText)
            .join('\n\n') as IpcInvokeMap[C]['result'];
        }
        if (format === 'csv') {
          const escapeCsv = (value: string): string => `"${value.replace(/"/g, '""')}"`;
          const rows = [
            'id,createdAt,durationMs,wordCount,appName,text',
            ...items.map((item) =>
              [
                escapeCsv(item.id),
                item.createdAt,
                item.durationMs,
                item.wordCount,
                escapeCsv(item.appName ?? ''),
                escapeCsv(item.formattedText || item.rawText),
              ].join(','),
            ),
          ];
          return rows.join('\n') as IpcInvokeMap[C]['result'];
        }
        return JSON.stringify(items, null, 2) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.TRANSCRIPTS_STATS: {
        const items = loadTranscripts();
        let totalWords = 0;
        let totalDurationMs = 0;
        for (const item of items) {
          totalWords += item.wordCount;
          totalDurationMs += item.durationMs;
        }
        const minutes = totalDurationMs > 0 ? totalDurationMs / 60_000 : 0;
        const averageWpm = minutes > 0 ? Math.round(totalWords / minutes) : 0;
        const typingTimeMs = (totalWords / 40) * 60_000;
        const stats: TranscriptStats = {
          totalTranscripts: items.length,
          totalWords,
          totalDurationMs,
          averageWpm,
          estimatedTimeSavedMs: Math.max(0, Math.round(typingTimeMs - totalDurationMs)),
        };
        return stats as IpcInvokeMap[C]['result'];
      }

      case IPC_CHANNELS.DICTIONARY_LIST:
        return loadDictionary() as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.DICTIONARY_ADD: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.DICTIONARY_ADD]['args'];
        const phrase = typeof input?.phrase === 'string' ? input.phrase.trim() : '';
        if (!phrase) {
          throw new Error('Dictionary phrase is required.');
        }
        const now = Date.now();
        const created: DictionaryEntry = {
          id: generateId('dict'),
          phrase,
          replacement:
            typeof input.replacement === 'string' && input.replacement.trim()
              ? input.replacement.trim()
              : null,
          aliases: Array.isArray(input.aliases)
            ? input.aliases.map((a) => a.trim()).filter(Boolean)
            : [],
          caseSensitive: input.caseSensitive ?? false,
          enabled: input.enabled ?? true,
          category:
            input.category && VALID_DICT_CATEGORIES.has(input.category)
              ? input.category
              : 'general',
          usageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        const current = loadDictionary();
        saveDictionary([created, ...current]);
        void pushSyncSnapshot();
        return created as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.DICTIONARY_UPDATE: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.DICTIONARY_UPDATE]['args'];
        const current = loadDictionary();
        const idx = current.findIndex((item) => item.id === input.id);
        if (idx === -1) {
          throw new Error(`Dictionary entry not found: ${input.id}`);
        }
        const existing = current[idx]!;
        const updated: DictionaryEntry = {
          ...existing,
          phrase:
            typeof input.phrase === 'string' && input.phrase.trim()
              ? input.phrase.trim()
              : existing.phrase,
          replacement:
            input.replacement !== undefined
              ? typeof input.replacement === 'string' && input.replacement.trim()
                ? input.replacement.trim()
                : null
              : existing.replacement,
          aliases:
            input.aliases !== undefined
              ? input.aliases.map((a) => a.trim()).filter(Boolean)
              : existing.aliases,
          caseSensitive: input.caseSensitive ?? existing.caseSensitive,
          enabled: input.enabled ?? existing.enabled,
          category:
            input.category && VALID_DICT_CATEGORIES.has(input.category)
              ? input.category
              : existing.category,
          updatedAt: Date.now(),
        };
        const next = [...current];
        next[idx] = updated;
        saveDictionary(next);
        void pushSyncSnapshot();
        return updated as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.DICTIONARY_DELETE: {
        const [id] = args as IpcInvokeMap[typeof IPC_CHANNELS.DICTIONARY_DELETE]['args'];
        const current = loadDictionary();
        const next = current.filter((item) => item.id !== id);
        if (next.length === current.length) {
          return false as IpcInvokeMap[C]['result'];
        }
        saveDictionary(next);
        void pushSyncSnapshot();
        return true as IpcInvokeMap[C]['result'];
      }

      case IPC_CHANNELS.SNIPPETS_LIST:
        return loadSnippets() as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.SNIPPETS_ADD: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.SNIPPETS_ADD]['args'];
        const trigger = typeof input?.trigger === 'string' ? input.trigger.trim() : '';
        const expansion = typeof input?.expansion === 'string' ? input.expansion : '';
        if (!trigger || !expansion.trim()) {
          throw new Error('Snippet trigger and expansion are required.');
        }
        const now = Date.now();
        const created: SnippetEntry = {
          id: generateId('snip'),
          trigger,
          expansion,
          description: typeof input.description === 'string' ? input.description.trim() : '',
          aliases: Array.isArray(input.aliases)
            ? input.aliases.map((a) => a.trim()).filter(Boolean)
            : [],
          matchMode:
            input.matchMode && VALID_SNIPPET_MODES.has(input.matchMode)
              ? input.matchMode
              : 'exact',
          enabled: input.enabled ?? true,
          usageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        const current = loadSnippets();
        saveSnippets([created, ...current]);
        void pushSyncSnapshot();
        return created as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.SNIPPETS_UPDATE: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.SNIPPETS_UPDATE]['args'];
        const current = loadSnippets();
        const idx = current.findIndex((item) => item.id === input.id);
        if (idx === -1) {
          throw new Error(`Snippet entry not found: ${input.id}`);
        }
        const existing = current[idx]!;
        const updated: SnippetEntry = {
          ...existing,
          trigger:
            typeof input.trigger === 'string' && input.trigger.trim()
              ? input.trigger.trim()
              : existing.trigger,
          expansion:
            typeof input.expansion === 'string' && input.expansion.trim()
              ? input.expansion
              : existing.expansion,
          description:
            input.description !== undefined ? input.description.trim() : existing.description,
          aliases:
            input.aliases !== undefined
              ? input.aliases.map((a) => a.trim()).filter(Boolean)
              : existing.aliases,
          matchMode:
            input.matchMode && VALID_SNIPPET_MODES.has(input.matchMode)
              ? input.matchMode
              : existing.matchMode,
          enabled: input.enabled ?? existing.enabled,
          updatedAt: Date.now(),
        };
        const next = [...current];
        next[idx] = updated;
        saveSnippets(next);
        void pushSyncSnapshot();
        return updated as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.SNIPPETS_DELETE: {
        const [id] = args as IpcInvokeMap[typeof IPC_CHANNELS.SNIPPETS_DELETE]['args'];
        const current = loadSnippets();
        const next = current.filter((item) => item.id !== id);
        if (next.length === current.length) {
          return false as IpcInvokeMap[C]['result'];
        }
        saveSnippets(next);
        void pushSyncSnapshot();
        return true as IpcInvokeMap[C]['result'];
      }

      case IPC_CHANNELS.SETTINGS_GET:
        return loadSettings() as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.SETTINGS_UPDATE: {
        const [patch] = args as IpcInvokeMap[typeof IPC_CHANNELS.SETTINGS_UPDATE]['args'];
        const updated = mergeSettingsWithPatch(loadSettings(), patch);
        persistSettings(updated);
        emitLocalEvent(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
        void pushSyncSnapshot();
        return updated as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.SETTINGS_RESET: {
        const defaults = createDefaultSettings();
        storage.removeItem(STORAGE_KEYS.LEGACY_SETTINGS);
        persistSettings(defaults);
        emitLocalEvent(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, defaults);
        void pushSyncSnapshot();
        return defaults as IpcInvokeMap[C]['result'];
      }

      case IPC_CHANNELS.PROVIDER_TEST: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.PROVIDER_TEST]['args'];
        return (await testProvider(input)) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.CONTEXT_ACTIVE_APP:
        return null as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.TEXT_INJECT: {
        const [text] = args as IpcInvokeMap[typeof IPC_CHANNELS.TEXT_INJECT]['args'];
        return (await copyTextToClipboard(text)) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.INPUT_SET_TEST_MODE:
        return { active: false, helperAvailable: false } as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.LOCAL_AI_TEST: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.LOCAL_AI_TEST]['args'];
        return runWebLocalAiTest(input, loadSettings()) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.MODELS_GET_STATUS:
      case IPC_CHANNELS.MODELS_ENSURE_DOWNLOAD: {
        return {
          ready: true,
          allReady: true,
          downloading: false,
          whisper: {
            id: 'whisper',
            filename: 'ggml-base.bin',
            state: 'ready',
            downloadedBytes: 147_951_465,
            totalBytes: 147_951_465,
            percent: 100,
            path: null,
            error: null,
          },
          llm: {
            id: 'llm',
            filename: 'qwen2.5-0.5b-instruct-q4_k_m.gguf',
            state: 'ready',
            downloadedBytes: 491_400_032,
            totalBytes: 491_400_032,
            percent: 100,
            path: null,
            error: null,
          },
        } as IpcInvokeMap[C]['result'];
      }

      case IPC_CHANNELS.CALLS_LIST:
        return Array.from(webCalls.values()) as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.CALLS_GET: {
        const [id] = args as IpcInvokeMap[typeof IPC_CHANNELS.CALLS_GET]['args'];
        return (webCalls.get(id) ?? null) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.CALLS_START: {
        const [opts] = args as IpcInvokeMap[typeof IPC_CHANNELS.CALLS_START]['args'];
        const now = Date.now();
        const call: CallRecording = {
          id: generateId('call'),
          title: opts?.title || 'Untitled Call',
          platform: opts?.platform || 'other',
          status: 'recording',
          audioSource: opts?.audioSource || 'microphone',
          startedAt: now,
          endedAt: null,
          durationMs: 0,
          audioFilePath: null,
          participants: opts?.participants || [],
          transcriptId: null,
          tags: opts?.tags || [],
          error: null,
          createdAt: now,
          updatedAt: now,
        };
        webCalls.set(call.id, call);
        emitLocalEvent(IPC_CHANNELS.EVENT_CALL_UPDATED, call);
        return call as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.CALLS_STOP: {
        const [id] = args as IpcInvokeMap[typeof IPC_CHANNELS.CALLS_STOP]['args'];
        const target =
          (typeof id === 'string' && id ? webCalls.get(id) : undefined) ??
          Array.from(webCalls.values()).find((c) => c.status === 'recording') ??
          null;
        if (!target) {
          return null as IpcInvokeMap[C]['result'];
        }
        const now = Date.now();
        const stopped: CallRecording = {
          ...target,
          status: 'completed',
          endedAt: now,
          durationMs: Math.max(target.durationMs, now - target.startedAt),
          updatedAt: now,
        };
        webCalls.set(stopped.id, stopped);
        emitLocalEvent(IPC_CHANNELS.EVENT_CALL_UPDATED, stopped);
        return stopped as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.CALLS_UPDATE:
        throw new Error('Call updates are managed locally by CallsView in web mode.');
      case IPC_CHANNELS.CALLS_DELETE: {
        const [id] = args as IpcInvokeMap[typeof IPC_CHANNELS.CALLS_DELETE]['args'];
        return webCalls.delete(id) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.CALLS_EXPORT:
        return '' as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.CALLS_GET_TRANSCRIPT: {
        const [callId] = args as IpcInvokeMap[typeof IPC_CHANNELS.CALLS_GET_TRANSCRIPT]['args'];
        return (webCalls.get(callId)?.transcript ?? null) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.CALLS_SUMMARIZE:
        return null as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.CALLS_TRANSCRIBE_CHUNK: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.CALLS_TRANSCRIBE_CHUNK]['args'];
        const callId = typeof input?.callId === 'string' ? input.callId.trim() : '';
        const audioBase64 = typeof input?.audioBase64 === 'string' ? input.audioBase64.trim() : '';
        const mimeType =
          typeof input?.mimeType === 'string' && input.mimeType.trim()
            ? input.mimeType.trim()
            : 'audio/wav';
        const speakerLabel =
          typeof input?.speaker === 'string' && input.speaker.trim()
            ? input.speaker.trim()
            : 'Speaker 1';
        const chunkDurationMs =
          typeof input?.durationMs === 'number' &&
          Number.isFinite(input.durationMs) &&
          input.durationMs > 0
            ? Math.round(input.durationMs)
            : 0;

        const settings = loadSettings();
        const sttProvider = resolveBackendSttProvider(settings);
        const sttModel = resolveBackendSttModel(settings, sttProvider);
        let transcribedText = '';

        if (audioBase64 && typeof fetchImpl === 'function') {
          try {
            const headers = buildAuthHeaders({ 'Content-Type': 'application/json' });
            if (settings.transcription.openaiApiKey.trim()) {
              headers['X-OpenAI-API-Key'] = settings.transcription.openaiApiKey.trim();
            }
            if (settings.transcription.groqApiKey.trim()) {
              headers['X-Groq-API-Key'] = settings.transcription.groqApiKey.trim();
            }
            if (settings.transcription.deepgramApiKey.trim()) {
              headers['X-Deepgram-API-Key'] = settings.transcription.deepgramApiKey.trim();
            }

            const res = await fetchImpl(`${apiBaseUrl}/api/transcribe`, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                audioBase64,
                mimeType,
                provider: sttProvider || undefined,
                model: sttModel || undefined,
                language:
                  settings.transcription.language && settings.transcription.language !== 'auto'
                    ? settings.transcription.language
                    : undefined,
              }),
            });
            if (res.ok) {
              const data = (await res.json()) as { text?: string };
              if (typeof data?.text === 'string') {
                transcribedText = data.text.trim();
              }
            }
          } catch {
            // Fall through cleanly if /api/transcribe is unreachable in web mode.
          }
        }

        const now = Date.now();
        const existing = callId ? webCalls.get(callId) ?? null : null;
        if (!existing) {
          return { text: transcribedText, call: null } as IpcInvokeMap[C]['result'];
        }

        const prevTranscript = existing.transcript ?? null;
        const prevSegments = prevTranscript?.segments ?? [];
        const lastEndMs =
          prevSegments.length > 0 ? prevSegments[prevSegments.length - 1]!.endMs : existing.durationMs;
        const nextEndMs = Math.max(lastEndMs + chunkDurationMs, now - existing.startedAt, lastEndMs);

        const nextSegments: CallTranscriptSegment[] = transcribedText
          ? [
              ...prevSegments,
              {
                id: generateId('seg'),
                speakerLabel,
                text: transcribedText,
                rawText: transcribedText,
                startMs: lastEndMs,
                endMs: nextEndMs,
                language: settings.transcription.language || 'en',
                isFinal: true,
              },
            ]
          : prevSegments;

        const fullText = nextSegments.map((s) => `${s.speakerLabel}: ${s.text}`).join('\n');
        const updatedTranscript: CallTranscript = {
          id: prevTranscript?.id ?? generateId('ctr'),
          recordingId: existing.id,
          title: existing.title,
          summary: prevTranscript?.summary ?? null,
          keyPoints: prevTranscript?.keyPoints,
          actionItems: prevTranscript?.actionItems,
          decisions: prevTranscript?.decisions,
          participants: existing.participants,
          segments: nextSegments,
          fullText,
          rawText: fullText,
          language: settings.transcription.language || 'en',
          wordCount: countWords(nextSegments.map((s) => s.text).join(' ')),
          durationMs: nextEndMs,
          sttProvider: sttProvider ?? settings.transcription.sttProvider,
          sttModel: sttModel ?? prevTranscript?.sttModel,
          llmProvider: prevTranscript?.llmProvider ?? null,
          llmModel: prevTranscript?.llmModel ?? null,
          createdAt: prevTranscript?.createdAt ?? now,
          updatedAt: now,
        };

        const updatedCall: CallRecording = {
          ...existing,
          durationMs: Math.max(existing.durationMs, nextEndMs),
          transcriptId: updatedTranscript.id,
          transcript: updatedTranscript,
          updatedAt: now,
        };

        webCalls.set(existing.id, updatedCall);
        emitLocalEvent(IPC_CHANNELS.EVENT_CALL_UPDATED, updatedCall);
        return { text: transcribedText, call: updatedCall } as IpcInvokeMap[C]['result'];
      }

      case IPC_CHANNELS.STYLE_LIST: {
        const settings = loadSettings();
        const profiles = settings.styles?.profiles ? Object.values(settings.styles.profiles) : [];
        return profiles.filter((p): p is StyleProfile => Boolean(p)) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.STYLE_GET: {
        const [category] = args as IpcInvokeMap[typeof IPC_CHANNELS.STYLE_GET]['args'];
        const settings = loadSettings();
        return (settings.styles?.profiles?.[category] ?? null) as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.STYLE_UPDATE: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.STYLE_UPDATE]['args'];
        const settings = loadSettings();
        const cat = (input.category ?? 'personal') as StyleCategory;
        const existing = settings.styles?.profiles?.[cat];
        const updated: StyleProfile = {
          id: input.id,
          category: cat,
          name: input.name ?? existing?.name ?? cat,
          description: input.description ?? existing?.description ?? '',
          tone: input.tone ?? existing?.tone ?? 'natural',
          formality: input.formality ?? existing?.formality ?? 'neutral',
          lengthPreference: input.lengthPreference ?? existing?.lengthPreference ?? 'balanced',
          systemPrompt: input.systemPrompt ?? existing?.systemPrompt ?? '',
          formattingRules: input.formattingRules ?? existing?.formattingRules ?? {
            removeFillerWords: true,
            autoPunctuation: true,
            autoCapitalization: true,
            smartFormatting: true,
          },
          appBundleIds: input.appBundleIds ?? existing?.appBundleIds ?? [],
          appNames: input.appNames ?? existing?.appNames ?? [],
          urlPatterns: input.urlPatterns ?? existing?.urlPatterns ?? [],
          enabled: input.enabled ?? existing?.enabled ?? true,
          isDefault: input.isDefault ?? existing?.isDefault ?? false,
          priority: input.priority ?? existing?.priority ?? 0,
          createdAt: existing?.createdAt ?? Date.now(),
          updatedAt: Date.now(),
        };
        const merged = mergeSettingsWithPatch(settings, {
          styles: {
            activeCategory: settings.styles?.activeCategory ?? cat,
            autoSwitchByApp: settings.styles?.autoSwitchByApp ?? true,
            profiles: { ...(settings.styles?.profiles ?? {}), [cat]: updated },
          },
        });
        persistSettings(merged);
        emitLocalEvent(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, merged);
        return updated as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.STYLE_SET_ACTIVE: {
        const [category] = args as IpcInvokeMap[typeof IPC_CHANNELS.STYLE_SET_ACTIVE]['args'];
        const updated = mergeSettingsWithPatch(loadSettings(), {
          formatting: { activeStyleCategory: category },
          styles: { activeCategory: category },
        });
        persistSettings(updated);
        emitLocalEvent(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
        return updated as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.STYLE_RESOLVE_FOR_APP:
        return null as IpcInvokeMap[C]['result'];

      case IPC_CHANNELS.TRANSFORM_LIST_PRESETS:
        return [] as TransformPreset[] as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.TRANSFORM_ADD_PRESET: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.TRANSFORM_ADD_PRESET]['args'];
        const now = Date.now();
        const preset: TransformPreset = {
          id: generateId('preset'),
          name: input.name,
          description: input.description ?? '',
          action: input.action,
          prompt: input.prompt,
          isBuiltIn: Boolean(input.isBuiltIn),
          enabled: input.enabled ?? true,
          usageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        return preset as IpcInvokeMap[C]['result'];
      }
      case IPC_CHANNELS.TRANSFORM_UPDATE_PRESET:
        throw new Error('Transform preset updates are managed locally in web mode.');
      case IPC_CHANNELS.TRANSFORM_DELETE_PRESET:
        return false as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.TRANSFORM_RUN: {
        const [input] = args as IpcInvokeMap[typeof IPC_CHANNELS.TRANSFORM_RUN]['args'];
        const started = Date.now();
        const res = await fetchImpl(`${apiBaseUrl}/api/transform`, {
          method: 'POST',
          headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            text: input.text,
            mode: input.presetId,
            language: input.targetLanguage,
          }),
        });
        const data = (res.ok ? await res.json() : { text: input.text }) as {
          text?: string;
          provider?: string;
          model?: string | null;
        };
        const result: TransformExecutionResult = {
          presetId: input.presetId,
          inputText: input.text,
          outputText: data.text ?? input.text,
          llmProvider:
            data.provider && VALID_LLM_PROVIDERS.has(data.provider as LlmProvider)
              ? (data.provider as LlmProvider)
              : null,
          llmModel: data.model ?? null,
          durationMs: Date.now() - started,
          timestamp: Date.now(),
        };
        return result as IpcInvokeMap[C]['result'];
      }

      case IPC_CHANNELS.KEYWORD_RULES_LIST:
        return [] as KeywordRule[] as IpcInvokeMap[C]['result'];
      case IPC_CHANNELS.KEYWORD_RULES_ADD:
        throw new Error('Keyword rules are not persisted in web shim.');
      case IPC_CHANNELS.KEYWORD_RULES_UPDATE:
        throw new Error('Keyword rules are not persisted in web shim.');
      case IPC_CHANNELS.KEYWORD_RULES_DELETE:
        return false as IpcInvokeMap[C]['result'];

      case IPC_CHANNELS.T3_NOTE_SEND: {
        const [payload] = args as IpcInvokeMap[typeof IPC_CHANNELS.T3_NOTE_SEND]['args'];
        const headers = buildAuthHeaders({
          'Content-Type': 'application/json',
          ...(syncKey ? { 'X-Sync-Key': syncKey } : {}),
        });
        const res = await fetchImpl(`${apiBaseUrl}/api/t3-notes`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const sendResult: T3NoteSendResult = {
          ok: res.ok,
          noteId: payload.id,
          error: res.ok ? undefined : `HTTP ${res.status}`,
          sentAt: Date.now(),
        };
        return sendResult as IpcInvokeMap[C]['result'];
      }
      default:
        throw new Error(`Unhandled IPC invoke channel: ${String(channel)}`);
    }
  }

  function send<C extends IpcSendChannel>(channel: C, payload: IpcSendMap[C]): void {
    if (typeof channel !== 'string' || !VALID_SEND_CHANNELS.has(channel)) {
      throw new Error(`Unauthorized IPC send channel: ${String(channel)}`);
    }
    if (channel === IPC_CHANNELS.AUDIO_CHUNK && appState.isRecording) {
      manualChunks.push(payload);
      appState.audioLevel = payload.rmsLevel;
      emitLocalEvent(IPC_CHANNELS.EVENT_AUDIO_LEVEL, {
        level: payload.rmsLevel,
        timestamp: payload.timestamp,
      });
    }
  }

  function on<C extends IpcEventChannel>(
    channel: C,
    listener: (payload: IpcEventMap[C]) => void,
  ): Unsubscribe {
    if (typeof channel !== 'string' || !VALID_EVENT_CHANNELS.has(channel)) {
      throw new Error(`Unauthorized IPC event channel: ${String(channel)}`);
    }
    if (typeof listener !== 'function') {
      throw new TypeError(`Expected listener function for IPC channel "${channel}"`);
    }

    let listeners = eventListeners.get(channel);
    if (!listeners) {
      listeners = new Set();
      eventListeners.set(channel, listeners);
    }
    const typedListener = listener as (payload: unknown) => void;
    listeners.add(typedListener);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      listeners?.delete(typedListener);
    };
  }

  const onStorageChange = (event: StorageEvent): void => {
    if (disposed || !event.key) return;
    if (
      event.key === STORAGE_KEYS.SETTINGS ||
      event.key === STORAGE_KEYS.LEGACY_SETTINGS ||
      event.key === STORAGE_KEYS.HUB_THEME
    ) {
      emitLocalEvent(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, loadSettings(), false);
    }
  };

  const onBroadcastMessage = (event: MessageEvent<unknown>): void => {
    if (disposed || !isRecord(event.data)) return;
    if (event.data.type === 'ipc-event' && typeof event.data.channel === 'string') {
      const channel = event.data.channel as IpcEventChannel;
      if (VALID_EVENT_CHANNELS.has(channel)) {
        if (channel === IPC_CHANNELS.EVENT_STATE_CHANGED && isRecord(event.data.payload)) {
          appState = { ...appState, ...(event.data.payload as Partial<AppState>) };
        }
        emitLocalEvent(
          channel,
          event.data.payload as IpcEventMap[typeof channel],
          false,
        );
      }
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorageChange);
  }
  broadcastChannel?.addEventListener('message', onBroadcastMessage);

  if (syncEnabled) {
    void pullSyncSnapshot();
  }

  const api: WebOpenFlowApi = {
    isWebShim: true,
    platform: detectBrowserPlatform(),
    invoke,
    send,
    on,

    app: {
      getState: () => invoke(IPC_CHANNELS.APP_GET_STATE),
      getVersion: () => invoke(IPC_CHANNELS.APP_GET_VERSION),
      openHub: () => invoke(IPC_CHANNELS.APP_OPEN_HUB),
      closeHub: () => invoke(IPC_CHANNELS.APP_CLOSE_HUB),
      toggleOverlay: (visible) => invoke(IPC_CHANNELS.APP_TOGGLE_OVERLAY, visible),
      checkPermissions: () => invoke(IPC_CHANNELS.APP_CHECK_PERMISSIONS),
      requestPermission: (kind) => invoke(IPC_CHANNELS.APP_REQUEST_PERMISSION, kind),
      openPermissionSettings: (kind) => invoke(IPC_CHANNELS.APP_OPEN_PERMISSION_SETTINGS, kind),
    },

    dictation: {
      start: (opts) => invoke(IPC_CHANNELS.DICTATION_START, opts),
      stop: () => invoke(IPC_CHANNELS.DICTATION_STOP),
      cancel: () => invoke(IPC_CHANNELS.DICTATION_CANCEL),
      toggle: (opts) => invoke(IPC_CHANNELS.DICTATION_TOGGLE, opts),
    },

    audio: {
      sendChunk: (chunk) => send(IPC_CHANNELS.AUDIO_CHUNK, chunk),
      listDevices: () => invoke(IPC_CHANNELS.AUDIO_DEVICES),
    },

    transcripts: {
      list: (filter) => invoke(IPC_CHANNELS.TRANSCRIPTS_LIST, filter),
      get: (id) => invoke(IPC_CHANNELS.TRANSCRIPTS_GET, id),
      update: (input) => invoke(IPC_CHANNELS.TRANSCRIPTS_UPDATE, input),
      delete: (id) => invoke(IPC_CHANNELS.TRANSCRIPTS_DELETE, id),
      clear: () => invoke(IPC_CHANNELS.TRANSCRIPTS_CLEAR),
      copy: (id) => invoke(IPC_CHANNELS.TRANSCRIPTS_COPY, id),
      export: (format) => invoke(IPC_CHANNELS.TRANSCRIPTS_EXPORT, format),
      stats: () => invoke(IPC_CHANNELS.TRANSCRIPTS_STATS),
    },

    calls: {
      list: (filter) => invoke(IPC_CHANNELS.CALLS_LIST, filter),
      get: (id) => invoke(IPC_CHANNELS.CALLS_GET, id),
      start: (opts) => invoke(IPC_CHANNELS.CALLS_START, opts),
      stop: (id) => invoke(IPC_CHANNELS.CALLS_STOP, id),
      update: (input) => invoke(IPC_CHANNELS.CALLS_UPDATE, input),
      delete: (id) => invoke(IPC_CHANNELS.CALLS_DELETE, id),
      export: (id, format) => invoke(IPC_CHANNELS.CALLS_EXPORT, id, format),
      getTranscript: (callId) => invoke(IPC_CHANNELS.CALLS_GET_TRANSCRIPT, callId),
      summarize: (callId) => invoke(IPC_CHANNELS.CALLS_SUMMARIZE, callId),
      transcribeChunk: (input) => invoke(IPC_CHANNELS.CALLS_TRANSCRIBE_CHUNK, input),
    },

    styles: {
      list: () => invoke(IPC_CHANNELS.STYLE_LIST),
      get: (category) => invoke(IPC_CHANNELS.STYLE_GET, category),
      update: (input) => invoke(IPC_CHANNELS.STYLE_UPDATE, input),
      setActive: (category) => invoke(IPC_CHANNELS.STYLE_SET_ACTIVE, category),
      resolveForApp: (ctx) => invoke(IPC_CHANNELS.STYLE_RESOLVE_FOR_APP, ctx),
    },

    transforms: {
      listPresets: () => invoke(IPC_CHANNELS.TRANSFORM_LIST_PRESETS),
      addPreset: (input) => invoke(IPC_CHANNELS.TRANSFORM_ADD_PRESET, input),
      updatePreset: (input) => invoke(IPC_CHANNELS.TRANSFORM_UPDATE_PRESET, input),
      deletePreset: (id) => invoke(IPC_CHANNELS.TRANSFORM_DELETE_PRESET, id),
      run: (input) => invoke(IPC_CHANNELS.TRANSFORM_RUN, input),
    },

    keywordRules: {
      list: () => invoke(IPC_CHANNELS.KEYWORD_RULES_LIST),
      add: (input) => invoke(IPC_CHANNELS.KEYWORD_RULES_ADD, input),
      update: (input) => invoke(IPC_CHANNELS.KEYWORD_RULES_UPDATE, input),
      delete: (id) => invoke(IPC_CHANNELS.KEYWORD_RULES_DELETE, id),
    },

    t3: {
      sendNote: (payload) => invoke(IPC_CHANNELS.T3_NOTE_SEND, payload),
    },

    dictionary: {
      list: () => invoke(IPC_CHANNELS.DICTIONARY_LIST),
      add: (entry) => invoke(IPC_CHANNELS.DICTIONARY_ADD, entry),
      update: (entry) => invoke(IPC_CHANNELS.DICTIONARY_UPDATE, entry),
      delete: (id) => invoke(IPC_CHANNELS.DICTIONARY_DELETE, id),
    },

    snippets: {
      list: () => invoke(IPC_CHANNELS.SNIPPETS_LIST),
      add: (entry) => invoke(IPC_CHANNELS.SNIPPETS_ADD, entry),
      update: (entry) => invoke(IPC_CHANNELS.SNIPPETS_UPDATE, entry),
      delete: (id) => invoke(IPC_CHANNELS.SNIPPETS_DELETE, id),
    },

    settings: {
      get: () => invoke(IPC_CHANNELS.SETTINGS_GET),
      update: (patch: PartialSettings) => invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch),
      reset: () => invoke(IPC_CHANNELS.SETTINGS_RESET),
    },

    provider: {
      test: (input) => invoke(IPC_CHANNELS.PROVIDER_TEST, input),
    },

    context: {
      getActiveApp: () => invoke(IPC_CHANNELS.CONTEXT_ACTIVE_APP),
    },

    text: {
      inject: (text) => invoke(IPC_CHANNELS.TEXT_INJECT, text),
    },

    input: {
      setTestMode: (enabled) => invoke(IPC_CHANNELS.INPUT_SET_TEST_MODE, enabled),
    },

    localAi: {
      test: (input) => invoke(IPC_CHANNELS.LOCAL_AI_TEST, input),
    },

    models: {
      getStatus: () => invoke(IPC_CHANNELS.MODELS_GET_STATUS),
      ensureDownload: () => invoke(IPC_CHANNELS.MODELS_ENSURE_DOWNLOAD),
    },

    events: {
      onStateChanged: (listener) => on(IPC_CHANNELS.EVENT_STATE_CHANGED, listener),
      onAudioLevel: (listener) => on(IPC_CHANNELS.EVENT_AUDIO_LEVEL, listener),
      onPartialTranscript: (listener) => on(IPC_CHANNELS.EVENT_PARTIAL_TRANSCRIPT, listener),
      onTranscriptCreated: (listener) => on(IPC_CHANNELS.EVENT_TRANSCRIPT_CREATED, listener),
      onSettingsChanged: (listener) => on(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, listener),
      onError: (listener) => on(IPC_CHANNELS.EVENT_ERROR, listener),
      onRecordingStart: (listener) => on(IPC_CHANNELS.EVENT_RECORDING_START, listener),
      onRecordingStop: (listener) => on(IPC_CHANNELS.EVENT_RECORDING_STOP, listener),
      onCallUpdated: (listener) => on(IPC_CHANNELS.EVENT_CALL_UPDATED, listener),
      onNativeInput: () => () => undefined,
      onModelsStatus: () => () => undefined,
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      activeSessionId += 1;
      activeFetchController?.abort();
      activeFetchController = null;
      cleanupRecorderListeners();
      if (activeRecorder) {
        void activeRecorder.cancel().catch(() => undefined);
        activeRecorder = null;
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorageChange);
      }
      broadcastChannel?.removeEventListener('message', onBroadcastMessage);
      broadcastChannel?.close();
      eventListeners.clear();
    },
  };

  return api;
}

/**
 * Installs the web staging shim onto `window.openflow` when running outside Electron
 * (or when `options.force` is true). Returns the active `WindowOpenFlowApi`.
 */
export function installWebShim(options: WebShimOptions = {}): WindowOpenFlowApi | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  const host = window as unknown as { openflow?: WindowOpenFlowApi };
  if (!options.force && host.openflow) {
    return host.openflow;
  }

  if (!options.force && isElectronEnvironment()) {
    return host.openflow;
  }

  const shim = createWebOpenFlowApi(options);
  host.openflow = shim;
  return shim;
}

if (typeof window !== 'undefined') {
  installWebShim();
}
