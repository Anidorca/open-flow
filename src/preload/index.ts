import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  IPC_CHANNELS,
  type ActiveAppContext,
  type AppError,
  type AppState,
  type AudioChunk,
  type AudioDevice,
  type AudioLevelUpdate,
  type CallExportFormat,
  type CallListFilter,
  type CallRecording,
  type CallTranscript,
  type CreateDictionaryEntryInput,
  type CreateKeywordRuleInput,
  type CreateSnippetEntryInput,
  type CreateTransformPresetInput,
  type DictationStartOptions,
  type DictionaryEntry,
  type IpcEventChannel,
  type IpcEventMap,
  type IpcInvokeChannel,
  type IpcInvokeMap,
  type IpcSendChannel,
  type IpcSendMap,
  type KeywordRule,
  type LocalModelsStatus,
  type NativeInputEvent,
  type OpenFlowApi,
  type PartialSettings,
  type PartialTranscriptUpdate,
  type PermissionKind,
  type PermissionsState,
  type ProviderTestInput,
  type ProviderTestResult,
  type Settings,
  type SnippetEntry,
  type StartCallRecordingOptions,
  type StyleCategory,
  type StyleProfile,
  type T3NotePayload,
  type T3NoteSendResult,
  type TranscriptExportFormat,
  type TranscriptItem,
  type TranscriptListFilter,
  type TranscriptStats,
  type TransformExecutionInput,
  type TransformExecutionResult,
  type TransformPreset,
  type Unsubscribe,
  type UpdateCallRecordingInput,
  type UpdateDictionaryEntryInput,
  type UpdateKeywordRuleInput,
  type UpdateSnippetEntryInput,
  type UpdateStyleProfileInput,
  type UpdateTranscriptInput,
  type UpdateTransformPresetInput,
} from '../shared/types';

// Exhaustive compile-time channel allowlists prevent exposing arbitrary IPC channels.
const INVOKE_CHANNEL_ALLOWLIST: Record<IpcInvokeChannel, true> = {
  [IPC_CHANNELS.APP_GET_STATE]: true,
  [IPC_CHANNELS.APP_GET_VERSION]: true,
  [IPC_CHANNELS.APP_OPEN_HUB]: true,
  [IPC_CHANNELS.APP_CLOSE_HUB]: true,
  [IPC_CHANNELS.APP_TOGGLE_OVERLAY]: true,
  [IPC_CHANNELS.OVERLAY_SET_INTERACTIVE]: true,
  [IPC_CHANNELS.APP_CHECK_PERMISSIONS]: true,
  [IPC_CHANNELS.APP_REQUEST_PERMISSION]: true,
  [IPC_CHANNELS.APP_OPEN_PERMISSION_SETTINGS]: true,
  [IPC_CHANNELS.DICTATION_START]: true,
  [IPC_CHANNELS.DICTATION_STOP]: true,
  [IPC_CHANNELS.DICTATION_CANCEL]: true,
  [IPC_CHANNELS.DICTATION_TOGGLE]: true,
  [IPC_CHANNELS.AUDIO_DEVICES]: true,
  [IPC_CHANNELS.TRANSCRIPTS_LIST]: true,
  [IPC_CHANNELS.TRANSCRIPTS_GET]: true,
  [IPC_CHANNELS.TRANSCRIPTS_UPDATE]: true,
  [IPC_CHANNELS.TRANSCRIPTS_DELETE]: true,
  [IPC_CHANNELS.TRANSCRIPTS_CLEAR]: true,
  [IPC_CHANNELS.TRANSCRIPTS_COPY]: true,
  [IPC_CHANNELS.TRANSCRIPTS_EXPORT]: true,
  [IPC_CHANNELS.TRANSCRIPTS_STATS]: true,
  [IPC_CHANNELS.CALLS_LIST]: true,
  [IPC_CHANNELS.CALLS_GET]: true,
  [IPC_CHANNELS.CALLS_START]: true,
  [IPC_CHANNELS.CALLS_STOP]: true,
  [IPC_CHANNELS.CALLS_UPDATE]: true,
  [IPC_CHANNELS.CALLS_DELETE]: true,
  [IPC_CHANNELS.CALLS_EXPORT]: true,
  [IPC_CHANNELS.CALLS_GET_TRANSCRIPT]: true,
  [IPC_CHANNELS.CALLS_SUMMARIZE]: true,
  [IPC_CHANNELS.CALLS_TRANSCRIBE_CHUNK]: true,
  [IPC_CHANNELS.STYLE_LIST]: true,
  [IPC_CHANNELS.STYLE_GET]: true,
  [IPC_CHANNELS.STYLE_UPDATE]: true,
  [IPC_CHANNELS.STYLE_SET_ACTIVE]: true,
  [IPC_CHANNELS.STYLE_RESOLVE_FOR_APP]: true,
  [IPC_CHANNELS.TRANSFORM_LIST_PRESETS]: true,
  [IPC_CHANNELS.TRANSFORM_ADD_PRESET]: true,
  [IPC_CHANNELS.TRANSFORM_UPDATE_PRESET]: true,
  [IPC_CHANNELS.TRANSFORM_DELETE_PRESET]: true,
  [IPC_CHANNELS.TRANSFORM_RUN]: true,
  [IPC_CHANNELS.KEYWORD_RULES_LIST]: true,
  [IPC_CHANNELS.KEYWORD_RULES_ADD]: true,
  [IPC_CHANNELS.KEYWORD_RULES_UPDATE]: true,
  [IPC_CHANNELS.KEYWORD_RULES_DELETE]: true,
  [IPC_CHANNELS.T3_NOTE_SEND]: true,
  [IPC_CHANNELS.DICTIONARY_LIST]: true,
  [IPC_CHANNELS.DICTIONARY_ADD]: true,
  [IPC_CHANNELS.DICTIONARY_UPDATE]: true,
  [IPC_CHANNELS.DICTIONARY_DELETE]: true,
  [IPC_CHANNELS.SNIPPETS_LIST]: true,
  [IPC_CHANNELS.SNIPPETS_ADD]: true,
  [IPC_CHANNELS.SNIPPETS_UPDATE]: true,
  [IPC_CHANNELS.SNIPPETS_DELETE]: true,
  [IPC_CHANNELS.SETTINGS_GET]: true,
  [IPC_CHANNELS.SETTINGS_UPDATE]: true,
  [IPC_CHANNELS.SETTINGS_RESET]: true,
  [IPC_CHANNELS.PROVIDER_TEST]: true,
  [IPC_CHANNELS.CONTEXT_ACTIVE_APP]: true,
  [IPC_CHANNELS.TEXT_INJECT]: true,
  [IPC_CHANNELS.INPUT_SET_TEST_MODE]: true,
  [IPC_CHANNELS.LOCAL_AI_TEST]: true,
  [IPC_CHANNELS.MODELS_GET_STATUS]: true,
  [IPC_CHANNELS.MODELS_ENSURE_DOWNLOAD]: true,
};

