import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, clipboard, ipcMain, type BrowserWindow } from 'electron';
import {
  CallsManager,
  createCallsManager,
  toCallRecording,
  toCallTranscript,
  type CallExportFormat as CallsManagerExportFormat,
} from './calls';
import { HotkeyManager, isNativeOnlyTrigger, normalizeAccelerator } from './hotkey';
import { getActiveAppContext, injectText, readActiveContext } from './injector';
import { NativeInputHelper } from './nativeInputHelper';
import {
  getPermissionsStatus,
  openPermissionSettings,
  requestAccessibilityPermission,
  requestMicrophonePermission,
} from './permissions';
import {
  createLocalStore,
  type AppSettings,
  type DictionaryEntry as StoreDictionaryEntry,
  type HistoryEntry,
  type LocalStore,
  type SnippetEntry as StoreSnippetEntry,
  type StyleProfile as StoreStyleProfile,
  type TonePreset,
  type TransformPreset as StoreTransformPreset,
} from './store';
import {
  Transcriber,
  type DictionaryEntry as TranscriberDictionaryEntry,
  type ExternalStyleProfileLike,
  type ProviderPreference,
  type SnippetEntry as TranscriberSnippetEntry,
} from './transcriber';
import {
  PromptTransformer,
  createTransformerFromSettings,
} from './transformer';
import { type TransformPreset as TransformerPresetKey } from '../shared/transformer';
import { createWindowManager, type WindowManager } from './windows';
import {
  IPC_CHANNELS,
  STYLE_CATEGORIES,
  type ActiveAppContext,
  type AppError,
  type AppState,
  type AudioChunk,
  type AudioDevice,
  type CallExportFormat,
  type CallListFilter,
  type CallRecording,
  type CallTranscript,
  type CreateDictionaryEntryInput,
  type CreateKeywordRuleInput,
  type CreateSnippetEntryInput,
  type CreateTransformPresetInput,
  type DictationMode,
  type DictationStartOptions,
  type DictionaryEntry,
  type KeyboardPreset,
  type KeywordRule,
  type LastDictationOutcome,
  type LlmProvider,
  type NotchStyle,
  type OverlayPosition,
  type PartialSettings,
  type PermissionKind,
  type PermissionsState,
  type ProviderTestInput,
  type ProviderTestResult,
  type Settings,
  type SnippetEntry,
  type StartCallRecordingOptions,
  type SttProvider,
  type StyleCategory,
  type StyleProfile,
  type T3NotePayload,
  type TranscriptExportFormat,
  type TranscriptItem,
  type TranscriptListFilter,
  type TranscriptStats,
  type TransformActionKind,
  type TransformExecutionInput,
  type TransformExecutionResult,
  type TransformPreset,
  type UpdateCallRecordingInput,
  type UpdateDictionaryEntryInput,
  type UpdateKeywordRuleInput,
  type UpdateSnippetEntryInput,
  type UpdateStyleProfileInput,
  type UpdateTranscriptInput,
  type UpdateTransformPresetInput,
  type WritingStyle,
} from '../shared/types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const LOCAL_WHISPER_BINARY_CANDIDATES = [
  '/opt/homebrew/bin/whisper-cli',
  '/usr/local/bin/whisper-cli',
  'whisper-cli',
] as const;

