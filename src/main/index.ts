import { app, clipboard, ipcMain } from 'electron';
import { HotkeyManager } from './hotkey';
import { getActiveAppContext, injectText } from './injector';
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
  type TonePreset,
} from './store';
import {
  Transcriber,
  type DictionaryEntry as TranscriberDictionaryEntry,
  type ProviderPreference,
  type SnippetEntry as TranscriberSnippetEntry,
} from './transcriber';
import { createWindowManager, type WindowManager } from './windows';
import {
  IPC_CHANNELS,
  type ActiveAppContext,
  type AppError,
  type AppState,
  type AudioChunk,
  type AudioDevice,
  type CreateDictionaryEntryInput,
  type CreateSnippetEntryInput,
  type DictationMode,
  type DictationStartOptions,
  type DictionaryEntry,
  type LlmProvider,
  type PartialSettings,
  type PermissionKind,
  type PermissionsState,
  type ProviderTestInput,
  type ProviderTestResult,
  type Settings,
  type SnippetEntry,
  type SttProvider,
  type TranscriptExportFormat,
  type TranscriptItem,
  type TranscriptListFilter,
  type TranscriptStats,
  type UpdateDictionaryEntryInput,
  type UpdateSnippetEntryInput,
  type WritingStyle,
} from '../shared/types';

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
  if (provider === 'groq') {
    return 'custom';
  }
  return provider;
}

function mapToneToWritingStyle(tone: TonePreset): WritingStyle {
  return tone;
}

function mapWritingStyleToTone(style: WritingStyle): TonePreset {
  if (style === 'casual' || style === 'formal' || style === 'concise' || style === 'natural') {
    return style;
  }
  return 'natural';
}

function mapStoreSettingsToShared(raw: AppSettings): Settings {
  const apiKeys = raw.apiKeys ?? {};
  return {
    general: {
      launchAtLogin: raw.launchAtLogin,
      showDockIcon: raw.showDockIcon,
      showInMenuBar: true,
      overlayPosition: 'bottom',
      overlayAlwaysVisible: raw.showFloatingWidget,
      soundEffects: raw.soundEffectsEnabled,
      theme: raw.theme,
    },
    hotkeys: {
      pushToTalk: raw.pushToTalkHotkey,
      toggleDictation: raw.handsFreeHotkey,
      commandMode: '',
      cancelKey: 'Escape',
    },
    audio: {
      inputDeviceId: raw.microphoneId ?? '',
      sampleRate: 16000,
      noiseSuppression: true,
      echoCancellation: true,
      autoGainControl: true,
      silenceTimeoutMs: 1500,
      minSpeechDurationMs: 250,
      muteSystemAudioWhileRecording: raw.autoMuteMedia,
    },
    transcription: {
      sttProvider: mapStoreSttToShared(raw.transcriptionProvider),
      sttModel: raw.transcriptionModel,
      language: raw.language,
      openaiApiKey: apiKeys.openai ?? '',
      groqApiKey: apiKeys.groq ?? '',
      deepgramApiKey: apiKeys.deepgram ?? '',
      localWhisperModelPath: '',
      customEndpointUrl: raw.customEndpointUrl,
    },
    formatting: {
      enablePostProcessing: raw.postProcessingEnabled,
      llmProvider: raw.postProcessingProvider,
      llmModel: raw.postProcessingModel,
      anthropicApiKey: apiKeys.anthropic ?? '',
      ollamaBaseUrl: 'http://127.0.0.1:11434',
      customLlmEndpointUrl: raw.customEndpointUrl,
      defaultStyle: mapToneToWritingStyle(raw.tone),
      removeFillerWords: raw.removeFillerWords,
      autoPunctuation: raw.autoPunctuation,
      autoCapitalization: raw.autoCapitalization,
      smartFormatting: raw.postProcessingEnabled,
      appStyleOverrides: {},
      customPrompt: raw.customPrompt,
    },
    privacy: {
      saveHistory: raw.saveHistory,
      historyRetentionDays: raw.historyRetentionDays,
      sendAnalytics: false,
    },
  };
}