const SEND_CHANNEL_ALLOWLIST: Record<IpcSendChannel, true> = {
  [IPC_CHANNELS.AUDIO_CHUNK]: true,
};

const EVENT_CHANNEL_ALLOWLIST: Record<IpcEventChannel, true> = {
  [IPC_CHANNELS.EVENT_STATE_CHANGED]: true,
  [IPC_CHANNELS.EVENT_AUDIO_LEVEL]: true,
  [IPC_CHANNELS.EVENT_PARTIAL_TRANSCRIPT]: true,
  [IPC_CHANNELS.EVENT_TRANSCRIPT_CREATED]: true,
  [IPC_CHANNELS.EVENT_SETTINGS_CHANGED]: true,
  [IPC_CHANNELS.EVENT_ERROR]: true,
  [IPC_CHANNELS.EVENT_RECORDING_START]: true,
  [IPC_CHANNELS.EVENT_RECORDING_STOP]: true,
  [IPC_CHANNELS.EVENT_CALL_UPDATED]: true,
  [IPC_CHANNELS.EVENT_NATIVE_INPUT]: true,
  [IPC_CHANNELS.EVENT_MODELS_STATUS]: true,
};

const ALLOWED_INVOKE_CHANNELS = new Set<string>(Object.keys(INVOKE_CHANNEL_ALLOWLIST));
const ALLOWED_SEND_CHANNELS = new Set<string>(Object.keys(SEND_CHANNEL_ALLOWLIST));
const ALLOWED_EVENT_CHANNELS = new Set<string>(Object.keys(EVENT_CHANNEL_ALLOWLIST));

function assertAllowedChannel(kind: string, channel: string, allowed: Set<string>): void {
  if (typeof channel !== 'string' || !allowed.has(channel)) {
    throw new Error(`Unauthorized IPC ${kind} channel: ${String(channel)}`);
  }
}

function invoke<C extends IpcInvokeChannel>(
  channel: C,
  ...args: IpcInvokeMap[C]['args']
): Promise<IpcInvokeMap[C]['result']> {
  assertAllowedChannel('invoke', channel, ALLOWED_INVOKE_CHANNELS);
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcInvokeMap[C]['result']>;
}