function isExecutableFile(candidatePath: string): boolean {
  try {
    const stat = fs.statSync(candidatePath);
    if (!stat.isFile()) {
      return false;
    }
    fs.accessSync(candidatePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function isExistingModelFile(candidatePath: string): boolean {
  try {
    const stat = fs.statSync(candidatePath);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

export function discoverLocalWhisperBinary(
  candidates: readonly string[] = LOCAL_WHISPER_BINARY_CANDIDATES,
): string | null {
  for (const rawCandidate of candidates) {
    const candidate = rawCandidate.trim();
    if (!candidate) {
      continue;
    }
    if (candidate.includes('/') || candidate.includes(path.sep)) {
      if (isExecutableFile(candidate)) {
        return candidate;
      }
      continue;
    }
    const pathEntries = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
    for (const dir of pathEntries) {
      const resolved = path.join(dir, candidate);
      if (isExecutableFile(resolved)) {
        return resolved;
      }
    }
  }
  return null;
}

export function discoverLocalWhisperModel(
  configuredPath: string | undefined,
  userDataDir: string,
): string | null {
  const candidates = [
    configuredPath?.trim() ?? '',
    path.join(userDataDir, 'models', 'ggml-base.bin'),
    path.join(userDataDir, 'models', 'ggml-base.en.bin'),
    path.join(userDataDir, 'models', 'ggml-tiny.en.bin'),
    path.join(
      os.homedir(),
      'Library',
      'Application Support',
      'open-flow',
      'models',
      'ggml-base.bin',
    ),
    path.join(
      os.homedir(),
      'Library',
      'Application Support',
      'Open Flow',
      'models',
      'ggml-base.bin',
    ),
  ].filter(Boolean);

  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (seen.has(candidate)) {
      continue;
    }
    seen.add(candidate);
    if (isExistingModelFile(candidate)) {
      return candidate;
    }
  }
  return null;
}

function isOpenFlowAppContext(
  ctx: { appName?: string | null; bundleId?: string | null } | null | undefined,
): boolean {
  if (!ctx) {
    return false;
  }
  const bundleId = (ctx.bundleId ?? '').trim().toLowerCase();
  if (bundleId === 'com.openflow.app' || bundleId === 'com.github.electron') {
    return true;
  }
  const appName = (ctx.appName ?? '').trim().toLowerCase();
  return appName === 'open flow' || appName === 'electron';
}

function mapStoreSttToShared(provider: AppSettings['transcriptionProvider']): SttProvider {
  if (provider === 'local-whisper') {
    return 'whisper-local';
  }
  return provider;
}

function mapSharedSttToStore(provider: SttProvider): AppSettings['transcriptionProvider'] {
  if (provider === 'whisper-local') {
    return 'local-whisper';
  }
  return provider;
}

function mapSharedLlmToStore(provider: LlmProvider): AppSettings['postProcessingProvider'] {
  return provider;
}

function mapToneToWritingStyle(tone: TonePreset): WritingStyle {
  return tone;
}

function mapWritingStyleToTone(style: WritingStyle): TonePreset {
  if (
    style === 'casual' ||
    style === 'formal' ||
    style === 'concise' ||
    style === 'natural' ||
    style === 'technical' ||
    style === 'email' ||
    style === 'code'
  ) {
    return style;
  }
  return 'natural';
}

const VALID_STYLE_CATEGORY_SET = new Set<string>(STYLE_CATEGORIES);

function asStyleCategory(value: unknown, fallback: StyleCategory = 'personal'): StyleCategory {
  return typeof value === 'string' && VALID_STYLE_CATEGORY_SET.has(value)
    ? (value as StyleCategory)
    : fallback;
}

export function mapStoreSettingsToShared(raw: AppSettings): Settings {
  const apiKeys = raw.apiKeys ?? {};
  const ext = isRecord(raw.extensions) ? raw.extensions : {};
  const extGeneral = isRecord(ext.general) ? ext.general : {};
  const extHotkeys = isRecord(ext.hotkeys) ? ext.hotkeys : {};
  const extAudio = isRecord(ext.audio) ? ext.audio : {};
  const extTranscription = isRecord(ext.transcription) ? ext.transcription : {};
  const extFormatting = isRecord(ext.formatting) ? ext.formatting : {};
  const extPrivacy = isRecord(ext.privacy) ? ext.privacy : {};

  const overlayPos = extGeneral.overlayPosition ?? raw.overlayPosition;
  const notchStyleRaw = extGeneral.notchStyle ?? raw.notchStyle;
  const mouseButton =
    typeof extHotkeys.mouseButton === 'string'
      ? extHotkeys.mouseButton
      : typeof raw.mouseButton === 'string'
        ? raw.mouseButton
        : '';
  const mouseSendButton =
    typeof extHotkeys.mouseSendButton === 'string'
      ? extHotkeys.mouseSendButton
      : typeof raw.mouseSendButton === 'string'
        ? raw.mouseSendButton
        : '';
  const keyboardPresetRaw = extHotkeys.keyboardPreset ?? raw.keyboardPreset;
  const keyboardPreset: KeyboardPreset | undefined =
    keyboardPresetRaw === 'macbook' ||
    keyboardPresetRaw === 'mx-keys' ||
    keyboardPresetRaw === 'custom'
      ? keyboardPresetRaw
      : undefined;
  const sampleRate = extAudio.sampleRate;

  const settings: Settings = {
    general: {
      launchAtLogin: raw.launchAtLogin,
      showDockIcon: raw.showDockIcon,
      showInMenuBar:
        typeof extGeneral.showInMenuBar === 'boolean' ? extGeneral.showInMenuBar : true,
      overlayPosition:
        overlayPos === 'top' || overlayPos === 'bottom' || overlayPos === 'cursor'
          ? (overlayPos as OverlayPosition)
          : 'bottom',
      notchStyle:
        notchStyleRaw === 'notch' || notchStyleRaw === 'pill'
          ? (notchStyleRaw as NotchStyle)
          : 'pill',
      overlayAlwaysVisible:
        typeof raw.overlayAlwaysVisible === 'boolean'
          ? raw.overlayAlwaysVisible
          : raw.showFloatingWidget,
      soundEffects: raw.soundEffectsEnabled,
      theme: raw.theme,
    },
    hotkeys: {
      pushToTalk: raw.pushToTalkHotkey,
      toggleDictation: raw.handsFreeHotkey,
      commandMode: typeof extHotkeys.commandMode === 'string' ? extHotkeys.commandMode : '',
      cancelKey: typeof extHotkeys.cancelKey === 'string' ? extHotkeys.cancelKey : 'Escape',
      mouseButton,
      mouseSendButton,
      ...(keyboardPreset ? { keyboardPreset } : {}),
      ...(typeof extHotkeys.callRecording === 'string'
        ? { callRecording: extHotkeys.callRecording }
        : {}),
      ...(typeof extHotkeys.transformSelection === 'string'
        ? { transformSelection: extHotkeys.transformSelection }
        : {}),
      ...(typeof extHotkeys.quickT3Note === 'string'
        ? { quickT3Note: extHotkeys.quickT3Note }
        : {}),
    },
    audio: {
      inputDeviceId: raw.microphoneId ?? '',
      sampleRate:
        sampleRate === 16000 || sampleRate === 44100 || sampleRate === 48000 ? sampleRate : 16000,
      noiseSuppression:
        typeof extAudio.noiseSuppression === 'boolean' ? extAudio.noiseSuppression : true,
      echoCancellation:
        typeof extAudio.echoCancellation === 'boolean' ? extAudio.echoCancellation : true,
      autoGainControl:
        typeof extAudio.autoGainControl === 'boolean' ? extAudio.autoGainControl : true,
      silenceTimeoutMs:
        typeof extAudio.silenceTimeoutMs === 'number' && Number.isFinite(extAudio.silenceTimeoutMs)
          ? Math.max(0, extAudio.silenceTimeoutMs)
          : 1500,
      minSpeechDurationMs:
        typeof extAudio.minSpeechDurationMs === 'number' &&
        Number.isFinite(extAudio.minSpeechDurationMs)
          ? Math.max(0, extAudio.minSpeechDurationMs)
          : 250,
      muteSystemAudioWhileRecording: raw.autoMuteMedia,
    },
    transcription: {
      sttProvider: mapStoreSttToShared(raw.transcriptionProvider),
      sttModel: raw.transcriptionModel,
      language: raw.language,
      openaiApiKey: apiKeys.openai ?? '',
      groqApiKey: apiKeys.groq ?? '',
      deepgramApiKey: apiKeys.deepgram ?? '',
      localWhisperModelPath:
        typeof extTranscription.localWhisperModelPath === 'string'
          ? extTranscription.localWhisperModelPath
          : '',
      customEndpointUrl: raw.customEndpointUrl,
    },
    formatting: {
      enablePostProcessing: raw.postProcessingEnabled,
      llmProvider: raw.postProcessingProvider,
      llmModel: raw.postProcessingModel,
      anthropicApiKey: apiKeys.anthropic ?? '',
      ollamaBaseUrl:
        typeof extFormatting.ollamaBaseUrl === 'string' && extFormatting.ollamaBaseUrl
          ? extFormatting.ollamaBaseUrl
          : 'http://127.0.0.1:11434',
      customLlmEndpointUrl:
        typeof extFormatting.customLlmEndpointUrl === 'string'
          ? extFormatting.customLlmEndpointUrl
          : raw.customEndpointUrl,
      defaultStyle: mapToneToWritingStyle(raw.tone),
      ...(typeof extFormatting.activeStyleCategory === 'string'
        ? { activeStyleCategory: asStyleCategory(extFormatting.activeStyleCategory) }
        : {}),
      ...(typeof extFormatting.autoSwitchStyleByApp === 'boolean'
        ? { autoSwitchStyleByApp: extFormatting.autoSwitchStyleByApp }
        : {}),
      removeFillerWords: raw.removeFillerWords,
      autoPunctuation: raw.autoPunctuation,
      autoCapitalization: raw.autoCapitalization,
      smartFormatting:
        typeof extFormatting.smartFormatting === 'boolean'
          ? extFormatting.smartFormatting
          : raw.postProcessingEnabled,
      appStyleOverrides: isRecord(extFormatting.appStyleOverrides)
        ? (extFormatting.appStyleOverrides as Record<string, WritingStyle>)
        : {},
      customPrompt: raw.customPrompt,
    },
    privacy: {
      saveHistory: raw.saveHistory,
      historyRetentionDays: raw.historyRetentionDays,
      maxHistoryEntries: raw.maxHistoryEntries,
      ...(typeof extPrivacy.storeAudioRecordings === 'boolean'
        ? { storeAudioRecordings: extPrivacy.storeAudioRecordings }
        : {}),
      ...(typeof extPrivacy.callRetentionDays === 'number'
        ? { callRetentionDays: extPrivacy.callRetentionDays }
        : {}),
      sendAnalytics:
        typeof extPrivacy.sendAnalytics === 'boolean' ? extPrivacy.sendAnalytics : false,
    },
  };

  if (isRecord(ext.calls)) {
    settings.calls = ext.calls as unknown as Settings['calls'];
  }
  if (isRecord(ext.styles)) {
    settings.styles = ext.styles as unknown as Settings['styles'];
  }
  if (isRecord(ext.transforms)) {
    settings.transforms = ext.transforms as unknown as Settings['transforms'];
  }
  if (isRecord(ext.t3)) {
    settings.t3 = ext.t3 as unknown as Settings['t3'];
  }
  if (isRecord(ext.onboarding)) {
    settings.onboarding = ext.onboarding as unknown as Settings['onboarding'];
  }

  return settings;
}

export function buildStoreSettingsPatch(
  current: AppSettings,
  rawPatch: PartialSettings | Record<string, unknown>,
): Partial<AppSettings> {
  const patch = rawPatch as PartialSettings & Record<string, unknown>;
  const next: Partial<AppSettings> = {};
  const nextApiKeys: Record<string, string> = { ...(current.apiKeys ?? {}) };
  let keysModified = false;

  const currentExt = isRecord(current.extensions) ? current.extensions : {};
  const nextExt: Record<string, unknown> = { ...currentExt };
  let extModified = false;

  const mergeExtSection = (section: string, values: Record<string, unknown>): void => {
    const prev = isRecord(nextExt[section]) ? (nextExt[section] as Record<string, unknown>) : {};
    nextExt[section] = { ...prev, ...values };
    extModified = true;
  };

  if (patch.general) {
    if (patch.general.launchAtLogin !== undefined) next.launchAtLogin = patch.general.launchAtLogin;
    if (patch.general.showDockIcon !== undefined) next.showDockIcon = patch.general.showDockIcon;
    if (patch.general.overlayAlwaysVisible !== undefined) {
      next.showFloatingWidget = patch.general.overlayAlwaysVisible;
      next.overlayAlwaysVisible = patch.general.overlayAlwaysVisible;
    }
    if (patch.general.soundEffects !== undefined) {
      next.soundEffectsEnabled = patch.general.soundEffects;
    }
    if (patch.general.theme !== undefined) next.theme = patch.general.theme;
    const extGen: Record<string, unknown> = {};
    if (patch.general.showInMenuBar !== undefined) {
      extGen.showInMenuBar = patch.general.showInMenuBar;
    }
    if (patch.general.overlayPosition !== undefined) {
      extGen.overlayPosition = patch.general.overlayPosition;
      next.overlayPosition = patch.general.overlayPosition;
    }
    if (patch.general.notchStyle !== undefined) {
      extGen.notchStyle = patch.general.notchStyle;
      next.notchStyle = patch.general.notchStyle;
    }
    if (Object.keys(extGen).length > 0) mergeExtSection('general', extGen);
  }

  if (patch.hotkeys) {
    if (patch.hotkeys.pushToTalk !== undefined) next.pushToTalkHotkey = patch.hotkeys.pushToTalk;
    if (patch.hotkeys.toggleDictation !== undefined) {
      next.handsFreeHotkey = patch.hotkeys.toggleDictation;
    }
    const extHk: Record<string, unknown> = {};
    if (patch.hotkeys.commandMode !== undefined) extHk.commandMode = patch.hotkeys.commandMode;
    if (patch.hotkeys.cancelKey !== undefined) extHk.cancelKey = patch.hotkeys.cancelKey;
    if (patch.hotkeys.mouseButton !== undefined) {
      extHk.mouseButton = patch.hotkeys.mouseButton;
      next.mouseButton = patch.hotkeys.mouseButton;
    }
    if (patch.hotkeys.mouseSendButton !== undefined) {
      extHk.mouseSendButton = patch.hotkeys.mouseSendButton;
      next.mouseSendButton = patch.hotkeys.mouseSendButton;
    }
    if (patch.hotkeys.keyboardPreset !== undefined) {
      extHk.keyboardPreset = patch.hotkeys.keyboardPreset;
      next.keyboardPreset = patch.hotkeys.keyboardPreset;
    }
    if (patch.hotkeys.callRecording !== undefined) {
      extHk.callRecording = patch.hotkeys.callRecording;
    }
    if (patch.hotkeys.transformSelection !== undefined) {
      extHk.transformSelection = patch.hotkeys.transformSelection;
    }
    if (patch.hotkeys.quickT3Note !== undefined) extHk.quickT3Note = patch.hotkeys.quickT3Note;
    if (Object.keys(extHk).length > 0) mergeExtSection('hotkeys', extHk);
  }

  if (patch.audio) {
    if (patch.audio.inputDeviceId !== undefined) {
      next.microphoneId = patch.audio.inputDeviceId || null;
    }
    if (patch.audio.muteSystemAudioWhileRecording !== undefined) {
      next.autoMuteMedia = patch.audio.muteSystemAudioWhileRecording;
    }
    const extAud: Record<string, unknown> = {};
    if (patch.audio.sampleRate !== undefined) extAud.sampleRate = patch.audio.sampleRate;
    if (patch.audio.noiseSuppression !== undefined) {
      extAud.noiseSuppression = patch.audio.noiseSuppression;
    }
    if (patch.audio.echoCancellation !== undefined) {
      extAud.echoCancellation = patch.audio.echoCancellation;
    }
    if (patch.audio.autoGainControl !== undefined) {
      extAud.autoGainControl = patch.audio.autoGainControl;
    }
    if (patch.audio.silenceTimeoutMs !== undefined) {
      extAud.silenceTimeoutMs = patch.audio.silenceTimeoutMs;
    }
    if (patch.audio.minSpeechDurationMs !== undefined) {
      extAud.minSpeechDurationMs = patch.audio.minSpeechDurationMs;
    }
    if (Object.keys(extAud).length > 0) mergeExtSection('audio', extAud);
  }

  if (patch.transcription) {
    if (patch.transcription.sttProvider !== undefined) {
      next.transcriptionProvider = mapSharedSttToStore(patch.transcription.sttProvider);
    }
    if (patch.transcription.sttModel !== undefined) {
      next.transcriptionModel = patch.transcription.sttModel;
    }
    if (patch.transcription.language !== undefined) {
      next.language = patch.transcription.language;
    }
    if (patch.transcription.customEndpointUrl !== undefined) {
      next.customEndpointUrl = patch.transcription.customEndpointUrl;
    }
    if (patch.transcription.localWhisperModelPath !== undefined) {
      mergeExtSection('transcription', {
        localWhisperModelPath: patch.transcription.localWhisperModelPath,
      });
    }
    if (patch.transcription.openaiApiKey !== undefined) {
      nextApiKeys.openai = patch.transcription.openaiApiKey;
      keysModified = true;
    }
    if (patch.transcription.groqApiKey !== undefined) {
      nextApiKeys.groq = patch.transcription.groqApiKey;
      keysModified = true;
    }
    if (patch.transcription.deepgramApiKey !== undefined) {
      nextApiKeys.deepgram = patch.transcription.deepgramApiKey;
      keysModified = true;
    }
  }

  if (patch.formatting) {
    if (patch.formatting.enablePostProcessing !== undefined) {
      next.postProcessingEnabled = patch.formatting.enablePostProcessing;
    }
    if (patch.formatting.llmProvider !== undefined) {
      next.postProcessingProvider = mapSharedLlmToStore(patch.formatting.llmProvider);
    }
    if (patch.formatting.llmModel !== undefined) {
      next.postProcessingModel = patch.formatting.llmModel;
    }
    if (patch.formatting.defaultStyle !== undefined) {
      next.tone = mapWritingStyleToTone(patch.formatting.defaultStyle);
    }
    if (patch.formatting.removeFillerWords !== undefined) {
      next.removeFillerWords = patch.formatting.removeFillerWords;
    }
    if (patch.formatting.autoPunctuation !== undefined) {
      next.autoPunctuation = patch.formatting.autoPunctuation;
    }
    if (patch.formatting.autoCapitalization !== undefined) {
      next.autoCapitalization = patch.formatting.autoCapitalization;
    }
    if (patch.formatting.customPrompt !== undefined) {
      next.customPrompt = patch.formatting.customPrompt;
    }
    if (patch.formatting.anthropicApiKey !== undefined) {
      nextApiKeys.anthropic = patch.formatting.anthropicApiKey;
      keysModified = true;
    }
    const extFmt: Record<string, unknown> = {};
    if (patch.formatting.ollamaBaseUrl !== undefined) {
      extFmt.ollamaBaseUrl = patch.formatting.ollamaBaseUrl;
    }
    if (patch.formatting.customLlmEndpointUrl !== undefined) {
      extFmt.customLlmEndpointUrl = patch.formatting.customLlmEndpointUrl;
    }
    if (patch.formatting.smartFormatting !== undefined) {
      extFmt.smartFormatting = patch.formatting.smartFormatting;
    }
    if (patch.formatting.activeStyleCategory !== undefined) {
      extFmt.activeStyleCategory = patch.formatting.activeStyleCategory;
    }
    if (patch.formatting.autoSwitchStyleByApp !== undefined) {
      extFmt.autoSwitchStyleByApp = patch.formatting.autoSwitchStyleByApp;
    }
    if (patch.formatting.appStyleOverrides !== undefined) {
      extFmt.appStyleOverrides = patch.formatting.appStyleOverrides;
    }
    if (Object.keys(extFmt).length > 0) mergeExtSection('formatting', extFmt);
  }

  if (patch.privacy) {
    if (patch.privacy.saveHistory !== undefined) next.saveHistory = patch.privacy.saveHistory;
    if (patch.privacy.historyRetentionDays !== undefined) {
      next.historyRetentionDays = patch.privacy.historyRetentionDays;
    }
    if (patch.privacy.maxHistoryEntries !== undefined) {
      next.maxHistoryEntries = patch.privacy.maxHistoryEntries;
    }
    const extPriv: Record<string, unknown> = {};
    if (patch.privacy.storeAudioRecordings !== undefined) {
      extPriv.storeAudioRecordings = patch.privacy.storeAudioRecordings;
    }
    if (patch.privacy.callRetentionDays !== undefined) {
      extPriv.callRetentionDays = patch.privacy.callRetentionDays;
    }
    if (patch.privacy.sendAnalytics !== undefined) {
      extPriv.sendAnalytics = patch.privacy.sendAnalytics;
    }
    if (Object.keys(extPriv).length > 0) mergeExtSection('privacy', extPriv);
  }

  if (typeof patch.restoreClipboardAfterPaste === 'boolean') {
    next.restoreClipboardAfterPaste = patch.restoreClipboardAfterPaste;
  }
  if (
    patch.activationMode === 'push-to-talk' ||
    patch.activationMode === 'hands-free' ||
    patch.activationMode === 'both'
  ) {
    next.activationMode = patch.activationMode;
  }

  if (isRecord(patch.calls)) {
    mergeExtSection('calls', patch.calls as Record<string, unknown>);
  }
  if (isRecord(patch.styles)) {
    mergeExtSection('styles', patch.styles as Record<string, unknown>);
  }
  if (isRecord(patch.transforms)) {
    mergeExtSection('transforms', patch.transforms as Record<string, unknown>);
  }
  if (isRecord(patch.t3)) {
    mergeExtSection('t3', patch.t3 as Record<string, unknown>);
  }
  if (isRecord(patch.onboarding)) {
    mergeExtSection('onboarding', patch.onboarding as Record<string, unknown>);
  }

  if (keysModified) {
    next.apiKeys = nextApiKeys;
  }
  if (extModified) {
    next.extensions = nextExt;
  }

  return next;
}

function mapHistoryEntryToTranscriptItem(entry: HistoryEntry): TranscriptItem {
  const durationMinutes = entry.durationMs > 0 ? entry.durationMs / 60_000 : 0;
  const wpm = durationMinutes > 0 ? Math.round(entry.wordCount / durationMinutes) : 0;
  const provider: SttProvider =
    entry.provider === 'openai' ||
    entry.provider === 'groq' ||
    entry.provider === 'deepgram' ||
    entry.provider === 'custom'
      ? entry.provider
      : 'whisper-local';
  const llmProvider: LlmProvider | null =
    entry.llmProvider === 'none' ||
    entry.llmProvider === 'openai' ||
    entry.llmProvider === 'anthropic' ||
    entry.llmProvider === 'groq' ||
    entry.llmProvider === 'ollama' ||
    entry.llmProvider === 'custom'
      ? entry.llmProvider
      : null;

  return {
    id: entry.id,
    rawText: entry.rawText,
    formattedText: entry.formattedText,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    durationMs: entry.durationMs,
    wordCount: entry.wordCount,
    wpm,
    language: entry.language,
    appName: entry.appName,
    appBundleId: entry.appBundleId,
    windowTitle: entry.windowTitle,
    style: entry.style ?? 'natural',
    ...(entry.styleCategory ? { styleCategory: entry.styleCategory } : {}),
    sttProvider: provider,
    sttModel: entry.model ?? 'base.en',
    llmProvider,
    llmModel: entry.llmModel ?? null,
    appliedDictionaryIds: [],
    appliedSnippetIds: [],
    ...(entry.t3NoteSent !== undefined ? { t3NoteSent: entry.t3NoteSent } : {}),
    injected: entry.error === null,
    starred: entry.starred,
    error: entry.error,
  };
}

function mapStoreStyleToShared(profile: StoreStyleProfile): StyleProfile {
  const category = asStyleCategory(profile.category === 'custom' ? profile.id : profile.category);
  const formality: StyleProfile['formality'] =
    profile.formality === 'very-casual' ? 'casual' : profile.formality;
  return {
    id: profile.id,
    category,
    name: profile.name,
    description: profile.description,
    tone: profile.tone,
    formality,
    lengthPreference: 'balanced',
    systemPrompt: profile.customPrompt,
    ...(profile.examples[0]?.input ? { exampleInput: profile.examples[0].input } : {}),
    ...(profile.examples[0]?.output ? { exampleOutput: profile.examples[0].output } : {}),
    formattingRules: {
      removeFillerWords: profile.removeFillerWords,
      autoPunctuation: profile.autoPunctuation,
      autoCapitalization: profile.autoCapitalization,
      smartFormatting: true,
      useBulletPoints: profile.useLists,
    },
    appBundleIds: [...profile.appBundleIds],
    appNames: [...profile.appNames],
    urlPatterns: [...profile.urlPatterns],
    enabled: profile.enabled,
    isDefault: profile.isDefault,
    priority: profile.isDefault ? 10 : 0,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

function mapStoreTransformPresetToShared(preset: StoreTransformPreset): TransformPreset {
  const outputToAction: Record<StoreTransformPreset['outputFormat'], TransformActionKind> = {
    plain: 'cleanup',
    markdown: 'summarize',
    bullets: 'format-bullets',
    email: 'format-email',
    code: 'format-code',
  };
  return {
    id: preset.id,
    name: preset.name,
    description: preset.description,
    action: outputToAction[preset.outputFormat] ?? 'custom',
    prompt: preset.prompt,
    writingStyle: preset.tone ?? null,
    icon: preset.icon ?? undefined,
    isBuiltIn: preset.isBuiltIn,
    enabled: true,
    usageCount: preset.usageCount,
    createdAt: preset.createdAt,
    updatedAt: preset.updatedAt,
  };
}

function mapActionToOutputFormat(action?: TransformActionKind): StoreTransformPreset['outputFormat'] {
  switch (action) {
    case 'format-bullets':
    case 'extract-actions':
      return 'bullets';
    case 'format-email':
      return 'email';
    case 'format-code':
      return 'code';
    case 'summarize':
      return 'markdown';
    default:
      return 'plain';
  }
}

function mapActionToTransformerPreset(action: TransformActionKind): TransformerPresetKey {
  switch (action) {
    case 'summarize':
      return 'summary';
    case 'extract-actions':
      return 'action-items';
    case 'format-code':
      return 'coding-task';
    case 'cleanup':
    case 'rewrite':
    case 'expand':
    case 'shorten':
    case 'translate':
    case 'format-email':
    case 'format-bullets':
    case 'custom':
    default:
      return 'custom';
  }
}

function mapStoreDictionaryToShared(entry: StoreDictionaryEntry): DictionaryEntry {
  return {
    id: entry.id,
    phrase: entry.word,
    replacement: entry.replacement,
    aliases: [...entry.spokenForms],
    caseSensitive: entry.caseSensitive,
    enabled: entry.enabled,
    category: 'general',
    usageCount: entry.usageCount,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

function mapStoreSnippetToShared(entry: StoreSnippetEntry): SnippetEntry {
  return {
    id: entry.id,
    trigger: entry.trigger,
    expansion: entry.content,
    description: entry.description,
    aliases: [],
    matchMode: entry.wholeWord ? 'exact' : 'contains',
    enabled: entry.enabled,
    usageCount: entry.usageCount,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

function readPermissionsState(): PermissionsState {
  const status = getPermissionsStatus();
  return {
    microphone: status.microphone.status,
    accessibility: status.accessibility.granted ? 'granted' : 'denied',
  };
}

function mapTranscriberProvider(settings: Settings): ProviderPreference {
  switch (settings.transcription.sttProvider) {
    case 'openai':
      return 'openai';
    case 'groq':
      return 'groq';
    case 'whisper-local':
      return 'whisper-local';
    default:
      return 'auto';
  }
}

function chunkDataToBuffer(data: AudioChunk['data']): Buffer {
  if (Buffer.isBuffer(data)) {
    return data;
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data);
  }
  return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
}

function encodePcmS16LeToWav(pcm: Buffer, sampleRate: number, channels: number): Buffer {
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function isWavBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  );
}

function convertPcmF32LeToS16Le(floatBuffer: Buffer): Buffer {
  const sampleCount = Math.floor(floatBuffer.length / 4);
  const out = Buffer.alloc(sampleCount * 2);
  for (let i = 0; i < sampleCount; i += 1) {
    const sample = floatBuffer.readFloatLE(i * 4);
    const clamped = Number.isFinite(sample) ? Math.max(-1, Math.min(1, sample)) : 0;
    out.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }
  return out;
}

function extractWavPcmPayload(buf: Buffer): Buffer | null {
  if (!isWavBuffer(buf)) {
    return null;
  }
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    if (chunkId === 'data') {
      const dataEnd = Math.min(buf.length, dataStart + chunkSize);
      return buf.subarray(dataStart, dataEnd);
    }
    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return buf.length > 44 ? buf.subarray(44) : Buffer.alloc(0);
}

export function combineAudioChunksToWav(
  chunks: readonly AudioChunk[],
  fallbackSampleRate = 16000,
): Buffer {
  if (chunks.length === 0) {
    return Buffer.alloc(0);
  }
  const firstChunk = chunks[0];
  const sampleRate = firstChunk?.sampleRate || fallbackSampleRate || 16000;
  const channels = firstChunk?.channels || 1;

  const pcmParts: Buffer[] = [];
  for (const chunk of chunks) {
    const buf = chunkDataToBuffer(chunk.data);
    if (buf.length === 0) continue;
    if (chunk.format === 'pcm_f32le') {
      pcmParts.push(convertPcmF32LeToS16Le(buf));
    } else if (chunk.format === 'wav' || isWavBuffer(buf)) {
      if (chunks.length === 1 && isWavBuffer(buf)) {
        return buf;
      }
      const payload = extractWavPcmPayload(buf);
      if (payload && payload.length > 0) {
        pcmParts.push(payload);
      }
    } else {
      pcmParts.push(buf);
    }
  }

  const combinedPcm = Buffer.concat(pcmParts);
  if (combinedPcm.length === 0) {
    return Buffer.alloc(0);
  }
  return encodePcmS16LeToWav(combinedPcm, sampleRate, channels);
}

function toAppError(code: AppError['code'], error: unknown, recoverable = true): AppError {
  const message = error instanceof Error ? error.message : String(error);
  return {
    code,
    message,
    recoverable,
    timestamp: Date.now(),
  };
}

function safeNormalizeAccelerator(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    return normalizeAccelerator(trimmed);
  } catch {
    return null;
  }
}

export interface OpenFlowMainControllerOptions {
  userDataDir?: string;
  fetchFn?: typeof fetch;
  registerIpc?: boolean;
  registerHotkeys?: boolean;
  openHubOnStart?: boolean;
}

export class OpenFlowMainController {
  private readonly store: LocalStore;
  private readonly windows: WindowManager;
  private readonly transcriber: Transcriber;
  private readonly callsManager: CallsManager;
  private transformer: PromptTransformer;
  private readonly fetchFn: typeof fetch;
  private readonly options: OpenFlowMainControllerOptions;
  private readonly nativeInputHelper: NativeInputHelper;
  private pttHotkey: HotkeyManager | null = null;
  private toggleHotkey: HotkeyManager | null = null;
  private callEventUnsubs: Array<() => void> = [];
  private readonly guardedHubWindows = new WeakSet<BrowserWindow>();
  private readonly lastPermissionSettingsOpenAt = new Map<PermissionKind, number>();

  private appState: AppState;
  private recordedChunks: AudioChunk[] = [];
  private recordingStartedAt: number | null = null;
  private activeContext: ActiveAppContext | null = null;
  private activeTranscriptionAbort: AbortController | null = null;
  private pendingSendAfterInject = false;
  private dictationSessionSeq = 0;
  private ipcRegistered = false;
  private started = false;
  private disposed = false;

  constructor(options: OpenFlowMainControllerOptions = {}) {
    this.options = options;
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
    const storeOptions = options.userDataDir
      ? { userDataDir: options.userDataDir }
      : { electronApp: app };
    this.store = createLocalStore(storeOptions);
    this.transcriber = new Transcriber({
      provider: 'auto',
      allowFallback: true,
      fetchFn: this.fetchFn,
    });
    this.callsManager = createCallsManager({
      ...storeOptions,
      transcriber: this.transcriber,
      summarizer: { fetchFn: this.fetchFn },
    });
    this.transformer = new PromptTransformer({
      provider: 'auto',
      allowFallback: true,
      fetchFn: this.fetchFn,
    });
    this.windows = createWindowManager({
      devServerUrl: process.env.VITE_DEV_SERVER_URL,
      callbacks: {
        onStartDictation: () => {
          void this.startDictation({ mode: 'toggle' });
        },
        onStopDictation: () => {
          void this.stopDictation();
        },
        onCancelDictation: () => {
          void this.cancelDictation();
        },
        onToggleDictation: () => {
          void this.toggleDictation();
        },
        onOverlayPositionChange: (overlayPosition) => {
          if (this.disposed) {
            return;
          }
          void (async () => {
            try {
              const current = await this.store.getSettings();
              const currentExt = isRecord(current.extensions) ? current.extensions : {};
              const currentExtGeneral = isRecord(currentExt.general) ? currentExt.general : {};
              const updatedRaw = await this.store.updateSettings({
                overlayPosition,
                extensions: {
                  ...currentExt,
                  general: {
                    ...currentExtGeneral,
                    overlayPosition,
                  },
                },
              });
              if (!this.disposed) {
                this.windows.sendToHub(
                  IPC_CHANNELS.EVENT_SETTINGS_CHANGED,
                  mapStoreSettingsToShared(updatedRaw),
                );
              }
            } catch {
              // Ignore persistence errors during teardown or read-only store state.
            }
          })();
        },
        onOpenHub: () => {
          this.attachHubTestModeGuards();
        },
        onQuit: () => {
          app.quit();
        },
      },
    });

    this.nativeInputHelper = new NativeInputHelper();
    this.wireNativeInputHelper();

    this.appState = {
      status: 'idle',
      mode: 'toggle',
      isRecording: false,
      isProcessing: false,
      partialTranscript: '',
      audioLevel: 0,
      activeApp: null,
      permissions: readPermissionsState(),
      lastTranscript: null,
      lastOutcome: null,
      error: null,
      updatedAt: Date.now(),
    };
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public async start(): Promise<void> {
    if (this.disposed) {
      return;
    }
    await Promise.all([this.store.init(), this.callsManager.init()]);
    const rawSettings = await this.store.getSettings();
    const settings = mapStoreSettingsToShared(rawSettings);

    await this.syncTranscriberFromStore(settings, rawSettings);
    this.applyLoginItemSetting(settings.general.launchAtLogin);
    this.subscribeCallEvents();
    this.windows.init(settings);
    if (settings.general.overlayAlwaysVisible) {
      this.windows.showOverlay();
    }
    this.windows.updateAppState(this.appState);
    if (this.options.registerHotkeys !== false) {
      this.registerHotkeys(settings);
    } else {
      this.syncNativeInputHelper(settings, { attemptStart: false });
    }
    if (this.options.registerIpc !== false) {
      this.registerIpcHandlers();
    }
    this.started = true;
    if (this.options.openHubOnStart !== false) {
      this.windows.openHub({ focus: true });
    }
  }

  public openHub(tab?: string): void {
    if (!this.started || this.disposed) {
      return;
    }
    this.windows.openHub({ focus: true, ...(tab ? { tab } : {}) });
  }

  public ensureOverlayVisible(): void {
    if (!this.started || this.disposed) {
      return;
    }
    this.windows.showOverlay();
  }

  public prepareForQuit(): void {
    this.windows.setQuitting(true);
  }

  public async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.dictationSessionSeq += 1;
    this.pendingSendAfterInject = false;
    if (this.activeTranscriptionAbort) {
      try {
        this.activeTranscriptionAbort.abort();
      } catch {
        // Ignore abort errors during shutdown.
      }
      this.activeTranscriptionAbort = null;
    }
    for (const unsub of this.callEventUnsubs) {
      try {
        unsub();
      } catch {
        // Ignore listener teardown errors.
      }
    }
    this.callEventUnsubs = [];
    try {
      this.nativeInputHelper.dispose();
    } catch {
      // Ignore native helper teardown errors.
    }
    try {
      this.pttHotkey?.dispose();
    } catch {
      // Ignore hotkey teardown errors.
    }
    this.pttHotkey = null;
    try {
      this.toggleHotkey?.dispose();
    } catch {
      // Ignore hotkey teardown errors.
    }
    this.toggleHotkey = null;
    this.windows.setQuitting(true);
    try {
      this.windows.dispose();
    } catch {
      // Ignore window teardown errors.
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    try {
      await Promise.race([
        Promise.allSettled([this.callsManager.close(), this.store.close()]),
        new Promise<void>((resolve) => {
          timeoutId = setTimeout(resolve, 200);
          timeoutId.unref?.();
        }),
      ]);
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    }
  }

  private applyLoginItemSetting(openAtLogin: boolean): void {
    try {
      if (typeof app?.setLoginItemSettings === 'function') {
        app.setLoginItemSettings({ openAtLogin });
      }
    } catch {
      // Ignore login item failures in unsigned dev or test environments.
    }
  }

  private subscribeCallEvents(): void {
    if (this.callEventUnsubs.length > 0) {
      return;
    }
    const forward = ({ call }: { call: Parameters<typeof toCallRecording>[0] }): void => {
      if (!this.disposed) {
        this.windows.sendCallUpdated(toCallRecording(call));
      }
    };
    this.callEventUnsubs.push(
      this.callsManager.on('call:started', forward),
      this.callsManager.on('call:paused', forward),
      this.callsManager.on('call:resumed', forward),
      this.callsManager.on('call:stopped', forward),
      this.callsManager.on('call:cancelled', forward),
      this.callsManager.on('call:segment', forward),
      this.callsManager.on('call:summary', forward),
      this.callsManager.on('call:updated', forward),
    );
  }

  private updateAppState(patch: Partial<AppState>): AppState {
    this.appState = {
      ...this.appState,
      ...patch,
      updatedAt: Date.now(),
    };
    this.windows.updateAppState(this.appState);
    return this.appState;
  }

  private resolveUserDataDir(): string {
    if (this.options.userDataDir) {
      return this.options.userDataDir;
    }
    try {
      if (typeof app?.getPath === 'function') {
        return app.getPath('userData');
      }
    } catch {
      // Ignore when app.getPath is unavailable (e.g. unit tests).
    }
    return path.join(os.homedir(), 'Library', 'Application Support', 'open-flow');
  }

  private async isHubTextboxFocused(): Promise<boolean> {
    const hub = this.windows.getHubWindow();
    if (!hub || hub.isDestroyed() || !hub.isVisible()) {
      return false;
    }
    if (typeof hub.isFocused === 'function' && !hub.isFocused()) {
      return false;
    }
    if (typeof hub.webContents?.executeJavaScript !== 'function') {
      return false;
    }
    let timerId: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race<boolean>([
        hub.webContents
          .executeJavaScript(
            `(() => {
              const el = document.activeElement;
              if (!el) return false;
              if (el.isContentEditable) return true;
              const tag = (el.tagName || '').toUpperCase();
              if (tag === 'TEXTAREA') return !el.disabled && !el.readOnly;
              if (tag === 'INPUT') {
                const type = (el.type || 'text').toLowerCase();
                const nonText = new Set(['button','submit','reset','checkbox','radio','file','image','range','color','hidden']);
                return !nonText.has(type) && !el.disabled && !el.readOnly;
              }
              return false;
            })()`,
          )
          .then(Boolean),
        new Promise<boolean>((resolve) => {
          timerId = setTimeout(() => resolve(false), 150);
          timerId.unref?.();
        }),
      ]);
    } catch {
      return false;
    } finally {
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    }
  }

  private async syncTranscriberFromStore(
    settings: Settings,
    rawSettings?: AppSettings,
  ): Promise<void> {
    const [dictEntries, snippetEntries, storeStyleProfiles] = await Promise.all([
      this.store.listDictionary({ enabledOnly: true }),
      this.store.listSnippets({ enabledOnly: true }),
      this.store.listStyleProfiles({ enabledOnly: true }),
    ]);

    const dictionary: TranscriberDictionaryEntry[] = dictEntries.map((entry) => ({
      id: entry.id,
      phrase: entry.word,
      replacement: entry.replacement,
      aliases: entry.spokenForms,
      caseSensitive: entry.caseSensitive,
      enabled: entry.enabled,
    }));

    const snippets: TranscriberSnippetEntry[] = snippetEntries.map((entry) => ({
      id: entry.id,
      trigger: entry.trigger,
      expansion: entry.content,
      matchMode: entry.wholeWord ? 'exact' : 'contains',
      caseSensitive: entry.caseSensitive,
      enabled: entry.enabled,
    }));

    const styleProfilesByCategory = new Map<StyleCategory, ExternalStyleProfileLike>();
    for (const profile of storeStyleProfiles) {
      if (VALID_STYLE_CATEGORY_SET.has(profile.category)) {
        const cat = profile.category as StyleCategory;
        styleProfilesByCategory.set(cat, {
          id: cat,
          category: cat,
          tone: profile.tone,
          customPrompt: profile.customPrompt || undefined,
          removeFillers: profile.removeFillerWords,
          fixPunctuation: profile.autoPunctuation,
          autoCapitalization: profile.autoCapitalization,
          useLists: profile.useLists,
          appNames: profile.appNames,
          appBundleIds: profile.appBundleIds,
          urlPatterns: profile.urlPatterns,
        });
      }
    }
    if (settings.styles?.profiles) {
      for (const cat of STYLE_CATEGORIES) {
        const override = settings.styles.profiles[cat];
        if (override) {
          styleProfilesByCategory.set(cat, override as ExternalStyleProfileLike);
        }
      }
    }
    const styleProfilesConfig = Array.from(styleProfilesByCategory.values());

    const configuredCleanupMode = !settings.formatting.enablePostProcessing
      ? 'off'
      : settings.formatting.llmProvider === 'none'
        ? 'rules'
        : 'hybrid';

    const cleanupProvider: 'auto' | 'openai' | 'groq' =
      settings.formatting.llmProvider === 'openai'
        ? 'openai'
        : settings.formatting.llmProvider === 'groq'
          ? 'groq'
          : 'auto';

    const autoSwitchStyle =
      settings.styles?.autoSwitchByApp ?? settings.formatting.autoSwitchStyleByApp ?? true;
    const activeStyleCategory =
      settings.styles?.activeCategory ?? settings.formatting.activeStyleCategory;

    const hasCloudKey = Boolean(
      settings.transcription.openaiApiKey.trim() || settings.transcription.groqApiKey.trim(),
    );
    const sttProviderRaw = settings.transcription.sttProvider as string;
    const wantsLocalWhisper =
      !hasCloudKey || sttProviderRaw === 'whisper-local' || sttProviderRaw === 'local';
    const localCommand = discoverLocalWhisperBinary();
    const localModelPath = discoverLocalWhisperModel(
      settings.transcription.localWhisperModelPath,
      this.resolveUserDataDir(),
    );
    const hasCustomEndpoint = Boolean(settings.transcription.customEndpointUrl.trim());
    const useLocalMetalWhisper = Boolean(
      wantsLocalWhisper && !hasCustomEndpoint && localCommand && localModelPath,
    );

    const cleanupMode = useLocalMetalWhisper
      ? settings.formatting.enablePostProcessing
        ? 'rules'
        : 'off'
      : configuredCleanupMode;

    const resolvedLanguage =
      !settings.transcription.language.trim() || settings.transcription.language === 'auto'
        ? 'auto'
        : settings.transcription.language;

    this.transcriber.updateConfig({
      provider: useLocalMetalWhisper ? 'local' : mapTranscriberProvider(settings),
      allowFallback: true,
      openaiApiKey: settings.transcription.openaiApiKey || undefined,
      groqApiKey: settings.transcription.groqApiKey || undefined,
      openaiWhisperModel:
        settings.transcription.sttProvider === 'openai' && settings.transcription.sttModel
          ? settings.transcription.sttModel
          : undefined,
      groqWhisperModel:
        settings.transcription.sttProvider === 'groq' && settings.transcription.sttModel
          ? settings.transcription.sttModel
          : undefined,
      openaiCleanupModel:
        settings.formatting.llmProvider === 'openai' && settings.formatting.llmModel
          ? settings.formatting.llmModel
          : undefined,
      groqCleanupModel:
        settings.formatting.llmProvider === 'groq' && settings.formatting.llmModel
          ? settings.formatting.llmModel
          : undefined,
      localCommand: localCommand ?? undefined,
      localModelPath: localModelPath ?? (settings.transcription.localWhisperModelPath || undefined),
      localEndpoint: settings.transcription.customEndpointUrl || undefined,
      language: resolvedLanguage,
      cleanupMode,
      cleanupProvider,
      writingStyle: settings.formatting.defaultStyle,
      styleProfile: !autoSwitchStyle && activeStyleCategory ? activeStyleCategory : undefined,
      styleProfiles: styleProfilesConfig,
      removeFillers: settings.formatting.removeFillerWords,
      fixPunctuation: settings.formatting.autoPunctuation,
      autoCapitalization: settings.formatting.autoCapitalization,
      smartFormatting: settings.formatting.smartFormatting,
      customPrompt: settings.formatting.customPrompt || undefined,
      dictionary,
      snippets,
    });

    const resolvedRaw = rawSettings ?? (await this.store.getSettings());
    this.callsManager.syncFromSettings(resolvedRaw);
    this.callsManager.updateVocabulary({ dictionary, snippets });

    this.transformer = createTransformerFromSettings(settings, {
      dictionary,
      fetchFn: this.fetchFn,
    });
  }

  private attachHubTestModeGuards(): void {
    const hub = this.windows.getHubWindow();
    if (!hub || this.guardedHubWindows.has(hub)) {
      return;
    }
    this.guardedHubWindows.add(hub);

    const disableTestMode = (): void => {
      if (!this.disposed && this.nativeInputHelper.isTestMode()) {
        this.nativeInputHelper.setTestMode(false);
      }
    };

    hub.on('hide', disableTestMode);
    hub.on('closed', disableTestMode);
    if (hub.webContents && typeof hub.webContents.on === 'function') {
      hub.webContents.on('render-process-gone', disableTestMode);
    }
  }

  private resetHotkeysToIdle(): void {
    this.pttHotkey?.resetToIdle();
    this.toggleHotkey?.resetToIdle();
  }

  private triggerSystemSendEnter(): void {
    if (this.disposed || process.platform !== 'darwin') {
      return;
    }
    execFile(
      '/usr/bin/osascript',
      ['-e', 'tell application "System Events" to key code 36'],
      { timeout: 2000 },
      () => {
        // Ignore AppleScript send errors so native triggers never crash the main process.
      },
    );
  }

  private async openPermissionSettingsOnce(kind: PermissionKind): Promise<boolean> {
    const now = Date.now();
    const lastOpened = this.lastPermissionSettingsOpenAt.get(kind) ?? 0;
    if (now - lastOpened < 2000) {
      return true;
    }
    const opened = await openPermissionSettings(kind);
    if (opened) {
      this.lastPermissionSettingsOpenAt.set(kind, Date.now());
    }
    return opened;
  }

  private wireNativeInputHelper(): void {
    this.nativeInputHelper.on('trigger-down', ({ trigger }) => {
      if (this.disposed) {
        return;
      }
      const handledByPtt = this.pttHotkey?.handleNativeTriggerDown(trigger) ?? false;
      if (!handledByPtt) {
        this.toggleHotkey?.handleNativeTriggerDown(trigger);
      }
    });

    this.nativeInputHelper.on('trigger-up', ({ trigger }) => {
      if (this.disposed) {
        return;
      }
      const handledByPtt = this.pttHotkey?.handleNativeTriggerUp(trigger) ?? false;
      if (!handledByPtt) {
        this.toggleHotkey?.handleNativeTriggerUp(trigger);
      }
    });

    this.nativeInputHelper.on('send-trigger', () => {
      if (this.disposed || process.platform !== 'darwin') {
        return;
      }
      if (this.appState.isRecording) {
        // Ignore Mouse5 / send trigger while actively recording so Enter never fires mid-sentence.
        return;
      }
      if (this.appState.isProcessing || this.appState.status === 'injecting') {
        // Defer Enter until transcription & text injection finish cleanly.
        this.pendingSendAfterInject = true;
        return;
      }
      this.triggerSystemSendEnter();
    });

    this.nativeInputHelper.on('input', (inputEvent) => {
      if (this.disposed) {
        return;
      }
      this.windows.sendToHub(IPC_CHANNELS.EVENT_NATIVE_INPUT, inputEvent);
    });

    this.nativeInputHelper.on('status', (status) => {
      if (this.disposed) {
        return;
      }
      if (status.ready) {
        console.info(
          `[native-input-helper] Ready (mode=${status.mode ?? 'unknown'}, canSuppress=${String(status.canSuppress ?? false)})`,
        );
        // Release Electron globalShortcut for PTT so native helper handles true key-up with zero duplicate firing.
        this.pttHotkey?.setUseNativeInput(true);
      } else {
        console.warn(
          `[native-input-helper] Unavailable (reason=${status.reason ?? 'unknown'}, running=${String(status.running)})`,
        );
        // Keep/restore Electron globalShortcut fallback when native helper exits (e.g. accessibility_required).
        this.pttHotkey?.setUseNativeInput(false);
      }
    });

    this.nativeInputHelper.on('error', () => {
      // Keep native helper errors non-fatal; globalShortcut fallback remains active.
    });
  }

  private tryStartNativeInputHelper(options: { forceWhenTestMode?: boolean } = {}): boolean {
    if (this.disposed || process.platform !== 'darwin') {
      return false;
    }
    if (this.nativeInputHelper.isRunning()) {
      return true;
    }
    if (!this.nativeInputHelper.isAvailable()) {
      return false;
    }
    if (!options.forceWhenTestMode) {
      const permissions = readPermissionsState();
      if (permissions.accessibility !== 'granted') {
        return false;
      }
    }
    return this.nativeInputHelper.start();
  }

  private syncNativeInputHelper(
    settings: Settings,
    options: { attemptStart?: boolean } = {},
  ): void {
    const pttTrigger = settings.hotkeys.pushToTalk.trim();
    const mouseTrigger = (settings.hotkeys.mouseButton ?? '').trim();
    const toggleTrigger = settings.hotkeys.toggleDictation.trim();
    const pttNorm = safeNormalizeAccelerator(pttTrigger);
    const mouseNorm = safeNormalizeAccelerator(mouseTrigger);
    const toggleNorm = safeNormalizeAccelerator(toggleTrigger);

    const includeToggleInNative =
      Boolean(toggleTrigger) &&
      isNativeOnlyTrigger(toggleTrigger) &&
      toggleNorm !== null &&
      toggleNorm !== pttNorm &&
      toggleNorm !== mouseNorm;

    const triggers = [
      pttTrigger,
      mouseTrigger,
      includeToggleInNative ? toggleTrigger : '',
    ].filter(Boolean);
    const sendTriggers = [(settings.hotkeys.mouseSendButton ?? '').trim()].filter(Boolean);

    this.nativeInputHelper.configure({ triggers, sendTriggers });

    if (options.attemptStart) {
      this.tryStartNativeInputHelper();
    }
  }

  private registerHotkeys(settings: Settings): void {
    this.pttHotkey?.dispose();
    this.toggleHotkey?.dispose();
    this.pttHotkey = null;
    this.toggleHotkey = null;

    const pttAccelerator = settings.hotkeys.pushToTalk.trim();
    const mouseButton = (settings.hotkeys.mouseButton ?? '').trim();
    const secondaryTriggers = mouseButton ? [mouseButton] : [];
    const nativeReady = this.nativeInputHelper.isReady();

    if (pttAccelerator || secondaryTriggers.length > 0) {
      const primaryAccelerator = pttAccelerator || secondaryTriggers[0]!;
      const nativeOnly = isNativeOnlyTrigger(primaryAccelerator);
      try {
        this.pttHotkey = new HotkeyManager({
          accelerator: primaryAccelerator,
          secondaryAccelerators: secondaryTriggers,
          mode: 'push-to-talk',
          cancelAccelerator: settings.hotkeys.cancelKey || null,
          pttRepeatTimeoutMs: nativeOnly ? null : 450,
          useNativeInput: nativeReady,
          onStart: () => {
            void this.startDictation({ mode: 'hold' });
          },
          onStop: () => {
            void this.stopDictation();
          },
          onCancel: () => {
            void this.cancelDictation();
          },
        });
        this.pttHotkey.setSecondaryAccelerators(secondaryTriggers);
        this.pttHotkey.register();
      } catch {
        this.pttHotkey = null;
      }
    }

    const pttNorm = safeNormalizeAccelerator(pttAccelerator);
    const mouseNorm = safeNormalizeAccelerator(mouseButton);
    const toggleAccelerator = settings.hotkeys.toggleDictation.trim();
    const toggleNorm = safeNormalizeAccelerator(toggleAccelerator);
    if (
      toggleAccelerator &&
      toggleNorm !== null &&
      toggleNorm !== pttNorm &&
      toggleNorm !== mouseNorm
    ) {
      try {
        this.toggleHotkey = new HotkeyManager({
          accelerator: toggleAccelerator,
          mode: 'toggle',
          cancelAccelerator: settings.hotkeys.cancelKey || null,
          onStart: () => {
            void this.startDictation({ mode: 'toggle' });
          },
          onStop: () => {
            void this.stopDictation();
          },
          onCancel: () => {
            void this.cancelDictation();
          },
        });
        this.toggleHotkey.register();
      } catch {
        this.toggleHotkey = null;
      }
    }

    this.syncNativeInputHelper(settings, { attemptStart: true });
  }

  private async startDictation(options?: DictationStartOptions): Promise<void> {
    if (this.appState.isRecording || this.appState.isProcessing) {
      if (!this.appState.isRecording) {
        this.resetHotkeysToIdle();
      }
      return;
    }

    this.pendingSendAfterInject = false;
    const sessionSeq = ++this.dictationSessionSeq;
    const mode: DictationMode = options?.mode ?? 'toggle';
    const permissions = readPermissionsState();
    if (permissions.microphone !== 'granted') {
      const granted = await requestMicrophonePermission({ openSettingsIfDenied: false });
      const refreshed = readPermissionsState();
      if (!granted) {
        this.resetHotkeysToIdle();
        const err: AppError = {
          code: 'PERMISSION_DENIED',
          message: 'Microphone permission is required to start dictation.',
          recoverable: true,
          timestamp: Date.now(),
        };
        this.updateAppState({
          status: 'error',
          permissions: refreshed,
          error: err,
        });
        this.windows.sendError(err);
        return;
      }
    }

    if (sessionSeq !== this.dictationSessionSeq || this.disposed) {
      this.resetHotkeysToIdle();
      return;
    }

    this.recordedChunks = [];
    this.recordingStartedAt = Date.now();
    this.activeContext = await getActiveAppContext().catch(() => null);

    if (sessionSeq !== this.dictationSessionSeq || this.disposed) {
      this.resetHotkeysToIdle();
      return;
    }

    this.updateAppState({
      status: 'listening',
      mode,
      isRecording: true,
      isProcessing: false,
      partialTranscript: '',
      audioLevel: 0,
      activeApp: this.activeContext,
      permissions: readPermissionsState(),
      lastOutcome: null,
      error: null,
    });
    this.windows.sendRecordingStart(mode, this.recordingStartedAt);
  }

  private async stopDictation(): Promise<TranscriptItem | null> {
    this.resetHotkeysToIdle();

    if (!this.appState.isRecording) {
      return null;
    }

    const sessionSeq = this.dictationSessionSeq;
    const startedAt = this.recordingStartedAt ?? Date.now();
    const chunks = this.recordedChunks;
    this.recordedChunks = [];
    this.recordingStartedAt = null;

    this.windows.sendRecordingStop('completed');
    this.updateAppState({
      status: 'processing',
      isRecording: false,
      isProcessing: true,
      audioLevel: 0,
    });

    try {
      const rawSettings = await this.store.getSettings();
      const settings = mapStoreSettingsToShared(rawSettings);
      await this.syncTranscriberFromStore(settings, rawSettings);

      if (sessionSeq !== this.dictationSessionSeq || this.disposed) {
        this.pendingSendAfterInject = false;
        return null;
      }

      const durationMs = Math.max(
        Date.now() - startedAt,
        chunks.reduce((acc, c) => acc + c.durationMs, 0),
      );
      const wavBuffer = combineAudioChunksToWav(chunks, settings.audio.sampleRate);

      if (wavBuffer.length === 0) {
        this.pendingSendAfterInject = false;
        this.updateAppState({
          status: 'idle',
          isRecording: false,
          isProcessing: false,
        });
        return null;
      }

      const firstChunk = chunks[0];
      const abortController = new AbortController();
      this.activeTranscriptionAbort = abortController;
      let result: Awaited<ReturnType<Transcriber['transcribe']>>;
      try {
        result = await this.transcriber.transcribe(
          {
            buffer: wavBuffer,
            mimeType: 'audio/wav',
            fileName: 'dictation.wav',
            durationMs,
            sampleRate: firstChunk?.sampleRate || settings.audio.sampleRate,
            channels: firstChunk?.channels || 1,
          },
          {
            appContext: this.activeContext ?? undefined,
            signal: abortController.signal,
          },
        );
      } finally {
        if (this.activeTranscriptionAbort === abortController) {
          this.activeTranscriptionAbort = null;
        }
      }

      if (sessionSeq !== this.dictationSessionSeq || this.disposed) {
        this.pendingSendAfterInject = false;
        return null;
      }

      const finalText = result.text.trim();
      if (!finalText) {
        this.pendingSendAfterInject = false;
        this.updateAppState({
          status: 'idle',
          isRecording: false,
          isProcessing: false,
          partialTranscript: '',
          error: null,
        });
        return null;
      }

      const liveContext = await readActiveContext({ includeSelectedText: false }).catch(() => null);
      if (sessionSeq !== this.dictationSessionSeq || this.disposed) {
        this.pendingSendAfterInject = false;
        return null;
      }

      const effectiveContext: ActiveAppContext | null = liveContext?.appName
        ? {
            appName: liveContext.appName,
            bundleId: liveContext.bundleId,
            processName: liveContext.processName,
            windowTitle: liveContext.windowTitle,
            url: liveContext.url,
          }
        : this.activeContext;

      let injected = false;
      let injectionError: string | null = null;
      let outcomeReason: string | undefined;

      const openFlowFocused = isOpenFlowAppContext(effectiveContext);
      const hubTextboxFocused = openFlowFocused ? await this.isHubTextboxFocused() : false;

      if (openFlowFocused && !hubTextboxFocused) {
        this.pendingSendAfterInject = false;
        await Promise.resolve(clipboard.writeText(finalText)).catch(() => undefined);
        injected = false;
        outcomeReason = 'Select a textbox first, then dictate';
      } else {
        this.updateAppState({ status: 'injecting' });
        const injectRes = await injectText(finalText, {
          prePasteDelayMs: rawSettings.pasteDelayMs,
          restoreClipboard: rawSettings.restoreClipboardAfterPaste,
        });
        if (sessionSeq !== this.dictationSessionSeq || this.disposed) {
          this.pendingSendAfterInject = false;
          return null;
        }
        injected = injectRes.injected;
        if (!injectRes.injected) {
          if (injectRes.error) {
            injectionError = injectRes.error;
          }
          await Promise.resolve(clipboard.writeText(finalText)).catch(() => undefined);
          outcomeReason =
            injectRes.skippedReason === 'accessibility-denied'
              ? 'Enable Accessibility to paste automatically'
              : 'Select a textbox first, then dictate';
        }
        if (this.pendingSendAfterInject) {
          this.pendingSendAfterInject = false;
          if (injected) {
            this.triggerSystemSendEnter();
          }
        }
      }

      const spokenDurationMs = Math.max(durationMs, result.audioDurationMs ?? 0);
      const styleApplied = result.cleanupApplied.styleProfileApplied;
      const saved = await this.store.addHistoryEntry({
        rawText: result.rawText,
        formattedText: finalText,
        language: result.language || settings.transcription.language,
        durationMs: spokenDurationMs,
        appName: effectiveContext?.appName ?? null,
        appBundleId: effectiveContext?.bundleId ?? null,
        windowTitle: effectiveContext?.windowTitle ?? null,
        provider: result.providerUsed,
        model: result.modelUsed,
        mode: this.appState.mode === 'hold' ? 'push-to-talk' : 'hands-free',
        style: mapWritingStyleToTone(settings.formatting.defaultStyle),
        ...(styleApplied && VALID_STYLE_CATEGORY_SET.has(styleApplied)
          ? { styleCategory: styleApplied as StyleCategory }
          : {}),
        llmProvider: settings.formatting.enablePostProcessing ? settings.formatting.llmProvider : null,
        llmModel:
          settings.formatting.enablePostProcessing && settings.formatting.llmModel
            ? settings.formatting.llmModel
            : null,
        error: injectionError,
        respectSaveHistorySetting: true,
      });

      const wordCount = finalText.split(/\s+/).filter(Boolean).length;
      const wpm =
        wordCount > 0 && spokenDurationMs > 0
          ? Math.round(wordCount / (Math.max(spokenDurationMs, 500) / 60_000))
          : 0;
      const stats = await this.store.getStats();
      const totalWords = saved ? stats.totalWords : stats.totalWords + wordCount;
      const lastOutcome: LastDictationOutcome = {
        text: finalText,
        injected,
        ...(outcomeReason ? { reason: outcomeReason } : {}),
        wpm,
        wordCount,
        totalWords,
        averageWpm: stats.averageWpm || wpm,
        streakDays: Math.max(1, stats.streakDays),
        timestamp: Date.now(),
      };

      const transcriptItem: TranscriptItem = saved
        ? {
            ...mapHistoryEntryToTranscriptItem(saved),
            wpm,
            appliedDictionaryIds: result.cleanupApplied.appliedDictionaryIds,
            appliedSnippetIds: result.cleanupApplied.appliedSnippetIds,
            injected,
          }
        : {
            id: `temp-${Date.now()}`,
            rawText: result.rawText,
            formattedText: finalText,
            createdAt: Date.now(),
            durationMs: spokenDurationMs,
            wordCount,
            wpm,
            language: result.language || settings.transcription.language,
            appName: effectiveContext?.appName ?? null,
            appBundleId: effectiveContext?.bundleId ?? null,
            windowTitle: effectiveContext?.windowTitle ?? null,
            style: settings.formatting.defaultStyle,
            sttProvider:
              result.providerUsed === 'openai' || result.providerUsed === 'groq'
                ? result.providerUsed
                : 'whisper-local',
            sttModel: result.modelUsed,
            llmProvider: settings.formatting.llmProvider,
            llmModel: settings.formatting.llmModel || null,
            appliedDictionaryIds: result.cleanupApplied.appliedDictionaryIds,
            appliedSnippetIds: result.cleanupApplied.appliedSnippetIds,
            injected,
            error: injectionError,
          };

      this.windows.sendTranscriptCreated(transcriptItem);
      this.updateAppState({
        status: 'idle',
        isRecording: false,
        isProcessing: false,
        partialTranscript: '',
        activeApp: effectiveContext,
        lastTranscript: transcriptItem,
        lastOutcome,
        error: null,
      });
      return transcriptItem;
    } catch (error) {
      this.pendingSendAfterInject = false;
      this.resetHotkeysToIdle();
      if (sessionSeq !== this.dictationSessionSeq || this.disposed) {
        return null;
      }
      const appError = toAppError('STT_FAILED', error, true);
      this.windows.sendError(appError);
      this.updateAppState({
        status: 'error',
        isRecording: false,
        isProcessing: false,
        error: appError,
      });
      return null;
    }
  }

  private async cancelDictation(): Promise<void> {
    this.dictationSessionSeq += 1;
    this.pendingSendAfterInject = false;
    if (this.activeTranscriptionAbort) {
      try {
        this.activeTranscriptionAbort.abort();
      } catch {
        // Ignore abort errors on cancel.
      }
      this.activeTranscriptionAbort = null;
    }
    this.resetHotkeysToIdle();

    const wasActive = this.appState.isRecording || this.appState.isProcessing;
    const isErrorOrInjecting =
      this.appState.status === 'error' ||
      this.appState.status === 'injecting' ||
      this.appState.error !== null;

    if (!wasActive && !isErrorOrInjecting) {
      return;
    }

    this.recordedChunks = [];
    this.recordingStartedAt = null;
    if (wasActive) {
      this.windows.sendRecordingStop('cancelled');
    }
    this.updateAppState({
      status: 'idle',
      isRecording: false,
      isProcessing: false,
      partialTranscript: '',
      audioLevel: 0,
      error: null,
    });
  }

  private async toggleDictation(options?: DictationStartOptions): Promise<void> {
    if (this.appState.isRecording) {
      await this.stopDictation();
    } else {
      await this.startDictation(options);
    }
  }

  public async testProvider(input: ProviderTestInput): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      if (input.kind === 'stt' && input.provider === 'whisper-local') {
        const caps = this.transcriber.getCapabilities();
        return {
          ok: caps.localConfigured,
          latencyMs: Date.now() - start,
          error: caps.localConfigured ? undefined : 'Local Whisper binary/endpoint not configured.',
        };
      }

      if (input.kind === 'llm' && input.provider === 'none') {
        return { ok: true, latencyMs: Date.now() - start };
      }

      if (input.provider === 'ollama') {
        const baseUrl = (input.baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
        const res = await this.fetchFn(`${baseUrl}/api/tags`, {
          signal: AbortSignal.timeout(8000),
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Ollama returned HTTP ${res.status}`,
        };
      }

      if (input.provider === 'custom') {
        const baseUrl = input.baseUrl?.trim();
        if (!baseUrl) {
          return { ok: false, latencyMs: Date.now() - start, error: 'Endpoint URL is required.' };
        }
        const headers: Record<string, string> = {};
        if (input.apiKey?.trim()) {
          headers.Authorization = `Bearer ${input.apiKey.trim()}`;
        }
        const res = await this.fetchFn(baseUrl, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(8000),
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Custom endpoint returned HTTP ${res.status}`,
        };
      }

      const key = input.apiKey?.trim();
      if (!key) {
        return { ok: false, latencyMs: Date.now() - start, error: 'API key is required.' };
      }

      if (input.provider === 'openai') {
        const res = await this.fetchFn('https://api.openai.com/v1/models', {
          method: 'GET',
          headers: { Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(8000),
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `OpenAI returned HTTP ${res.status}`,
        };
      }

      if (input.provider === 'groq') {
        const res = await this.fetchFn('https://api.groq.com/openai/v1/models', {
          method: 'GET',
          headers: { Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(8000),
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Groq returned HTTP ${res.status}`,
        };
      }

      if (input.provider === 'deepgram') {
        const res = await this.fetchFn('https://api.deepgram.com/v1/projects', {
          method: 'GET',
          headers: { Authorization: `Token ${key}` },
          signal: AbortSignal.timeout(8000),
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Deepgram returned HTTP ${res.status}`,
        };
      }

      if (input.provider === 'anthropic') {
        const res = await this.fetchFn('https://api.anthropic.com/v1/models', {
          method: 'GET',
          headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
          signal: AbortSignal.timeout(8000),
        });
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Anthropic returned HTTP ${res.status}`,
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

  private registerIpcHandlers(): void {
    if (this.ipcRegistered) {
      return;
    }
    this.ipcRegistered = true;

    ipcMain.on(IPC_CHANNELS.AUDIO_CHUNK, (_event, chunk: AudioChunk) => {
      if (!this.appState.isRecording) {
        return;
      }
      this.recordedChunks.push(chunk);
      this.appState.audioLevel = chunk.rmsLevel;
      this.windows.sendAudioLevel({
        level: chunk.rmsLevel,
        timestamp: chunk.timestamp,
      });
    });

    ipcMain.handle(IPC_CHANNELS.APP_GET_STATE, () => ({
      ...this.appState,
      permissions: readPermissionsState(),
    }));
    ipcMain.handle(IPC_CHANNELS.APP_GET_VERSION, () => app.getVersion());
    ipcMain.handle(IPC_CHANNELS.APP_OPEN_HUB, () => {
      this.windows.openHub({ focus: true });
      this.attachHubTestModeGuards();
    });
    ipcMain.handle(IPC_CHANNELS.APP_CLOSE_HUB, () => {
      if (this.nativeInputHelper.isTestMode()) {
        this.nativeInputHelper.setTestMode(false);
      }
      this.windows.closeHub();
    });
    ipcMain.handle(IPC_CHANNELS.APP_TOGGLE_OVERLAY, (_event, visible?: boolean) =>
      this.windows.toggleOverlay(visible),
    );
    ipcMain.handle(IPC_CHANNELS.OVERLAY_SET_INTERACTIVE, (_event, interactive: boolean) => {
      this.windows.setOverlayIgnoreMouseEvents(!Boolean(interactive));
    });
    ipcMain.handle(IPC_CHANNELS.APP_CHECK_PERMISSIONS, () => {
      const permissions = readPermissionsState();
      this.updateAppState({ permissions });
      if (permissions.accessibility === 'granted' && this.options.registerHotkeys !== false) {
        this.tryStartNativeInputHelper();
      }
      return permissions;
    });
    ipcMain.handle(IPC_CHANNELS.APP_REQUEST_PERMISSION, async (_event, kind: PermissionKind) => {
      const granted =
        kind === 'microphone'
          ? await requestMicrophonePermission({ openSettingsIfDenied: false })
          : requestAccessibilityPermission({ openSettingsIfDenied: false });
      const permissions = readPermissionsState();
      this.updateAppState({ permissions });
      if (permissions.accessibility === 'granted' && this.options.registerHotkeys !== false) {
        this.tryStartNativeInputHelper();
      }
      if (!granted) {
        await this.openPermissionSettingsOnce(kind);
      }
      return granted;
    });
    ipcMain.handle(
      IPC_CHANNELS.APP_OPEN_PERMISSION_SETTINGS,
      async (_event, kind: PermissionKind) => this.openPermissionSettingsOnce(kind),
    );

    ipcMain.handle(IPC_CHANNELS.DICTATION_START, async (_event, options?: DictationStartOptions) => {
      await this.startDictation(options);
    });
    ipcMain.handle(IPC_CHANNELS.DICTATION_STOP, async () => this.stopDictation());
    ipcMain.handle(IPC_CHANNELS.DICTATION_CANCEL, async () => {
      await this.cancelDictation();
    });
    ipcMain.handle(IPC_CHANNELS.DICTATION_TOGGLE, async (_event, options?: DictationStartOptions) => {
      await this.toggleDictation(options);
    });
    ipcMain.handle(IPC_CHANNELS.AUDIO_DEVICES, (): AudioDevice[] => []);

    ipcMain.handle(IPC_CHANNELS.TRANSCRIPTS_LIST, async (_event, filter?: TranscriptListFilter) => {
      const needExtraFilter = Boolean(filter?.hasError !== undefined || filter?.styleCategory);
      const res = await this.store.listHistory({
        query: filter?.search,
        appName: filter?.appName,
        starredOnly: filter?.starredOnly,
        limit: needExtraFilter ? 100_000 : filter?.limit,
        offset: needExtraFilter ? 0 : filter?.offset,
        fromTimestamp: filter?.fromTimestamp,
        toTimestamp: filter?.toTimestamp,
      });
      let items = res.items.map(mapHistoryEntryToTranscriptItem);
      if (filter?.hasError !== undefined) {
        items = items.filter((item) => Boolean(item.error) === filter.hasError);
      }
      if (filter?.styleCategory) {
        items = items.filter((item) => item.styleCategory === filter.styleCategory);
      }
      if (needExtraFilter) {
        const offset = typeof filter?.offset === 'number' && filter.offset > 0 ? filter.offset : 0;
        const limit = typeof filter?.limit === 'number' && filter.limit >= 0 ? filter.limit : undefined;
        items = limit !== undefined ? items.slice(offset, offset + limit) : items.slice(offset);
      }
      return items;
    });
    ipcMain.handle(IPC_CHANNELS.TRANSCRIPTS_GET, async (_event, id: string) => {
      const entry = await this.store.getHistoryEntry(id);
      return entry ? mapHistoryEntryToTranscriptItem(entry) : null;
    });
    ipcMain.handle(
      IPC_CHANNELS.TRANSCRIPTS_UPDATE,
      async (_event, input: UpdateTranscriptInput) => {
        const updated = await this.store.updateHistoryEntry(input.id, {
          rawText: input.rawText,
          formattedText: input.formattedText,
          starred: input.starred,
          error: input.error,
          style: input.style ? mapWritingStyleToTone(input.style) : undefined,
          styleCategory: input.styleCategory,
          t3NoteSent: input.t3NoteSent,
        });
        if (!updated) {
          throw new Error(`Transcript not found: ${input.id}`);
        }
        return mapHistoryEntryToTranscriptItem(updated);
      },
    );
    ipcMain.handle(IPC_CHANNELS.TRANSCRIPTS_DELETE, async (_event, id: string) =>
      this.store.deleteHistoryEntry(id),
    );
    ipcMain.handle(IPC_CHANNELS.TRANSCRIPTS_CLEAR, async () => {
      await this.store.clearHistory();
    });
    ipcMain.handle(IPC_CHANNELS.TRANSCRIPTS_COPY, async (_event, id: string) => {
      const entry = await this.store.getHistoryEntry(id);
      if (!entry) {
        return false;
      }
      clipboard.writeText(entry.formattedText || entry.rawText);
      return true;
    });
    ipcMain.handle(
      IPC_CHANNELS.TRANSCRIPTS_EXPORT,
      async (_event, format: TranscriptExportFormat = 'json') => {
        const { items } = await this.store.listHistory({ limit: 100_000 });
        const mapped = items.map(mapHistoryEntryToTranscriptItem);
        if (format === 'txt') {
          return mapped.map((item) => item.formattedText || item.rawText).join('\n\n');
        }
        if (format === 'csv') {
          const escapeCsv = (value: string): string => `"${value.replace(/"/g, '""')}"`;
          const rows = [
            'id,createdAt,durationMs,wordCount,appName,text',
            ...mapped.map((item) =>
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
          return rows.join('\n');
        }
        return JSON.stringify(mapped, null, 2);
      },
    );
    ipcMain.handle(IPC_CHANNELS.TRANSCRIPTS_STATS, async (): Promise<TranscriptStats> => {
      const stats = await this.store.getHistoryStats();
      const minutes = stats.totalDurationMs > 0 ? stats.totalDurationMs / 60_000 : 0;
      const averageWpm = minutes > 0 ? Math.round(stats.totalWords / minutes) : 0;
      const typingTimeMs = (stats.totalWords / 40) * 60_000;
      return {
        totalTranscripts: stats.totalEntries,
        totalWords: stats.totalWords,
        totalDurationMs: stats.totalDurationMs,
        averageWpm,
        estimatedTimeSavedMs: Math.max(0, Math.round(typingTimeMs - stats.totalDurationMs)),
      };
    });

    ipcMain.handle(IPC_CHANNELS.DICTIONARY_LIST, async () => {
      const entries = await this.store.listDictionary();
      return entries.map(mapStoreDictionaryToShared);
    });
    ipcMain.handle(
      IPC_CHANNELS.DICTIONARY_ADD,
      async (_event, input: CreateDictionaryEntryInput) => {
        const created = await this.store.addDictionaryEntry({
          word: input.phrase,
          replacement: input.replacement,
          spokenForms: input.aliases,
          caseSensitive: input.caseSensitive,
          enabled: input.enabled,
        });
        const settings = mapStoreSettingsToShared(await this.store.getSettings());
        await this.syncTranscriberFromStore(settings);
        return mapStoreDictionaryToShared(created);
      },
    );
    ipcMain.handle(
      IPC_CHANNELS.DICTIONARY_UPDATE,
      async (_event, input: UpdateDictionaryEntryInput) => {
        const updated = await this.store.updateDictionaryEntry(input.id, {
          word: input.phrase,
          replacement: input.replacement,
          spokenForms: input.aliases,
          caseSensitive: input.caseSensitive,
          enabled: input.enabled,
        });
        if (!updated) {
          throw new Error(`Dictionary entry not found: ${input.id}`);
        }
        const settings = mapStoreSettingsToShared(await this.store.getSettings());
        await this.syncTranscriberFromStore(settings);
        return mapStoreDictionaryToShared(updated);
      },
    );
    ipcMain.handle(IPC_CHANNELS.DICTIONARY_DELETE, async (_event, id: string) => {
      const deleted = await this.store.deleteDictionaryEntry(id);
      if (deleted) {
        const settings = mapStoreSettingsToShared(await this.store.getSettings());
        await this.syncTranscriberFromStore(settings);
      }
      return deleted;
    });

    ipcMain.handle(IPC_CHANNELS.SNIPPETS_LIST, async () => {
      const entries = await this.store.listSnippets();
      return entries.map(mapStoreSnippetToShared);
    });
    ipcMain.handle(IPC_CHANNELS.SNIPPETS_ADD, async (_event, input: CreateSnippetEntryInput) => {
      const created = await this.store.addSnippet({
        trigger: input.trigger,
        content: input.expansion,
        description: input.description,
        wholeWord: input.matchMode === 'exact',
        enabled: input.enabled,
      });
      const settings = mapStoreSettingsToShared(await this.store.getSettings());
      await this.syncTranscriberFromStore(settings);
      return mapStoreSnippetToShared(created);
    });
    ipcMain.handle(IPC_CHANNELS.SNIPPETS_UPDATE, async (_event, input: UpdateSnippetEntryInput) => {
      const updated = await this.store.updateSnippet(input.id, {
        trigger: input.trigger,
        content: input.expansion,
        description: input.description,
        wholeWord: input.matchMode !== undefined ? input.matchMode === 'exact' : undefined,
        enabled: input.enabled,
      });
      if (!updated) {
        throw new Error(`Snippet entry not found: ${input.id}`);
      }
      const settings = mapStoreSettingsToShared(await this.store.getSettings());
      await this.syncTranscriberFromStore(settings);
      return mapStoreSnippetToShared(updated);
    });
    ipcMain.handle(IPC_CHANNELS.SNIPPETS_DELETE, async (_event, id: string) => {
      const deleted = await this.store.deleteSnippet(id);
      if (deleted) {
        const settings = mapStoreSettingsToShared(await this.store.getSettings());
        await this.syncTranscriberFromStore(settings);
      }
      return deleted;
    });

    ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, async () => {
      const raw = await this.store.getSettings();
      return mapStoreSettingsToShared(raw);
    });
    ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, async (_event, patch: PartialSettings) => {
      const current = await this.store.getSettings();
      const storePatch = buildStoreSettingsPatch(current, patch);
      const updatedRaw = await this.store.updateSettings(storePatch);
      const updated = mapStoreSettingsToShared(updatedRaw);
      this.applyLoginItemSetting(updated.general.launchAtLogin);
      this.windows.applySettings(updated);
      if (this.options.registerHotkeys !== false) {
        this.registerHotkeys(updated);
      } else {
        this.syncNativeInputHelper(updated, { attemptStart: false });
      }
      await this.syncTranscriberFromStore(updated, updatedRaw);
      return updated;
    });
    ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, async () => {
      const resetRaw = await this.store.resetSettings();
      const reset = mapStoreSettingsToShared(resetRaw);
      this.applyLoginItemSetting(reset.general.launchAtLogin);
      this.windows.applySettings(reset);
      if (this.options.registerHotkeys !== false) {
        this.registerHotkeys(reset);
      } else {
        this.syncNativeInputHelper(reset, { attemptStart: false });
      }
      await this.syncTranscriberFromStore(reset, resetRaw);
      return reset;
    });

    // Calls
    ipcMain.handle(IPC_CHANNELS.CALLS_LIST, async (_event, filter?: CallListFilter) => {
      const res = await this.callsManager.listCalls({
        query: filter?.search,
        platform: filter?.platform,
        status:
          filter?.status === 'idle' || filter?.status === 'failed'
            ? filter.status === 'failed'
              ? 'error'
              : undefined
            : filter?.status,
        starredOnly: filter?.starredOnly,
        tag: filter?.tag,
        fromTimestamp: filter?.fromTimestamp,
        toTimestamp: filter?.toTimestamp,
        limit: filter?.limit,
        offset: filter?.offset,
      });
      return res.items.map(toCallRecording);
    });
    ipcMain.handle(IPC_CHANNELS.CALLS_GET, async (_event, id: string) => {
      const call = await this.callsManager.getCall(id);
      return call ? toCallRecording(call) : null;
    });
    ipcMain.handle(
      IPC_CHANNELS.CALLS_START,
      async (_event, options?: StartCallRecordingOptions) => {
        const call = await this.callsManager.startCall({
          title: options?.title,
          platform: options?.platform,
          participants: options?.participants?.map((p) => p.name || p.speakerLabel),
          tags: options?.tags,
          replaceActive: true,
        });
        return toCallRecording(call);
      },
    );
    ipcMain.handle(IPC_CHANNELS.CALLS_STOP, async (_event, id?: string) => {
      const active = id ? await this.callsManager.getCall(id) : this.callsManager.getActiveCall();
      if (!active) {
        return null;
      }
      const stopped = await this.callsManager.stopCall(active.id);
      return toCallRecording(stopped);
    });
    ipcMain.handle(IPC_CHANNELS.CALLS_UPDATE, async (_event, input: UpdateCallRecordingInput) => {
      const updated = await this.callsManager.updateCall(input.id, {
        title: input.title,
        platform: input.platform,
        participants: input.participants?.map((p) => p.name || p.speakerLabel),
        tags: input.tags,
        starred: input.starred,
      });
      if (!updated) {
        throw new Error(`Call recording not found: ${input.id}`);
      }
      return toCallRecording(updated);
    });
    ipcMain.handle(IPC_CHANNELS.CALLS_DELETE, async (_event, id: string) =>
      this.callsManager.deleteCall(id),
    );
    ipcMain.handle(
      IPC_CHANNELS.CALLS_EXPORT,
      async (_event, id: string, format: CallExportFormat = 'md') => {
        const mappedFormat: CallsManagerExportFormat = format === 'md' ? 'markdown' : format;
        return this.callsManager.exportCall(id, mappedFormat);
      },
    );
    ipcMain.handle(IPC_CHANNELS.CALLS_GET_TRANSCRIPT, async (_event, callId: string) => {
      const call = await this.callsManager.getCall(callId);
      return call ? toCallTranscript(call) : null;
    });
    ipcMain.handle(IPC_CHANNELS.CALLS_SUMMARIZE, async (_event, callId: string) => {
      const existing = await this.callsManager.getCall(callId);
      if (!existing) {
        return null;
      }
      await this.callsManager.generateSummary(callId);
      const updated = await this.callsManager.getCall(callId);
      return updated ? toCallTranscript(updated) : null;
    });

    // Style Profiles
    ipcMain.handle(IPC_CHANNELS.STYLE_LIST, async () => {
      const profiles = await this.store.listStyleProfiles();
      return profiles
        .filter((p) => VALID_STYLE_CATEGORY_SET.has(p.category === 'custom' ? p.id : p.category))
        .map(mapStoreStyleToShared);
    });
    ipcMain.handle(IPC_CHANNELS.STYLE_GET, async (_event, category: StyleCategory) => {
      const profile = await this.store.getStyleProfileByCategory(category);
      return profile ? mapStoreStyleToShared(profile) : null;
    });
    ipcMain.handle(IPC_CHANNELS.STYLE_UPDATE, async (_event, input: UpdateStyleProfileInput) => {
      const updated = await this.store.updateStyleProfile(input.id, {
        name: input.name,
        description: input.description,
        enabled: input.enabled,
        isDefault: input.isDefault,
        tone: input.tone ? mapWritingStyleToTone(input.tone) : undefined,
        formality: input.formality,
        removeFillerWords: input.formattingRules?.removeFillerWords,
        autoPunctuation: input.formattingRules?.autoPunctuation,
        autoCapitalization: input.formattingRules?.autoCapitalization,
        useLists: input.formattingRules?.useBulletPoints,
        appBundleIds: input.appBundleIds,
        appNames: input.appNames,
        urlPatterns: input.urlPatterns,
        customPrompt: input.systemPrompt,
        examples:
          input.exampleInput !== undefined && input.exampleOutput !== undefined
            ? [{ input: input.exampleInput, output: input.exampleOutput }]
            : undefined,
      });
      if (!updated) {
        throw new Error(`Style profile not found: ${input.id}`);
      }
      const rawSettings = await this.store.getSettings();
      const settings = mapStoreSettingsToShared(rawSettings);
      await this.syncTranscriberFromStore(settings, rawSettings);
      return mapStoreStyleToShared(updated);
    });
    ipcMain.handle(IPC_CHANNELS.STYLE_SET_ACTIVE, async (_event, category: StyleCategory) => {
      const current = await this.store.getSettings();
      const prevStyles = isRecord(current.extensions?.styles)
        ? (current.extensions.styles as Record<string, unknown>)
        : {};
      const storePatch = buildStoreSettingsPatch(current, {
        formatting: { activeStyleCategory: category },
        styles: {
          ...prevStyles,
          activeCategory: category,
        } as PartialSettings['styles'],
      });
      const updatedRaw = await this.store.updateSettings(storePatch);
      const updated = mapStoreSettingsToShared(updatedRaw);
      this.windows.applySettings(updated);
      await this.syncTranscriberFromStore(updated, updatedRaw);
      return updated;
    });
    ipcMain.handle(
      IPC_CHANNELS.STYLE_RESOLVE_FOR_APP,
      async (_event, context?: ActiveAppContext | null) => {
        const resolved = await this.store.resolveStyleProfileForContext({
          appBundleId: context?.bundleId ?? undefined,
          appName: context?.appName ?? undefined,
          url: context?.url ?? undefined,
        });
        return resolved ? mapStoreStyleToShared(resolved) : null;
      },
    );

    // Transform Presets & Execution
    ipcMain.handle(IPC_CHANNELS.TRANSFORM_LIST_PRESETS, async () => {
      const presets = await this.store.listTransformPresets();
      return presets.map(mapStoreTransformPresetToShared);
    });
    ipcMain.handle(
      IPC_CHANNELS.TRANSFORM_ADD_PRESET,
      async (_event, input: CreateTransformPresetInput) => {
        const created = await this.store.addTransformPreset({
          name: input.name,
          description: input.description,
          prompt: input.prompt,
          icon: input.icon ?? null,
          tone: input.writingStyle ? mapWritingStyleToTone(input.writingStyle) : null,
          outputFormat: mapActionToOutputFormat(input.action),
          isBuiltIn: input.isBuiltIn,
        });
        return mapStoreTransformPresetToShared(created);
      },
    );
    ipcMain.handle(
      IPC_CHANNELS.TRANSFORM_UPDATE_PRESET,
      async (_event, input: UpdateTransformPresetInput) => {
        const updated = await this.store.updateTransformPreset(input.id, {
          name: input.name,
          description: input.description,
          prompt: input.prompt,
          icon: input.icon ?? undefined,
          tone:
            input.writingStyle !== undefined
              ? input.writingStyle
                ? mapWritingStyleToTone(input.writingStyle)
                : null
              : undefined,
          outputFormat: input.action ? mapActionToOutputFormat(input.action) : undefined,
        });
        if (!updated) {
          throw new Error(`Transform preset not found: ${input.id}`);
        }
        return mapStoreTransformPresetToShared(updated);
      },
    );
    ipcMain.handle(IPC_CHANNELS.TRANSFORM_DELETE_PRESET, async (_event, id: string) =>
      this.store.deleteTransformPreset(id),
    );
    ipcMain.handle(IPC_CHANNELS.TRANSFORM_RUN, async (_event, input: TransformExecutionInput) => {
      const storedPreset = await this.store.getTransformPreset(input.presetId);
      const sharedPreset = storedPreset ? mapStoreTransformPresetToShared(storedPreset) : null;
      const presetKey: TransformerPresetKey = sharedPreset
        ? mapActionToTransformerPreset(sharedPreset.action)
        : (input.presetId as TransformerPresetKey);
      const customInstructions = [
        storedPreset?.prompt ?? '',
        input.targetLanguage ? `Translate/output in ${input.targetLanguage}.` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const result = await this.transformer.transform({
        transcript: input.text,
        preset: presetKey,
        customInstructions: customInstructions || undefined,
        context: input.context ?? undefined,
      });
      if (storedPreset) {
        await this.store.recordTransformPresetUsage(storedPreset.id);
      }
      await this.store.addTransformHistoryEntry({
        presetId: storedPreset?.id ?? null,
        presetName: storedPreset?.name ?? input.presetId,
        prompt: storedPreset?.prompt ?? '',
        inputText: input.text,
        outputText: result.structuredPrompt,
        provider: result.providerUsed,
        model: result.modelUsed,
        durationMs: result.durationMs,
      });
      const llmProvider: LlmProvider | null =
        result.providerUsed === 'heuristic' ? 'none' : result.providerUsed;
      return {
        presetId: input.presetId,
        inputText: input.text,
        outputText: result.structuredPrompt,
        llmProvider,
        llmModel: result.modelUsed || null,
        durationMs: result.durationMs,
        timestamp: Date.now(),
      } satisfies TransformExecutionResult;
    });

    // Keyword Rules
    ipcMain.handle(IPC_CHANNELS.KEYWORD_RULES_LIST, async () => this.store.listKeywordRules());
    ipcMain.handle(
      IPC_CHANNELS.KEYWORD_RULES_ADD,
      async (_event, input: CreateKeywordRuleInput) => this.store.addKeywordRule(input),
    );
    ipcMain.handle(
      IPC_CHANNELS.KEYWORD_RULES_UPDATE,
      async (_event, input: UpdateKeywordRuleInput) => {
        const updated = await this.store.updateKeywordRule(input.id, input);
        if (!updated) {
          throw new Error(`Keyword rule not found: ${input.id}`);
        }
        return updated;
      },
    );
    ipcMain.handle(IPC_CHANNELS.KEYWORD_RULES_DELETE, async (_event, id: string) =>
      this.store.deleteKeywordRule(id),
    );

    // T3 Note Delivery
    ipcMain.handle(IPC_CHANNELS.T3_NOTE_SEND, async (_event, payload: T3NotePayload) => {
      const rawSettings = await this.store.getSettings();
      const settings = mapStoreSettingsToShared(rawSettings);
      return this.transformer.sendT3NotePayload(payload, {
        enabled: true,
        endpointUrl: settings.t3?.endpointUrl || undefined,
        authToken: settings.t3?.apiKey || undefined,
        project: payload.project ?? settings.t3?.defaultProject ?? undefined,
      });
    });

    ipcMain.handle(IPC_CHANNELS.PROVIDER_TEST, async (_event, input: ProviderTestInput) =>
      this.testProvider(input),
    );
    ipcMain.handle(IPC_CHANNELS.CONTEXT_ACTIVE_APP, async () => getActiveAppContext());
    ipcMain.handle(IPC_CHANNELS.TEXT_INJECT, async (_event, text: string) => {
      const res = await injectText(text);
      return res.injected;
    });
    ipcMain.handle(IPC_CHANNELS.INPUT_SET_TEST_MODE, (_event, enabled: boolean) => {
      const nextEnabled = Boolean(enabled);
      this.nativeInputHelper.setTestMode(nextEnabled);
      if (nextEnabled) {
        this.attachHubTestModeGuards();
        this.tryStartNativeInputHelper({ forceWhenTestMode: true });
      }
      return {
        active: nextEnabled && this.nativeInputHelper.isRunning(),
        helperAvailable: this.nativeInputHelper.isAvailable(),
      };
    });
  }
}

let controller: OpenFlowMainController | null = null;
let startPromise: Promise<void> | null = null;
let quitDisposeDone = false;

if (typeof app?.requestSingleInstanceLock === 'function' && !process.env.VITEST) {
  const hasSingleInstanceLock = app.requestSingleInstanceLock();
  if (!hasSingleInstanceLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      void startPromise?.then(() => {
        controller?.openHub();
        controller?.ensureOverlayVisible();
      });
    });

    app.on('activate', () => {
      void startPromise?.then(() => {
        controller?.openHub();
        controller?.ensureOverlayVisible();
      });
    });

    app.on('before-quit', () => {
      controller?.prepareForQuit();
    });

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        app.quit();
      }
    });

    app.on('will-quit', (event) => {
      if (controller && !controller.isDisposed() && !quitDisposeDone) {
        event.preventDefault();
        quitDisposeDone = true;
        void controller.dispose().finally(() => {
          app.quit();
        });
      }
    });

    startPromise = app.whenReady().then(async () => {
      controller = new OpenFlowMainController();
      await controller.start();
    });
  }
}
