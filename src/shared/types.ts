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
    | 'CALL_RECORDING_FAILED'
    | 'TRANSFORM_FAILED'
    | 'T3_DELIVERY_FAILED'
    | 'UNKNOWN';
  message: string;
  details?: string;
  recoverable: boolean;
  timestamp: number;
}

export interface MilestoneCelebration {
  id: string;
  emoji: string;
  title: string;
  headline: string;
  funFact: string;
}

/** Summary of the most recent dictation outcome for the floating bottom pill popup card. */
export interface LastDictationOutcome {
  text: string;
  injected: boolean;
  reason?: string;
  wpm: number;
  wordCount: number;
  totalWords: number;
  averageWpm: number;
  streakDays: number;
  milestoneUnlocked?: MilestoneCelebration | null;
  timestamp: number;
}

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
  lastOutcome?: LastDictationOutcome | null;
  activeCallId?: string | null;
  activeStyleCategory?: StyleCategory;
  error: AppError | null;
  updatedAt: number;
}

// ---------------------------------------------------------------------------
// Style Profiles (personal, work, email, orders, ai)
// ---------------------------------------------------------------------------

/** Canonical list of supported context-aware style profile categories. */
export const STYLE_CATEGORIES = [
  'personal',
  'work',
  'email',
  'orders',
  'ai',
] as const;

/** Context-aware writing style profile category. */
export type StyleCategory = (typeof STYLE_CATEGORIES)[number];

/** Formality level applied within a style profile. */
export type StyleFormality = 'casual' | 'neutral' | 'formal';

/** Preferred verbosity level when formatting transcripts. */
export type StyleLengthPreference = 'brief' | 'balanced' | 'detailed';

/** Fine-grained post-processing rules for a style profile. */
export interface StyleFormattingRules {
  removeFillerWords: boolean;
  autoPunctuation: boolean;
  autoCapitalization: boolean;
  smartFormatting: boolean;
  preserveTechnicalTerms?: boolean;
  useBulletPoints?: boolean;
  includeGreeting?: boolean;
  includeSignOff?: boolean;
}

/** Reusable, context-aware style configuration for a specific writing domain. */
export interface StyleProfile {
  id: string;
  category: StyleCategory;
  name: string;
  description: string;
  tone: WritingStyle;
  formality: StyleFormality;
  lengthPreference: StyleLengthPreference;
  systemPrompt: string;
  exampleInput?: string;
  exampleOutput?: string;
  formattingRules: StyleFormattingRules;
  /** macOS bundle IDs (e.g. `com.apple.mail`, `com.tinyspeck.slackmacgap`) matched to this profile. */
  appBundleIds: string[];
  /** Human-readable app names matched to this profile when bundle ID is unavailable. */
  appNames: string[];
  /** Optional browser URL substrings/patterns matched for web apps. */
  urlPatterns?: string[];
  enabled: boolean;
  isDefault: boolean;
  priority: number;
  createdAt: number;
  updatedAt: number;
}

/** Complete map of the five built-in style categories to their active profiles. */
export type StyleProfileMap = Record<StyleCategory, StyleProfile>;

export type CreateStyleProfileInput = Pick<
  StyleProfile,
  'category' | 'name' | 'tone'
> &
  Partial<
    Pick<
      StyleProfile,
      | 'description'
      | 'formality'
      | 'lengthPreference'
      | 'systemPrompt'
      | 'exampleInput'
      | 'exampleOutput'
      | 'formattingRules'
      | 'appBundleIds'
      | 'appNames'
      | 'urlPatterns'
      | 'enabled'
      | 'isDefault'
      | 'priority'
    >
  >;

export type UpdateStyleProfileInput = {
  id: string;
} & Partial<
  Omit<StyleProfile, 'id' | 'createdAt' | 'updatedAt'>
>;

// ---------------------------------------------------------------------------
// Transform (TransformPreset, KeywordRule, T3NotePayload)
// ---------------------------------------------------------------------------

/** Built-in or custom text transformation operation kind. */
export type TransformActionKind =
  | 'cleanup'
  | 'summarize'
  | 'rewrite'
  | 'expand'
  | 'shorten'
  | 'translate'
  | 'extract-actions'
  | 'format-email'
  | 'format-bullets'
  | 'format-code'
  | 'custom';