function send<C extends IpcSendChannel>(channel: C, payload: IpcSendMap[C]): void {
  assertAllowedChannel('send', channel, ALLOWED_SEND_CHANNELS);
  ipcRenderer.send(channel, payload);
}

/**
 * Registers a main-to-renderer listener while stripping Electron's
 * IpcRendererEvent so internal sender metadata is never leaked to the renderer.
 */
function on<C extends IpcEventChannel>(
  channel: C,
  listener: (payload: IpcEventMap[C]) => void,
): Unsubscribe {
  assertAllowedChannel('event', channel, ALLOWED_EVENT_CHANNELS);
  if (typeof listener !== 'function') {
    throw new TypeError(`Expected listener function for IPC channel "${channel}"`);
  }

  const wrapped = (_event: IpcRendererEvent, payload: IpcEventMap[C]): void => {
    listener(payload);
  };

  ipcRenderer.on(channel, wrapped);

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    ipcRenderer.removeListener(channel, wrapped);
  };
}

/**
 * Full preload API exposed at `window.openflow`.
 * Satisfies `OpenFlowApi` (`invoke`, `send`, `on`) while also offering
 * typed domain namespaces for ergonomic renderer consumption.
 */
export interface WindowOpenFlowApi extends OpenFlowApi {
  readonly platform: NodeJS.Platform;

  app: {
    getState: () => Promise<AppState>;
    getVersion: () => Promise<string>;
    openHub: () => Promise<void>;
    closeHub: () => Promise<void>;
    toggleOverlay: (visible?: boolean) => Promise<boolean>;
    checkPermissions: () => Promise<PermissionsState>;
    requestPermission: (kind: PermissionKind) => Promise<boolean>;
    openPermissionSettings: (kind: PermissionKind) => Promise<boolean>;
  };

  dictation: {
    start: (options?: DictationStartOptions) => Promise<void>;
    stop: () => Promise<TranscriptItem | null>;
    cancel: () => Promise<void>;
    toggle: (options?: DictationStartOptions) => Promise<void>;
  };

  audio: {
    sendChunk: (chunk: AudioChunk) => void;
    listDevices: () => Promise<AudioDevice[]>;
  };

  transcripts: {
    list: (filter?: TranscriptListFilter) => Promise<TranscriptItem[]>;
    get: (id: string) => Promise<TranscriptItem | null>;
    update: (input: UpdateTranscriptInput) => Promise<TranscriptItem>;
    delete: (id: string) => Promise<boolean>;
    clear: () => Promise<void>;
    copy: (id: string) => Promise<boolean>;
    export: (format?: TranscriptExportFormat) => Promise<string>;
    stats: () => Promise<TranscriptStats>;
  };

  calls: {
    list: (filter?: CallListFilter) => Promise<CallRecording[]>;
    get: (id: string) => Promise<CallRecording | null>;
    start: (options?: StartCallRecordingOptions) => Promise<CallRecording>;
    stop: (id?: string) => Promise<CallRecording | null>;
    update: (input: UpdateCallRecordingInput) => Promise<CallRecording>;
    delete: (id: string) => Promise<boolean>;
    export: (id: string, format?: CallExportFormat) => Promise<string>;
    getTranscript: (callId: string) => Promise<CallTranscript | null>;
    summarize: (callId: string) => Promise<CallTranscript | null>;
    transcribeChunk: (input: {
      callId: string;
      audioBase64: string;
      mimeType?: string;
      speaker?: string;
      durationMs?: number;
    }) => Promise<{ text: string; call: CallRecording | null }>;
  };

  styles: {
    list: () => Promise<StyleProfile[]>;
    get: (category: StyleCategory) => Promise<StyleProfile | null>;
    update: (input: UpdateStyleProfileInput) => Promise<StyleProfile>;
    setActive: (category: StyleCategory) => Promise<Settings>;
    resolveForApp: (context?: ActiveAppContext | null) => Promise<StyleProfile | null>;
  };

  transforms: {
    listPresets: () => Promise<TransformPreset[]>;
    addPreset: (input: CreateTransformPresetInput) => Promise<TransformPreset>;
    updatePreset: (input: UpdateTransformPresetInput) => Promise<TransformPreset>;
    deletePreset: (id: string) => Promise<boolean>;
    run: (input: TransformExecutionInput) => Promise<TransformExecutionResult>;
  };

  keywordRules: {
    list: () => Promise<KeywordRule[]>;
    add: (input: CreateKeywordRuleInput) => Promise<KeywordRule>;
    update: (input: UpdateKeywordRuleInput) => Promise<KeywordRule>;
    delete: (id: string) => Promise<boolean>;
  };

