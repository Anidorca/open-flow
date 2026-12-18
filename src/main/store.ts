import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import fsp, { type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import type { App } from 'electron';

export const STORE_SCHEMA_VERSION = 1;

export type StoreDomain = 'settings' | 'history' | 'dictionary' | 'snippets';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ActivationMode = 'push-to-talk' | 'hands-free' | 'both';
export type TranscriptionProvider = 'local-whisper' | 'openai' | 'groq' | 'deepgram' | 'custom';
export type PostProcessingProvider = 'none' | 'openai' | 'anthropic' | 'ollama' | 'custom';
export type TonePreset = 'natural' | 'casual' | 'formal' | 'concise';
export type DictationMode = 'push-to-talk' | 'hands-free' | 'file';

export interface AppSettings {
  launchAtLogin: boolean;
  showDockIcon: boolean;
  showFloatingWidget: boolean;
  soundEffectsEnabled: boolean;
  theme: ThemeMode;

  pushToTalkHotkey: string;
  handsFreeHotkey: string;
  activationMode: ActivationMode;

  microphoneId: string | null;
  autoMuteMedia: boolean;
  vadSensitivity: number;

  language: string;
  transcriptionProvider: TranscriptionProvider;
  transcriptionModel: string;

  postProcessingEnabled: boolean;
  postProcessingProvider: PostProcessingProvider;
  postProcessingModel: string;
  tone: TonePreset;
  removeFillerWords: boolean;
  autoPunctuation: boolean;
  autoCapitalization: boolean;
  customEndpointUrl: string;
  customPrompt: string;
  apiKeys: Record<string, string>;

  saveHistory: boolean;
  historyRetentionDays: number;
  maxHistoryEntries: number;
  contextAwarenessEnabled: boolean;
  pasteDelayMs: number;
  restoreClipboardAfterPaste: boolean;
}

export const DEFAULT_SETTINGS: Readonly<AppSettings> = Object.freeze({
  launchAtLogin: false,
  showDockIcon: true,
  showFloatingWidget: true,
  soundEffectsEnabled: true,
  theme: 'system',

  pushToTalkHotkey: 'Alt+Space',
  handsFreeHotkey: 'CommandOrControl+Shift+Space',
  activationMode: 'both',

  microphoneId: null,
  autoMuteMedia: true,
  vadSensitivity: 0.5,

  language: 'en',
  transcriptionProvider: 'local-whisper',
  transcriptionModel: 'base.en',

  postProcessingEnabled: true,
  postProcessingProvider: 'none',
  postProcessingModel: '',
  tone: 'natural',
  removeFillerWords: true,
  autoPunctuation: true,
  autoCapitalization: true,
  customEndpointUrl: '',
  customPrompt: '',
  apiKeys: {},

  saveHistory: true,
  historyRetentionDays: 90,
  maxHistoryEntries: 5000,
  contextAwarenessEnabled: true,
  pasteDelayMs: 50,
  restoreClipboardAfterPaste: true,
});

export interface HistoryEntry {
  id: string;
  createdAt: number;
  updatedAt: number;
  rawText: string;
  formattedText: string;
  language: string;
  durationMs: number;
  wordCount: number;
  appName: string | null;
  appBundleId: string | null;
  windowTitle: string | null;
  provider: string | null;
  model: string | null;
  mode: DictationMode;
  starred: boolean;
  error: string | null;
}

export interface CreateHistoryEntryInput {
  id?: string;
  createdAt?: number;
  rawText: string;
  formattedText?: string;
  language?: string;
  durationMs?: number;
  wordCount?: number;
  appName?: string | null;
  appBundleId?: string | null;
  windowTitle?: string | null;
  provider?: string | null;
  model?: string | null;
  mode?: DictationMode;
  starred?: boolean;
  error?: string | null;
  /** When true, skips persisting if `settings.saveHistory` is false and returns null. */
  respectSaveHistorySetting?: boolean;
}

export interface UpdateHistoryEntryInput {
  formattedText?: string;
  rawText?: string;
  starred?: boolean;
  error?: string | null;
}

export interface HistoryQueryOptions {
  query?: string;
  starredOnly?: boolean;
  appName?: string;
  fromTimestamp?: number;
  toTimestamp?: number;
  limit?: number;
  offset?: number;
}

export interface HistoryListResult {
  items: HistoryEntry[];
  total: number;
  hasMore: boolean;
}

export interface HistoryStats {
  totalEntries: number;
  totalWords: number;
  totalDurationMs: number;
  starredCount: number;
  topApps: Array<{ appName: string; count: number }>;
}

export interface DictionaryEntry {
  id: string;
  word: string;
  spokenForms: string[];
  replacement: string | null;
  caseSensitive: boolean;
  notes: string;
  usageCount: number;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CreateDictionaryEntryInput {
  id?: string;
  word: string;
  spokenForms?: string[];
  replacement?: string | null;
  caseSensitive?: boolean;
  notes?: string;
  enabled?: boolean;
}

export interface UpdateDictionaryEntryInput {
  word?: string;
  spokenForms?: string[];
  replacement?: string | null;
  caseSensitive?: boolean;
  notes?: string;
  enabled?: boolean;
}

export interface DictionaryQueryOptions {
  query?: string;
  enabledOnly?: boolean;
}

export interface SnippetEntry {
  id: string;
  trigger: string;
  content: string;
  description: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  enabled: boolean;
  usageCount: number;
  lastUsedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface CreateSnippetInput {
  id?: string;
  trigger: string;
  content: string;
  description?: string;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  enabled?: boolean;
}

export interface UpdateSnippetInput {
  trigger?: string;
  content?: string;
  description?: string;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  enabled?: boolean;
}

export interface SnippetQueryOptions {
  query?: string;
  enabledOnly?: boolean;
}

export interface SnippetApplyResult {
  text: string;
  matchedIds: string[];
}

export interface StorePaths {
  baseDir: string;
  settingsPath: string;
  historyPath: string;
  dictionaryPath: string;
  snippetsPath: string;
}

export interface StoreChangeEvent {
  domain: StoreDomain;
}

export interface StoreExportPayload {
  version: number;
  exportedAt: number;
  settings: AppSettings;
  history: HistoryEntry[];
  dictionary: DictionaryEntry[];
  snippets: SnippetEntry[];
}

export interface LocalStoreOptions {
  /** Override directory for persisted files (defaults to `path.join(app.getPath('userData'), 'store')`). */
  userDataDir?: string;
  /** Optional subdirectory inside `userDataDir` (defaults to `'store'` when using Electron `userData`, or `''` when `userDataDir` is explicitly provided). */
  subDir?: string;
  /** Optional Electron `App` instance (mainly for testing/DI). */
  electronApp?: Pick<App, 'getPath'>;
  /** Optional logger for non-fatal corruption recovery warnings. */
  logger?: Pick<Console, 'warn' | 'error'>;
}

export class StoreValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreValidationError';
  }
}

interface PersistedEnvelope<T> {
  version: number;
  updatedAt: number;
  data: T;
}

const VALID_THEMES = new Set<ThemeMode>(['system', 'light', 'dark']);
const VALID_ACTIVATION_MODES = new Set<ActivationMode>(['push-to-talk', 'hands-free', 'both']);
const VALID_TRANSCRIPTION_PROVIDERS = new Set<TranscriptionProvider>([
  'local-whisper',
  'openai',
  'groq',
  'deepgram',
  'custom',
]);
const VALID_POST_PROCESSING_PROVIDERS = new Set<PostProcessingProvider>([
  'none',
  'openai',
  'anthropic',
  'ollama',
  'custom',
]);
const VALID_TONES = new Set<TonePreset>(['natural', 'casual', 'formal', 'concise']);
const VALID_DICTATION_MODES = new Set<DictationMode>(['push-to-talk', 'hands-free', 'file']);

const RENAME_RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const RENAME_MAX_ATTEMPTS = 4;
const RENAME_BASE_DELAY_MS = 15;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function clampInteger(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function normalizeOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWholeWordPattern(trigger: string): string {
  const escaped = escapeRegExp(trigger);
  const chars = Array.from(trigger);
  const firstChar = chars[0] ?? '';
  const lastChar = chars[chars.length - 1] ?? '';
  const startsWord = /^[\p{L}\p{N}_]$/u.test(firstChar);
  const endsWord = /^[\p{L}\p{N}_]$/u.test(lastChar);
  const prefix = startsWord
    ? '(?<![\\p{L}\\p{N}_])'
    : `(?<=^|[\\s"'(\\[{])(?<!${escapeRegExp(firstChar)})`;
  const suffix = endsWord
    ? '(?![\\p{L}\\p{N}_])'
    : `(?=$|[\\s,.;:!?)\\]}"'\\u2014\\u2013\\u2026])(?!${escapeRegExp(lastChar)})`;
  return `${prefix}${escaped}${suffix}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeSettings(raw: unknown): AppSettings {
  const input = isRecord(raw) ? raw : {};
  const rawApiKeys = isRecord(input.apiKeys) ? input.apiKeys : {};
  const apiKeys: Record<string, string> = {};
  for (const [key, val] of Object.entries(rawApiKeys)) {
    const cleanKey = key.trim();
    if (cleanKey && typeof val === 'string') {
      apiKeys[cleanKey] = val;
    }
  }

  return {
    launchAtLogin: normalizeBoolean(input.launchAtLogin, DEFAULT_SETTINGS.launchAtLogin),
    showDockIcon: normalizeBoolean(input.showDockIcon, DEFAULT_SETTINGS.showDockIcon),
    showFloatingWidget: normalizeBoolean(input.showFloatingWidget, DEFAULT_SETTINGS.showFloatingWidget),
    soundEffectsEnabled: normalizeBoolean(input.soundEffectsEnabled, DEFAULT_SETTINGS.soundEffectsEnabled),
    theme: VALID_THEMES.has(input.theme as ThemeMode) ? (input.theme as ThemeMode) : DEFAULT_SETTINGS.theme,

    pushToTalkHotkey: normalizeString(input.pushToTalkHotkey, DEFAULT_SETTINGS.pushToTalkHotkey).trim() || DEFAULT_SETTINGS.pushToTalkHotkey,
    handsFreeHotkey: normalizeString(input.handsFreeHotkey, DEFAULT_SETTINGS.handsFreeHotkey).trim() || DEFAULT_SETTINGS.handsFreeHotkey,
    activationMode: VALID_ACTIVATION_MODES.has(input.activationMode as ActivationMode)
      ? (input.activationMode as ActivationMode)
      : DEFAULT_SETTINGS.activationMode,

    microphoneId: normalizeOptionalString(input.microphoneId),
    autoMuteMedia: normalizeBoolean(input.autoMuteMedia, DEFAULT_SETTINGS.autoMuteMedia),
    vadSensitivity: clampNumber(input.vadSensitivity, DEFAULT_SETTINGS.vadSensitivity, 0, 1),

    language: normalizeString(input.language, DEFAULT_SETTINGS.language).trim() || DEFAULT_SETTINGS.language,
    transcriptionProvider: VALID_TRANSCRIPTION_PROVIDERS.has(input.transcriptionProvider as TranscriptionProvider)
      ? (input.transcriptionProvider as TranscriptionProvider)
      : DEFAULT_SETTINGS.transcriptionProvider,
    transcriptionModel: normalizeString(input.transcriptionModel, DEFAULT_SETTINGS.transcriptionModel),

    postProcessingEnabled: normalizeBoolean(input.postProcessingEnabled, DEFAULT_SETTINGS.postProcessingEnabled),
    postProcessingProvider: VALID_POST_PROCESSING_PROVIDERS.has(input.postProcessingProvider as PostProcessingProvider)
      ? (input.postProcessingProvider as PostProcessingProvider)
      : DEFAULT_SETTINGS.postProcessingProvider,
    postProcessingModel: normalizeString(input.postProcessingModel, DEFAULT_SETTINGS.postProcessingModel),
    tone: VALID_TONES.has(input.tone as TonePreset) ? (input.tone as TonePreset) : DEFAULT_SETTINGS.tone,
    removeFillerWords: normalizeBoolean(input.removeFillerWords, DEFAULT_SETTINGS.removeFillerWords),
    autoPunctuation: normalizeBoolean(input.autoPunctuation, DEFAULT_SETTINGS.autoPunctuation),
    autoCapitalization: normalizeBoolean(input.autoCapitalization, DEFAULT_SETTINGS.autoCapitalization),
    customEndpointUrl: normalizeString(input.customEndpointUrl, DEFAULT_SETTINGS.customEndpointUrl).trim(),
    customPrompt: normalizeString(input.customPrompt, DEFAULT_SETTINGS.customPrompt),
    apiKeys,

    saveHistory: normalizeBoolean(input.saveHistory, DEFAULT_SETTINGS.saveHistory),
    historyRetentionDays: clampInteger(input.historyRetentionDays, DEFAULT_SETTINGS.historyRetentionDays, 0, 36500),
    maxHistoryEntries: clampInteger(input.maxHistoryEntries, DEFAULT_SETTINGS.maxHistoryEntries, 1, 100000),
    contextAwarenessEnabled: normalizeBoolean(input.contextAwarenessEnabled, DEFAULT_SETTINGS.contextAwarenessEnabled),
    pasteDelayMs: clampInteger(input.pasteDelayMs, DEFAULT_SETTINGS.pasteDelayMs, 0, 5000),
    restoreClipboardAfterPaste: normalizeBoolean(
      input.restoreClipboardAfterPaste,
      DEFAULT_SETTINGS.restoreClipboardAfterPaste,
    ),
  };
}

function sanitizeHistoryEntry(raw: unknown): HistoryEntry | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID();
  const rawText = typeof raw.rawText === 'string' ? raw.rawText : '';
  const formattedText = typeof raw.formattedText === 'string' ? raw.formattedText : rawText;
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id,
    createdAt,
    updatedAt,
    rawText,
    formattedText,
    language: normalizeString(raw.language, 'en').trim() || 'en',
    durationMs: clampInteger(raw.durationMs, 0, 0, Number.MAX_SAFE_INTEGER),
    wordCount: clampInteger(raw.wordCount, countWords(formattedText), 0, Number.MAX_SAFE_INTEGER),
    appName: normalizeOptionalString(raw.appName),
    appBundleId: normalizeOptionalString(raw.appBundleId),
    windowTitle: normalizeOptionalString(raw.windowTitle),
    provider: normalizeOptionalString(raw.provider),
    model: normalizeOptionalString(raw.model),
    mode: VALID_DICTATION_MODES.has(raw.mode as DictationMode) ? (raw.mode as DictationMode) : 'push-to-talk',
    starred: normalizeBoolean(raw.starred, false),
    error: normalizeOptionalString(raw.error),
  };
}

function sanitizeHistoryList(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: HistoryEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const entry = sanitizeHistoryEntry(item);
    if (entry && !seen.has(entry.id)) {
      seen.add(entry.id);
      items.push(entry);
    }
  }
  items.sort((a, b) => b.createdAt - a.createdAt);
  return items;
}

function sanitizeSpokenForms(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const forms: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue;
    }
    const trimmed = item.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      forms.push(trimmed);
    }
  }
  return forms;
}

function sanitizeDictionaryEntry(raw: unknown): DictionaryEntry | null {
  if (!isRecord(raw) || typeof raw.word !== 'string') {
    return null;
  }
  const word = raw.word.trim();
  if (!word) {
    return null;
  }
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID(),
    word,
    spokenForms: sanitizeSpokenForms(raw.spokenForms),
    replacement: normalizeOptionalString(raw.replacement),
    caseSensitive: normalizeBoolean(raw.caseSensitive, false),
    notes: normalizeString(raw.notes, ''),
    usageCount: clampInteger(raw.usageCount, 0, 0, Number.MAX_SAFE_INTEGER),
    enabled: normalizeBoolean(raw.enabled, true),
    createdAt,
    updatedAt,
  };
}

function sanitizeDictionaryList(raw: unknown): DictionaryEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: DictionaryEntry[] = [];
  const seenIds = new Set<string>();
  const seenExact = new Set<string>();
  const seenInsensitive = new Set<string>();
  const seenAnyLower = new Set<string>();
  for (const item of raw) {
    const entry = sanitizeDictionaryEntry(item);
    if (!entry) {
      continue;
    }
    const lower = entry.word.toLowerCase();
    const conflicts = entry.caseSensitive
      ? seenExact.has(entry.word) || seenInsensitive.has(lower)
      : seenAnyLower.has(lower);
    if (!seenIds.has(entry.id) && !conflicts) {
      seenIds.add(entry.id);
      seenExact.add(entry.word);
      seenAnyLower.add(lower);
      if (!entry.caseSensitive) {
        seenInsensitive.add(lower);
      }
      items.push(entry);
    }
  }
  return items;
}

function sanitizeSnippetEntry(raw: unknown): SnippetEntry | null {
  if (!isRecord(raw) || typeof raw.trigger !== 'string' || typeof raw.content !== 'string') {
    return null;
  }
  const trigger = raw.trigger.trim();
  if (!trigger || raw.content.length === 0) {
    return null;
  }
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID(),
    trigger,
    content: raw.content,
    description: normalizeString(raw.description, ''),
    caseSensitive: normalizeBoolean(raw.caseSensitive, false),
    wholeWord: normalizeBoolean(raw.wholeWord, true),
    enabled: normalizeBoolean(raw.enabled, true),
    usageCount: clampInteger(raw.usageCount, 0, 0, Number.MAX_SAFE_INTEGER),
    lastUsedAt:
      typeof raw.lastUsedAt === 'number' && Number.isFinite(raw.lastUsedAt) ? raw.lastUsedAt : null,
    createdAt,
    updatedAt,
  };
}

function sanitizeSnippetList(raw: unknown): SnippetEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: SnippetEntry[] = [];
  const seenIds = new Set<string>();
  const seenExact = new Set<string>();
  const seenInsensitive = new Set<string>();
  const seenAnyLower = new Set<string>();
  for (const item of raw) {
    const entry = sanitizeSnippetEntry(item);
    if (!entry) {
      continue;
    }
    const lower = entry.trigger.toLowerCase();
    const conflicts = entry.caseSensitive
      ? seenExact.has(entry.trigger) || seenInsensitive.has(lower)
      : seenAnyLower.has(lower);
    if (!seenIds.has(entry.id) && !conflicts) {
      seenIds.add(entry.id);
      seenExact.add(entry.trigger);
      seenAnyLower.add(lower);
      if (!entry.caseSensitive) {
        seenInsensitive.add(lower);
      }
      items.push(entry);
    }
  }
  return items;
}

/**
 * Best-effort directory fsync so newly renamed files are durable on POSIX filesystems.
 * Platforms or mounts that do not support directory fsync are safely ignored.
 */
async function syncParentDirectory(dirPath: string): Promise<void> {
  if (process.platform === 'win32') {
    return;
  }
  let dirHandle: FileHandle | undefined;
  try {
    dirHandle = await fsp.open(dirPath, fs.constants.O_RDONLY);
    await dirHandle.sync();
  } catch (error) {
    const code = getErrorCode(error);
    if (code !== 'EINVAL' && code !== 'EPERM' && code !== 'EISDIR' && code !== 'EBADF') {
      throw error;
    }
  } finally {
    await dirHandle?.close().catch(() => undefined);
  }
}

async function renameWithRetry(srcPath: string, destPath: string): Promise<void> {
  for (let attempt = 1; attempt <= RENAME_MAX_ATTEMPTS; attempt += 1) {
    try {
      await fsp.rename(srcPath, destPath);
      return;
    } catch (error) {
      const code = getErrorCode(error);
      if (!code || !RENAME_RETRY_CODES.has(code) || attempt === RENAME_MAX_ATTEMPTS) {
        throw error;
      }
      await sleep(RENAME_BASE_DELAY_MS * attempt);
    }
  }
}

/**
 * Atomically writes UTF-8 JSON to `filePath` using write-to-temp + fsync + backup + atomic rename.
 */
async function writeJsonAtomic<T>(filePath: string, data: T): Promise<void> {
  const dirPath = path.dirname(filePath);
  await fsp.mkdir(dirPath, { recursive: true });

  const envelope: PersistedEnvelope<T> = {
    version: STORE_SCHEMA_VERSION,
    updatedAt: Date.now(),
    data,
  };

  const serialized = `${JSON.stringify(envelope, null, 2)}\n`;
  const tempPath = path.join(
    dirPath,
    `${path.basename(filePath)}.${process.pid}.${crypto.randomUUID()}.tmp`,
  );
  const backupPath = `${filePath}.bak`;

  let fileHandle: FileHandle | undefined;
  try {
    fileHandle = await fsp.open(tempPath, 'w', 0o600);
    await fileHandle.writeFile(serialized, 'utf8');
    await fileHandle.sync();
    await fileHandle.close();
    fileHandle = undefined;

    try {
      await fsp.copyFile(filePath, backupPath);
    } catch (backupError) {
      if (getErrorCode(backupError) !== 'ENOENT') {
        throw backupError;
      }
    }

    await renameWithRetry(tempPath, filePath);
    await syncParentDirectory(dirPath);
  } catch (error) {
    await fileHandle?.close().catch(() => undefined);
    await fsp.unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

function unwrapEnvelope<T>(parsed: unknown, sanitize: (raw: unknown) => T): T {
  if (isRecord(parsed) && 'version' in parsed && 'data' in parsed) {
    return sanitize(parsed.data);
  }
  return sanitize(parsed);
}

/**
 * Local persistent store for Open Flow (`settings`, `history`, `dictionary`, `snippets`)
 * backed by crash-safe atomic JSON files under Electron's `app.getPath('userData')`.
 */
export class LocalStore {
  private readonly options: LocalStoreOptions;
  private readonly emitter = new EventEmitter();
  private readonly fileQueues = new Map<string, Promise<void>>();

  private baseDir: string | null = null;
  private initPromise: Promise<void> | null = null;
  private initialized = false;
  private closed = false;

  private settings: AppSettings = cloneValue(DEFAULT_SETTINGS);
  private history: HistoryEntry[] = [];
  private dictionary: DictionaryEntry[] = [];
  private snippets: SnippetEntry[] = [];

  constructor(options: LocalStoreOptions = {}) {
    this.options = options;
    this.emitter.setMaxListeners(50);
  }

  public async init(): Promise<void> {
    if (this.initialized) {
      return;
    }
    if (this.closed) {
      throw new Error('LocalStore has been closed.');
    }
    if (!this.initPromise) {
      this.initPromise = this.performInit().catch((error) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  private async ensureInitialized(): Promise<void> {
    if (this.closed) {
      throw new Error('LocalStore has been closed.');
    }
    if (!this.initialized) {
      await this.init();
    }
  }

  private async resolveBaseDir(): Promise<string> {
    if (this.baseDir) {
      return this.baseDir;
    }

    let rootDir: string;
    let defaultSubDir = 'store';

    if (this.options.userDataDir) {
      rootDir = path.resolve(this.options.userDataDir);
      defaultSubDir = '';
    } else if (this.options.electronApp) {
      rootDir = path.resolve(this.options.electronApp.getPath('userData'));
    } else {
      const electronModule = (await import('electron')) as {
        app?: Pick<App, 'getPath'>;
        default?: { app?: Pick<App, 'getPath'> };
      };
      const electronApp = electronModule.app ?? electronModule.default?.app;
      if (!electronApp || typeof electronApp.getPath !== 'function') {
        throw new Error(
          'Electron app.getPath("userData") is unavailable. Pass userDataDir when using LocalStore outside Electron.',
        );
      }
      rootDir = path.resolve(electronApp.getPath('userData'));
    }

    const subDir = this.options.subDir !== undefined ? this.options.subDir : defaultSubDir;
    this.baseDir = subDir ? path.join(rootDir, subDir) : rootDir;
    return this.baseDir;
  }

  private buildPaths(baseDir: string): StorePaths {
    return {
      baseDir,
      settingsPath: path.join(baseDir, 'settings.json'),
      historyPath: path.join(baseDir, 'history.json'),
      dictionaryPath: path.join(baseDir, 'dictionary.json'),
      snippetsPath: path.join(baseDir, 'snippets.json'),
    };
  }

  public async getStorePaths(): Promise<StorePaths> {
    if (this.closed) {
      throw new Error('LocalStore has been closed.');
    }
    const baseDir = await this.resolveBaseDir();
    return this.buildPaths(baseDir);
  }

  private async performInit(): Promise<void> {
    const baseDir = await this.resolveBaseDir();
    await fsp.mkdir(baseDir, { recursive: true });
    await this.cleanupStaleTempFiles(baseDir);

    const paths = this.buildPaths(baseDir);
    const [settings, history, dictionary, snippets] = await Promise.all([
      this.loadDomainFile(paths.settingsPath, () => cloneValue(DEFAULT_SETTINGS), sanitizeSettings),
      this.loadDomainFile(paths.historyPath, () => [], sanitizeHistoryList),
      this.loadDomainFile(paths.dictionaryPath, () => [], sanitizeDictionaryList),
      this.loadDomainFile(paths.snippetsPath, () => [], sanitizeSnippetList),
    ]);

    this.settings = settings;
    this.history = history;
    this.dictionary = dictionary;
    this.snippets = snippets;
    this.initialized = true;
  }

  private async cleanupStaleTempFiles(dirPath: string): Promise<void> {
    try {
      const entries = await fsp.readdir(dirPath, { withFileTypes: true });
      await Promise.all(
        entries
          .filter((entry) => entry.isFile() && entry.name.endsWith('.tmp'))
          .map((entry) => fsp.unlink(path.join(dirPath, entry.name)).catch(() => undefined)),
      );
    } catch {
      // Ignore directory read errors during best-effort temp cleanup.
    }
  }

  private async loadDomainFile<T>(
    filePath: string,
    getDefault: () => T,
    sanitize: (raw: unknown) => T,
  ): Promise<T> {
    const primaryResult = await this.tryReadJson(filePath);
    if (primaryResult.status === 'ok') {
      return unwrapEnvelope(primaryResult.value, sanitize);
    }

    if (primaryResult.status === 'corrupt') {
      await this.quarantineCorruptFile(filePath, primaryResult.error);
      const backupResult = await this.tryReadJson(`${filePath}.bak`);
      if (backupResult.status === 'ok') {
        const recovered = unwrapEnvelope(backupResult.value, sanitize);
        await writeJsonAtomic(filePath, recovered);
        return recovered;
      }
      const fallback = getDefault();
      await writeJsonAtomic(filePath, fallback);
      return fallback;
    }

    // Primary file does not exist yet: try backup if present, otherwise initialize lazily in memory.
    const backupResult = await this.tryReadJson(`${filePath}.bak`);
    if (backupResult.status === 'ok') {
      const recovered = unwrapEnvelope(backupResult.value, sanitize);
      await writeJsonAtomic(filePath, recovered);
      return recovered;
    }

    return getDefault();
  }

  private async tryReadJson(
    filePath: string,
  ): Promise<{ status: 'ok'; value: unknown } | { status: 'missing' } | { status: 'corrupt'; error: unknown }> {
    try {
      const content = await fsp.readFile(filePath, 'utf8');
      if (!content.trim()) {
        return { status: 'corrupt', error: new SyntaxError('Empty JSON file') };
      }
      return { status: 'ok', value: JSON.parse(content) as unknown };
    } catch (error) {
      if (getErrorCode(error) === 'ENOENT') {
        return { status: 'missing' };
      }
      return { status: 'corrupt', error };
    }
  }

  private async quarantineCorruptFile(filePath: string, error: unknown): Promise<void> {
    const quarantinePath = `${filePath}.corrupt.${Date.now()}`;
    try {
      await renameWithRetry(filePath, quarantinePath);
      this.options.logger?.warn?.(
        `[LocalStore] Quarantined corrupted store file "${filePath}" to "${quarantinePath}":`,
        error,
      );
    } catch (renameError) {
      this.options.logger?.error?.(
        `[LocalStore] Failed to quarantine corrupted store file "${filePath}":`,
        renameError,
      );
    }
  }

  private enqueueFileTask<R>(filePath: string, task: () => Promise<R>): Promise<R> {
    const previous = this.fileQueues.get(filePath) ?? Promise.resolve();
    const resultPromise = previous.catch(() => undefined).then(task);
    const tail = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    this.fileQueues.set(filePath, tail);
    void tail.finally(() => {
      if (this.fileQueues.get(filePath) === tail) {
        this.fileQueues.delete(filePath);
      }
    });
    return resultPromise;
  }

  private emitChange(domain: StoreDomain): void {
    this.emitter.emit('change', { domain } satisfies StoreChangeEvent);
  }

  public onDidChange(listener: (event: StoreChangeEvent) => void): () => void {
    this.emitter.on('change', listener);
    return () => {
      this.emitter.off('change', listener);
    };
  }

  public async flush(): Promise<void> {
    while (this.fileQueues.size > 0) {
      await Promise.all([...this.fileQueues.values()]);
    }
  }

  public async close(): Promise<void> {
    await this.flush();
    this.closed = true;
    this.emitter.removeAllListeners();
    if (defaultStoreInstance === this) {
      defaultStoreInstance = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------

  public async getSettings(): Promise<AppSettings> {
    await this.ensureInitialized();
    return cloneValue(this.settings);
  }

  public async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    if (!isRecord(patch)) {
      throw new StoreValidationError('Settings patch must be an object.');
    }
    await this.ensureInitialized();
    const { settingsPath } = await this.getStorePaths();

    return this.enqueueFileTask(settingsPath, async () => {
      const merged: AppSettings = sanitizeSettings({
        ...this.settings,
        ...patch,
        apiKeys: patch.apiKeys !== undefined ? patch.apiKeys : this.settings.apiKeys,
      });
      await writeJsonAtomic(settingsPath, merged);
      this.settings = merged;
      this.emitChange('settings');
      return cloneValue(this.settings);
    });
  }

  public async resetSettings(): Promise<AppSettings> {
    await this.ensureInitialized();
    const { settingsPath } = await this.getStorePaths();

    return this.enqueueFileTask(settingsPath, async () => {
      const defaults = cloneValue(DEFAULT_SETTINGS);
      await writeJsonAtomic(settingsPath, defaults);
      this.settings = defaults;
      this.emitChange('settings');
      return cloneValue(this.settings);
    });
  }

  // ---------------------------------------------------------------------------
  // History
  // ---------------------------------------------------------------------------

  public async listHistory(options: HistoryQueryOptions = {}): Promise<HistoryListResult> {
    await this.ensureInitialized();

    const normalizedQuery = options.query?.trim().toLowerCase() ?? '';
    const normalizedApp = options.appName?.trim().toLowerCase() ?? '';

    const filtered = this.history.filter((entry) => {
      if (options.starredOnly && !entry.starred) {
        return false;
      }
      if (normalizedApp && (entry.appName ?? '').toLowerCase() !== normalizedApp) {
        return false;
      }
      if (typeof options.fromTimestamp === 'number' && entry.createdAt < options.fromTimestamp) {
        return false;
      }
      if (typeof options.toTimestamp === 'number' && entry.createdAt > options.toTimestamp) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = [
          entry.formattedText,
          entry.rawText,
          entry.appName ?? '',
          entry.windowTitle ?? '',
        ]
          .join('\n')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });

    const offset = clampInteger(options.offset, 0, 0, Number.MAX_SAFE_INTEGER);
    const limit =
      options.limit !== undefined
        ? clampInteger(options.limit, 100, 0, 10000)
        : filtered.length;

    const items = filtered.slice(offset, offset + limit).map((entry) => cloneValue(entry));
    return {
      items,
      total: filtered.length,
      hasMore: offset + items.length < filtered.length,
    };
  }

  public async getHistoryEntry(id: string): Promise<HistoryEntry | null> {
    await this.ensureInitialized();
    const found = this.history.find((entry) => entry.id === id);
    return found ? cloneValue(found) : null;
  }

  public async addHistoryEntry(
    input: CreateHistoryEntryInput & { respectSaveHistorySetting: true },
  ): Promise<HistoryEntry | null>;
  public async addHistoryEntry(input: CreateHistoryEntryInput): Promise<HistoryEntry>;
  public async addHistoryEntry(input: CreateHistoryEntryInput): Promise<HistoryEntry | null> {
    if (!isRecord(input) || typeof input.rawText !== 'string') {
      throw new StoreValidationError('History entry requires a string rawText.');
    }
    await this.ensureInitialized();
    if (input.respectSaveHistorySetting && !this.settings.saveHistory) {
      return null;
    }
    const { historyPath } = await this.getStorePaths();

    return this.enqueueFileTask(historyPath, async () => {
      const now = Date.now();
      const createdAt =
        typeof input.createdAt === 'number' && Number.isFinite(input.createdAt) ? input.createdAt : now;
      const formattedText = typeof input.formattedText === 'string' ? input.formattedText : input.rawText;

      const entry: HistoryEntry = {
        id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID(),
        createdAt,
        updatedAt: now,
        rawText: input.rawText,
        formattedText,
        language: normalizeString(input.language, this.settings.language).trim() || 'en',
        durationMs: clampInteger(input.durationMs, 0, 0, Number.MAX_SAFE_INTEGER),
        wordCount: clampInteger(input.wordCount, countWords(formattedText), 0, Number.MAX_SAFE_INTEGER),
        appName: normalizeOptionalString(input.appName),
        appBundleId: normalizeOptionalString(input.appBundleId),
        windowTitle: normalizeOptionalString(input.windowTitle),
        provider: normalizeOptionalString(input.provider),
        model: normalizeOptionalString(input.model),
        mode: VALID_DICTATION_MODES.has(input.mode as DictationMode)
          ? (input.mode as DictationMode)
          : 'push-to-talk',
        starred: normalizeBoolean(input.starred, false),
        error: normalizeOptionalString(input.error),
      };

      const nextHistory = this.applyHistoryLimits([
        entry,
        ...this.history.filter((item) => item.id !== entry.id),
      ]);
      await writeJsonAtomic(historyPath, nextHistory);
      this.history = nextHistory;
      this.emitChange('history');
      return cloneValue(entry);
    });
  }

  public async updateHistoryEntry(
    id: string,
    patch: UpdateHistoryEntryInput,
  ): Promise<HistoryEntry | null> {
    if (!isRecord(patch)) {
      throw new StoreValidationError('History patch must be an object.');
    }
    await this.ensureInitialized();
    const { historyPath } = await this.getStorePaths();

    return this.enqueueFileTask(historyPath, async () => {
      const index = this.history.findIndex((entry) => entry.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.history[index];
      const nextFormatted =
        typeof patch.formattedText === 'string' ? patch.formattedText : current.formattedText;
      const nextRaw = typeof patch.rawText === 'string' ? patch.rawText : current.rawText;

      const updated: HistoryEntry = {
        ...current,
        rawText: nextRaw,
        formattedText: nextFormatted,
        wordCount:
          patch.formattedText !== undefined ? countWords(nextFormatted) : current.wordCount,
        starred: typeof patch.starred === 'boolean' ? patch.starred : current.starred,
        error: patch.error !== undefined ? normalizeOptionalString(patch.error) : current.error,
        updatedAt: Date.now(),
      };

      const nextHistory = [...this.history];
      nextHistory[index] = updated;
      await writeJsonAtomic(historyPath, nextHistory);
      this.history = nextHistory;
      this.emitChange('history');
      return cloneValue(updated);
    });
  }

  public async deleteHistoryEntry(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const { historyPath } = await this.getStorePaths();

    return this.enqueueFileTask(historyPath, async () => {
      const nextHistory = this.history.filter((entry) => entry.id !== id);
      if (nextHistory.length === this.history.length) {
        return false;
      }
      await writeJsonAtomic(historyPath, nextHistory);
      this.history = nextHistory;
      this.emitChange('history');
      return true;
    });
  }

  public async clearHistory(options: { keepStarred?: boolean } = {}): Promise<number> {
    await this.ensureInitialized();
    const { historyPath } = await this.getStorePaths();

    return this.enqueueFileTask(historyPath, async () => {
      const nextHistory = options.keepStarred
        ? this.history.filter((entry) => entry.starred)
        : [];
      const removed = this.history.length - nextHistory.length;
      if (removed === 0) {
        return 0;
      }
      await writeJsonAtomic(historyPath, nextHistory);
      this.history = nextHistory;
      this.emitChange('history');
      return removed;
    });
  }

  public async pruneHistory(): Promise<number> {
    await this.ensureInitialized();
    const { historyPath } = await this.getStorePaths();

    return this.enqueueFileTask(historyPath, async () => {
      const pruned = this.applyHistoryLimits(this.history);
      const removed = this.history.length - pruned.length;
      if (removed === 0) {
        return 0;
      }
      await writeJsonAtomic(historyPath, pruned);
      this.history = pruned;
      this.emitChange('history');
      return removed;
    });
  }

  public async getHistoryStats(): Promise<HistoryStats> {
    await this.ensureInitialized();
    let totalWords = 0;
    let totalDurationMs = 0;
    let starredCount = 0;
    const appCounts = new Map<string, number>();

    for (const entry of this.history) {
      totalWords += entry.wordCount;
      totalDurationMs += entry.durationMs;
      if (entry.starred) {
        starredCount += 1;
      }
      if (entry.appName) {
        appCounts.set(entry.appName, (appCounts.get(entry.appName) ?? 0) + 1);
      }
    }

    const topApps = [...appCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([appName, count]) => ({ appName, count }));

    return {
      totalEntries: this.history.length,
      totalWords,
      totalDurationMs,
      starredCount,
      topApps,
    };
  }

  private applyHistoryLimits(entries: HistoryEntry[]): HistoryEntry[] {
    const sorted = [...entries].sort((a, b) => b.createdAt - a.createdAt);
    const retentionDays = this.settings.historyRetentionDays;
    const cutoff = retentionDays > 0 ? Date.now() - retentionDays * MS_PER_DAY : null;

    let result = cutoff !== null
      ? sorted.filter((entry) => entry.starred || entry.createdAt >= cutoff)
      : sorted;

    const maxEntries = this.settings.maxHistoryEntries;
    if (result.length > maxEntries) {
      // Preserve starred entries first when trimming to maxHistoryEntries.
      const keepIds = new Set<string>();
      for (const entry of result) {
        if (entry.starred && keepIds.size < maxEntries) {
          keepIds.add(entry.id);
        }
      }
      for (const entry of result) {
        if (!keepIds.has(entry.id) && keepIds.size < maxEntries) {
          keepIds.add(entry.id);
        }
      }
      result = result.filter((entry) => keepIds.has(entry.id));
    }

    return result;
  }

  // ---------------------------------------------------------------------------
  // Dictionary
  // ---------------------------------------------------------------------------

  public async listDictionary(options: DictionaryQueryOptions = {}): Promise<DictionaryEntry[]> {
    await this.ensureInitialized();
    const query = options.query?.trim().toLowerCase() ?? '';

    return this.dictionary
      .filter((entry) => {
        if (options.enabledOnly && !entry.enabled) {
          return false;
        }
        if (query) {
          const haystack = [
            entry.word,
            entry.replacement ?? '',
            entry.notes,
            ...entry.spokenForms,
          ]
            .join('\n')
            .toLowerCase();
          if (!haystack.includes(query)) {
            return false;
          }
        }
        return true;
      })
      .map((entry) => cloneValue(entry));
  }

  public async getDictionaryEntry(id: string): Promise<DictionaryEntry | null> {
    await this.ensureInitialized();
    const found = this.dictionary.find((entry) => entry.id === id);
    return found ? cloneValue(found) : null;
  }

  public async addDictionaryEntry(input: CreateDictionaryEntryInput): Promise<DictionaryEntry> {
    if (!isRecord(input) || typeof input.word !== 'string') {
      throw new StoreValidationError('Dictionary entry requires a word.');
    }
    const word = input.word.trim();
    if (!word) {
      throw new StoreValidationError('Dictionary word cannot be empty.');
    }
    await this.ensureInitialized();
    const { dictionaryPath } = await this.getStorePaths();

    return this.enqueueFileTask(dictionaryPath, async () => {
      const caseSensitive = normalizeBoolean(input.caseSensitive, false);
      const conflict = this.findDictionaryConflict(word, caseSensitive);
      if (conflict) {
        throw new StoreValidationError(`Dictionary entry "${word}" already exists.`);
      }

      const now = Date.now();
      const entry: DictionaryEntry = {
        id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID(),
        word,
        spokenForms: sanitizeSpokenForms(input.spokenForms),
        replacement: normalizeOptionalString(input.replacement),
        caseSensitive,
        notes: normalizeString(input.notes, ''),
        usageCount: 0,
        enabled: normalizeBoolean(input.enabled, true),
        createdAt: now,
        updatedAt: now,
      };

      const nextDictionary = [entry, ...this.dictionary];
      await writeJsonAtomic(dictionaryPath, nextDictionary);
      this.dictionary = nextDictionary;
      this.emitChange('dictionary');
      return cloneValue(entry);
    });
  }

  public async upsertDictionaryEntry(input: CreateDictionaryEntryInput): Promise<DictionaryEntry> {
    if (!isRecord(input) || typeof input.word !== 'string' || !input.word.trim()) {
      throw new StoreValidationError('Dictionary word cannot be empty.');
    }
    await this.ensureInitialized();
    const { dictionaryPath } = await this.getStorePaths();

    return this.enqueueFileTask(dictionaryPath, async () => {
      const word = input.word.trim();
      const caseSensitive = normalizeBoolean(input.caseSensitive, false);
      const existing = this.findDictionaryConflict(word, caseSensitive);
      const now = Date.now();

      if (existing) {
        const mergedSpoken = sanitizeSpokenForms([
          ...existing.spokenForms,
          ...(input.spokenForms ?? []),
        ]);
        const updated: DictionaryEntry = {
          ...existing,
          word,
          spokenForms: mergedSpoken,
          replacement:
            input.replacement !== undefined
              ? normalizeOptionalString(input.replacement)
              : existing.replacement,
          caseSensitive,
          notes: input.notes !== undefined ? normalizeString(input.notes, '') : existing.notes,
          enabled: input.enabled !== undefined ? normalizeBoolean(input.enabled, true) : existing.enabled,
          updatedAt: now,
        };
        const nextDictionary = this.dictionary.map((item) =>
          item.id === existing.id ? updated : item,
        );
        await writeJsonAtomic(dictionaryPath, nextDictionary);
        this.dictionary = nextDictionary;
        this.emitChange('dictionary');
        return cloneValue(updated);
      }

      const entry: DictionaryEntry = {
        id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID(),
        word,
        spokenForms: sanitizeSpokenForms(input.spokenForms),
        replacement: normalizeOptionalString(input.replacement),
        caseSensitive,
        notes: normalizeString(input.notes, ''),
        usageCount: 0,
        enabled: normalizeBoolean(input.enabled, true),
        createdAt: now,
        updatedAt: now,
      };
      const nextDictionary = [entry, ...this.dictionary];
      await writeJsonAtomic(dictionaryPath, nextDictionary);
      this.dictionary = nextDictionary;
      this.emitChange('dictionary');
      return cloneValue(entry);
    });
  }

  public async updateDictionaryEntry(
    id: string,
    patch: UpdateDictionaryEntryInput,
  ): Promise<DictionaryEntry | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new StoreValidationError('Dictionary patch must be an object.');
    }
    if (patch.word !== undefined && typeof patch.word !== 'string') {
      throw new StoreValidationError('Dictionary word must be a string.');
    }
    await this.ensureInitialized();
    const { dictionaryPath } = await this.getStorePaths();

    return this.enqueueFileTask(dictionaryPath, async () => {
      const index = this.dictionary.findIndex((entry) => entry.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.dictionary[index];
      const nextWord = patch.word !== undefined ? patch.word.trim() : current.word;
      if (!nextWord) {
        throw new StoreValidationError('Dictionary word cannot be empty.');
      }
      const nextCaseSensitive =
        patch.caseSensitive !== undefined
          ? normalizeBoolean(patch.caseSensitive, current.caseSensitive)
          : current.caseSensitive;

      const conflict = this.findDictionaryConflict(nextWord, nextCaseSensitive, id);
      if (conflict) {
        throw new StoreValidationError(`Dictionary entry "${nextWord}" already exists.`);
      }

      const updated: DictionaryEntry = {
        ...current,
        word: nextWord,
        spokenForms:
          patch.spokenForms !== undefined
            ? sanitizeSpokenForms(patch.spokenForms)
            : current.spokenForms,
        replacement:
          patch.replacement !== undefined
            ? normalizeOptionalString(patch.replacement)
            : current.replacement,
        caseSensitive: nextCaseSensitive,
        notes: patch.notes !== undefined ? normalizeString(patch.notes, '') : current.notes,
        enabled: patch.enabled !== undefined ? normalizeBoolean(patch.enabled, true) : current.enabled,
        updatedAt: Date.now(),
      };

      const nextDictionary = [...this.dictionary];
      nextDictionary[index] = updated;
      await writeJsonAtomic(dictionaryPath, nextDictionary);
      this.dictionary = nextDictionary;
      this.emitChange('dictionary');
      return cloneValue(updated);
    });
  }

  public async deleteDictionaryEntry(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const { dictionaryPath } = await this.getStorePaths();

    return this.enqueueFileTask(dictionaryPath, async () => {
      const nextDictionary = this.dictionary.filter((entry) => entry.id !== id);
      if (nextDictionary.length === this.dictionary.length) {
        return false;
      }
      await writeJsonAtomic(dictionaryPath, nextDictionary);
      this.dictionary = nextDictionary;
      this.emitChange('dictionary');
      return true;
    });
  }

  public async incrementDictionaryUsage(id: string): Promise<DictionaryEntry | null> {
    await this.ensureInitialized();
    const { dictionaryPath } = await this.getStorePaths();

    return this.enqueueFileTask(dictionaryPath, async () => {
      const index = this.dictionary.findIndex((entry) => entry.id === id);
      if (index === -1) {
        return null;
      }
      const current = this.dictionary[index];
      const updated: DictionaryEntry = {
        ...current,
        usageCount: current.usageCount + 1,
        updatedAt: Date.now(),
      };
      const nextDictionary = [...this.dictionary];
      nextDictionary[index] = updated;
      await writeJsonAtomic(dictionaryPath, nextDictionary);
      this.dictionary = nextDictionary;
      this.emitChange('dictionary');
      return cloneValue(updated);
    });
  }

  public async importDictionary(
    entries: Array<CreateDictionaryEntryInput | DictionaryEntry>,
    mode: 'merge' | 'replace' = 'merge',
  ): Promise<DictionaryEntry[]> {
    if (!Array.isArray(entries)) {
      throw new StoreValidationError('Dictionary import payload must be an array.');
    }
    await this.ensureInitialized();
    const { dictionaryPath } = await this.getStorePaths();

    return this.enqueueFileTask(dictionaryPath, async () => {
      const baseList = mode === 'replace' ? [] : [...this.dictionary];
      const now = Date.now();

      for (const rawInput of entries) {
        if (!isRecord(rawInput) || typeof rawInput.word !== 'string') {
          continue;
        }
        const word = rawInput.word.trim();
        if (!word) {
          continue;
        }
        const caseSensitive = normalizeBoolean(rawInput.caseSensitive, false);
        const existingIndex = baseList.findIndex((item) =>
          this.wordsMatch(item.word, word, item.caseSensitive && caseSensitive),
        );

        if (existingIndex >= 0) {
          const existing = baseList[existingIndex];
          baseList[existingIndex] = {
            ...existing,
            spokenForms: sanitizeSpokenForms([
              ...existing.spokenForms,
              ...(rawInput.spokenForms ?? []),
            ]),
            replacement:
              rawInput.replacement !== undefined
                ? normalizeOptionalString(rawInput.replacement)
                : existing.replacement,
            notes: rawInput.notes !== undefined ? normalizeString(rawInput.notes, '') : existing.notes,
            enabled:
              rawInput.enabled !== undefined
                ? normalizeBoolean(rawInput.enabled, true)
                : existing.enabled,
            updatedAt: now,
          };
        } else {
          const createdAt =
            'createdAt' in rawInput &&
            typeof rawInput.createdAt === 'number' &&
            Number.isFinite(rawInput.createdAt)
              ? rawInput.createdAt
              : now;
          const updatedAt =
            'updatedAt' in rawInput &&
            typeof rawInput.updatedAt === 'number' &&
            Number.isFinite(rawInput.updatedAt)
              ? rawInput.updatedAt
              : now;
          const usageCount =
            'usageCount' in rawInput
              ? clampInteger(rawInput.usageCount, 0, 0, Number.MAX_SAFE_INTEGER)
              : 0;

          baseList.push({
            id:
              typeof rawInput.id === 'string' && rawInput.id.trim()
                ? rawInput.id.trim()
                : crypto.randomUUID(),
            word,
            spokenForms: sanitizeSpokenForms(rawInput.spokenForms),
            replacement: normalizeOptionalString(rawInput.replacement),
            caseSensitive,
            notes: normalizeString(rawInput.notes, ''),
            usageCount,
            enabled: normalizeBoolean(rawInput.enabled, true),
            createdAt,
            updatedAt,
          });
        }
      }

      await writeJsonAtomic(dictionaryPath, baseList);
      this.dictionary = baseList;
      this.emitChange('dictionary');
      return baseList.map((entry) => cloneValue(entry));
    });
  }

  private wordsMatch(a: string, b: string, caseSensitive: boolean): boolean {
    return caseSensitive ? a === b : a.toLowerCase() === b.toLowerCase();
  }

  private findDictionaryConflict(
    word: string,
    caseSensitive: boolean,
    excludeId?: string,
  ): DictionaryEntry | undefined {
    return this.dictionary.find((entry) => {
      if (excludeId && entry.id === excludeId) {
        return false;
      }
      return this.wordsMatch(entry.word, word, entry.caseSensitive && caseSensitive);
    });
  }

  // ---------------------------------------------------------------------------
  // Snippets
  // ---------------------------------------------------------------------------

  public async listSnippets(options: SnippetQueryOptions = {}): Promise<SnippetEntry[]> {
    await this.ensureInitialized();
    const query = options.query?.trim().toLowerCase() ?? '';

    return this.snippets
      .filter((entry) => {
        if (options.enabledOnly && !entry.enabled) {
          return false;
        }
        if (query) {
          const haystack = [entry.trigger, entry.content, entry.description].join('\n').toLowerCase();
          if (!haystack.includes(query)) {
            return false;
          }
        }
        return true;
      })
      .map((entry) => cloneValue(entry));
  }

  public async getSnippet(id: string): Promise<SnippetEntry | null> {
    await this.ensureInitialized();
    const found = this.snippets.find((entry) => entry.id === id);
    return found ? cloneValue(found) : null;
  }

  public async findSnippetByTrigger(trigger: string): Promise<SnippetEntry | null> {
    await this.ensureInitialized();
    const normalized = trigger.trim();
    if (!normalized) {
      return null;
    }
    const found = this.snippets.find((entry) =>
      this.wordsMatch(entry.trigger, normalized, entry.caseSensitive),
    );
    return found ? cloneValue(found) : null;
  }

  public async addSnippet(input: CreateSnippetInput): Promise<SnippetEntry> {
    if (!isRecord(input) || typeof input.trigger !== 'string' || typeof input.content !== 'string') {
      throw new StoreValidationError('Snippet requires string trigger and content.');
    }
    const trigger = input.trigger.trim();
    if (!trigger) {
      throw new StoreValidationError('Snippet trigger cannot be empty.');
    }
    if (input.content.length === 0) {
      throw new StoreValidationError('Snippet content cannot be empty.');
    }

    await this.ensureInitialized();
    const { snippetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(snippetsPath, async () => {
      const caseSensitive = normalizeBoolean(input.caseSensitive, false);
      const conflict = this.findSnippetConflict(trigger, caseSensitive);
      if (conflict) {
        throw new StoreValidationError(`Snippet trigger "${trigger}" already exists.`);
      }

      const now = Date.now();
      const entry: SnippetEntry = {
        id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID(),
        trigger,
        content: input.content,
        description: normalizeString(input.description, ''),
        caseSensitive,
        wholeWord: normalizeBoolean(input.wholeWord, true),
        enabled: normalizeBoolean(input.enabled, true),
        usageCount: 0,
        lastUsedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      const nextSnippets = [entry, ...this.snippets];
      await writeJsonAtomic(snippetsPath, nextSnippets);
      this.snippets = nextSnippets;
      this.emitChange('snippets');
      return cloneValue(entry);
    });
  }

  public async updateSnippet(id: string, patch: UpdateSnippetInput): Promise<SnippetEntry | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new StoreValidationError('Snippet patch must be an object.');
    }
    if (patch.trigger !== undefined && typeof patch.trigger !== 'string') {
      throw new StoreValidationError('Snippet trigger must be a string.');
    }
    if (patch.content !== undefined && typeof patch.content !== 'string') {
      throw new StoreValidationError('Snippet content must be a string.');
    }
    await this.ensureInitialized();
    const { snippetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(snippetsPath, async () => {
      const index = this.snippets.findIndex((entry) => entry.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.snippets[index];
      const nextTrigger = patch.trigger !== undefined ? patch.trigger.trim() : current.trigger;
      if (!nextTrigger) {
        throw new StoreValidationError('Snippet trigger cannot be empty.');
      }
      const nextContent = patch.content !== undefined ? patch.content : current.content;
      if (nextContent.length === 0) {
        throw new StoreValidationError('Snippet content cannot be empty.');
      }
      const nextCaseSensitive =
        patch.caseSensitive !== undefined
          ? normalizeBoolean(patch.caseSensitive, current.caseSensitive)
          : current.caseSensitive;

      const conflict = this.findSnippetConflict(nextTrigger, nextCaseSensitive, id);
      if (conflict) {
        throw new StoreValidationError(`Snippet trigger "${nextTrigger}" already exists.`);
      }

      const updated: SnippetEntry = {
        ...current,
        trigger: nextTrigger,
        content: nextContent,
        description:
          patch.description !== undefined
            ? normalizeString(patch.description, '')
            : current.description,
        caseSensitive: nextCaseSensitive,
        wholeWord:
          patch.wholeWord !== undefined
            ? normalizeBoolean(patch.wholeWord, true)
            : current.wholeWord,
        enabled: patch.enabled !== undefined ? normalizeBoolean(patch.enabled, true) : current.enabled,
        updatedAt: Date.now(),
      };

      const nextSnippets = [...this.snippets];
      nextSnippets[index] = updated;
      await writeJsonAtomic(snippetsPath, nextSnippets);
      this.snippets = nextSnippets;
      this.emitChange('snippets');
      return cloneValue(updated);
    });
  }

  public async deleteSnippet(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const { snippetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(snippetsPath, async () => {
      const nextSnippets = this.snippets.filter((entry) => entry.id !== id);
      if (nextSnippets.length === this.snippets.length) {
        return false;
      }
      await writeJsonAtomic(snippetsPath, nextSnippets);
      this.snippets = nextSnippets;
      this.emitChange('snippets');
      return true;
    });
  }

  public async recordSnippetUsage(id: string): Promise<SnippetEntry | null> {
    await this.ensureInitialized();
    const { snippetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(snippetsPath, async () => {
      const index = this.snippets.findIndex((entry) => entry.id === id);
      if (index === -1) {
        return null;
      }
      const now = Date.now();
      const current = this.snippets[index];
      const updated: SnippetEntry = {
        ...current,
        usageCount: current.usageCount + 1,
        lastUsedAt: now,
        updatedAt: now,
      };
      const nextSnippets = [...this.snippets];
      nextSnippets[index] = updated;
      await writeJsonAtomic(snippetsPath, nextSnippets);
      this.snippets = nextSnippets;
      this.emitChange('snippets');
      return cloneValue(updated);
    });
  }

  /**
   * Expands enabled snippets in a single left-to-right pass (earliest, longest match wins)
   * so mixed case-sensitivity rules work accurately and expanded content is never re-expanded.
   */
  public async applySnippets(text: string): Promise<SnippetApplyResult> {
    await this.ensureInitialized();
    if (!text) {
      return { text, matchedIds: [] };
    }

    const active = this.snippets
      .filter((entry) => entry.enabled && entry.trigger.length > 0)
      .sort((a, b) => b.trigger.length - a.trigger.length);

    if (active.length === 0) {
      return { text, matchedIds: [] };
    }

    interface SnippetSpan {
      start: number;
      end: number;
      entry: SnippetEntry;
    }

    const spans: SnippetSpan[] = [];
    for (const entry of active) {
      const pattern = entry.wholeWord
        ? buildWholeWordPattern(entry.trigger)
        : escapeRegExp(entry.trigger);
      const flags = entry.caseSensitive ? 'gu' : 'giu';
      const regex = new RegExp(pattern, flags);

      for (const match of text.matchAll(regex)) {
        if (match.index === undefined) {
          continue;
        }
        spans.push({
          start: match.index,
          end: match.index + match[0].length,
          entry,
        });
      }
    }

    if (spans.length === 0) {
      return { text, matchedIds: [] };
    }

    spans.sort((a, b) => {
      if (a.start !== b.start) {
        return a.start - b.start;
      }
      return b.end - b.start - (a.end - a.start);
    });

    const parts: string[] = [];
    const matchedIdSet = new Set<string>();
    let cursor = 0;

    for (const span of spans) {
      if (span.start < cursor) {
        continue;
      }
      if (span.start > cursor) {
        parts.push(text.slice(cursor, span.start));
      }
      parts.push(span.entry.content);
      matchedIdSet.add(span.entry.id);
      cursor = span.end;
    }

    if (cursor < text.length) {
      parts.push(text.slice(cursor));
    }

    return {
      text: parts.join(''),
      matchedIds: [...matchedIdSet],
    };
  }

  private findSnippetConflict(
    trigger: string,
    caseSensitive: boolean,
    excludeId?: string,
  ): SnippetEntry | undefined {
    return this.snippets.find((entry) => {
      if (excludeId && entry.id === excludeId) {
        return false;
      }
      return this.wordsMatch(entry.trigger, trigger, entry.caseSensitive && caseSensitive);
    });
  }

  // ---------------------------------------------------------------------------
  // Full Export / Import
  // ---------------------------------------------------------------------------

  public async exportAll(): Promise<StoreExportPayload> {
    await this.ensureInitialized();
    return {
      version: STORE_SCHEMA_VERSION,
      exportedAt: Date.now(),
      settings: cloneValue(this.settings),
      history: this.history.map((entry) => cloneValue(entry)),
      dictionary: this.dictionary.map((entry) => cloneValue(entry)),
      snippets: this.snippets.map((entry) => cloneValue(entry)),
    };
  }

  public async importAll(
    payload: Partial<StoreExportPayload>,
    mode: 'merge' | 'replace' = 'merge',
  ): Promise<void> {
    if (!isRecord(payload)) {
      throw new StoreValidationError('Import payload must be an object.');
    }
    await this.ensureInitialized();
    const paths = await this.getStorePaths();

    if (payload.settings !== undefined) {
      await this.enqueueFileTask(paths.settingsPath, async () => {
        const nextSettings =
          mode === 'replace'
            ? sanitizeSettings(payload.settings)
            : sanitizeSettings({ ...this.settings, ...(isRecord(payload.settings) ? payload.settings : {}) });
        await writeJsonAtomic(paths.settingsPath, nextSettings);
        this.settings = nextSettings;
        this.emitChange('settings');
      });
    }

    if (payload.history !== undefined) {
      await this.enqueueFileTask(paths.historyPath, async () => {
        const incoming = sanitizeHistoryList(payload.history);
        let nextHistory: HistoryEntry[];
        if (mode === 'replace') {
          nextHistory = this.applyHistoryLimits(incoming);
        } else {
          const byId = new Map<string, HistoryEntry>();
          for (const entry of this.history) {
            byId.set(entry.id, entry);
          }
          for (const entry of incoming) {
            byId.set(entry.id, entry);
          }
          nextHistory = this.applyHistoryLimits([...byId.values()]);
        }
        await writeJsonAtomic(paths.historyPath, nextHistory);
        this.history = nextHistory;
        this.emitChange('history');
      });
    }

    if (payload.dictionary !== undefined) {
      const incomingEntries = Array.isArray(payload.dictionary) ? payload.dictionary : [];
      await this.importDictionary(incomingEntries, mode);
    }

    if (payload.snippets !== undefined) {
      await this.enqueueFileTask(paths.snippetsPath, async () => {
        const incoming = sanitizeSnippetList(payload.snippets);
        let nextSnippets: SnippetEntry[];
        if (mode === 'replace') {
          nextSnippets = incoming;
        } else {
          const merged = [...this.snippets];
          for (const candidate of incoming) {
            const existingIndex = merged.findIndex((item) =>
              this.wordsMatch(
                item.trigger,
                candidate.trigger,
                item.caseSensitive && candidate.caseSensitive,
              ),
            );
            if (existingIndex >= 0) {
              merged[existingIndex] = { ...candidate, id: merged[existingIndex].id };
            } else {
              merged.push(candidate);
            }
          }
          nextSnippets = merged;
        }
        await writeJsonAtomic(paths.snippetsPath, nextSnippets);
        this.snippets = nextSnippets;
        this.emitChange('snippets');
      });
    }
  }
}

let defaultStoreInstance: LocalStore | null = null;

export function createLocalStore(options?: LocalStoreOptions): LocalStore {
  return new LocalStore(options);
}

export function getLocalStore(options?: LocalStoreOptions): LocalStore {
  if (!defaultStoreInstance) {
    defaultStoreInstance = new LocalStore(options);
  }
  return defaultStoreInstance;
}

export function resetDefaultLocalStoreForTests(): void {
  defaultStoreInstance = null;
}