/** Reusable LLM transformation preset applied to dictation, selections, or call transcripts. */
export interface TransformPreset {
  id: string;
  name: string;
  description: string;
  action: TransformActionKind;
  prompt: string;
  styleCategory?: StyleCategory | null;
  writingStyle?: WritingStyle | null;
  llmProvider?: LlmProvider | null;
  llmModel?: string | null;
  temperature?: number;
  targetLanguage?: string;
  shortcut?: string;
  icon?: string;
  isBuiltIn: boolean;
  enabled: boolean;
  usageCount: number;
  createdAt: number;
  updatedAt: number;
}

export type CreateTransformPresetInput = Pick<
  TransformPreset,
  'name' | 'action' | 'prompt'
> &
  Partial<
    Pick<
      TransformPreset,
      | 'description'
      | 'styleCategory'
      | 'writingStyle'
      | 'llmProvider'
      | 'llmModel'
      | 'temperature'
      | 'targetLanguage'
      | 'shortcut'
      | 'icon'
      | 'isBuiltIn'
      | 'enabled'
    >
  >;

export type UpdateTransformPresetInput = {
  id: string;
} & Partial<
  Omit<TransformPreset, 'id' | 'createdAt' | 'updatedAt' | 'usageCount'>
>;

/** Request payload to run a TransformPreset on arbitrary text. */
export interface TransformExecutionInput {
  presetId: string;
  text: string;
  context?: ActiveAppContext | null;
  styleCategory?: StyleCategory;
  targetLanguage?: string;
}

/** Result returned after executing a TransformPreset. */
export interface TransformExecutionResult {
  presetId: string;
  inputText: string;
  outputText: string;
  llmProvider: LlmProvider | null;
  llmModel: string | null;
  durationMs: number;
  timestamp: number;
}

/** Where a spoken keyword trigger can match within an utterance. */
export type KeywordMatchPosition =
  | 'prefix'
  | 'suffix'
  | 'exact'
  | 'anywhere'
  | 'regex';

/** Side effect executed when a KeywordRule matches dictated speech. */
export type KeywordRuleAction =
  | 'transform'
  | 'insert-text'
  | 'style-switch'
  | 'send-t3-note'
  | 'app-command';

/** Spoken keyword or voice-command rule evaluated against incoming transcripts. */
export interface KeywordRule {
  id: string;
  name: string;
  /** Spoken trigger phrases (or regex patterns when `matchPosition === 'regex'`). */
  keywords: string[];
  matchPosition: KeywordMatchPosition;
  caseSensitive: boolean;
  /** When true, removes the matched trigger phrase before running the action. */
  stripKeyword: boolean;
  action: KeywordRuleAction;
  /** Target preset ID when `action === 'transform'`. */
  transformPresetId?: string | null;
  /** Target style category when `action === 'style-switch'`. */
  styleCategory?: StyleCategory | null;
  /** Text to insert when `action === 'insert-text'`. */
  replacementText?: string | null;
  /** Internal command identifier when `action === 'app-command'`. */
  commandName?: string | null;
  /** Optional T3 target/project identifier when `action === 'send-t3-note'`. */
  t3Target?: string | null;
  priority: number;
  enabled: boolean;
  usageCount: number;
  createdAt: number;
  updatedAt: number;
}

export type CreateKeywordRuleInput = Pick<
  KeywordRule,
  'name' | 'keywords' | 'action'
> &
  Partial<
    Pick<
      KeywordRule,
      | 'matchPosition'
      | 'caseSensitive'
      | 'stripKeyword'
      | 'transformPresetId'
      | 'styleCategory'
      | 'replacementText'
      | 'commandName'
      | 't3Target'
      | 'priority'
      | 'enabled'
    >
  >;

export type UpdateKeywordRuleInput = {
  id: string;
} & Partial<
  Omit<KeywordRule, 'id' | 'createdAt' | 'updatedAt' | 'usageCount'>
>;

/** Match metadata produced when evaluating KeywordRules against text. */
export interface KeywordRuleMatch {
  rule: KeywordRule;
  matchedKeyword: string;
  remainingText: string;
}

/** Classification of a note or task dispatched to T3. */
export type T3NoteKind =
  | 'note'
  | 'task'
  | 'idea'
  | 'bug'
  | 'meeting-note'
  | 'command';

/** Urgency level attached to a T3 note payload. */
export type T3NotePriority = 'low' | 'normal' | 'high' | 'urgent';