  t3: {
    sendNote: (payload: T3NotePayload) => Promise<T3NoteSendResult>;
  };

  dictionary: {
    list: () => Promise<DictionaryEntry[]>;
    add: (entry: CreateDictionaryEntryInput) => Promise<DictionaryEntry>;
    update: (entry: UpdateDictionaryEntryInput) => Promise<DictionaryEntry>;
    delete: (id: string) => Promise<boolean>;
  };

  snippets: {
    list: () => Promise<SnippetEntry[]>;
    add: (entry: CreateSnippetEntryInput) => Promise<SnippetEntry>;
    update: (entry: UpdateSnippetEntryInput) => Promise<SnippetEntry>;
    delete: (id: string) => Promise<boolean>;
  };

  settings: {
    get: () => Promise<Settings>;
    update: (patch: PartialSettings) => Promise<Settings>;
    reset: () => Promise<Settings>;
  };

  provider: {
    test: (input: ProviderTestInput) => Promise<ProviderTestResult>;
  };

  context: {
    getActiveApp: () => Promise<ActiveAppContext | null>;
  };

  text: {
    inject: (text: string) => Promise<boolean>;
  };

  input: {
    setTestMode: (enabled: boolean) => Promise<{ active: boolean; helperAvailable: boolean }>;
  };

  localAi: {
    test: (
      input: IpcInvokeMap[typeof IPC_CHANNELS.LOCAL_AI_TEST]['args'][0],
    ) => Promise<IpcInvokeMap[typeof IPC_CHANNELS.LOCAL_AI_TEST]['result']>;
  };

  models?: {
    getStatus: () => Promise<LocalModelsStatus>;
    ensureDownload: () => Promise<LocalModelsStatus>;
  };

  overlay?: {
    setInteractive: (interactive: boolean) => Promise<void>;
  };

  events: {
    onStateChanged: (listener: (state: AppState) => void) => Unsubscribe;
    onAudioLevel: (listener: (update: AudioLevelUpdate) => void) => Unsubscribe;
    onPartialTranscript: (listener: (update: PartialTranscriptUpdate) => void) => Unsubscribe;
    onTranscriptCreated: (listener: (item: TranscriptItem) => void) => Unsubscribe;
    onSettingsChanged: (listener: (settings: Settings) => void) => Unsubscribe;
    onError: (listener: (error: AppError) => void) => Unsubscribe;
    onRecordingStart: (
      listener: (payload: IpcEventMap[typeof IPC_CHANNELS.EVENT_RECORDING_START]) => void,
    ) => Unsubscribe;
    onRecordingStop: (
      listener: (payload: IpcEventMap[typeof IPC_CHANNELS.EVENT_RECORDING_STOP]) => void,
    ) => Unsubscribe;
    onCallUpdated: (listener: (call: CallRecording) => void) => Unsubscribe;
    onNativeInput: (listener: (event: NativeInputEvent) => void) => Unsubscribe;
    onModelsStatus?: (listener: (status: LocalModelsStatus) => void) => Unsubscribe;
  };
}

export const openflowApi: WindowOpenFlowApi & {
  overlay: {
    setInteractive: (interactive: boolean) => Promise<void>;
  };
} = {
  platform: process.platform,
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
    start: (options) => invoke(IPC_CHANNELS.DICTATION_START, options),
    stop: () => invoke(IPC_CHANNELS.DICTATION_STOP),
    cancel: () => invoke(IPC_CHANNELS.DICTATION_CANCEL),
    toggle: (options) => invoke(IPC_CHANNELS.DICTATION_TOGGLE, options),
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
    start: (options) => invoke(IPC_CHANNELS.CALLS_START, options),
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
    resolveForApp: (context) => invoke(IPC_CHANNELS.STYLE_RESOLVE_FOR_APP, context),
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
    update: (patch) => invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch),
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

  overlay: {
    setInteractive: (interactive) => invoke(IPC_CHANNELS.OVERLAY_SET_INTERACTIVE, interactive),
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
    onNativeInput: (listener) => on(IPC_CHANNELS.EVENT_NATIVE_INPUT, listener),
    onModelsStatus: (listener) => on(IPC_CHANNELS.EVENT_MODELS_STATUS, listener),
  },
};

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('openflow', openflowApi);
} else if (typeof window !== 'undefined') {
  (window as unknown as { openflow: WindowOpenFlowApi }).openflow = openflowApi;
}

declare global {
  interface Window {
    openflow: WindowOpenFlowApi;
  }
}