function buildStoreSettingsPatch(current: AppSettings, patch: PartialSettings): Partial<AppSettings> {
  const next: Partial<AppSettings> = {};
  const nextApiKeys: Record<string, string> = { ...(current.apiKeys ?? {}) };
  let keysModified = false;

  if (patch.general) {
    if (patch.general.launchAtLogin !== undefined) next.launchAtLogin = patch.general.launchAtLogin;
    if (patch.general.showDockIcon !== undefined) next.showDockIcon = patch.general.showDockIcon;
    if (patch.general.overlayAlwaysVisible !== undefined) {
      next.showFloatingWidget = patch.general.overlayAlwaysVisible;
    }
    if (patch.general.soundEffects !== undefined) {
      next.soundEffectsEnabled = patch.general.soundEffects;
    }
    if (patch.general.theme !== undefined) next.theme = patch.general.theme;
  }

  if (patch.hotkeys) {
    if (patch.hotkeys.pushToTalk !== undefined) next.pushToTalkHotkey = patch.hotkeys.pushToTalk;
    if (patch.hotkeys.toggleDictation !== undefined) {
      next.handsFreeHotkey = patch.hotkeys.toggleDictation;
    }
  }

  if (patch.audio) {
    if (patch.audio.inputDeviceId !== undefined) {
      next.microphoneId = patch.audio.inputDeviceId || null;
    }
    if (patch.audio.muteSystemAudioWhileRecording !== undefined) {
      next.autoMuteMedia = patch.audio.muteSystemAudioWhileRecording;
    }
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
  }

  if (patch.privacy) {
    if (patch.privacy.saveHistory !== undefined) next.saveHistory = patch.privacy.saveHistory;
    if (patch.privacy.historyRetentionDays !== undefined) {
      next.historyRetentionDays = patch.privacy.historyRetentionDays;
    }
  }

  if (keysModified) {
    next.apiKeys = nextApiKeys;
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

  return {
    id: entry.id,
    rawText: entry.rawText,
    formattedText: entry.formattedText,
    createdAt: entry.createdAt,
    durationMs: entry.durationMs,
    wordCount: entry.wordCount,
    wpm,
    language: entry.language,
    appName: entry.appName,
    appBundleId: entry.appBundleId,
    windowTitle: entry.windowTitle,
    style: 'natural',
    sttProvider: provider,
    sttModel: entry.model ?? 'base.en',
    llmProvider: null,
    llmModel: null,
    appliedDictionaryIds: [],
    appliedSnippetIds: [],
    injected: entry.error === null,
    error: entry.error,
  };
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

function toAppError(code: AppError['code'], error: unknown, recoverable = true): AppError {
  const message = error instanceof Error ? error.message : String(error);
  return {
    code,
    message,
    recoverable,
    timestamp: Date.now(),
  };
}

class OpenFlowMainController {
  private readonly store: LocalStore;
  private readonly windows: WindowManager;
  private readonly transcriber: Transcriber;
  private pttHotkey: HotkeyManager | null = null;
  private toggleHotkey: HotkeyManager | null = null;

  private appState: AppState;
  private recordedChunks: AudioChunk[] = [];
  private recordingStartedAt: number | null = null;
  private activeContext: ActiveAppContext | null = null;
  private ipcRegistered = false;
  private disposed = false;

  constructor() {
    this.store = createLocalStore({ electronApp: app });
    this.transcriber = new Transcriber({
      provider: 'auto',
      allowFallback: true,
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
        onOpenHub: () => {
          this.windows.openHub();
        },
        onQuit: () => {
          app.quit();
        },
      },
    });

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
      error: null,
      updatedAt: Date.now(),
    };
  }

  public async start(): Promise<void> {
    await this.store.init();
    const rawSettings = await this.store.getSettings();
    const settings = mapStoreSettingsToShared(rawSettings);

    await this.syncTranscriberFromStore(settings);
    this.windows.init(settings);
    this.windows.updateAppState(this.appState);
    this.registerHotkeys(settings);
    this.registerIpcHandlers();
    this.windows.openHub({ focus: true });
  }

  public openHub(): void {
    this.windows.openHub({ focus: true });
  }

  public async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.pttHotkey?.dispose();
    this.toggleHotkey?.dispose();
    this.windows.setQuitting(true);
    this.windows.dispose();
    await this.store.close();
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

  private async syncTranscriberFromStore(settings: Settings): Promise<void> {
    const [dictEntries, snippetEntries] = await Promise.all([
      this.store.listDictionary({ enabledOnly: true }),
      this.store.listSnippets({ enabledOnly: true }),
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

    this.transcriber.updateConfig({
      provider: mapTranscriberProvider(settings),
      allowFallback: true,
      openaiApiKey: settings.transcription.openaiApiKey || undefined,
      groqApiKey: settings.transcription.groqApiKey || undefined,
      localModelPath: settings.transcription.localWhisperModelPath || undefined,
      localEndpoint: settings.transcription.customEndpointUrl || undefined,
      language: settings.transcription.language,
      cleanupMode: settings.formatting.enablePostProcessing ? 'hybrid' : 'off',
      writingStyle: settings.formatting.defaultStyle,
      removeFillers: settings.formatting.removeFillerWords,
      fixPunctuation: settings.formatting.autoPunctuation,
      autoCapitalization: settings.formatting.autoCapitalization,
      smartFormatting: settings.formatting.smartFormatting,
      customPrompt: settings.formatting.customPrompt || undefined,
      dictionary,
      snippets,
    });
  }

  private registerHotkeys(settings: Settings): void {
    this.pttHotkey?.dispose();
    this.toggleHotkey?.dispose();

    const pttAccelerator = settings.hotkeys.pushToTalk.trim();
    if (pttAccelerator) {
      this.pttHotkey = new HotkeyManager({
        accelerator: pttAccelerator,
        mode: 'push-to-talk',
        cancelAccelerator: settings.hotkeys.cancelKey || null,
        pttRepeatTimeoutMs: 450,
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
      this.pttHotkey.register();
    }

    const toggleAccelerator = settings.hotkeys.toggleDictation.trim();
    if (toggleAccelerator && toggleAccelerator !== pttAccelerator) {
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
    }
  }

  private async startDictation(options?: DictationStartOptions): Promise<void> {
    if (this.appState.isRecording || this.appState.isProcessing) {
      return;
    }

    const mode: DictationMode = options?.mode ?? 'toggle';
    const permissions = readPermissionsState();
    if (permissions.microphone !== 'granted') {
      const granted = await requestMicrophonePermission({ openSettingsIfDenied: false });
      const refreshed = readPermissionsState();
      if (!granted) {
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

    this.recordedChunks = [];
    this.recordingStartedAt = Date.now();
    this.activeContext = await getActiveAppContext().catch(() => null);

    this.updateAppState({
      status: 'listening',
      mode,
      isRecording: true,
      isProcessing: false,
      partialTranscript: '',
      audioLevel: 0,
      activeApp: this.activeContext,
      permissions: readPermissionsState(),
      error: null,
    });
    this.windows.sendRecordingStart(mode, this.recordingStartedAt);
  }

  private async stopDictation(): Promise<TranscriptItem | null> {
    if (!this.appState.isRecording) {
      return null;
    }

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
      await this.syncTranscriberFromStore(settings);

      const audioBuffers = chunks.map((c) => chunkDataToBuffer(c.data));
      const combined = Buffer.concat(audioBuffers);
      const durationMs = Math.max(
        Date.now() - startedAt,
        chunks.reduce((acc, c) => acc + c.durationMs, 0),
      );

      if (combined.length === 0) {
        this.updateAppState({
          status: 'idle',
          isRecording: false,
          isProcessing: false,
        });
        return null;
      }

      const firstChunk = chunks[0];
      const wavBuffer = isWavBuffer(combined)
        ? combined
        : encodePcmS16LeToWav(
            combined,
            firstChunk?.sampleRate || settings.audio.sampleRate,
            firstChunk?.channels || 1,
          );

      const result = await this.transcriber.transcribe(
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
        },
      );

      const finalText = result.text.trim();
      let injected = false;
      let injectionError: string | null = null;

      if (finalText) {
        this.updateAppState({ status: 'injecting' });
        const injectRes = await injectText(finalText, {
          prePasteDelayMs: rawSettings.pasteDelayMs,
          restoreClipboard: rawSettings.restoreClipboardAfterPaste,
        });
        injected = injectRes.injected;
        if (!injectRes.injected && injectRes.error) {
          injectionError = injectRes.error;
        }
      }

      const saved = await this.store.addHistoryEntry({
        rawText: result.rawText,
        formattedText: result.text,
        language: result.language || settings.transcription.language,
        durationMs: result.durationMs,
        appName: this.activeContext?.appName ?? null,
        appBundleId: this.activeContext?.bundleId ?? null,
        windowTitle: this.activeContext?.windowTitle ?? null,
        provider: result.providerUsed,
        model: result.modelUsed,
        mode: this.appState.mode === 'hold' ? 'push-to-talk' : 'hands-free',
        error: injectionError,
        respectSaveHistorySetting: true,
      });

      const wordCount = finalText ? finalText.split(/\s+/).length : 0;
      const transcriptItem: TranscriptItem = saved
        ? {
            ...mapHistoryEntryToTranscriptItem(saved),
            appliedDictionaryIds: result.cleanupApplied.appliedDictionaryIds,
            appliedSnippetIds: result.cleanupApplied.appliedSnippetIds,
            injected,
          }
        : {
            id: `temp-${Date.now()}`,
            rawText: result.rawText,
            formattedText: result.text,
            createdAt: Date.now(),
            durationMs: result.durationMs,
            wordCount,
            wpm:
              result.durationMs > 0
                ? Math.round(wordCount / (result.durationMs / 60_000))
                : 0,
            language: result.language || settings.transcription.language,
            appName: this.activeContext?.appName ?? null,
            appBundleId: this.activeContext?.bundleId ?? null,
            windowTitle: this.activeContext?.windowTitle ?? null,
            style: settings.formatting.defaultStyle,
            sttProvider: settings.transcription.sttProvider,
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
        lastTranscript: transcriptItem,
        error: null,
      });
      return transcriptItem;
    } catch (error) {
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
    if (!this.appState.isRecording && !this.appState.isProcessing) {
      return;
    }
    this.recordedChunks = [];
    this.recordingStartedAt = null;
    this.windows.sendRecordingStop('cancelled');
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

  private async testProvider(input: ProviderTestInput): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      if (input.kind === 'stt') {
        if (input.provider === 'whisper-local') {
          const caps = this.transcriber.getCapabilities();
          return {
            ok: caps.localConfigured,
            latencyMs: Date.now() - start,
            error: caps.localConfigured ? undefined : 'Local Whisper binary/endpoint not configured.',
          };
        }
        const key = input.apiKey?.trim();
        if (!key) {
          return { ok: false, error: 'API key is required.' };
        }
        return { ok: true, latencyMs: Date.now() - start };
      }

      const llmProvider = input.provider as LlmProvider;
      if (llmProvider === 'none') {
        return { ok: true, latencyMs: Date.now() - start };
      }
      if (llmProvider === 'ollama') {
        const baseUrl = (input.baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
        const res = await fetch(`${baseUrl}/api/tags`);
        return {
          ok: res.ok,
          latencyMs: Date.now() - start,
          error: res.ok ? undefined : `Ollama returned HTTP ${res.status}`,
        };
      }
      if (!input.apiKey?.trim()) {
        return { ok: false, error: 'API key is required.' };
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
    });
    ipcMain.handle(IPC_CHANNELS.APP_CLOSE_HUB, () => {
      this.windows.closeHub();
    });
    ipcMain.handle(IPC_CHANNELS.APP_TOGGLE_OVERLAY, (_event, visible?: boolean) =>
      this.windows.toggleOverlay(visible),
    );
    ipcMain.handle(IPC_CHANNELS.APP_CHECK_PERMISSIONS, () => {
      const permissions = readPermissionsState();
      this.updateAppState({ permissions });
      return permissions;
    });
    ipcMain.handle(IPC_CHANNELS.APP_REQUEST_PERMISSION, async (_event, kind: PermissionKind) => {
      const granted =
        kind === 'microphone'
          ? await requestMicrophonePermission({ openSettingsIfDenied: true })
          : requestAccessibilityPermission({ openSettingsIfDenied: true });
      this.updateAppState({ permissions: readPermissionsState() });
      return granted;
    });
    ipcMain.handle(
      IPC_CHANNELS.APP_OPEN_PERMISSION_SETTINGS,
      async (_event, kind: PermissionKind) => openPermissionSettings(kind),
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
      const res = await this.store.listHistory({
        query: filter?.search,
        appName: filter?.appName,
        limit: filter?.limit,
        offset: filter?.offset,
        fromTimestamp: filter?.fromTimestamp,
        toTimestamp: filter?.toTimestamp,
      });
      return res.items.map(mapHistoryEntryToTranscriptItem);
    });
    ipcMain.handle(IPC_CHANNELS.TRANSCRIPTS_GET, async (_event, id: string) => {
      const entry = await this.store.getHistoryEntry(id);
      return entry ? mapHistoryEntryToTranscriptItem(entry) : null;
    });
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
      this.windows.applySettings(updated);
      this.registerHotkeys(updated);
      await this.syncTranscriberFromStore(updated);
      return updated;
    });
    ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, async () => {
      const resetRaw = await this.store.resetSettings();
      const reset = mapStoreSettingsToShared(resetRaw);
      this.windows.applySettings(reset);
      this.registerHotkeys(reset);
      await this.syncTranscriberFromStore(reset);
      return reset;
    });

    ipcMain.handle(IPC_CHANNELS.PROVIDER_TEST, async (_event, input: ProviderTestInput) =>
      this.testProvider(input),
    );
    ipcMain.handle(IPC_CHANNELS.CONTEXT_ACTIVE_APP, async () => getActiveAppContext());
    ipcMain.handle(IPC_CHANNELS.TEXT_INJECT, async (_event, text: string) => {
      const res = await injectText(text);
      return res.injected;
    });
  }
}

let controller: OpenFlowMainController | null = null;

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    controller?.openHub();
  });

  app.on('activate', () => {
    controller?.openHub();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    void controller?.dispose();
  });

  void app.whenReady().then(async () => {
    controller = new OpenFlowMainController();
    await controller.start();
  });
}
