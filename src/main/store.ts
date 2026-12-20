import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import fsp, { type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import type { App } from 'electron';
import type {
  CreateKeywordRuleInput,
  KeyboardPreset,
  KeywordRule,
  KeywordRuleAction,
  KeywordMatchPosition,
  NotchStyle,
  OverlayPosition,
  StyleCategory,
  UpdateKeywordRuleInput,
} from '../shared/types';

export const STORE_SCHEMA_VERSION = 1;

export type StoreDomain =
  | 'settings'
  | 'history'
  | 'dictionary'
  | 'snippets'
  | 'calls'
  | 'styleProfiles'
  | 'transformHistory'
  | 'transformPresets'
  | 'keywordRules';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ActivationMode = 'push-to-talk' | 'hands-free' | 'both';
export type TranscriptionProvider = 'local-whisper' | 'openai' | 'groq' | 'deepgram' | 'custom';
export type PostProcessingProvider = 'none' | 'local' | 'openai' | 'anthropic' | 'groq' | 'ollama' | 'custom';
export type TonePreset = 'natural' | 'casual' | 'formal' | 'concise' | 'technical' | 'email' | 'code';
export type DictationMode = 'push-to-talk' | 'hands-free' | 'file';

export interface AppSettings {
  launchAtLogin: boolean;
  showDockIcon: boolean;
  showFloatingWidget: boolean;
  overlayAlwaysVisible?: boolean;
  showMilestonePopups?: boolean;
  overlayPosition?: OverlayPosition;
  notchStyle?: NotchStyle;
  soundEffectsEnabled: boolean;
  theme: ThemeMode;

  pushToTalkHotkey: string;
  handsFreeHotkey: string;
  mouseButton?: string;
  mouseSendButton?: string;
  keyboardPreset?: KeyboardPreset;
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
  localAiKeywords?: string[];
  localAiTranslateTo?: string;
  apiKeys: Record<string, string>;

  saveHistory: boolean;
  historyRetentionDays: number;
  maxHistoryEntries: number;
  contextAwarenessEnabled: boolean;
  pasteDelayMs: number;
  restoreClipboardAfterPaste: boolean;
  extensions?: Record<string, unknown>;
}

export const DEFAULT_SETTINGS: Readonly<AppSettings> = Object.freeze({
  launchAtLogin: false,
  showDockIcon: true,
  showFloatingWidget: true,
  overlayAlwaysVisible: true,
  showMilestonePopups: true,
  overlayPosition: 'bottom',
  notchStyle: 'pill',
  soundEffectsEnabled: true,
  theme: 'system',

  pushToTalkHotkey: 'Control',
  handsFreeHotkey: 'DoubleControl',
  mouseButton: '',
  mouseSendButton: '',
  keyboardPreset: 'mx-keys',
  activationMode: 'both',

  microphoneId: null,
  autoMuteMedia: true,
  vadSensitivity: 0.5,

  language: 'en',
  transcriptionProvider: 'local-whisper',
  transcriptionModel: 'base.en',

  postProcessingEnabled: true,
  postProcessingProvider: 'local',
  postProcessingModel: 'qwen2.5-0.5b-instruct',
  tone: 'natural',
  removeFillerWords: true,
  autoPunctuation: true,
  autoCapitalization: true,
  customEndpointUrl: '',
  customPrompt: '',
  localAiKeywords: [],
  localAiTranslateTo: 'none',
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
  style?: TonePreset;
  styleCategory?: StyleCategory;
  llmProvider?: string | null;
  llmModel?: string | null;
  t3NoteSent?: boolean;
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
  style?: TonePreset;
  styleCategory?: StyleCategory;
  llmProvider?: string | null;
  llmModel?: string | null;
  t3NoteSent?: boolean;
  /** When true, skips persisting if `settings.saveHistory` is false and returns null. */
  respectSaveHistorySetting?: boolean;
}

export interface UpdateHistoryEntryInput {
  formattedText?: string;
  rawText?: string;
  starred?: boolean;
  error?: string | null;
  style?: TonePreset;
  styleCategory?: StyleCategory;
  t3NoteSent?: boolean;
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

export interface StoreStats extends HistoryStats {
  totalTranscripts: number;
  averageWpm: number;
  streakDays: number;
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

// ---------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------

export type CallStatus = 'recording' | 'processing' | 'completed' | 'failed';
export type CallSource =
  | 'zoom'
  | 'meet'
  | 'teams'
  | 'slack'
  | 'discord'
  | 'facetime'
  | 'mic'
  | 'system-audio'
  | 'other';

export interface CallTranscriptSegment {
  id: string;
  speaker: string;
  text: string;
  startMs: number;
  endMs: number;
  confidence: number | null;
}

export interface CallSegmentInput {
  id?: string;
  speaker?: string;
  text: string;
  startMs?: number;
  endMs?: number;
  confidence?: number | null;
}

export interface CallEntry {
  id: string;
  title: string;
  startedAt: number;
  endedAt: number | null;
  createdAt: number;
  updatedAt: number;
  durationMs: number;
  status: CallStatus;
  source: CallSource;
  appName: string | null;
  appBundleId: string | null;
  meetingUrl: string | null;
  language: string;
  participants: string[];
  segments: CallTranscriptSegment[];
  transcriptText: string;
  summary: string;
  actionItems: string[];
  notes: string;
  tags: string[];
  provider: string | null;
  model: string | null;
  wordCount: number;
  starred: boolean;
  error: string | null;
}

export interface CreateCallInput {
  id?: string;
  title?: string;
  startedAt?: number;
  endedAt?: number | null;
  createdAt?: number;
  durationMs?: number;
  status?: CallStatus;
  source?: CallSource;
  appName?: string | null;
  appBundleId?: string | null;
  meetingUrl?: string | null;
  language?: string;
  participants?: string[];
  segments?: CallSegmentInput[];
  transcriptText?: string;
  summary?: string;
  actionItems?: string[];
  notes?: string;
  tags?: string[];
  provider?: string | null;
  model?: string | null;
  wordCount?: number;
  starred?: boolean;
  error?: string | null;
}

export interface UpdateCallInput {
  title?: string;
  startedAt?: number;
  endedAt?: number | null;
  durationMs?: number;
  status?: CallStatus;
  source?: CallSource;
  appName?: string | null;
  appBundleId?: string | null;
  meetingUrl?: string | null;
  language?: string;
  participants?: string[];
  segments?: CallSegmentInput[];
  transcriptText?: string;
  summary?: string;
  actionItems?: string[];
  notes?: string;
  tags?: string[];
  provider?: string | null;
  model?: string | null;
  wordCount?: number;
  starred?: boolean;
  error?: string | null;
}

export interface CallQueryOptions {
  query?: string;
  status?: CallStatus;
  source?: CallSource;
  starredOnly?: boolean;
  tag?: string;
  fromTimestamp?: number;
  toTimestamp?: number;
  limit?: number;
  offset?: number;
}

export interface CallListResult {
  items: CallEntry[];
  total: number;
  hasMore: boolean;
}

export interface CallStats {
  totalCalls: number;
  totalDurationMs: number;
  totalWords: number;
  starredCount: number;
}

// ---------------------------------------------------------------------------
// Style Profiles
// ---------------------------------------------------------------------------

export const BUILT_IN_STYLE_PROFILE_IDS = [
  'personal',
  'work',
  'email',
  'orders',
  'ai',
] as const;

export type BuiltInStyleProfileId = (typeof BUILT_IN_STYLE_PROFILE_IDS)[number];
export type StyleProfileCategory = BuiltInStyleProfileId | 'custom';
export type StyleFormality = 'very-casual' | 'casual' | 'neutral' | 'formal';

export interface StyleProfileExample {
  input: string;
  output: string;
}

export interface StyleProfile {
  id: string;
  category: StyleProfileCategory;
  name: string;
  description: string;
  enabled: boolean;
  isDefault: boolean;
  isBuiltIn: boolean;
  tone: TonePreset;
  formality: StyleFormality;
  removeFillerWords: boolean;
  autoPunctuation: boolean;
  autoCapitalization: boolean;
  useLists: boolean;
  preserveLineBreaks: boolean;
  appBundleIds: string[];
  appNames: string[];
  urlPatterns: string[];
  customPrompt: string;
  examples: StyleProfileExample[];
  usageCount: number;
  lastUsedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface CreateStyleProfileInput {
  id?: string;
  category?: StyleProfileCategory;
  name: string;
  description?: string;
  enabled?: boolean;
  isDefault?: boolean;
  tone?: TonePreset;
  formality?: StyleFormality;
  removeFillerWords?: boolean;
  autoPunctuation?: boolean;
  autoCapitalization?: boolean;
  useLists?: boolean;
  preserveLineBreaks?: boolean;
  appBundleIds?: string[];
  appNames?: string[];
  urlPatterns?: string[];
  customPrompt?: string;
  examples?: StyleProfileExample[];
}

export interface UpdateStyleProfileInput {
  name?: string;
  description?: string;
  enabled?: boolean;
  isDefault?: boolean;
  tone?: TonePreset;
  formality?: StyleFormality;
  removeFillerWords?: boolean;
  autoPunctuation?: boolean;
  autoCapitalization?: boolean;
  useLists?: boolean;
  preserveLineBreaks?: boolean;
  appBundleIds?: string[];
  appNames?: string[];
  urlPatterns?: string[];
  customPrompt?: string;
  examples?: StyleProfileExample[];
}

export interface StyleProfileQueryOptions {
  category?: StyleProfileCategory;
  enabledOnly?: boolean;
  query?: string;
}

export interface StyleContextQuery {
  appBundleId?: string | null;
  appName?: string | null;
  url?: string | null;
}

export const DEFAULT_STYLE_PROFILES: ReadonlyArray<Readonly<StyleProfile>> = Object.freeze([
  Object.freeze({
    id: 'personal',
    category: 'personal',
    name: 'Personal',
    description: 'Relaxed, conversational phrasing for everyday messages with friends and family.',
    enabled: true,
    isDefault: true,
    isBuiltIn: true,
    tone: 'casual',
    formality: 'casual',
    removeFillerWords: true,
    autoPunctuation: true,
    autoCapitalization: true,
    useLists: false,
    preserveLineBreaks: true,
    appBundleIds: [
      'com.apple.MobileSMS',
      'net.whatsapp.WhatsApp',
      'ru.keepcoder.Telegram',
      'com.hnc.Discord',
      'org.whispersystems.signal-desktop',
    ],
    appNames: ['Messages', 'WhatsApp', 'Telegram', 'Discord', 'Signal'],
    urlPatterns: ['web.whatsapp.com', 'discord.com', 'messages.google.com'],
    customPrompt:
      'Keep the tone warm, natural, and conversational. Avoid stiff phrasing while keeping punctuation clean.',
    examples: [],
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'work',
    category: 'work',
    name: 'Work',
    description: 'Clear, collaborative team communication for Slack, docs, and project tools.',
    enabled: true,
    isDefault: false,
    isBuiltIn: true,
    tone: 'natural',
    formality: 'neutral',
    removeFillerWords: true,
    autoPunctuation: true,
    autoCapitalization: true,
    useLists: true,
    preserveLineBreaks: true,
    appBundleIds: [
      'com.tinyspeck.slackmacgap',
      'com.microsoft.teams2',
      'notion.id',
      'com.linear',
    ],
    appNames: ['Slack', 'Microsoft Teams', 'Notion', 'Linear', 'Jira'],
    urlPatterns: ['app.slack.com', 'teams.microsoft.com', 'notion.so', 'linear.app'],
    customPrompt:
      'Keep team updates concise, direct, and easy to scan. Format enumerated items as clean lists when helpful.',
    examples: [],
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'email',
    category: 'email',
    name: 'Email',
    description: 'Polished, well-structured prose with proper greetings and sign-offs.',
    enabled: true,
    isDefault: false,
    isBuiltIn: true,
    tone: 'formal',
    formality: 'formal',
    removeFillerWords: true,
    autoPunctuation: true,
    autoCapitalization: true,
    useLists: true,
    preserveLineBreaks: true,
    appBundleIds: [
      'com.apple.mail',
      'com.microsoft.Outlook',
      'com.superhuman.Electron',
      'com.readdle.smartemail-Mac',
    ],
    appNames: ['Mail', 'Microsoft Outlook', 'Superhuman', 'Spark'],
    urlPatterns: ['mail.google.com', 'outlook.live.com', 'outlook.office.com'],
    customPrompt:
      'Format as a clear, professional email with appropriate paragraph breaks, polite phrasing, and clean grammar.',
    examples: [],
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'orders',
    category: 'orders',
    name: 'Orders',
    description: 'Crisp, structured directives for tasks, requests, and operational instructions.',
    enabled: true,
    isDefault: false,
    isBuiltIn: true,
    tone: 'concise',
    formality: 'neutral',
    removeFillerWords: true,
    autoPunctuation: true,
    autoCapitalization: true,
    useLists: true,
    preserveLineBreaks: true,
    appBundleIds: [],
    appNames: [],
    urlPatterns: [],
    customPrompt:
      'Write direct, unambiguous instructions and action items. Preserve quantities, SKUs, dates, and constraints exactly.',
    examples: [],
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'ai',
    category: 'ai',
    name: 'AI',
    description: 'Structured, high-signal prompts for AI assistants and coding tools.',
    enabled: true,
    isDefault: false,
    isBuiltIn: true,
    tone: 'concise',
    formality: 'neutral',
    removeFillerWords: true,
    autoPunctuation: true,
    autoCapitalization: true,
    useLists: true,
    preserveLineBreaks: true,
    appBundleIds: [
      'com.openai.chat',
      'com.anthropic.claudefordesktop',
      'com.todesktop.230313mzl4w4u92',
      'com.microsoft.VSCode',
      'com.apple.Terminal',
      'com.googlecode.iterm2',
    ],
    appNames: ['ChatGPT', 'Claude', 'Cursor', 'Windsurf', 'Visual Studio Code', 'Terminal', 'iTerm2'],
    urlPatterns: ['chatgpt.com', 'claude.ai', 'perplexity.ai'],
    customPrompt:
      'Structure as a precise, unambiguous AI prompt. Preserve technical terms, file paths, and code identifiers verbatim.',
    examples: [],
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
]);

// ---------------------------------------------------------------------------
// Transform Presets & History
// ---------------------------------------------------------------------------

export type TransformOutputFormat = 'plain' | 'markdown' | 'bullets' | 'email' | 'code';

export interface TransformPreset {
  id: string;
  name: string;
  description: string;
  prompt: string;
  icon: string | null;
  category: string;
  tone: TonePreset | null;
  outputFormat: TransformOutputFormat;
  isBuiltIn: boolean;
  pinned: boolean;
  usageCount: number;
  lastUsedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface CreateTransformPresetInput {
  id?: string;
  name: string;
  description?: string;
  prompt: string;
  icon?: string | null;
  category?: string;
  tone?: TonePreset | null;
  outputFormat?: TransformOutputFormat;
  isBuiltIn?: boolean;
  pinned?: boolean;
}

export interface UpdateTransformPresetInput {
  name?: string;
  description?: string;
  prompt?: string;
  icon?: string | null;
  category?: string;
  tone?: TonePreset | null;
  outputFormat?: TransformOutputFormat;
  pinned?: boolean;
}

export interface TransformPresetQueryOptions {
  query?: string;
  category?: string;
  pinnedOnly?: boolean;
}

export const DEFAULT_TRANSFORM_PRESETS: ReadonlyArray<Readonly<TransformPreset>> = Object.freeze([
  Object.freeze({
    id: 'polish',
    name: 'Polish & Fix Grammar',
    description: 'Clean up grammar, punctuation, and flow while keeping the original meaning.',
    prompt: 'Fix grammar, spelling, and punctuation while preserving the original voice and meaning.',
    icon: 'sparkles',
    category: 'editing',
    tone: 'natural',
    outputFormat: 'plain',
    isBuiltIn: true,
    pinned: true,
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'concise',
    name: 'Make Concise',
    description: 'Tighten wording and remove redundancy without losing key points.',
    prompt: 'Rewrite the text to be clear and concise, removing filler and repetition.',
    icon: 'compress',
    category: 'editing',
    tone: 'concise',
    outputFormat: 'plain',
    isBuiltIn: true,
    pinned: true,
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'professional-email',
    name: 'Professional Email',
    description: 'Turn rough notes into a polished, ready-to-send email.',
    prompt: 'Rewrite this as a polite, well-structured professional email with a clear subject suggestion if helpful.',
    icon: 'mail',
    category: 'writing',
    tone: 'formal',
    outputFormat: 'email',
    isBuiltIn: true,
    pinned: true,
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'bullet-points',
    name: 'Bullet Points',
    description: 'Organize rambling notes into clear, scannable bullet points.',
    prompt: 'Organize the key points from this text into a clean, scannable bulleted list.',
    icon: 'list',
    category: 'structure',
    tone: 'concise',
    outputFormat: 'bullets',
    isBuiltIn: true,
    pinned: false,
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'action-items',
    name: 'Extract Action Items',
    description: 'Pull out concrete next steps, owners, and deadlines.',
    prompt: 'Extract every concrete action item, owner (if mentioned), and deadline as a checklist.',
    icon: 'check-square',
    category: 'structure',
    tone: 'concise',
    outputFormat: 'markdown',
    isBuiltIn: true,
    pinned: false,
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
  Object.freeze({
    id: 'summarize',
    name: 'Summarize',
    description: 'Condense long text or call notes into a brief executive summary.',
    prompt: 'Summarize the main takeaways in a short paragraph followed by key highlights.',
    icon: 'file-text',
    category: 'structure',
    tone: 'natural',
    outputFormat: 'markdown',
    isBuiltIn: true,
    pinned: false,
    usageCount: 0,
    lastUsedAt: null,
    createdAt: 0,
    updatedAt: 0,
  }),
]);

export interface TransformHistoryEntry {
  id: string;
  presetId: string | null;
  presetName: string | null;
  prompt: string;
  inputText: string;
  outputText: string;
  provider: string | null;
  model: string | null;
  language: string;
  durationMs: number;
  inputWordCount: number;
  outputWordCount: number;
  starred: boolean;
  error: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface CreateTransformHistoryInput {
  id?: string;
  createdAt?: number;
  presetId?: string | null;
  presetName?: string | null;
  prompt?: string;
  inputText: string;
  outputText: string;
  provider?: string | null;
  model?: string | null;
  language?: string;
  durationMs?: number;
  starred?: boolean;
  error?: string | null;
}

export interface UpdateTransformHistoryInput {
  outputText?: string;
  starred?: boolean;
  error?: string | null;
}

export interface TransformHistoryQueryOptions {
  query?: string;
  presetId?: string;
  starredOnly?: boolean;
  fromTimestamp?: number;
  toTimestamp?: number;
  limit?: number;
  offset?: number;
}

export interface TransformHistoryListResult {
  items: TransformHistoryEntry[];
  total: number;
  hasMore: boolean;
}

export interface StorePaths {
  baseDir: string;
  settingsPath: string;
  historyPath: string;
  dictionaryPath: string;
  snippetsPath: string;
  callsPath: string;
  styleProfilesPath: string;
  transformHistoryPath: string;
  transformPresetsPath: string;
  keywordRulesPath?: string;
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
  calls: CallEntry[];
  styleProfiles: StyleProfile[];
  transformHistory: TransformHistoryEntry[];
  transformPresets: TransformPreset[];
  keywordRules?: KeywordRule[];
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
  'local',
  'openai',
  'anthropic',
  'groq',
  'ollama',
  'custom',
]);
const VALID_TONES = new Set<TonePreset>([
  'natural',
  'casual',
  'formal',
  'concise',
  'technical',
  'email',
  'code',
]);
const VALID_DICTATION_MODES = new Set<DictationMode>(['push-to-talk', 'hands-free', 'file']);
const VALID_CALL_STATUSES = new Set<CallStatus>(['recording', 'processing', 'completed', 'failed']);
const VALID_CALL_SOURCES = new Set<CallSource>([
  'zoom',
  'meet',
  'teams',
  'slack',
  'discord',
  'facetime',
  'mic',
  'system-audio',
  'other',
]);
const VALID_BUILT_IN_STYLE_IDS = new Set<string>(BUILT_IN_STYLE_PROFILE_IDS);
const VALID_STYLE_CATEGORIES = new Set<StyleProfileCategory>([
  ...BUILT_IN_STYLE_PROFILE_IDS,
  'custom',
]);
const VALID_STYLE_FORMALITIES = new Set<StyleFormality>([
  'very-casual',
  'casual',
  'neutral',
  'formal',
]);
const VALID_TRANSFORM_OUTPUT_FORMATS = new Set<TransformOutputFormat>([
  'plain',
  'markdown',
  'bullets',
  'email',
  'code',
]);
const VALID_KEYWORD_POSITIONS = new Set<KeywordMatchPosition>([
  'prefix',
  'suffix',
  'exact',
  'anywhere',
  'regex',
]);
const VALID_KEYWORD_ACTIONS = new Set<KeywordRuleAction>([
  'transform',
  'insert-text',
  'style-switch',
  'send-t3-note',
  'app-command',
]);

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

function toLocalDayKey(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function computeDailyStreakDays(entries: readonly HistoryEntry[], now = Date.now()): number {
  if (entries.length === 0) {
    return 0;
  }
  const activeDays = new Set<string>();
  for (const entry of entries) {
    if (Number.isFinite(entry.createdAt)) {
      activeDays.add(toLocalDayKey(entry.createdAt));
    }
  }
  if (activeDays.size === 0) {
    return 0;
  }
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);
  if (!activeDays.has(toLocalDayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!activeDays.has(toLocalDayKey(cursor.getTime()))) {
      return 0;
    }
  }
  let streak = 0;
  while (activeDays.has(toLocalDayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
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
    showFloatingWidget: normalizeBoolean(
      input.showFloatingWidget !== undefined ? input.showFloatingWidget : input.overlayAlwaysVisible,
      DEFAULT_SETTINGS.showFloatingWidget,
    ),
    overlayAlwaysVisible: normalizeBoolean(
      input.overlayAlwaysVisible !== undefined ? input.overlayAlwaysVisible : input.showFloatingWidget,
      DEFAULT_SETTINGS.overlayAlwaysVisible ?? DEFAULT_SETTINGS.showFloatingWidget,
    ),
    showMilestonePopups: normalizeBoolean(
      input.showMilestonePopups !== undefined
        ? input.showMilestonePopups
        : isRecord(input.extensions) && isRecord(input.extensions.general)
          ? input.extensions.general.showMilestonePopups
          : undefined,
      DEFAULT_SETTINGS.showMilestonePopups ?? true,
    ),
    overlayPosition:
      input.overlayPosition === 'top' ||
      input.overlayPosition === 'bottom' ||
      input.overlayPosition === 'cursor'
        ? input.overlayPosition
        : DEFAULT_SETTINGS.overlayPosition,
    notchStyle:
      input.notchStyle === 'notch' || input.notchStyle === 'pill'
        ? input.notchStyle
        : DEFAULT_SETTINGS.notchStyle,
    soundEffectsEnabled: normalizeBoolean(input.soundEffectsEnabled, DEFAULT_SETTINGS.soundEffectsEnabled),
    theme: VALID_THEMES.has(input.theme as ThemeMode) ? (input.theme as ThemeMode) : DEFAULT_SETTINGS.theme,

    pushToTalkHotkey: normalizeString(input.pushToTalkHotkey, DEFAULT_SETTINGS.pushToTalkHotkey).trim() || DEFAULT_SETTINGS.pushToTalkHotkey,
    handsFreeHotkey: normalizeString(input.handsFreeHotkey, DEFAULT_SETTINGS.handsFreeHotkey).trim() || DEFAULT_SETTINGS.handsFreeHotkey,
    mouseButton: normalizeString(input.mouseButton, DEFAULT_SETTINGS.mouseButton ?? '').trim(),
    mouseSendButton: normalizeString(input.mouseSendButton, DEFAULT_SETTINGS.mouseSendButton ?? '').trim(),
    keyboardPreset:
      input.keyboardPreset === 'macbook' ||
      input.keyboardPreset === 'mx-keys' ||
      input.keyboardPreset === 'custom'
        ? input.keyboardPreset
        : DEFAULT_SETTINGS.keyboardPreset,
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
    localAiKeywords: Array.isArray(input.localAiKeywords)
      ? sanitizeUniqueStrings(input.localAiKeywords, true)
      : isRecord(input.extensions) &&
          isRecord(input.extensions.formatting) &&
          Array.isArray(input.extensions.formatting.localAiKeywords)
        ? sanitizeUniqueStrings(input.extensions.formatting.localAiKeywords, true)
        : [],
    localAiTranslateTo:
      normalizeString(
        input.localAiTranslateTo !== undefined
          ? input.localAiTranslateTo
          : isRecord(input.extensions) && isRecord(input.extensions.formatting)
            ? input.extensions.formatting.localAiTranslateTo
            : undefined,
        DEFAULT_SETTINGS.localAiTranslateTo ?? 'none',
      )
        .trim()
        .toLowerCase() || 'none',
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
    ...(isRecord(input.extensions) ? { extensions: cloneValue(input.extensions) } : {}),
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
    ...(VALID_TONES.has(raw.style as TonePreset) ? { style: raw.style as TonePreset } : {}),
    ...(typeof raw.styleCategory === 'string' && VALID_BUILT_IN_STYLE_IDS.has(raw.styleCategory)
      ? { styleCategory: raw.styleCategory as StyleCategory }
      : {}),
    ...(raw.llmProvider !== undefined ? { llmProvider: normalizeOptionalString(raw.llmProvider) } : {}),
    ...(raw.llmModel !== undefined ? { llmModel: normalizeOptionalString(raw.llmModel) } : {}),
    ...(typeof raw.t3NoteSent === 'boolean' ? { t3NoteSent: raw.t3NoteSent } : {}),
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

function sanitizeUniqueStrings(raw: unknown, caseInsensitive = true): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const items: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue;
    }
    const trimmed = item.trim();
    if (!trimmed) {
      continue;
    }
    const key = caseInsensitive ? trimmed.toLowerCase() : trimmed;
    if (!seen.has(key)) {
      seen.add(key);
      items.push(trimmed);
    }
  }
  return items;
}

function sanitizeSpokenForms(raw: unknown): string[] {
  return sanitizeUniqueStrings(raw, true);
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

function sanitizeCallSegment(raw: unknown): CallTranscriptSegment | null {
  if (!isRecord(raw) || typeof raw.text !== 'string') {
    return null;
  }
  const text = raw.text.trim();
  if (!text) {
    return null;
  }
  const startMs = clampInteger(raw.startMs, 0, 0, Number.MAX_SAFE_INTEGER);
  const endMs = clampInteger(raw.endMs, startMs, startMs, Number.MAX_SAFE_INTEGER);
  const confidence =
    typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
      ? clampNumber(raw.confidence, 0, 0, 1)
      : null;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID(),
    speaker: normalizeString(raw.speaker, 'Speaker').trim() || 'Speaker',
    text,
    startMs,
    endMs,
    confidence,
  };
}

function sanitizeCallSegments(raw: unknown): CallTranscriptSegment[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const segments: CallTranscriptSegment[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const segment = sanitizeCallSegment(item);
    if (segment && !seen.has(segment.id)) {
      seen.add(segment.id);
      segments.push(segment);
    }
  }
  return segments;
}

function sanitizeCallEntry(raw: unknown): CallEntry | null {
  if (!isRecord(raw)) {
    return null;
  }
  const startedAt =
    typeof raw.startedAt === 'number' && Number.isFinite(raw.startedAt) ? raw.startedAt : Date.now();
  const endedAt =
    typeof raw.endedAt === 'number' && Number.isFinite(raw.endedAt) ? raw.endedAt : null;
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : startedAt;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  const segments = sanitizeCallSegments(raw.segments);
  const transcriptText =
    typeof raw.transcriptText === 'string'
      ? raw.transcriptText
      : segments.map((segment) => segment.text).join('\n');
  const defaultDuration = endedAt !== null ? Math.max(0, Math.round(endedAt - startedAt)) : 0;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID(),
    title: normalizeString(raw.title, 'Untitled Call').trim() || 'Untitled Call',
    startedAt,
    endedAt,
    createdAt,
    updatedAt,
    durationMs: clampInteger(raw.durationMs, defaultDuration, 0, Number.MAX_SAFE_INTEGER),
    status: VALID_CALL_STATUSES.has(raw.status as CallStatus)
      ? (raw.status as CallStatus)
      : 'completed',
    source: VALID_CALL_SOURCES.has(raw.source as CallSource) ? (raw.source as CallSource) : 'other',
    appName: normalizeOptionalString(raw.appName),
    appBundleId: normalizeOptionalString(raw.appBundleId),
    meetingUrl: normalizeOptionalString(raw.meetingUrl),
    language: normalizeString(raw.language, 'en').trim() || 'en',
    participants: sanitizeUniqueStrings(raw.participants, true),
    segments,
    transcriptText,
    summary: normalizeString(raw.summary, ''),
    actionItems: sanitizeUniqueStrings(raw.actionItems, false),
    notes: normalizeString(raw.notes, ''),
    tags: sanitizeUniqueStrings(raw.tags, true),
    provider: normalizeOptionalString(raw.provider),
    model: normalizeOptionalString(raw.model),
    wordCount: clampInteger(raw.wordCount, countWords(transcriptText), 0, Number.MAX_SAFE_INTEGER),
    starred: normalizeBoolean(raw.starred, false),
    error: normalizeOptionalString(raw.error),
  };
}

function sanitizeCallList(raw: unknown): CallEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: CallEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const entry = sanitizeCallEntry(item);
    if (entry && !seen.has(entry.id)) {
      seen.add(entry.id);
      items.push(entry);
    }
  }
  items.sort((a, b) => b.startedAt - a.startedAt || b.createdAt - a.createdAt);
  return items;
}

function sanitizeStyleExamples(raw: unknown): StyleProfileExample[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const examples: StyleProfileExample[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.input !== 'string' || typeof item.output !== 'string') {
      continue;
    }
    const input = item.input.trim();
    const output = item.output.trim();
    if (input && output) {
      examples.push({ input, output });
    }
  }
  return examples;
}

function sanitizeStyleProfile(raw: unknown, fallback?: StyleProfile): StyleProfile | null {
  if (!isRecord(raw)) {
    return fallback ? cloneValue(fallback) : null;
  }
  const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  const id = rawId || fallback?.id || crypto.randomUUID();
  const isBuiltIn = VALID_BUILT_IN_STYLE_IDS.has(id);
  const builtInDefault = isBuiltIn
    ? DEFAULT_STYLE_PROFILES.find((item) => item.id === id)
    : undefined;
  const base = fallback ?? builtInDefault;

  const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
  const name = rawName || base?.name || '';
  if (!name) {
    return null;
  }

  const category: StyleProfileCategory = isBuiltIn
    ? (id as BuiltInStyleProfileId)
    : VALID_STYLE_CATEGORIES.has(raw.category as StyleProfileCategory) &&
        !VALID_BUILT_IN_STYLE_IDS.has(raw.category as string)
      ? (raw.category as StyleProfileCategory)
      : 'custom';

  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : (base?.createdAt ?? Date.now());
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id,
    category,
    name,
    description: normalizeString(raw.description, base?.description ?? ''),
    enabled: normalizeBoolean(raw.enabled, base?.enabled ?? true),
    isDefault: normalizeBoolean(raw.isDefault, base?.isDefault ?? false),
    isBuiltIn,
    tone: VALID_TONES.has(raw.tone as TonePreset)
      ? (raw.tone as TonePreset)
      : (base?.tone ?? 'natural'),
    formality: VALID_STYLE_FORMALITIES.has(raw.formality as StyleFormality)
      ? (raw.formality as StyleFormality)
      : (base?.formality ?? 'neutral'),
    removeFillerWords: normalizeBoolean(
      raw.removeFillerWords,
      base?.removeFillerWords ?? true,
    ),
    autoPunctuation: normalizeBoolean(raw.autoPunctuation, base?.autoPunctuation ?? true),
    autoCapitalization: normalizeBoolean(
      raw.autoCapitalization,
      base?.autoCapitalization ?? true,
    ),
    useLists: normalizeBoolean(raw.useLists, base?.useLists ?? false),
    preserveLineBreaks: normalizeBoolean(
      raw.preserveLineBreaks,
      base?.preserveLineBreaks ?? true,
    ),
    appBundleIds:
      raw.appBundleIds !== undefined
        ? sanitizeUniqueStrings(raw.appBundleIds, true)
        : cloneValue(base?.appBundleIds ?? []),
    appNames:
      raw.appNames !== undefined
        ? sanitizeUniqueStrings(raw.appNames, true)
        : cloneValue(base?.appNames ?? []),
    urlPatterns:
      raw.urlPatterns !== undefined
        ? sanitizeUniqueStrings(raw.urlPatterns, true)
        : cloneValue(base?.urlPatterns ?? []),
    customPrompt: normalizeString(raw.customPrompt, base?.customPrompt ?? ''),
    examples:
      raw.examples !== undefined
        ? sanitizeStyleExamples(raw.examples)
        : cloneValue(base?.examples ?? []),
    usageCount: clampInteger(raw.usageCount, 0, 0, Number.MAX_SAFE_INTEGER),
    lastUsedAt:
      typeof raw.lastUsedAt === 'number' && Number.isFinite(raw.lastUsedAt) ? raw.lastUsedAt : null,
    createdAt,
    updatedAt,
  };
}

function buildDefaultStyleProfiles(): StyleProfile[] {
  return DEFAULT_STYLE_PROFILES.map((profile) => cloneValue(profile as StyleProfile));
}

function sanitizeStyleProfileList(raw: unknown): StyleProfile[] {
  const defaults = buildDefaultStyleProfiles();
  if (!Array.isArray(raw)) {
    return defaults;
  }

  const byId = new Map<string, StyleProfile>();
  const customProfiles: StyleProfile[] = [];
  const seenNames = new Set<string>();

  for (const item of raw) {
    if (!isRecord(item)) {
      continue;
    }
    const candidateId = typeof item.id === 'string' ? item.id.trim() : '';
    const builtInFallback = defaults.find((d) => d.id === candidateId);
    const sanitized = sanitizeStyleProfile(item, builtInFallback);
    if (!sanitized) {
      continue;
    }
    if (sanitized.isBuiltIn) {
      if (!byId.has(sanitized.id)) {
        byId.set(sanitized.id, sanitized);
        seenNames.add(sanitized.name.toLowerCase());
      }
    } else if (!byId.has(sanitized.id) && !seenNames.has(sanitized.name.toLowerCase())) {
      byId.set(sanitized.id, sanitized);
      seenNames.add(sanitized.name.toLowerCase());
      customProfiles.push(sanitized);
    }
  }

  const result: StyleProfile[] = [];
  for (const def of defaults) {
    result.push(byId.get(def.id) ?? def);
  }
  result.push(...customProfiles);

  let foundDefault = false;
  for (const profile of result) {
    if (profile.isDefault) {
      if (!foundDefault) {
        foundDefault = true;
      } else {
        profile.isDefault = false;
      }
    }
  }
  if (!foundDefault && result.length > 0) {
    const personal = result.find((p) => p.id === 'personal') ?? result[0];
    personal.isDefault = true;
  }

  return result;
}

function sanitizeTransformPreset(raw: unknown): TransformPreset | null {
  if (!isRecord(raw) || typeof raw.name !== 'string' || typeof raw.prompt !== 'string') {
    return null;
  }
  const name = raw.name.trim();
  const prompt = raw.prompt.trim();
  if (!name || !prompt) {
    return null;
  }
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID(),
    name,
    description: normalizeString(raw.description, ''),
    prompt,
    icon: normalizeOptionalString(raw.icon),
    category: normalizeString(raw.category, 'custom').trim() || 'custom',
    tone: VALID_TONES.has(raw.tone as TonePreset) ? (raw.tone as TonePreset) : null,
    outputFormat: VALID_TRANSFORM_OUTPUT_FORMATS.has(raw.outputFormat as TransformOutputFormat)
      ? (raw.outputFormat as TransformOutputFormat)
      : 'plain',
    isBuiltIn: normalizeBoolean(raw.isBuiltIn, false),
    pinned: normalizeBoolean(raw.pinned, false),
    usageCount: clampInteger(raw.usageCount, 0, 0, Number.MAX_SAFE_INTEGER),
    lastUsedAt:
      typeof raw.lastUsedAt === 'number' && Number.isFinite(raw.lastUsedAt) ? raw.lastUsedAt : null,
    createdAt,
    updatedAt,
  };
}

function buildDefaultTransformPresets(): TransformPreset[] {
  return DEFAULT_TRANSFORM_PRESETS.map((preset) => cloneValue(preset as TransformPreset));
}

function sanitizeTransformPresetList(raw: unknown): TransformPreset[] {
  if (!Array.isArray(raw)) {
    return buildDefaultTransformPresets();
  }
  const items: TransformPreset[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  for (const item of raw) {
    const entry = sanitizeTransformPreset(item);
    if (!entry) {
      continue;
    }
    const lowerName = entry.name.toLowerCase();
    if (!seenIds.has(entry.id) && !seenNames.has(lowerName)) {
      seenIds.add(entry.id);
      seenNames.add(lowerName);
      items.push(entry);
    }
  }
  return items;
}

function sanitizeKeywordRuleList(raw: unknown): KeywordRule[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: KeywordRule[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!isRecord(item) || typeof item.name !== 'string') {
      continue;
    }
    const name = item.name.trim();
    const caseSensitive = normalizeBoolean(item.caseSensitive, false);
    const keywords = sanitizeUniqueStrings(item.keywords, !caseSensitive);
    if (!name || keywords.length === 0) {
      continue;
    }
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : crypto.randomUUID();
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    const createdAt =
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : Date.now();
    const updatedAt =
      typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : createdAt;

    items.push({
      id,
      name,
      keywords,
      matchPosition: VALID_KEYWORD_POSITIONS.has(item.matchPosition as KeywordMatchPosition)
        ? (item.matchPosition as KeywordMatchPosition)
        : 'prefix',
      caseSensitive,
      stripKeyword: normalizeBoolean(item.stripKeyword, true),
      action: VALID_KEYWORD_ACTIONS.has(item.action as KeywordRuleAction)
        ? (item.action as KeywordRuleAction)
        : 'transform',
      transformPresetId: normalizeOptionalString(item.transformPresetId),
      styleCategory:
        typeof item.styleCategory === 'string' && VALID_BUILT_IN_STYLE_IDS.has(item.styleCategory)
          ? (item.styleCategory as StyleCategory)
          : null,
      replacementText: normalizeOptionalString(item.replacementText),
      commandName: normalizeOptionalString(item.commandName),
      t3Target: normalizeOptionalString(item.t3Target),
      priority: clampInteger(item.priority, 100, 0, 10_000),
      enabled: normalizeBoolean(item.enabled, true),
      usageCount: clampInteger(item.usageCount, 0, 0, Number.MAX_SAFE_INTEGER),
      createdAt,
      updatedAt,
    });
  }
  return items;
}

function sanitizeTransformHistoryEntry(raw: unknown): TransformHistoryEntry | null {
  if (!isRecord(raw)) {
    return null;
  }
  const inputText = typeof raw.inputText === 'string' ? raw.inputText : '';
  const outputText = typeof raw.outputText === 'string' ? raw.outputText : '';
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID(),
    presetId: normalizeOptionalString(raw.presetId),
    presetName: normalizeOptionalString(raw.presetName),
    prompt: normalizeString(raw.prompt, ''),
    inputText,
    outputText,
    provider: normalizeOptionalString(raw.provider),
    model: normalizeOptionalString(raw.model),
    language: normalizeString(raw.language, 'en').trim() || 'en',
    durationMs: clampInteger(raw.durationMs, 0, 0, Number.MAX_SAFE_INTEGER),
    inputWordCount: clampInteger(
      raw.inputWordCount,
      countWords(inputText),
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    outputWordCount: clampInteger(
      raw.outputWordCount,
      countWords(outputText),
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    starred: normalizeBoolean(raw.starred, false),
    error: normalizeOptionalString(raw.error),
    createdAt,
    updatedAt,
  };
}

function sanitizeTransformHistoryList(raw: unknown): TransformHistoryEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: TransformHistoryEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const entry = sanitizeTransformHistoryEntry(item);
    if (entry && !seen.has(entry.id)) {
      seen.add(entry.id);
      items.push(entry);
    }
  }
  items.sort((a, b) => b.createdAt - a.createdAt);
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
 * Local persistent store for Open Flow (`settings`, `history`, `dictionary`, `snippets`,
 * `calls`, `styleProfiles`, `transformHistory`, `transformPresets`)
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
  private calls: CallEntry[] = [];
  private styleProfiles: StyleProfile[] = buildDefaultStyleProfiles();
  private transformHistory: TransformHistoryEntry[] = [];
  private transformPresets: TransformPreset[] = buildDefaultTransformPresets();
  private keywordRules: KeywordRule[] = [];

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
      callsPath: path.join(baseDir, 'calls.json'),
      styleProfilesPath: path.join(baseDir, 'style-profiles.json'),
      transformHistoryPath: path.join(baseDir, 'transform-history.json'),
      transformPresetsPath: path.join(baseDir, 'transform-presets.json'),
      keywordRulesPath: path.join(baseDir, 'keyword-rules.json'),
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
    const [
      settings,
      history,
      dictionary,
      snippets,
      calls,
      styleProfiles,
      transformHistory,
      transformPresets,
      keywordRules,
    ] = await Promise.all([
      this.loadDomainFile(paths.settingsPath, () => cloneValue(DEFAULT_SETTINGS), sanitizeSettings),
      this.loadDomainFile(paths.historyPath, () => [], sanitizeHistoryList),
      this.loadDomainFile(paths.dictionaryPath, () => [], sanitizeDictionaryList),
      this.loadDomainFile(paths.snippetsPath, () => [], sanitizeSnippetList),
      this.loadDomainFile(paths.callsPath, () => [], sanitizeCallList),
      this.loadDomainFile(
        paths.styleProfilesPath,
        buildDefaultStyleProfiles,
        sanitizeStyleProfileList,
      ),
      this.loadDomainFile(paths.transformHistoryPath, () => [], sanitizeTransformHistoryList),
      this.loadDomainFile(
        paths.transformPresetsPath,
        buildDefaultTransformPresets,
        sanitizeTransformPresetList,
      ),
      this.loadDomainFile(
        paths.keywordRulesPath ?? path.join(baseDir, 'keyword-rules.json'),
        () => [],
        sanitizeKeywordRuleList,
      ),
    ]);

    this.settings = settings;
    this.history = history;
    this.dictionary = dictionary;
    this.snippets = snippets;
    this.calls = calls;
    this.styleProfiles = styleProfiles;
    this.transformHistory = transformHistory;
    this.transformPresets = transformPresets;
    this.keywordRules = keywordRules;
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
      const syncedPatch: Partial<AppSettings> = { ...patch };
      if (patch.overlayAlwaysVisible !== undefined && patch.showFloatingWidget === undefined) {
        syncedPatch.showFloatingWidget = patch.overlayAlwaysVisible;
      } else if (
        patch.showFloatingWidget !== undefined &&
        patch.overlayAlwaysVisible === undefined
      ) {
        syncedPatch.overlayAlwaysVisible = patch.showFloatingWidget;
      }
      const merged: AppSettings = sanitizeSettings({
        ...this.settings,
        ...syncedPatch,
        apiKeys: patch.apiKeys !== undefined ? patch.apiKeys : this.settings.apiKeys,
        extensions:
          patch.extensions !== undefined
            ? isRecord(patch.extensions)
              ? { ...(this.settings.extensions ?? {}), ...patch.extensions }
              : this.settings.extensions
            : this.settings.extensions,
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
        ...(input.style && VALID_TONES.has(input.style) ? { style: input.style } : {}),
        ...(input.styleCategory && VALID_BUILT_IN_STYLE_IDS.has(input.styleCategory)
          ? { styleCategory: input.styleCategory }
          : {}),
        ...(input.llmProvider !== undefined
          ? { llmProvider: normalizeOptionalString(input.llmProvider) }
          : {}),
        ...(input.llmModel !== undefined
          ? { llmModel: normalizeOptionalString(input.llmModel) }
          : {}),
        ...(typeof input.t3NoteSent === 'boolean' ? { t3NoteSent: input.t3NoteSent } : {}),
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
        ...(typeof patch.style === 'string' && VALID_TONES.has(patch.style as TonePreset)
          ? { style: patch.style as TonePreset }
          : current.style !== undefined
            ? { style: current.style }
            : {}),
        ...(typeof patch.styleCategory === 'string' &&
        VALID_BUILT_IN_STYLE_IDS.has(patch.styleCategory)
          ? { styleCategory: patch.styleCategory as StyleCategory }
          : current.styleCategory !== undefined
            ? { styleCategory: current.styleCategory }
            : {}),
        ...(typeof patch.t3NoteSent === 'boolean'
          ? { t3NoteSent: patch.t3NoteSent }
          : current.t3NoteSent !== undefined
            ? { t3NoteSent: current.t3NoteSent }
            : {}),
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

  public async getStats(): Promise<StoreStats> {
    const historyStats = await this.getHistoryStats();
    const minutes = historyStats.totalDurationMs > 0 ? historyStats.totalDurationMs / 60_000 : 0;
    const averageWpm = minutes > 0 ? Math.round(historyStats.totalWords / minutes) : 0;
    const streakDays = computeDailyStreakDays(this.history);
    return {
      ...historyStats,
      totalTranscripts: historyStats.totalEntries,
      averageWpm,
      streakDays,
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

  private paginate<T>(
    filtered: T[],
    offsetInput?: number,
    limitInput?: number,
  ): { items: T[]; total: number; hasMore: boolean } {
    const offset = clampInteger(offsetInput, 0, 0, Number.MAX_SAFE_INTEGER);
    const limit =
      limitInput !== undefined ? clampInteger(limitInput, 100, 0, 10000) : filtered.length;
    const items = filtered.slice(offset, offset + limit).map((entry) => cloneValue(entry));
    return {
      items,
      total: filtered.length,
      hasMore: offset + items.length < filtered.length,
    };
  }

  // ---------------------------------------------------------------------------
  // Calls
  // ---------------------------------------------------------------------------

  public async listCalls(options: CallQueryOptions = {}): Promise<CallListResult> {
    await this.ensureInitialized();

    const normalizedQuery = options.query?.trim().toLowerCase() ?? '';
    const normalizedTag = options.tag?.trim().toLowerCase() ?? '';

    const filtered = this.calls.filter((entry) => {
      if (options.starredOnly && !entry.starred) {
        return false;
      }
      if (options.status && entry.status !== options.status) {
        return false;
      }
      if (options.source && entry.source !== options.source) {
        return false;
      }
      if (
        normalizedTag &&
        !entry.tags.some((tag) => tag.toLowerCase() === normalizedTag)
      ) {
        return false;
      }
      if (typeof options.fromTimestamp === 'number' && entry.startedAt < options.fromTimestamp) {
        return false;
      }
      if (typeof options.toTimestamp === 'number' && entry.startedAt > options.toTimestamp) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = [
          entry.title,
          entry.transcriptText,
          entry.summary,
          entry.notes,
          entry.appName ?? '',
          ...entry.participants,
          ...entry.tags,
          ...entry.actionItems,
        ]
          .join('\n')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });

    return this.paginate(filtered, options.offset, options.limit);
  }

  public async getCall(id: string): Promise<CallEntry | null> {
    await this.ensureInitialized();
    const found = this.calls.find((entry) => entry.id === id);
    return found ? cloneValue(found) : null;
  }

  public async addCall(input: CreateCallInput): Promise<CallEntry> {
    if (!isRecord(input)) {
      throw new StoreValidationError('Call entry must be an object.');
    }
    if (input.title !== undefined && typeof input.title !== 'string') {
      throw new StoreValidationError('Call title must be a string.');
    }
    await this.ensureInitialized();
    const { callsPath } = await this.getStorePaths();

    return this.enqueueFileTask(callsPath, async () => {
      const now = Date.now();
      const startedAt =
        typeof input.startedAt === 'number' && Number.isFinite(input.startedAt)
          ? input.startedAt
          : now;
      const endedAt =
        typeof input.endedAt === 'number' && Number.isFinite(input.endedAt)
          ? input.endedAt
          : null;
      const createdAt =
        typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)
          ? input.createdAt
          : now;
      const segments = sanitizeCallSegments(input.segments);
      const transcriptText =
        typeof input.transcriptText === 'string'
          ? input.transcriptText
          : segments.map((segment) => segment.text).join('\n');
      const defaultDuration =
        endedAt !== null ? Math.max(0, Math.round(endedAt - startedAt)) : 0;

      const entry: CallEntry = {
        id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID(),
        title: normalizeString(input.title, 'Untitled Call').trim() || 'Untitled Call',
        startedAt,
        endedAt,
        createdAt,
        updatedAt: now,
        durationMs: clampInteger(input.durationMs, defaultDuration, 0, Number.MAX_SAFE_INTEGER),
        status: VALID_CALL_STATUSES.has(input.status as CallStatus)
          ? (input.status as CallStatus)
          : 'completed',
        source: VALID_CALL_SOURCES.has(input.source as CallSource)
          ? (input.source as CallSource)
          : 'other',
        appName: normalizeOptionalString(input.appName),
        appBundleId: normalizeOptionalString(input.appBundleId),
        meetingUrl: normalizeOptionalString(input.meetingUrl),
        language: normalizeString(input.language, this.settings.language).trim() || 'en',
        participants: sanitizeUniqueStrings(input.participants, true),
        segments,
        transcriptText,
        summary: normalizeString(input.summary, ''),
        actionItems: sanitizeUniqueStrings(input.actionItems, false),
        notes: normalizeString(input.notes, ''),
        tags: sanitizeUniqueStrings(input.tags, true),
        provider: normalizeOptionalString(input.provider),
        model: normalizeOptionalString(input.model),
        wordCount: clampInteger(
          input.wordCount,
          countWords(transcriptText),
          0,
          Number.MAX_SAFE_INTEGER,
        ),
        starred: normalizeBoolean(input.starred, false),
        error: normalizeOptionalString(input.error),
      };

      const nextCalls = [entry, ...this.calls.filter((item) => item.id !== entry.id)].sort(
        (a, b) => b.startedAt - a.startedAt || b.createdAt - a.createdAt,
      );
      await writeJsonAtomic(callsPath, nextCalls);
      this.calls = nextCalls;
      this.emitChange('calls');
      return cloneValue(entry);
    });
  }

  public async updateCall(id: string, patch: UpdateCallInput): Promise<CallEntry | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new StoreValidationError('Call patch must be an object.');
    }
    if (patch.title !== undefined && (typeof patch.title !== 'string' || !patch.title.trim())) {
      throw new StoreValidationError('Call title must be a non-empty string.');
    }
    await this.ensureInitialized();
    const { callsPath } = await this.getStorePaths();

    return this.enqueueFileTask(callsPath, async () => {
      const index = this.calls.findIndex((entry) => entry.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.calls[index];
      const nextStartedAt =
        typeof patch.startedAt === 'number' && Number.isFinite(patch.startedAt)
          ? patch.startedAt
          : current.startedAt;
      const nextEndedAt =
        patch.endedAt !== undefined
          ? typeof patch.endedAt === 'number' && Number.isFinite(patch.endedAt)
            ? patch.endedAt
            : null
          : current.endedAt;
      const nextSegments =
        patch.segments !== undefined ? sanitizeCallSegments(patch.segments) : current.segments;
      const nextTranscriptText =
        typeof patch.transcriptText === 'string' ? patch.transcriptText : current.transcriptText;

      let nextDurationMs = current.durationMs;
      if (patch.durationMs !== undefined) {
        nextDurationMs = clampInteger(
          patch.durationMs,
          current.durationMs,
          0,
          Number.MAX_SAFE_INTEGER,
        );
      } else if (patch.endedAt !== undefined && nextEndedAt !== null && current.durationMs === 0) {
        nextDurationMs = Math.max(0, Math.round(nextEndedAt - nextStartedAt));
      }

      const nextWordCount =
        patch.wordCount !== undefined
          ? clampInteger(patch.wordCount, current.wordCount, 0, Number.MAX_SAFE_INTEGER)
          : patch.transcriptText !== undefined
            ? countWords(nextTranscriptText)
            : current.wordCount;

      const updated: CallEntry = {
        ...current,
        title: patch.title !== undefined ? patch.title.trim() : current.title,
        startedAt: nextStartedAt,
        endedAt: nextEndedAt,
        durationMs: nextDurationMs,
        status:
          patch.status !== undefined && VALID_CALL_STATUSES.has(patch.status)
            ? patch.status
            : current.status,
        source:
          patch.source !== undefined && VALID_CALL_SOURCES.has(patch.source)
            ? patch.source
            : current.source,
        appName:
          patch.appName !== undefined ? normalizeOptionalString(patch.appName) : current.appName,
        appBundleId:
          patch.appBundleId !== undefined
            ? normalizeOptionalString(patch.appBundleId)
            : current.appBundleId,
        meetingUrl:
          patch.meetingUrl !== undefined
            ? normalizeOptionalString(patch.meetingUrl)
            : current.meetingUrl,
        language:
          patch.language !== undefined
            ? normalizeString(patch.language, current.language).trim() || current.language
            : current.language,
        participants:
          patch.participants !== undefined
            ? sanitizeUniqueStrings(patch.participants, true)
            : current.participants,
        segments: nextSegments,
        transcriptText: nextTranscriptText,
        summary:
          patch.summary !== undefined ? normalizeString(patch.summary, '') : current.summary,
        actionItems:
          patch.actionItems !== undefined
            ? sanitizeUniqueStrings(patch.actionItems, false)
            : current.actionItems,
        notes: patch.notes !== undefined ? normalizeString(patch.notes, '') : current.notes,
        tags: patch.tags !== undefined ? sanitizeUniqueStrings(patch.tags, true) : current.tags,
        provider:
          patch.provider !== undefined ? normalizeOptionalString(patch.provider) : current.provider,
        model: patch.model !== undefined ? normalizeOptionalString(patch.model) : current.model,
        wordCount: nextWordCount,
        starred:
          patch.starred !== undefined
            ? normalizeBoolean(patch.starred, current.starred)
            : current.starred,
        error: patch.error !== undefined ? normalizeOptionalString(patch.error) : current.error,
        updatedAt: Date.now(),
      };

      const nextCalls = [...this.calls];
      nextCalls[index] = updated;
      nextCalls.sort((a, b) => b.startedAt - a.startedAt || b.createdAt - a.createdAt);
      await writeJsonAtomic(callsPath, nextCalls);
      this.calls = nextCalls;
      this.emitChange('calls');
      return cloneValue(updated);
    });
  }

  public async appendCallSegment(
    id: string,
    segment: CallSegmentInput,
  ): Promise<CallEntry | null> {
    if (!isRecord(segment) || typeof segment.text !== 'string' || !segment.text.trim()) {
      throw new StoreValidationError('Call segment requires non-empty text.');
    }
    await this.ensureInitialized();
    const { callsPath } = await this.getStorePaths();

    return this.enqueueFileTask(callsPath, async () => {
      const index = this.calls.findIndex((entry) => entry.id === id);
      if (index === -1) {
        return null;
      }

      const sanitized = sanitizeCallSegment(segment);
      if (!sanitized) {
        throw new StoreValidationError('Call segment requires non-empty text.');
      }

      const current = this.calls[index];
      const existingIndex = current.segments.findIndex((item) => item.id === sanitized.id);
      const nextSegments =
        existingIndex >= 0
          ? current.segments.map((item, idx) => (idx === existingIndex ? sanitized : item))
          : [...current.segments, sanitized];

      const nextTranscriptText =
        existingIndex >= 0
          ? nextSegments.map((item) => item.text).join('\n')
          : current.transcriptText
            ? `${current.transcriptText}\n${sanitized.text}`
            : sanitized.text;

      const updated: CallEntry = {
        ...current,
        segments: nextSegments,
        transcriptText: nextTranscriptText,
        wordCount: countWords(nextTranscriptText),
        updatedAt: Date.now(),
      };

      const nextCalls = [...this.calls];
      nextCalls[index] = updated;
      await writeJsonAtomic(callsPath, nextCalls);
      this.calls = nextCalls;
      this.emitChange('calls');
      return cloneValue(updated);
    });
  }

  public async deleteCall(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const { callsPath } = await this.getStorePaths();

    return this.enqueueFileTask(callsPath, async () => {
      const nextCalls = this.calls.filter((entry) => entry.id !== id);
      if (nextCalls.length === this.calls.length) {
        return false;
      }
      await writeJsonAtomic(callsPath, nextCalls);
      this.calls = nextCalls;
      this.emitChange('calls');
      return true;
    });
  }

  public async clearCalls(options: { keepStarred?: boolean } = {}): Promise<number> {
    await this.ensureInitialized();
    const { callsPath } = await this.getStorePaths();

    return this.enqueueFileTask(callsPath, async () => {
      const nextCalls = options.keepStarred
        ? this.calls.filter((entry) => entry.starred)
        : [];
      const removed = this.calls.length - nextCalls.length;
      if (removed === 0) {
        return 0;
      }
      await writeJsonAtomic(callsPath, nextCalls);
      this.calls = nextCalls;
      this.emitChange('calls');
      return removed;
    });
  }

  public async getCallStats(): Promise<CallStats> {
    await this.ensureInitialized();
    let totalDurationMs = 0;
    let totalWords = 0;
    let starredCount = 0;

    for (const entry of this.calls) {
      totalDurationMs += entry.durationMs;
      totalWords += entry.wordCount;
      if (entry.starred) {
        starredCount += 1;
      }
    }

    return {
      totalCalls: this.calls.length,
      totalDurationMs,
      totalWords,
      starredCount,
    };
  }

  // ---------------------------------------------------------------------------
  // Style Profiles (personal, work, email, orders, ai + custom)
  // ---------------------------------------------------------------------------

  public async listStyleProfiles(
    options: StyleProfileQueryOptions = {},
  ): Promise<StyleProfile[]> {
    await this.ensureInitialized();
    const query = options.query?.trim().toLowerCase() ?? '';

    return this.styleProfiles
      .filter((profile) => {
        if (options.enabledOnly && !profile.enabled) {
          return false;
        }
        if (options.category && profile.category !== options.category) {
          return false;
        }
        if (query) {
          const haystack = [
            profile.id,
            profile.name,
            profile.description,
            profile.customPrompt,
            ...profile.appNames,
            ...profile.appBundleIds,
            ...profile.urlPatterns,
          ]
            .join('\n')
            .toLowerCase();
          if (!haystack.includes(query)) {
            return false;
          }
        }
        return true;
      })
      .map((profile) => cloneValue(profile));
  }

  public async getStyleProfile(id: string): Promise<StyleProfile | null> {
    await this.ensureInitialized();
    const found = this.styleProfiles.find((profile) => profile.id === id);
    return found ? cloneValue(found) : null;
  }

  public async getStyleProfileByCategory(
    category: BuiltInStyleProfileId,
  ): Promise<StyleProfile> {
    await this.ensureInitialized();
    const found = this.styleProfiles.find((profile) => profile.category === category);
    if (found) {
      return cloneValue(found);
    }
    const fallback = DEFAULT_STYLE_PROFILES.find((profile) => profile.id === category);
    if (!fallback) {
      throw new StoreValidationError(`Unknown built-in style profile category "${category}".`);
    }
    return cloneValue(fallback as StyleProfile);
  }

  public async resolveStyleProfileForContext(
    context: StyleContextQuery = {},
  ): Promise<StyleProfile | null> {
    await this.ensureInitialized();
    const enabled = this.styleProfiles.filter((profile) => profile.enabled);
    if (enabled.length === 0) {
      return null;
    }

    const bundleId = context.appBundleId?.trim().toLowerCase() ?? '';
    const appName = context.appName?.trim().toLowerCase() ?? '';
    const url = context.url?.trim().toLowerCase() ?? '';

    if (bundleId) {
      const byBundle = enabled.find((profile) =>
        profile.appBundleIds.some((id) => id.toLowerCase() === bundleId),
      );
      if (byBundle) {
        return cloneValue(byBundle);
      }
    }

    if (url) {
      const byUrl = enabled.find((profile) =>
        profile.urlPatterns.some((pattern) => url.includes(pattern.toLowerCase())),
      );
      if (byUrl) {
        return cloneValue(byUrl);
      }
    }

    if (appName) {
      const byAppName = enabled.find((profile) =>
        profile.appNames.some((name) => name.toLowerCase() === appName),
      );
      if (byAppName) {
        return cloneValue(byAppName);
      }
    }

    const defaultProfile =
      enabled.find((profile) => profile.isDefault) ??
      enabled.find((profile) => profile.id === 'personal') ??
      enabled[0];

    return cloneValue(defaultProfile);
  }

  public async addStyleProfile(input: CreateStyleProfileInput): Promise<StyleProfile> {
    if (!isRecord(input) || typeof input.name !== 'string') {
      throw new StoreValidationError('Style profile requires a string name.');
    }
    const name = input.name.trim();
    if (!name) {
      throw new StoreValidationError('Style profile name cannot be empty.');
    }

    await this.ensureInitialized();
    const { styleProfilesPath } = await this.getStorePaths();

    return this.enqueueFileTask(styleProfilesPath, async () => {
      const id =
        typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID();
      if (this.styleProfiles.some((profile) => profile.id === id)) {
        throw new StoreValidationError(`Style profile "${id}" already exists.`);
      }
      if (this.styleProfiles.some((profile) => profile.name.toLowerCase() === name.toLowerCase())) {
        throw new StoreValidationError(`Style profile "${name}" already exists.`);
      }

      const now = Date.now();
      const setAsDefault = normalizeBoolean(input.isDefault, false);
      const entry: StyleProfile = {
        id,
        category: 'custom',
        name,
        description: normalizeString(input.description, ''),
        enabled: normalizeBoolean(input.enabled, true),
        isDefault: setAsDefault,
        isBuiltIn: false,
        tone: VALID_TONES.has(input.tone as TonePreset) ? (input.tone as TonePreset) : 'natural',
        formality: VALID_STYLE_FORMALITIES.has(input.formality as StyleFormality)
          ? (input.formality as StyleFormality)
          : 'neutral',
        removeFillerWords: normalizeBoolean(input.removeFillerWords, true),
        autoPunctuation: normalizeBoolean(input.autoPunctuation, true),
        autoCapitalization: normalizeBoolean(input.autoCapitalization, true),
        useLists: normalizeBoolean(input.useLists, false),
        preserveLineBreaks: normalizeBoolean(input.preserveLineBreaks, true),
        appBundleIds: sanitizeUniqueStrings(input.appBundleIds, true),
        appNames: sanitizeUniqueStrings(input.appNames, true),
        urlPatterns: sanitizeUniqueStrings(input.urlPatterns, true),
        customPrompt: normalizeString(input.customPrompt, ''),
        examples: sanitizeStyleExamples(input.examples),
        usageCount: 0,
        lastUsedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      const baseProfiles = setAsDefault
        ? this.styleProfiles.map((profile) => ({ ...profile, isDefault: false }))
        : [...this.styleProfiles];
      const nextProfiles = [...baseProfiles, entry];
      await writeJsonAtomic(styleProfilesPath, nextProfiles);
      this.styleProfiles = nextProfiles;
      this.emitChange('styleProfiles');
      return cloneValue(entry);
    });
  }

  public async updateStyleProfile(
    id: string,
    patch: UpdateStyleProfileInput,
  ): Promise<StyleProfile | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new StoreValidationError('Style profile patch must be an object.');
    }
    if (patch.name !== undefined && typeof patch.name !== 'string') {
      throw new StoreValidationError('Style profile name must be a string.');
    }
    await this.ensureInitialized();
    const { styleProfilesPath } = await this.getStorePaths();

    return this.enqueueFileTask(styleProfilesPath, async () => {
      const index = this.styleProfiles.findIndex((profile) => profile.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.styleProfiles[index];
      const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
      if (!nextName) {
        throw new StoreValidationError('Style profile name cannot be empty.');
      }
      const nameConflict = this.styleProfiles.find(
        (profile) =>
          profile.id !== id && profile.name.toLowerCase() === nextName.toLowerCase(),
      );
      if (nameConflict) {
        throw new StoreValidationError(`Style profile "${nextName}" already exists.`);
      }

      const nextIsDefault =
        patch.isDefault !== undefined
          ? normalizeBoolean(patch.isDefault, current.isDefault)
          : current.isDefault;

      const updated: StyleProfile = {
        ...current,
        name: nextName,
        description:
          patch.description !== undefined
            ? normalizeString(patch.description, '')
            : current.description,
        enabled:
          patch.enabled !== undefined
            ? normalizeBoolean(patch.enabled, current.enabled)
            : current.enabled,
        isDefault: nextIsDefault,
        tone:
          patch.tone !== undefined && VALID_TONES.has(patch.tone) ? patch.tone : current.tone,
        formality:
          patch.formality !== undefined && VALID_STYLE_FORMALITIES.has(patch.formality)
            ? patch.formality
            : current.formality,
        removeFillerWords:
          patch.removeFillerWords !== undefined
            ? normalizeBoolean(patch.removeFillerWords, current.removeFillerWords)
            : current.removeFillerWords,
        autoPunctuation:
          patch.autoPunctuation !== undefined
            ? normalizeBoolean(patch.autoPunctuation, current.autoPunctuation)
            : current.autoPunctuation,
        autoCapitalization:
          patch.autoCapitalization !== undefined
            ? normalizeBoolean(patch.autoCapitalization, current.autoCapitalization)
            : current.autoCapitalization,
        useLists:
          patch.useLists !== undefined
            ? normalizeBoolean(patch.useLists, current.useLists)
            : current.useLists,
        preserveLineBreaks:
          patch.preserveLineBreaks !== undefined
            ? normalizeBoolean(patch.preserveLineBreaks, current.preserveLineBreaks)
            : current.preserveLineBreaks,
        appBundleIds:
          patch.appBundleIds !== undefined
            ? sanitizeUniqueStrings(patch.appBundleIds, true)
            : current.appBundleIds,
        appNames:
          patch.appNames !== undefined
            ? sanitizeUniqueStrings(patch.appNames, true)
            : current.appNames,
        urlPatterns:
          patch.urlPatterns !== undefined
            ? sanitizeUniqueStrings(patch.urlPatterns, true)
            : current.urlPatterns,
        customPrompt:
          patch.customPrompt !== undefined
            ? normalizeString(patch.customPrompt, '')
            : current.customPrompt,
        examples:
          patch.examples !== undefined ? sanitizeStyleExamples(patch.examples) : current.examples,
        updatedAt: Date.now(),
      };

      const nextProfiles = this.styleProfiles.map((profile, idx) => {
        if (idx === index) {
          return updated;
        }
        return nextIsDefault ? { ...profile, isDefault: false } : profile;
      });

      if (!nextProfiles.some((profile) => profile.isDefault) && nextProfiles.length > 0) {
        const fallbackIdx = nextProfiles.findIndex((profile) => profile.id === 'personal');
        const targetIdx = fallbackIdx >= 0 ? fallbackIdx : 0;
        nextProfiles[targetIdx] = { ...nextProfiles[targetIdx], isDefault: true };
      }

      await writeJsonAtomic(styleProfilesPath, nextProfiles);
      this.styleProfiles = nextProfiles;
      this.emitChange('styleProfiles');
      return cloneValue(this.styleProfiles[index]);
    });
  }

  public async deleteStyleProfile(id: string): Promise<boolean> {
    if (VALID_BUILT_IN_STYLE_IDS.has(id)) {
      throw new StoreValidationError(`Built-in style profile "${id}" cannot be deleted.`);
    }
    await this.ensureInitialized();
    const { styleProfilesPath } = await this.getStorePaths();

    return this.enqueueFileTask(styleProfilesPath, async () => {
      const target = this.styleProfiles.find((profile) => profile.id === id);
      if (!target) {
        return false;
      }
      if (target.isBuiltIn) {
        throw new StoreValidationError(`Built-in style profile "${id}" cannot be deleted.`);
      }
      const nextProfiles = this.styleProfiles.filter((profile) => profile.id !== id);
      if (!nextProfiles.some((profile) => profile.isDefault) && nextProfiles.length > 0) {
        const personalIdx = nextProfiles.findIndex((profile) => profile.id === 'personal');
        const fallbackIdx = personalIdx >= 0 ? personalIdx : 0;
        nextProfiles[fallbackIdx] = { ...nextProfiles[fallbackIdx], isDefault: true };
      }
      await writeJsonAtomic(styleProfilesPath, nextProfiles);
      this.styleProfiles = nextProfiles;
      this.emitChange('styleProfiles');
      return true;
    });
  }

  public async recordStyleProfileUsage(id: string): Promise<StyleProfile | null> {
    await this.ensureInitialized();
    const { styleProfilesPath } = await this.getStorePaths();

    return this.enqueueFileTask(styleProfilesPath, async () => {
      const index = this.styleProfiles.findIndex((profile) => profile.id === id);
      if (index === -1) {
        return null;
      }
      const now = Date.now();
      const current = this.styleProfiles[index];
      const updated: StyleProfile = {
        ...current,
        usageCount: current.usageCount + 1,
        lastUsedAt: now,
        updatedAt: now,
      };
      const nextProfiles = [...this.styleProfiles];
      nextProfiles[index] = updated;
      await writeJsonAtomic(styleProfilesPath, nextProfiles);
      this.styleProfiles = nextProfiles;
      this.emitChange('styleProfiles');
      return cloneValue(updated);
    });
  }

  public async resetStyleProfile(id: BuiltInStyleProfileId): Promise<StyleProfile> {
    const def = DEFAULT_STYLE_PROFILES.find((profile) => profile.id === id);
    if (!def) {
      throw new StoreValidationError(`Unknown built-in style profile "${id}".`);
    }
    await this.ensureInitialized();
    const { styleProfilesPath } = await this.getStorePaths();

    return this.enqueueFileTask(styleProfilesPath, async () => {
      const resetEntry = cloneValue(def as StyleProfile);
      resetEntry.updatedAt = Date.now();
      const hasDefaultElsewhere = this.styleProfiles.some(
        (profile) => profile.id !== id && profile.isDefault,
      );
      if (hasDefaultElsewhere) {
        resetEntry.isDefault = false;
      }

      const index = this.styleProfiles.findIndex((profile) => profile.id === id);
      const nextProfiles =
        index >= 0
          ? this.styleProfiles.map((profile, idx) => (idx === index ? resetEntry : profile))
          : [resetEntry, ...this.styleProfiles];

      if (!nextProfiles.some((profile) => profile.isDefault)) {
        resetEntry.isDefault = true;
      }

      await writeJsonAtomic(styleProfilesPath, nextProfiles);
      this.styleProfiles = nextProfiles;
      this.emitChange('styleProfiles');
      return cloneValue(resetEntry);
    });
  }

  public async resetStyleProfiles(): Promise<StyleProfile[]> {
    await this.ensureInitialized();
    const { styleProfilesPath } = await this.getStorePaths();

    return this.enqueueFileTask(styleProfilesPath, async () => {
      const defaults = buildDefaultStyleProfiles();
      await writeJsonAtomic(styleProfilesPath, defaults);
      this.styleProfiles = defaults;
      this.emitChange('styleProfiles');
      return defaults.map((profile) => cloneValue(profile));
    });
  }

  // ---------------------------------------------------------------------------
  // Transform Presets
  // ---------------------------------------------------------------------------

  public async listTransformPresets(
    options: TransformPresetQueryOptions = {},
  ): Promise<TransformPreset[]> {
    await this.ensureInitialized();
    const query = options.query?.trim().toLowerCase() ?? '';
    const category = options.category?.trim().toLowerCase() ?? '';

    return this.transformPresets
      .filter((preset) => {
        if (options.pinnedOnly && !preset.pinned) {
          return false;
        }
        if (category && preset.category.toLowerCase() !== category) {
          return false;
        }
        if (query) {
          const haystack = [preset.name, preset.description, preset.prompt, preset.category]
            .join('\n')
            .toLowerCase();
          if (!haystack.includes(query)) {
            return false;
          }
        }
        return true;
      })
      .map((preset) => cloneValue(preset));
  }

  public async getTransformPreset(id: string): Promise<TransformPreset | null> {
    await this.ensureInitialized();
    const found = this.transformPresets.find((preset) => preset.id === id);
    return found ? cloneValue(found) : null;
  }

  public async addTransformPreset(input: CreateTransformPresetInput): Promise<TransformPreset> {
    if (
      !isRecord(input) ||
      typeof input.name !== 'string' ||
      typeof input.prompt !== 'string'
    ) {
      throw new StoreValidationError('Transform preset requires string name and prompt.');
    }
    const name = input.name.trim();
    const prompt = input.prompt.trim();
    if (!name) {
      throw new StoreValidationError('Transform preset name cannot be empty.');
    }
    if (!prompt) {
      throw new StoreValidationError('Transform preset prompt cannot be empty.');
    }

    await this.ensureInitialized();
    const { transformPresetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformPresetsPath, async () => {
      const id =
        typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID();
      if (this.transformPresets.some((preset) => preset.id === id)) {
        throw new StoreValidationError(`Transform preset "${id}" already exists.`);
      }
      if (
        this.transformPresets.some(
          (preset) => preset.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        throw new StoreValidationError(`Transform preset "${name}" already exists.`);
      }

      const now = Date.now();
      const entry: TransformPreset = {
        id,
        name,
        description: normalizeString(input.description, ''),
        prompt,
        icon: normalizeOptionalString(input.icon),
        category: normalizeString(input.category, 'custom').trim() || 'custom',
        tone: VALID_TONES.has(input.tone as TonePreset) ? (input.tone as TonePreset) : null,
        outputFormat: VALID_TRANSFORM_OUTPUT_FORMATS.has(
          input.outputFormat as TransformOutputFormat,
        )
          ? (input.outputFormat as TransformOutputFormat)
          : 'plain',
        isBuiltIn: normalizeBoolean(input.isBuiltIn, false),
        pinned: normalizeBoolean(input.pinned, false),
        usageCount: 0,
        lastUsedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      const nextPresets = [entry, ...this.transformPresets];
      await writeJsonAtomic(transformPresetsPath, nextPresets);
      this.transformPresets = nextPresets;
      this.emitChange('transformPresets');
      return cloneValue(entry);
    });
  }

  public async updateTransformPreset(
    id: string,
    patch: UpdateTransformPresetInput,
  ): Promise<TransformPreset | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new StoreValidationError('Transform preset patch must be an object.');
    }
    if (patch.name !== undefined && typeof patch.name !== 'string') {
      throw new StoreValidationError('Transform preset name must be a string.');
    }
    if (patch.prompt !== undefined && typeof patch.prompt !== 'string') {
      throw new StoreValidationError('Transform preset prompt must be a string.');
    }

    await this.ensureInitialized();
    const { transformPresetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformPresetsPath, async () => {
      const index = this.transformPresets.findIndex((preset) => preset.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.transformPresets[index];
      const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
      if (!nextName) {
        throw new StoreValidationError('Transform preset name cannot be empty.');
      }
      const nextPrompt = patch.prompt !== undefined ? patch.prompt.trim() : current.prompt;
      if (!nextPrompt) {
        throw new StoreValidationError('Transform preset prompt cannot be empty.');
      }

      const nameConflict = this.transformPresets.find(
        (preset) =>
          preset.id !== id && preset.name.toLowerCase() === nextName.toLowerCase(),
      );
      if (nameConflict) {
        throw new StoreValidationError(`Transform preset "${nextName}" already exists.`);
      }

      const updated: TransformPreset = {
        ...current,
        name: nextName,
        description:
          patch.description !== undefined
            ? normalizeString(patch.description, '')
            : current.description,
        prompt: nextPrompt,
        icon: patch.icon !== undefined ? normalizeOptionalString(patch.icon) : current.icon,
        category:
          patch.category !== undefined
            ? normalizeString(patch.category, current.category).trim() || current.category
            : current.category,
        tone:
          patch.tone !== undefined
            ? patch.tone !== null && VALID_TONES.has(patch.tone)
              ? patch.tone
              : null
            : current.tone,
        outputFormat:
          patch.outputFormat !== undefined &&
          VALID_TRANSFORM_OUTPUT_FORMATS.has(patch.outputFormat)
            ? patch.outputFormat
            : current.outputFormat,
        pinned:
          patch.pinned !== undefined
            ? normalizeBoolean(patch.pinned, current.pinned)
            : current.pinned,
        updatedAt: Date.now(),
      };

      const nextPresets = [...this.transformPresets];
      nextPresets[index] = updated;
      await writeJsonAtomic(transformPresetsPath, nextPresets);
      this.transformPresets = nextPresets;
      this.emitChange('transformPresets');
      return cloneValue(updated);
    });
  }

  public async deleteTransformPreset(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const { transformPresetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformPresetsPath, async () => {
      const nextPresets = this.transformPresets.filter((preset) => preset.id !== id);
      if (nextPresets.length === this.transformPresets.length) {
        return false;
      }
      await writeJsonAtomic(transformPresetsPath, nextPresets);
      this.transformPresets = nextPresets;
      this.emitChange('transformPresets');
      return true;
    });
  }

  public async recordTransformPresetUsage(id: string): Promise<TransformPreset | null> {
    await this.ensureInitialized();
    const { transformPresetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformPresetsPath, async () => {
      const index = this.transformPresets.findIndex((preset) => preset.id === id);
      if (index === -1) {
        return null;
      }
      const now = Date.now();
      const current = this.transformPresets[index];
      const updated: TransformPreset = {
        ...current,
        usageCount: current.usageCount + 1,
        lastUsedAt: now,
        updatedAt: now,
      };
      const nextPresets = [...this.transformPresets];
      nextPresets[index] = updated;
      await writeJsonAtomic(transformPresetsPath, nextPresets);
      this.transformPresets = nextPresets;
      this.emitChange('transformPresets');
      return cloneValue(updated);
    });
  }

  public async resetTransformPresets(): Promise<TransformPreset[]> {
    await this.ensureInitialized();
    const { transformPresetsPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformPresetsPath, async () => {
      const defaults = buildDefaultTransformPresets();
      await writeJsonAtomic(transformPresetsPath, defaults);
      this.transformPresets = defaults;
      this.emitChange('transformPresets');
      return defaults.map((preset) => cloneValue(preset));
    });
  }

  // ---------------------------------------------------------------------------
  // Transform History
  // ---------------------------------------------------------------------------

  public async listTransformHistory(
    options: TransformHistoryQueryOptions = {},
  ): Promise<TransformHistoryListResult> {
    await this.ensureInitialized();
    const normalizedQuery = options.query?.trim().toLowerCase() ?? '';
    const presetId = options.presetId?.trim() ?? '';

    const filtered = this.transformHistory.filter((entry) => {
      if (options.starredOnly && !entry.starred) {
        return false;
      }
      if (presetId && entry.presetId !== presetId) {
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
          entry.presetName ?? '',
          entry.prompt,
          entry.inputText,
          entry.outputText,
        ]
          .join('\n')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });

    return this.paginate(filtered, options.offset, options.limit);
  }

  public async getTransformHistoryEntry(id: string): Promise<TransformHistoryEntry | null> {
    await this.ensureInitialized();
    const found = this.transformHistory.find((entry) => entry.id === id);
    return found ? cloneValue(found) : null;
  }

  public async addTransformHistoryEntry(
    input: CreateTransformHistoryInput,
  ): Promise<TransformHistoryEntry> {
    if (
      !isRecord(input) ||
      typeof input.inputText !== 'string' ||
      typeof input.outputText !== 'string'
    ) {
      throw new StoreValidationError(
        'Transform history entry requires string inputText and outputText.',
      );
    }
    await this.ensureInitialized();
    const { transformHistoryPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformHistoryPath, async () => {
      const now = Date.now();
      const createdAt =
        typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)
          ? input.createdAt
          : now;
      const presetId = normalizeOptionalString(input.presetId);
      const resolvedPresetName =
        normalizeOptionalString(input.presetName) ??
        (presetId
          ? (this.transformPresets.find((preset) => preset.id === presetId)?.name ?? null)
          : null);

      const entry: TransformHistoryEntry = {
        id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID(),
        presetId,
        presetName: resolvedPresetName,
        prompt: normalizeString(input.prompt, ''),
        inputText: input.inputText,
        outputText: input.outputText,
        provider: normalizeOptionalString(input.provider),
        model: normalizeOptionalString(input.model),
        language: normalizeString(input.language, this.settings.language).trim() || 'en',
        durationMs: clampInteger(input.durationMs, 0, 0, Number.MAX_SAFE_INTEGER),
        inputWordCount: countWords(input.inputText),
        outputWordCount: countWords(input.outputText),
        starred: normalizeBoolean(input.starred, false),
        error: normalizeOptionalString(input.error),
        createdAt,
        updatedAt: now,
      };

      const nextHistory = [
        entry,
        ...this.transformHistory.filter((item) => item.id !== entry.id),
      ].sort((a, b) => b.createdAt - a.createdAt);
      await writeJsonAtomic(transformHistoryPath, nextHistory);
      this.transformHistory = nextHistory;
      this.emitChange('transformHistory');
      return cloneValue(entry);
    });
  }

  public async updateTransformHistoryEntry(
    id: string,
    patch: UpdateTransformHistoryInput,
  ): Promise<TransformHistoryEntry | null> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new StoreValidationError('Transform history patch must be an object.');
    }
    await this.ensureInitialized();
    const { transformHistoryPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformHistoryPath, async () => {
      const index = this.transformHistory.findIndex((entry) => entry.id === id);
      if (index === -1) {
        return null;
      }

      const current = this.transformHistory[index];
      const nextOutput =
        typeof patch.outputText === 'string' ? patch.outputText : current.outputText;

      const updated: TransformHistoryEntry = {
        ...current,
        outputText: nextOutput,
        outputWordCount:
          patch.outputText !== undefined ? countWords(nextOutput) : current.outputWordCount,
        starred:
          patch.starred !== undefined
            ? normalizeBoolean(patch.starred, current.starred)
            : current.starred,
        error: patch.error !== undefined ? normalizeOptionalString(patch.error) : current.error,
        updatedAt: Date.now(),
      };

      const nextHistory = [...this.transformHistory];
      nextHistory[index] = updated;
      await writeJsonAtomic(transformHistoryPath, nextHistory);
      this.transformHistory = nextHistory;
      this.emitChange('transformHistory');
      return cloneValue(updated);
    });
  }

  public async deleteTransformHistoryEntry(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const { transformHistoryPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformHistoryPath, async () => {
      const nextHistory = this.transformHistory.filter((entry) => entry.id !== id);
      if (nextHistory.length === this.transformHistory.length) {
        return false;
      }
      await writeJsonAtomic(transformHistoryPath, nextHistory);
      this.transformHistory = nextHistory;
      this.emitChange('transformHistory');
      return true;
    });
  }

  public async clearTransformHistory(options: { keepStarred?: boolean } = {}): Promise<number> {
    await this.ensureInitialized();
    const { transformHistoryPath } = await this.getStorePaths();

    return this.enqueueFileTask(transformHistoryPath, async () => {
      const nextHistory = options.keepStarred
        ? this.transformHistory.filter((entry) => entry.starred)
        : [];
      const removed = this.transformHistory.length - nextHistory.length;
      if (removed === 0) {
        return 0;
      }
      await writeJsonAtomic(transformHistoryPath, nextHistory);
      this.transformHistory = nextHistory;
      this.emitChange('transformHistory');
      return removed;
    });
  }

  // ---------------------------------------------------------------------------
  // Keyword Rules
  // ---------------------------------------------------------------------------

  public async listKeywordRules(): Promise<KeywordRule[]> {
    await this.ensureInitialized();
    return [...this.keywordRules]
      .sort((a, b) => a.priority - b.priority || b.updatedAt - a.updatedAt)
      .map((rule) => cloneValue(rule));
  }

  public async addKeywordRule(input: CreateKeywordRuleInput): Promise<KeywordRule> {
    if (!isRecord(input) || typeof input.name !== 'string') {
      throw new StoreValidationError('Keyword rule requires a string name.');
    }
    const name = input.name.trim();
    if (!name) {
      throw new StoreValidationError('Keyword rule name cannot be empty.');
    }
    const keywords = sanitizeUniqueStrings(input.keywords, !input.caseSensitive);
    if (keywords.length === 0) {
      throw new StoreValidationError('Keyword rule requires at least one keyword.');
    }

    await this.ensureInitialized();
    const paths = await this.getStorePaths();
    const keywordRulesPath = paths.keywordRulesPath ?? path.join(paths.baseDir, 'keyword-rules.json');

    return this.enqueueFileTask(keywordRulesPath, async () => {
      const now = Date.now();
      const entry: KeywordRule = {
        id: crypto.randomUUID(),
        name,
        keywords,
        matchPosition: VALID_KEYWORD_POSITIONS.has(input.matchPosition as KeywordMatchPosition)
          ? (input.matchPosition as KeywordMatchPosition)
          : 'prefix',
        caseSensitive: normalizeBoolean(input.caseSensitive, false),
        stripKeyword: normalizeBoolean(input.stripKeyword, true),
        action: VALID_KEYWORD_ACTIONS.has(input.action as KeywordRuleAction)
          ? (input.action as KeywordRuleAction)
          : 'transform',
        transformPresetId: normalizeOptionalString(input.transformPresetId),
        styleCategory:
          typeof input.styleCategory === 'string' && VALID_BUILT_IN_STYLE_IDS.has(input.styleCategory)
            ? (input.styleCategory as StyleCategory)
            : null,
        replacementText: normalizeOptionalString(input.replacementText),
        commandName: normalizeOptionalString(input.commandName),
        t3Target: normalizeOptionalString(input.t3Target),
        priority: clampInteger(input.priority, 100, 0, 10_000),
        enabled: normalizeBoolean(input.enabled, true),
        usageCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const next = [entry, ...this.keywordRules];
      await writeJsonAtomic(keywordRulesPath, next);
      this.keywordRules = next;
      this.emitChange('keywordRules');
      return cloneValue(entry);
    });
  }

  public async updateKeywordRule(
    id: string,
    patch: UpdateKeywordRuleInput,
  ): Promise<KeywordRule | null> {
    if (!isRecord(patch)) {
      throw new StoreValidationError('Keyword rule patch must be an object.');
    }
    await this.ensureInitialized();
    const paths = await this.getStorePaths();
    const keywordRulesPath = paths.keywordRulesPath ?? path.join(paths.baseDir, 'keyword-rules.json');

    return this.enqueueFileTask(keywordRulesPath, async () => {
      const index = this.keywordRules.findIndex((rule) => rule.id === id);
      if (index === -1) {
        return null;
      }
      const current = this.keywordRules[index];
      const nextName = patch.name !== undefined ? String(patch.name).trim() : current.name;
      if (!nextName) {
        throw new StoreValidationError('Keyword rule name cannot be empty.');
      }
      const nextCaseSensitive =
        patch.caseSensitive !== undefined
          ? normalizeBoolean(patch.caseSensitive, current.caseSensitive)
          : current.caseSensitive;
      const nextKeywords =
        patch.keywords !== undefined
          ? sanitizeUniqueStrings(patch.keywords, !nextCaseSensitive)
          : current.keywords;
      if (nextKeywords.length === 0) {
        throw new StoreValidationError('Keyword rule requires at least one keyword.');
      }

      const updated: KeywordRule = {
        ...current,
        name: nextName,
        keywords: nextKeywords,
        matchPosition:
          patch.matchPosition !== undefined &&
          VALID_KEYWORD_POSITIONS.has(patch.matchPosition as KeywordMatchPosition)
            ? (patch.matchPosition as KeywordMatchPosition)
            : current.matchPosition,
        caseSensitive: nextCaseSensitive,
        stripKeyword:
          patch.stripKeyword !== undefined
            ? normalizeBoolean(patch.stripKeyword, current.stripKeyword)
            : current.stripKeyword,
        action:
          patch.action !== undefined &&
          VALID_KEYWORD_ACTIONS.has(patch.action as KeywordRuleAction)
            ? (patch.action as KeywordRuleAction)
            : current.action,
        transformPresetId:
          patch.transformPresetId !== undefined
            ? normalizeOptionalString(patch.transformPresetId)
            : current.transformPresetId,
        styleCategory:
          patch.styleCategory !== undefined
            ? typeof patch.styleCategory === 'string' && VALID_BUILT_IN_STYLE_IDS.has(patch.styleCategory)
              ? (patch.styleCategory as StyleCategory)
              : null
            : current.styleCategory,
        replacementText:
          patch.replacementText !== undefined
            ? normalizeOptionalString(patch.replacementText)
            : current.replacementText,
        commandName:
          patch.commandName !== undefined
            ? normalizeOptionalString(patch.commandName)
            : current.commandName,
        t3Target:
          patch.t3Target !== undefined
            ? normalizeOptionalString(patch.t3Target)
            : current.t3Target,
        priority:
          patch.priority !== undefined
            ? clampInteger(patch.priority, current.priority, 0, 10_000)
            : current.priority,
        enabled:
          patch.enabled !== undefined
            ? normalizeBoolean(patch.enabled, current.enabled)
            : current.enabled,
        updatedAt: Date.now(),
      };

      const next = [...this.keywordRules];
      next[index] = updated;
      await writeJsonAtomic(keywordRulesPath, next);
      this.keywordRules = next;
      this.emitChange('keywordRules');
      return cloneValue(updated);
    });
  }

  public async deleteKeywordRule(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const paths = await this.getStorePaths();
    const keywordRulesPath = paths.keywordRulesPath ?? path.join(paths.baseDir, 'keyword-rules.json');

    return this.enqueueFileTask(keywordRulesPath, async () => {
      const next = this.keywordRules.filter((rule) => rule.id !== id);
      if (next.length === this.keywordRules.length) {
        return false;
      }
      await writeJsonAtomic(keywordRulesPath, next);
      this.keywordRules = next;
      this.emitChange('keywordRules');
      return true;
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
      calls: this.calls.map((entry) => cloneValue(entry)),
      styleProfiles: this.styleProfiles.map((entry) => cloneValue(entry)),
      transformHistory: this.transformHistory.map((entry) => cloneValue(entry)),
      transformPresets: this.transformPresets.map((entry) => cloneValue(entry)),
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

    if (payload.calls !== undefined) {
      await this.enqueueFileTask(paths.callsPath, async () => {
        const incoming = sanitizeCallList(payload.calls);
        let nextCalls: CallEntry[];
        if (mode === 'replace') {
          nextCalls = incoming;
        } else {
          const byId = new Map<string, CallEntry>();
          for (const entry of this.calls) {
            byId.set(entry.id, entry);
          }
          for (const entry of incoming) {
            byId.set(entry.id, entry);
          }
          nextCalls = [...byId.values()].sort(
            (a, b) => b.startedAt - a.startedAt || b.createdAt - a.createdAt,
          );
        }
        await writeJsonAtomic(paths.callsPath, nextCalls);
        this.calls = nextCalls;
        this.emitChange('calls');
      });
    }

    if (payload.styleProfiles !== undefined) {
      await this.enqueueFileTask(paths.styleProfilesPath, async () => {
        const rawIncoming = Array.isArray(payload.styleProfiles) ? payload.styleProfiles : [];
        let nextProfiles: StyleProfile[];
        if (mode === 'replace') {
          nextProfiles = sanitizeStyleProfileList(rawIncoming);
        } else {
          const byId = new Map<string, StyleProfile>();
          for (const profile of this.styleProfiles) {
            byId.set(profile.id, cloneValue(profile));
          }
          let incomingRequestedDefaultId: string | null = null;
          for (const rawItem of rawIncoming) {
            if (!isRecord(rawItem)) {
              continue;
            }
            const rawId = typeof rawItem.id === 'string' ? rawItem.id.trim() : '';
            const fallback = rawId ? byId.get(rawId) : undefined;
            const sanitized = sanitizeStyleProfile(rawItem, fallback);
            if (!sanitized) {
              continue;
            }
            if (sanitized.isDefault) {
              incomingRequestedDefaultId = sanitized.id;
            }
            byId.set(sanitized.id, sanitized);
          }
          if (incomingRequestedDefaultId) {
            for (const [key, profile] of byId.entries()) {
              if (key !== incomingRequestedDefaultId && profile.isDefault) {
                byId.set(key, { ...profile, isDefault: false });
              }
            }
          }
          nextProfiles = sanitizeStyleProfileList([...byId.values()]);
        }
        await writeJsonAtomic(paths.styleProfilesPath, nextProfiles);
        this.styleProfiles = nextProfiles;
        this.emitChange('styleProfiles');
      });
    }

    if (payload.transformPresets !== undefined) {
      await this.enqueueFileTask(paths.transformPresetsPath, async () => {
        const incoming = sanitizeTransformPresetList(payload.transformPresets);
        let nextPresets: TransformPreset[];
        if (mode === 'replace') {
          nextPresets = incoming;
        } else {
          const merged = [...this.transformPresets];
          for (const candidate of incoming) {
            const existingIndex = merged.findIndex(
              (item) =>
                item.id === candidate.id ||
                item.name.toLowerCase() === candidate.name.toLowerCase(),
            );
            if (existingIndex >= 0) {
              merged[existingIndex] = { ...candidate, id: merged[existingIndex].id };
            } else {
              merged.push(candidate);
            }
          }
          nextPresets = merged;
        }
        await writeJsonAtomic(paths.transformPresetsPath, nextPresets);
        this.transformPresets = nextPresets;
        this.emitChange('transformPresets');
      });
    }

    if (payload.transformHistory !== undefined) {
      await this.enqueueFileTask(paths.transformHistoryPath, async () => {
        const incoming = sanitizeTransformHistoryList(payload.transformHistory);
        let nextHistory: TransformHistoryEntry[];
        if (mode === 'replace') {
          nextHistory = incoming;
        } else {
          const byId = new Map<string, TransformHistoryEntry>();
          for (const entry of this.transformHistory) {
            byId.set(entry.id, entry);
          }
          for (const entry of incoming) {
            byId.set(entry.id, entry);
          }
          nextHistory = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
        }
        await writeJsonAtomic(paths.transformHistoryPath, nextHistory);
        this.transformHistory = nextHistory;
        this.emitChange('transformHistory');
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