/** Structured payload sent from Open Flow voice capture or calls to T3. */
export interface T3NotePayload {
  id: string;
  title?: string;
  body: string;
  rawTranscript?: string;
  kind?: T3NoteKind;
  priority?: T3NotePriority;
  tags?: string[];
  project?: string | null;
  threadId?: string | null;
  sourceApp?: ActiveAppContext | null;
  callRecordingId?: string | null;
  transformPresetId?: string | null;
  keywordRuleId?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

/** Delivery confirmation returned after sending a T3NotePayload. */
export interface T3NoteSendResult {
  ok: boolean;
  noteId?: string;
  url?: string;
  error?: string;
  sentAt: number;
}

// ---------------------------------------------------------------------------
// Calls (CallRecording, CallTranscript)
// ---------------------------------------------------------------------------

/** Conferencing or audio platform associated with a recorded call. */
export type CallPlatform =
  | 'zoom'
  | 'meet'
  | 'teams'
  | 'slack'
  | 'facetime'
  | 'discord'
  | 'system-audio'
  | 'mic-only'
  | 'other';

/** Lifecycle state of a call recording and its transcription job. */
export type CallRecordingStatus =
  | 'idle'
  | 'recording'
  | 'paused'
  | 'processing'
  | 'completed'
  | 'failed';

/** Audio input capture routing for a call recording. */
export type CallAudioSource = 'microphone' | 'system' | 'both';

/** Speaker/attendee metadata linked to a call recording or transcript. */
export interface CallParticipant {
  id: string;
  name: string;
  speakerLabel: string;
  isSelf?: boolean;
  email?: string;
}

/** Time-coded speaker utterance segment within a CallTranscript. */
export interface CallTranscriptSegment {
  id: string;
  speakerId?: string;
  speakerLabel: string;
  text: string;
  rawText?: string;
  /** Offset from recording start in milliseconds. */
  startMs: number;
  /** Offset from recording start in milliseconds. */
  endMs: number;
  confidence?: number;
  language?: string;
  isFinal?: boolean;
}

/** Action item extracted from a call transcript. */
export interface CallActionItem {
  id: string;
  text: string;
  assignee?: string;
  dueDate?: string;
  completed: boolean;
}

/** Structured transcript, summary, and speaker segments for a call recording. */
export interface CallTranscript {
  id: string;
  recordingId: string;
  title: string;
  summary: string | null;
  keyPoints?: string[];
  actionItems?: CallActionItem[];
  decisions?: string[];
  participants: CallParticipant[];
  segments: CallTranscriptSegment[];
  fullText: string;
  rawText?: string;
  language: string;
  wordCount: number;
  durationMs: number;
  sttProvider?: SttProvider;
  sttModel?: string;
  llmProvider?: LlmProvider | null;
  llmModel?: string | null;
  createdAt: number;
  updatedAt: number;
}

/** Persisted metadata and status for a recorded call/meeting session. */
export interface CallRecording {
  id: string;
  title: string;
  platform: CallPlatform;
  status: CallRecordingStatus;
  audioSource: CallAudioSource;
  startedAt: number;
  endedAt: number | null;
  durationMs: number;
  audioFilePath: string | null;
  audioFormat?: AudioSampleFormat | 'mp3' | 'm4a' | 'webm';
  sampleRate?: number;
  fileSizeBytes?: number;
  participants: CallParticipant[];
  transcriptId: string | null;
  transcript?: CallTranscript | null;
  notes?: string;
  tags?: string[];
  starred?: boolean;
  error: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface StartCallRecordingOptions {
  title?: string;
  platform?: CallPlatform;
  audioSource?: CallAudioSource;
  participants?: CallParticipant[];
  tags?: string[];
}

export type CreateCallRecordingInput = Pick<
  CallRecording,
  'title'
> &
  Partial<
    Pick<
      CallRecording,
      | 'platform'
      | 'status'
      | 'audioSource'
      | 'startedAt'
      | 'endedAt'
      | 'durationMs'
      | 'audioFilePath'
      | 'audioFormat'
      | 'sampleRate'
      | 'fileSizeBytes'
      | 'participants'
      | 'notes'
      | 'tags'
      | 'starred'
    >
  >;

export type UpdateCallRecordingInput = {
  id: string;
} & Partial<
  Omit<CallRecording, 'id' | 'createdAt' | 'updatedAt'>
>;

export type CreateCallTranscriptInput = Pick<
  CallTranscript,
  'recordingId' | 'title' | 'fullText'
> &
  Partial<
    Omit<CallTranscript, 'id' | 'recordingId' | 'title' | 'fullText' | 'createdAt' | 'updatedAt'>
  >;

export type UpdateCallTranscriptInput = {
  id: string;
} & Partial<
  Omit<CallTranscript, 'id' | 'recordingId' | 'createdAt' | 'updatedAt'>
>;

/** Query parameters for filtering call recordings. */
export interface CallListFilter {
  search?: string;
  platform?: CallPlatform;
  status?: CallRecordingStatus;
  starredOnly?: boolean;
  tag?: string;
  fromTimestamp?: number;
  toTimestamp?: number;
  limit?: number;
  offset?: number;
}

export type CallExportFormat = 'json' | 'txt' | 'md' | 'srt' | 'vtt';

// ---------------------------------------------------------------------------
// History & Transcripts
// ---------------------------------------------------------------------------

/** Persisted record of a completed dictation utterance. */
export interface TranscriptItem {
  id: string;
  rawText: string;
  formattedText: string;
  createdAt: number;
  updatedAt?: number;
  durationMs: number;
  wordCount: number;
  wpm: number;
  language: string;
  appName: string | null;
  appBundleId: string | null;
  windowTitle: string | null;
  style: WritingStyle;
  styleCategory?: StyleCategory;
  mode?: DictationMode;
  sttProvider: SttProvider;
  sttModel: string;
  llmProvider: LlmProvider | null;
  llmModel: string | null;
  appliedDictionaryIds: string[];
  appliedSnippetIds: string[];
  transformPresetId?: string | null;
  keywordRuleId?: string | null;
  t3NoteSent?: boolean;
  injected: boolean;
  starred?: boolean;
  audioPath?: string | null;
  audioUrl?: string | null;
  waveform?: number[] | null;
  error: string | null;
}

/** Alias used by History views and stores when working with transcript history items. */
export type HistoryEntry = TranscriptItem;

/** High-level filter tabs in the History view. */
export type HistoryFilterKind = 'all' | 'cleaned' | 'starred' | 'errors';

/** Diff presentation mode for comparing raw and formatted transcripts. */
export type HistoryDiffMode = 'diff' | 'side-by-side' | 'cleaned' | 'raw';

/** Query parameters for filtering persisted transcripts. */
export interface TranscriptListFilter {
  search?: string;
  appName?: string;
  styleCategory?: StyleCategory;
  starredOnly?: boolean;
  hasError?: boolean;
  limit?: number;
  offset?: number;
  fromTimestamp?: number;
  toTimestamp?: number;
}

/** Query alias for History views. */
export type HistoryQueryOptions = TranscriptListFilter;

/** Paginated history query response. */
export interface HistoryListResult {
  items: TranscriptItem[];
  total: number;
  hasMore: boolean;
}

/** Input payload for updating a persisted history item (e.g. starring or editing text). */
export type UpdateTranscriptInput = {
  id: string;
} & Partial<
  Pick<
    TranscriptItem,
    'rawText' | 'formattedText' | 'starred' | 'style' | 'styleCategory' | 't3NoteSent' | 'error'
  >
>;

/** Aggregate usage metrics computed across transcript history. */
export interface TranscriptStats {
  totalTranscripts: number;
  totalWords: number;
  totalDurationMs: number;
  averageWpm: number;
  /** Estimated minutes saved compared against average typing speed. */
  estimatedTimeSavedMs: number;
  starredCount?: number;
  topApps?: Array<{ appName: string; count: number }>;
}

export type TranscriptExportFormat = 'json' | 'txt' | 'csv';

// ---------------------------------------------------------------------------
// Dictionary
// ---------------------------------------------------------------------------

/** Classification tag for custom vocabulary dictionary entries. */
export type DictionaryCategory =
  | 'general'
  | 'name'
  | 'technical'
  | 'acronym'
  | 'custom';

/** Filter tabs for browsing custom dictionary entries. */
export type DictionaryFilterTab = 'all' | 'words' | 'corrections';

/** Sort orders supported in the Dictionary view. */
export type DictionarySortOrder =
  | 'newest'
  | 'oldest'
  | 'alphabetical'
  | 'most-used'
  | 'starred';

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
  notes?: string;
  starred?: boolean;
  scope?: StyleCategory | 'all';
  usageCount: number;
  lastUsedAt?: number | null;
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
      | 'replacement'
      | 'aliases'
      | 'caseSensitive'
      | 'enabled'
      | 'category'
      | 'notes'
      | 'starred'
      | 'scope'
    >
  >;

export type UpdateDictionaryEntryInput = {
  id: string;
} & Partial<
  Pick<
    DictionaryEntry,
    | 'phrase'
    | 'replacement'
    | 'aliases'
    | 'caseSensitive'
    | 'enabled'
    | 'category'
    | 'notes'
    | 'starred'
    | 'scope'
  >
>;

/** Query parameters for filtering custom dictionary entries. */
export interface DictionaryQueryOptions {
  search?: string;
  category?: DictionaryCategory;
  filter?: DictionaryFilterTab;
  sort?: DictionarySortOrder;
  enabledOnly?: boolean;
  starredOnly?: boolean;
}

/** Summary returned after bulk-importing dictionary entries. */
export interface DictionaryImportResult {
  addedCount: number;
  duplicateCount: number;
  skippedInvalidCount: number;
}

/** Aggregate statistics for the custom dictionary. */
export interface DictionaryStats {
  totalEntries: number;
  enabledEntries: number;
  correctionEntries: number;
  totalUsages: number;
}

// ---------------------------------------------------------------------------
// Snippets
// ---------------------------------------------------------------------------

/** Strategy used to match a spoken trigger phrase for snippet expansion. */
export type SnippetMatchMode = 'exact' | 'prefix' | 'contains';

/** Filter tabs for browsing voice snippets. */
export type SnippetFilterTab = 'all' | 'active' | 'paused';

/** Sort orders supported in the Snippets view. */
export type SnippetSortOrder = 'newest' | 'oldest' | 'alphabetical' | 'most-used';

/** Voice-triggered text expansion rule. */
export interface SnippetEntry {
  id: string;
  trigger: string;
  expansion: string;
  description: string;
  aliases: string[];
  matchMode: SnippetMatchMode;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  category?: string;
  starred?: boolean;
  enabled: boolean;
  usageCount: number;
  lastUsedAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export type CreateSnippetEntryInput = Pick<
  SnippetEntry,
  'trigger' | 'expansion'
> &
  Partial<
    Pick<
      SnippetEntry,
      | 'description'
      | 'aliases'
      | 'matchMode'
      | 'caseSensitive'
      | 'wholeWord'
      | 'category'
      | 'starred'
      | 'enabled'
    >
  >;

export type UpdateSnippetEntryInput = {
  id: string;
} & Partial<
  Pick<
    SnippetEntry,
    | 'trigger'
    | 'expansion'
    | 'description'
    | 'aliases'
    | 'matchMode'
    | 'caseSensitive'
    | 'wholeWord'
    | 'category'
    | 'starred'
    | 'enabled'
  >
>;

/** Query parameters for filtering snippets. */
export interface SnippetQueryOptions {
  search?: string;
  filter?: SnippetFilterTab;
  sort?: SnippetSortOrder;
  enabledOnly?: boolean;
  category?: string;
}

/** Result of evaluating snippets against a transcript. */
export interface SnippetApplyResult {
  text: string;
  matchedIds: string[];
}

/** Aggregate statistics for saved snippets. */
export interface SnippetStats {
  totalSnippets: number;
  activeSnippets: number;
  totalUsages: number;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export type OverlayPosition = 'top' | 'bottom' | 'cursor';
export type NotchStyle = 'notch' | 'pill';
export type KeyboardPreset = 'macbook' | 'mx-keys' | 'custom';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface GeneralSettings {
  launchAtLogin: boolean;
  showDockIcon: boolean;
  showInMenuBar: boolean;
  overlayPosition: OverlayPosition;
  notchStyle?: NotchStyle;
  overlayAlwaysVisible: boolean;
  showMilestonePopups?: boolean;
  soundEffects: boolean;
  theme: ThemePreference;
}

export interface HotkeySettings {
  pushToTalk: string;
  toggleDictation: string;
  commandMode: string;
  cancelKey: string;
  /** Optional MX Mouse / external mouse side button (e.g. 'Mouse4', 'Mouse5', 'MouseMiddle', 'Mouse6', or ''). */
  mouseButton?: string;
  /** Optional secondary mouse button to send/press Enter (e.g. 'Mouse5' or ''). */
  mouseSendButton?: string;
  /** Hardware preset ('macbook' | 'mx-keys' | 'custom'). */
  keyboardPreset?: KeyboardPreset;
  callRecording?: string;
  transformSelection?: string;
  quickT3Note?: string;
}

export interface AudioSettings {
  inputDeviceId: string;
  /** Human-readable device label (e.g. 'RODE NT-USB') for cross-origin fallback matching. */
  inputDeviceLabel?: string;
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
  activeStyleCategory?: StyleCategory;
  autoSwitchStyleByApp?: boolean;
  removeFillerWords: boolean;
  autoPunctuation: boolean;
  autoCapitalization: boolean;
  smartFormatting: boolean;
  /** Optional per-app bundle ID or app name style overrides. */
  appStyleOverrides: Record<string, WritingStyle>;
  customPrompt: string;
  /** Short keywords the local Mac AI should naturally weave into cleaned/translated text when relevant. */
  localAiKeywords?: string[];
  /** Optional target language for 100% local AI translation ('none' | 'en' | 'de' | 'fr' | 'es' | 'it'). */
  localAiTranslateTo?: string;
}

export interface PrivacySettings {
  saveHistory: boolean;
  /** Retention period in days; `0` keeps history indefinitely. */
  historyRetentionDays: number;
  maxHistoryEntries?: number;
  storeAudioRecordings?: boolean;
  callRetentionDays?: number;
  sendAnalytics: boolean;
}

/** Configuration for call recording and meeting transcription. */
export interface CallSettings {
  enabled: boolean;
  autoDetectCalls: boolean;
  defaultAudioSource: CallAudioSource;
  defaultPlatform: CallPlatform;
  autoTranscribe: boolean;
  autoSummarize: boolean;
  extractActionItems: boolean;
  saveAudioFile: boolean;
  audioFormat: 'wav' | 'mp3' | 'm4a' | 'webm';
}

/** Configuration for context-aware style profiles (`personal`, `work`, `email`, `orders`, `ai`). */
export interface StyleSettings {
  activeCategory: StyleCategory;
  autoSwitchByApp: boolean;
  profiles: Partial<Record<StyleCategory, StyleProfile>>;
}

/** Configuration for transform presets and spoken keyword rules. */
export interface TransformSettings {
  enabled: boolean;
  defaultPresetId: string | null;
  enableKeywordRules: boolean;
  confirmBeforeT3Send: boolean;
}

/** Configuration for dispatching voice notes and call summaries to T3. */
export interface T3IntegrationSettings {
  enabled: boolean;
  endpointUrl: string;
  apiKey?: string;
  defaultProject?: string;
  defaultKind: T3NoteKind;
  defaultTags: string[];
  autoAttachContext: boolean;
}

/** Step identifier within the calm step-by-step Onboarding flow. */
export type OnboardingStepId =
  | 'permissions'
  | 'keyboard-hold'
  | 'keyboard-tap'
  | 'mouse-setup'
  | 'bar-position'
  | 'test-keyboard'
  | 'test-mouse'
  | 'local-ai'
  | 'style'
  | 'ready'
  | 'shortcut'
  | 'test'
  | 'account'
  | 'profile'
  | 'engine'
  | 'install';

/** Native macOS keyboard/mouse input event streamed from openflow-input-helper. */
export interface NativeInputEvent {
  kind: 'key' | 'mouse';
  action: 'down' | 'up';
  /** Normalized trigger string (e.g. 'Ctrl+Alt', 'RightAlt', 'Fn', 'Mouse4', 'Mouse5', 'MouseMiddle'). */
  trigger: string;
  /** Currently held normalized keys/buttons. */
  held: string[];
  buttonNumber?: number;
  keyCode?: number;
  timestamp: number;
}

/** User account details collected during Signup / Sign In (optional). */
export interface OnboardingAccountProfile {
  fullName: string;
  email: string;
  workspaceName: string;
  teamSize: string;
  role: string;
  useCases: string[];
  authMode: 'signup' | 'login';
  createdAt: number;
}

/** Persisted state for Onboarding and Mac Installation setup. */
export interface OnboardingSettings {
  completed: boolean;
  completedAt: number | null;
  lastStep: OnboardingStepId;
  skipped?: boolean;
  account?: OnboardingAccountProfile | null;
  macAppInstalled?: boolean;
  micVerified?: boolean;
  hotkeyVerified?: boolean;
  mouseVerified?: boolean;
  installerDownloaded?: boolean;
  testWpm?: number;
  testedTranscript?: string;
}

/** Complete persisted user configuration. */
export interface Settings {
  general: GeneralSettings;
  hotkeys: HotkeySettings;
  audio: AudioSettings;
  transcription: TranscriptionSettings;
  formatting: FormattingSettings;
  privacy: PrivacySettings;
  calls?: CallSettings;
  styles?: StyleSettings;
  transforms?: TransformSettings;
  t3?: T3IntegrationSettings;
  onboarding?: OnboardingSettings;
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
export type LocalModelState = 'ready' | 'downloading' | 'pending' | 'error';

export interface LocalModelEntryStatus {
  id: 'whisper' | 'llm';
  filename: string;
  state: LocalModelState;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  path: string | null;
  error: string | null;
}

export interface LocalModelsStatus {
  /** True once the Whisper speech-to-text model is downloaded and ready for dictation. */
  ready: boolean;
  /** True once both Whisper and the local Qwen2.5 polish model are downloaded and ready. */
  allReady: boolean;
  downloading: boolean;
  whisper: LocalModelEntryStatus;
  llm: LocalModelEntryStatus;
}

export const IPC_CHANNELS = {
  // App & Window lifecycle
  APP_GET_STATE: 'app:get-state',
  APP_GET_VERSION: 'app:get-version',
  APP_OPEN_HUB: 'app:open-hub',
  APP_CLOSE_HUB: 'app:close-hub',
  APP_TOGGLE_OVERLAY: 'app:toggle-overlay',
  OVERLAY_SET_INTERACTIVE: 'overlay:set-interactive',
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
  TRANSCRIPTS_UPDATE: 'transcripts:update',
  TRANSCRIPTS_DELETE: 'transcripts:delete',
  TRANSCRIPTS_CLEAR: 'transcripts:clear',
  TRANSCRIPTS_COPY: 'transcripts:copy',
  TRANSCRIPTS_EXPORT: 'transcripts:export',
  TRANSCRIPTS_STATS: 'transcripts:stats',

  // Calls
  CALLS_LIST: 'calls:list',
  CALLS_GET: 'calls:get',
  CALLS_START: 'calls:start',
  CALLS_STOP: 'calls:stop',
  CALLS_UPDATE: 'calls:update',
  CALLS_DELETE: 'calls:delete',
  CALLS_EXPORT: 'calls:export',
  CALLS_GET_TRANSCRIPT: 'calls:get-transcript',
  CALLS_SUMMARIZE: 'calls:summarize',
  CALLS_TRANSCRIBE_CHUNK: 'calls:transcribe-chunk',

  // Style Profiles
  STYLE_LIST: 'style:list',
  STYLE_GET: 'style:get',
  STYLE_UPDATE: 'style:update',
  STYLE_SET_ACTIVE: 'style:set-active',
  STYLE_RESOLVE_FOR_APP: 'style:resolve-for-app',

  // Transform Presets, Keyword Rules & T3 Notes
  TRANSFORM_LIST_PRESETS: 'transform:list-presets',
  TRANSFORM_ADD_PRESET: 'transform:add-preset',
  TRANSFORM_UPDATE_PRESET: 'transform:update-preset',
  TRANSFORM_DELETE_PRESET: 'transform:delete-preset',
  TRANSFORM_RUN: 'transform:run',
  KEYWORD_RULES_LIST: 'keyword-rules:list',
  KEYWORD_RULES_ADD: 'keyword-rules:add',
  KEYWORD_RULES_UPDATE: 'keyword-rules:update',
  KEYWORD_RULES_DELETE: 'keyword-rules:delete',
  T3_NOTE_SEND: 't3:send-note',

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
  INPUT_SET_TEST_MODE: 'input:set-test-mode',
  LOCAL_AI_TEST: 'local-ai:test',
  MODELS_GET_STATUS: 'models:get-status',
  MODELS_ENSURE_DOWNLOAD: 'models:ensure-download',

  // Main -> Renderer push events
  EVENT_STATE_CHANGED: 'event:state-changed',
  EVENT_AUDIO_LEVEL: 'event:audio-level',
  EVENT_PARTIAL_TRANSCRIPT: 'event:partial-transcript',
  EVENT_TRANSCRIPT_CREATED: 'event:transcript-created',
  EVENT_SETTINGS_CHANGED: 'event:settings-changed',
  EVENT_ERROR: 'event:error',
  EVENT_RECORDING_START: 'event:recording-start',
  EVENT_RECORDING_STOP: 'event:recording-stop',
  EVENT_CALL_UPDATED: 'event:call-updated',
  EVENT_NATIVE_INPUT: 'event:native-input',
  EVENT_MODELS_STATUS: 'event:models-status',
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
  [IPC_CHANNELS.OVERLAY_SET_INTERACTIVE]: {
    args: [interactive: boolean];
    result: void;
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
  [IPC_CHANNELS.TRANSCRIPTS_UPDATE]: {
    args: [input: UpdateTranscriptInput];
    result: TranscriptItem;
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

  [IPC_CHANNELS.CALLS_LIST]: {
    args: [filter?: CallListFilter];
    result: CallRecording[];
  };
  [IPC_CHANNELS.CALLS_GET]: {
    args: [id: string];
    result: CallRecording | null;
  };
  [IPC_CHANNELS.CALLS_START]: {
    args: [options?: StartCallRecordingOptions];
    result: CallRecording;
  };
  [IPC_CHANNELS.CALLS_STOP]: {
    args: [id?: string];
    result: CallRecording | null;
  };
  [IPC_CHANNELS.CALLS_UPDATE]: {
    args: [input: UpdateCallRecordingInput];
    result: CallRecording;
  };
  [IPC_CHANNELS.CALLS_DELETE]: {
    args: [id: string];
    result: boolean;
  };
  [IPC_CHANNELS.CALLS_EXPORT]: {
    args: [id: string, format?: CallExportFormat];
    result: string;
  };
  [IPC_CHANNELS.CALLS_GET_TRANSCRIPT]: {
    args: [callId: string];
    result: CallTranscript | null;
  };
  [IPC_CHANNELS.CALLS_SUMMARIZE]: {
    args: [callId: string];
    result: CallTranscript | null;
  };
  [IPC_CHANNELS.CALLS_TRANSCRIBE_CHUNK]: {
    args: [input: { callId: string; audioBase64: string; mimeType?: string; speaker?: string; durationMs?: number }];
    result: { text: string; call: CallRecording | null };
  };

  [IPC_CHANNELS.STYLE_LIST]: {
    args: [];
    result: StyleProfile[];
  };
  [IPC_CHANNELS.STYLE_GET]: {
    args: [category: StyleCategory];
    result: StyleProfile | null;
  };
  [IPC_CHANNELS.STYLE_UPDATE]: {
    args: [input: UpdateStyleProfileInput];
    result: StyleProfile;
  };
  [IPC_CHANNELS.STYLE_SET_ACTIVE]: {
    args: [category: StyleCategory];
    result: Settings;
  };
  [IPC_CHANNELS.STYLE_RESOLVE_FOR_APP]: {
    args: [context?: ActiveAppContext | null];
    result: StyleProfile | null;
  };

  [IPC_CHANNELS.TRANSFORM_LIST_PRESETS]: {
    args: [];
    result: TransformPreset[];
  };
  [IPC_CHANNELS.TRANSFORM_ADD_PRESET]: {
    args: [input: CreateTransformPresetInput];
    result: TransformPreset;
  };
  [IPC_CHANNELS.TRANSFORM_UPDATE_PRESET]: {
    args: [input: UpdateTransformPresetInput];
    result: TransformPreset;
  };
  [IPC_CHANNELS.TRANSFORM_DELETE_PRESET]: {
    args: [id: string];
    result: boolean;
  };
  [IPC_CHANNELS.TRANSFORM_RUN]: {
    args: [input: TransformExecutionInput];
    result: TransformExecutionResult;
  };

  [IPC_CHANNELS.KEYWORD_RULES_LIST]: {
    args: [];
    result: KeywordRule[];
  };
  [IPC_CHANNELS.KEYWORD_RULES_ADD]: {
    args: [input: CreateKeywordRuleInput];
    result: KeywordRule;
  };
  [IPC_CHANNELS.KEYWORD_RULES_UPDATE]: {
    args: [input: UpdateKeywordRuleInput];
    result: KeywordRule;
  };
  [IPC_CHANNELS.KEYWORD_RULES_DELETE]: {
    args: [id: string];
    result: boolean;
  };

  [IPC_CHANNELS.T3_NOTE_SEND]: {
    args: [payload: T3NotePayload];
    result: T3NoteSendResult;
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
  [IPC_CHANNELS.INPUT_SET_TEST_MODE]: {
    args: [enabled: boolean];
    result: { active: boolean; helperAvailable: boolean };
  };
  [IPC_CHANNELS.LOCAL_AI_TEST]: {
    args: [input: { text: string; keywords?: string[]; translateTo?: string; style?: string }];
    result: { ok: boolean; output: string; engine: 'local-llama' | 'local-rules'; model: string; latencyMs: number };
  };
  [IPC_CHANNELS.MODELS_GET_STATUS]: {
    args: [];
    result: LocalModelsStatus;
  };
  [IPC_CHANNELS.MODELS_ENSURE_DOWNLOAD]: {
    args: [];
    result: LocalModelsStatus;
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
  [IPC_CHANNELS.EVENT_CALL_UPDATED]: CallRecording;
  [IPC_CHANNELS.EVENT_NATIVE_INPUT]: NativeInputEvent;
  [IPC_CHANNELS.EVENT_MODELS_STATUS]: LocalModelsStatus;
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
