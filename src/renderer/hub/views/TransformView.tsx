import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AudioRecorder } from '../../shared/audioRecorder';
import type { Settings, TranscriptItem } from '../../../shared/types';

/* ==========================================================================
   Public Types & Contracts
   ========================================================================== */

export type TransformPromptFormat =
  | 'structured-prompt'
  | 'engineering-task'
  | 't3-note'
  | 'concise-brief';

export type TransformTone = 'standard' | 'technical' | 'executive' | 'direct';

export type TransformPolishEngine = 'local' | 'llm' | 'custom';

export type T3NoteDeliveryStatus = 'saved' | 'sent' | 'failed';

export type KeywordCategoryTab = 'suggested' | 'action' | 'format' | 'context';

export interface T3NoteBotConfig {
  endpointUrl: string;
  apiToken: string;
  channel: string;
  authorName: string;
  autoIncludeRaw: boolean;
}

export interface T3NotePayload {
  id: string;
  title: string;
  content: string;
  rawText: string;
  keywords: string[];
  format: TransformPromptFormat;
  tone: TransformTone;
  channel: string;
  author: string;
  source: 'open-flow-transform';
  createdAt: string;
  createdAtMs: number;
  metadata: {
    wordCountRaw: number;
    wordCountPolished: number;
    polishEngine: TransformPolishEngine;
    llmProvider?: string | null;
    llmModel?: string | null;
  };
}

export interface T3NoteRecord {
  id: string;
  title: string;
  rawText: string;
  polishedPrompt: string;
  keywords: string[];
  format: TransformPromptFormat;
  tone: TransformTone;
  channel: string;
  status: T3NoteDeliveryStatus;
  polishEngine: TransformPolishEngine;
  createdAt: number;
  updatedAt: number;
  sentAt: number | null;
  endpointUsed: string | null;
  errorMessage: string | null;
}

export interface PolishVoiceInput {
  rawText: string;
  keywords: string[];
  format: TransformPromptFormat;
  tone: TransformTone;
  customInstruction?: string;
  titleHint?: string;
}

export interface PolishVoiceResult {
  title: string;
  prompt: string;
  objective: string;
  actionItems: string[];
  constraints: string[];
  questions: string[];
  keywords: string[];
  engine: TransformPolishEngine;
  providerLabel?: string;
}

export interface T3SendResult {
  ok?: boolean;
  id?: string;
  message?: string;
}

export interface TransformViewProps {
  /** Initial voice transcript or pasted text. */
  initialRawText?: string;
  /** Initial selected keywords. */
  initialKeywords?: string[];
  /** Initial prompt structure preset. */
  initialFormat?: TransformPromptFormat;
  /** Optional initial T3 note records (e.g. for tests or controlled hydration). */
  initialNotes?: T3NoteRecord[];
  /** Optional initial T3 note bot connection settings. */
  initialBotConfig?: Partial<T3NoteBotConfig>;
  /** Optional custom polishing handler (overrides built-in local/LLM polish). */
  onPolish?: (
    input: PolishVoiceInput,
  ) => Promise<string | Partial<PolishVoiceResult>> | string | Partial<PolishVoiceResult>;
  /** Optional custom persistence callback when saving a T3 note. */
  onSaveNote?: (note: T3NoteRecord) => Promise<T3NoteRecord | void> | T3NoteRecord | void;
  /** Optional custom delivery callback when sending to T3 note bot. */
  onSendToT3NoteBot?: (
    payload: T3NotePayload,
    note: T3NoteRecord,
  ) => Promise<T3SendResult | boolean | void> | T3SendResult | boolean | void;
  /** Optional custom recording start hook. */
  onStartRecording?: () => Promise<void> | void;
  /** Optional custom recording stop hook (may return captured transcript text). */
  onStopRecording?: () => Promise<string | void> | string | void;
  /** Optional extra root class name. */
  className?: string;
}

/* ==========================================================================
   Internal Bridge & Speech Types
   ========================================================================== */

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
  message?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface TransformPreloadBridge {
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  dictation?: {
    start?: (options?: { mode?: string }) => Promise<void>;
    stop?: () => Promise<unknown>;
    cancel?: () => Promise<void>;
  };
  transcripts?: {
    list?: (filter?: { limit?: number }) => Promise<unknown>;
  };
  dictionary?: {
    list?: () => Promise<unknown>;
  };
  settings?: {
    get?: () => Promise<unknown>;
  };
  text?: {
    inject?: (text: string) => Promise<boolean>;
  };
  t3?: {
    sendNote?: (payload: Record<string, unknown>) => Promise<unknown>;
  };
  t3NoteBot?: {
    send?: (payload: T3NotePayload) => Promise<unknown>;
    save?: (note: T3NoteRecord) => Promise<unknown>;
  };
  notes?: {
    send?: (payload: T3NotePayload) => Promise<unknown>;
    save?: (note: T3NoteRecord) => Promise<unknown>;
  };
  events?: {
    onStateChanged?: (cb: (state: unknown) => void) => (() => void) | void;
    onAudioLevel?: (cb: (update: unknown) => void) => (() => void) | void;
    onPartialTranscript?: (cb: (update: unknown) => void) => (() => void) | void;
    onTranscriptCreated?: (cb: (item: unknown) => void) => (() => void) | void;
    onError?: (cb: (error: unknown) => void) => (() => void) | void;
  };
}

interface BridgeWindowLike {
  openflow?: TransformPreloadBridge;
  openFlow?: TransformPreloadBridge;
  electronAPI?: TransformPreloadBridge;
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

interface ToastState {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

/* ==========================================================================
   Constants & Presets
   ========================================================================== */

const NOTES_STORAGE_KEY = 'open-flow:t3-notes:v1';
const BOT_CONFIG_STORAGE_KEY = 'open-flow:t3-bot-config:v1';
const MAX_KEYWORDS = 24;
const MAX_KEYWORD_LENGTH = 44;
const MAX_STORED_NOTES = 200;
const WAVEFORM_BAR_COUNT = 16;

const DEFAULT_BOT_CONFIG: T3NoteBotConfig = {
  endpointUrl: '',
  apiToken: '',
  channel: '#t3-notes',
  authorName: '',
  autoIncludeRaw: true,
};

const FORMAT_OPTIONS: readonly {
  value: TransformPromptFormat;
  label: string;
  description: string;
}[] = [
  {
    value: 'structured-prompt',
    label: 'Structured Prompt',
    description: 'Role, objective, focus keywords, steps & expected output',
  },
  {
    value: 'engineering-task',
    label: 'Engineering Task',
    description: 'Problem, scope, implementation plan & done criteria',
  },
  {
    value: 't3-note',
    label: 'T3 Note',
    description: 'TL;DR summary, key context, action checklist & questions',
  },
  {
    value: 'concise-brief',
    label: 'Concise Brief',
    description: 'Tightened filler-free prose with clear takeaways',
  },
];

const TONE_OPTIONS: readonly {
  value: TransformTone;
  label: string;
}[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'technical', label: 'Technical' },
  { value: 'executive', label: 'Executive' },
  { value: 'direct', label: 'Direct' },
];

const KEYWORD_PRESETS: Record<Exclude<KeywordCategoryTab, 'suggested'>, readonly string[]> = {
  action: [
    'Implement',
    'Debug',
    'Refactor',
    'Research',
    'Summarize',
    'Action Items',
    'Architecture',
    'Code Review',
    'Plan',
    'Write Spec',
  ],
  format: [
    'Step-by-step',
    'Concise',
    'Checklist',
    'Bullet Points',
    'Acceptance Criteria',
    'Technical',
    'TL;DR',
    'Examples Included',
  ],
  context: [
    'Urgent',
    'P0',
    'Follow-up',
    'Decision',
    'Blocker',
    'Frontend',
    'Backend',
    'API',
    'UX',
    'Test Coverage',
  ],
};

const STOP_WORDS = new Set<string>([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'also', 'am', 'an', 'and',
  'any', 'are', 'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below',
  'between', 'both', 'but', 'by', 'can', 'could', 'did', 'do', 'does', 'doing', 'done',
  'down', 'during', 'each', 'else', 'even', 'every', 'few', 'for', 'from', 'further',
  'get', 'got', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'herself',
  'him', 'himself', 'his', 'how', 'however', 'i', 'if', 'in', 'into', 'is', 'it', 'its',
  'itself', 'just', 'kind', 'know', 'let', 'like', 'likely', 'literally', 'make', 'many',
  'may', 'me', 'mean', 'might', 'more', 'most', 'much', 'must', 'my', 'myself', 'need',
  'needs', 'no', 'nor', 'not', 'now', 'of', 'off', 'often', 'ok', 'okay', 'on', 'once',
  'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'really',
  'right', 'said', 'same', 'say', 'see', 'she', 'should', 'since', 'so', 'some',
  'something', 'sort', 'still', 'such', 'sure', 'take', 'than', 'that', 'the', 'their',
  'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'thing', 'things',
  'think', 'this', 'those', 'though', 'through', 'to', 'too', 'try', 'uh', 'um', 'under',
  'until', 'up', 'us', 'use', 'used', 'using', 'very', 'want', 'was', 'way', 'we',
  'well', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why',
  'will', 'with', 'would', 'yeah', 'yes', 'you', 'your', 'yours', 'yourself',
  'add', 'check', 'come', 'find', 'fix', 'give', 'going', 'help', 'keep', 'look',
  'put', 'set', 'show', 'start', 'stop', 'tell', 'work',
]);

const SAMPLE_VOICE_MESSAGE =
  "Um, hey so I was thinking about the authentication flow on the mobile onboarding screen. Right now when users sign in with Google, uh, it takes like four seconds and sometimes the session token doesn't refresh properly. We need to add a clean loading skeleton, check why the OAuth callback retries twice, and make sure we don't break existing email magic link logins. Also can we add unit tests for the token refresh edge cases before Friday's release?";

/* ==========================================================================
   Pure Helpers (Exported for Direct Testing & Reuse)
   ========================================================================== */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getBridgeWindow(): BridgeWindowLike | undefined {
  if (typeof window === 'undefined') return undefined;
  return window as unknown as BridgeWindowLike;
}

function getBridge(): TransformPreloadBridge | undefined {
  const win = getBridgeWindow();
  return win?.openflow ?? win?.openFlow ?? win?.electronAPI;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function normalizeEndpointUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeKeyword(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_KEYWORD_LENGTH);
}

/**
 * Strips common speech fillers, repeated stutters, and messy spacing while
 * preserving the speaker's intended content and line structure.
 */
export function cleanVoiceTranscript(rawText: string): string {
  if (!rawText || !rawText.trim()) return '';

  const normalizedLines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const cleanedLines = normalizedLines
    .map((line) => {
      let next = line.trim();
      if (!next) return '';

      // Remove common spoken filler phrases and hesitation sounds.
      next = next
        .replace(/\b(um+|uh+|er+|ah+|hmm+)\b[,\s]*/gi, ' ')
        .replace(/(?:^|[,\s])(you know|i mean|sort of|kind of|basically|literally)(?:[,\s]|$)/gi, ' ')
        .replace(/\b([a-zA-Z]{2,})\s+\1\b/gi, '$1');

      // Normalize spacing around punctuation.
      next = next
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/([,.;:!?])([^\s\d"'”’)\]])/g, '$1 $2')
        .replace(/,\s*([.!?])/g, '$1')
        .replace(/^[,\s]+/, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

      if (!next) return '';

      // Capitalize first letter and sentence starts.
      next = next.replace(/(^|[.!?]\s+)([a-z])/g, (_match, prefix: string, ch: string) => {
        return `${prefix}${ch.toUpperCase()}`;
      });

      if (!/[.!?…:]$/.test(next)) {
        next = `${next}.`;
      }
      return next;
    })
    .filter(Boolean);

  return cleanedLines.join('\n');
}

/**
 * Extracts ranked keyword suggestions from raw voice text and optional Open Flow
 * custom Dictionary terms.
 */
export function extractKeywordSuggestions(
  rawText: string,
  dictionaryTerms: readonly string[] = [],
  maxCount = 12,
): string[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const scores = new Map<string, { label: string; score: number }>();

  const bump = (rawLabel: string, points: number) => {
    const clean = normalizeKeyword(rawLabel);
    if (!clean || clean.length < 2) return;
    const key = clean.toLowerCase();
    if (STOP_WORDS.has(key)) return;
    const existing = scores.get(key);
    if (existing) {
      existing.score += points;
      if (/^[A-Z]/.test(clean) && !/^[A-Z]/.test(existing.label)) {
        existing.label = clean;
      }
    } else {
      scores.set(key, { label: clean, score: points });
    }
  };

  // Match Open Flow custom dictionary terms present in the voice message.
  const lowerText = trimmed.toLowerCase();
  for (const term of dictionaryTerms) {
    const cleanTerm = normalizeKeyword(term);
    if (cleanTerm.length >= 2 && lowerText.includes(cleanTerm.toLowerCase())) {
      bump(cleanTerm, 6);
    }
  }

  // Implicit intent/category detections.
  const intentDetectors: ReadonlyArray<[RegExp, string, number]> = [
    [/\b(bug|crash|error|exception|fail|broken|issue|retry|retries|debug|timeout|hang|freeze)\b/i, 'Debug', 4],
    [/\b(test|tests|unit test|vitest|jest|coverage|spec)\b/i, 'Test Coverage', 4],
    [/\b(auth|oauth|login|token|session|security|permission)\b/i, 'Auth & Security', 4],
    [/\b(ui|ux|screen|layout|button|skeleton|modal|css|onboarding)\b/i, 'UX / UI', 4],
    [/\b(api|endpoint|webhook|request|fetch|payload|backend|server)\b/i, 'API', 4],
    [/\b(urgent|asap|friday|deadline|blocker|critical|immediately)\b/i, 'Priority', 3.5],
    [/\b(refactor|cleanup|clean up|performance|slow|latency|optimize)\b/i, 'Performance', 3.5],
    [/\b(plan|roadmap|steps|architecture|design)\b/i, 'Architecture', 3.5],
  ];

  for (const [pattern, label, weight] of intentDetectors) {
    if (pattern.test(trimmed)) {
      bump(label, weight);
    }
  }

  // Extract meaningful tokens (including acronyms, camelCase, hyphenated terms).
  const tokens = trimmed.match(/[A-Za-z0-9][A-Za-z0-9._/-]{1,32}/g) ?? [];
  const cleanTokens: string[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const rawTok = tokens[i]!.replace(/^[._/-]+|[.,!?;:'")\]_/-]+$/g, '');
    if (rawTok.length < 3 && !/^[A-Z0-9]{2,4}$/.test(rawTok)) continue;
    const lower = rawTok.toLowerCase();
    if (STOP_WORDS.has(lower)) continue;

    cleanTokens.push(rawTok);

    let weight = 1.2;
    if (/^[A-Z0-9]{2,}$/.test(rawTok)) {
      weight += 2.6; // Acronym e.g. API, OAuth, T3
    } else if (/^[A-Z][a-z]/.test(rawTok) && i > 0) {
      weight += 1.6; // Proper noun / product name
    }
    if (/[A-Z].*[A-Z]|[_/-]/.test(rawTok)) {
      weight += 1.5; // camelCase or technical identifier
    }

    const displayLabel =
      /^[A-Z0-9]{2,}$/.test(rawTok) || /[A-Z]/.test(rawTok)
        ? rawTok
        : rawTok.charAt(0).toUpperCase() + rawTok.slice(1);

    bump(displayLabel, weight);
  }

  // Extract meaningful two-word technical/domain phrases.
  for (let i = 0; i < cleanTokens.length - 1; i += 1) {
    const a = cleanTokens[i]!;
    const b = cleanTokens[i + 1]!;
    if (a.length < 3 || b.length < 3) continue;
    if (STOP_WORDS.has(a.toLowerCase()) || STOP_WORDS.has(b.toLowerCase())) continue;
    const phrase = `${a} ${b}`;
    if (phrase.length <= 28) {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const occurrences = (trimmed.match(new RegExp(escaped, 'gi')) ?? []).length;
      if (occurrences >= 2 || /^[A-Z]/.test(a) || /^[A-Z]/.test(b)) {
        const formatted = phrase.replace(/\b[a-z]/g, (c) => c.toUpperCase());
        bump(formatted, occurrences >= 2 ? 4.2 : 2.1);
      }
    }
  }

  return Array.from(scores.values())
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, maxCount)
    .map((entry) => entry.label);
}

/**
 * Derives a concise title from the voice message or selected keywords.
 */
export function extractPromptTitle(
  rawText: string,
  keywords: readonly string[] = [],
): string {
  const cleaned = cleanVoiceTranscript(rawText);
  if (cleaned) {
    const firstSentence = cleaned
      .split(/(?<=[.!?])\s+|\n+/)[0]
      ?.replace(/^(hey|hi|hello|so|well|note to self|quick note)[,\s]+/i, '')
      .replace(/[.!?]+$/, '')
      .trim();

    if (firstSentence) {
      const words = firstSentence.split(/\s+/).slice(0, 8);
      const joined = words.join(' ');
      if (joined.length >= 4) {
        const titled = joined.charAt(0).toUpperCase() + joined.slice(1);
        return words.length >= 8 && firstSentence.split(/\s+/).length > 8
          ? `${titled}…`
          : titled;
      }
    }
  }

  if (keywords.length > 0) {
    return `${keywords.slice(0, 3).join(' · ')} Note`;
  }
  return 'Untitled Voice Prompt';
}

function splitSentences(cleanedText: string): string[] {
  if (!cleanedText.trim()) return [];
  return cleanedText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function stripLeadingConnector(sentence: string): string {
  return sentence
    .replace(/^(also|and|plus|then|so|additionally|meanwhile)[,\s]+/i, '')
    .replace(/^([a-z])/, (_m, c: string) => c.toUpperCase());
}

/**
 * Deterministic local structured-prompt polishing engine. Converts raw voice
 * dictation + picked keywords into a well-organized prompt or T3 note.
 */
export function polishVoiceMessage(input: PolishVoiceInput): PolishVoiceResult {
  const keywords = Array.from(
    new Set(
      input.keywords
        .map(normalizeKeyword)
        .filter((k) => k.length > 0),
    ),
  ).slice(0, MAX_KEYWORDS);

  const cleaned = cleanVoiceTranscript(input.rawText);
  const sentences = splitSentences(cleaned);
  const title =
    input.titleHint?.trim() || extractPromptTitle(cleaned || input.rawText, keywords);

  if (sentences.length === 0) {
    const keywordLine = keywords.length > 0 ? keywords.join(', ') : 'None selected';
    return {
      title,
      prompt: `# ${title}\n\n**Focus Keywords:** ${keywordLine}\n\nAdd or record a voice message to generate a structured prompt.`,
      objective: 'Add or record a voice message.',
      actionItems: [],
      constraints: [],
      questions: [],
      keywords,
      engine: 'local',
      providerLabel: 'Smart Local Polish',
    };
  }

  const questions: string[] = [];
  const constraints: string[] = [];
  const actionItems: string[] = [];
  const contextLines: string[] = [];

  const questionRe = /\?$|^(how|what|why|when|where|who|which|whether|can we|should we|could we|do we)\b/i;
  const constraintRe = /\b(don't|do not|never|avoid|without|must not|make sure|ensure|only|before|by\s+\w+|keep existing|preserve)\b/i;
  const actionRe = /\b(need to|should|must|have to|let's|please|add|build|create|fix|check|investigate|update|remove|refactor|implement|write|send|prepare|schedule|deploy|test|verify|review|polish)\b/i;

  for (const rawSentence of sentences) {
    const sentence = stripLeadingConnector(rawSentence);
    if (questionRe.test(sentence)) {
      const q = sentence.endsWith('?') ? sentence : `${sentence.replace(/[.!]+$/, '')}?`;
      questions.push(q);
      if (actionRe.test(sentence)) {
        actionItems.push(q.replace(/\?$/, '.'));
      }
      continue;
    }
    if (constraintRe.test(sentence)) {
      constraints.push(sentence);
    }
    if (actionRe.test(sentence)) {
      actionItems.push(sentence);
    } else if (!constraintRe.test(sentence)) {
      contextLines.push(sentence);
    }
  }

  const objective =
    contextLines[0] ??
    actionItems[0] ??
    sentences[0] ??
    cleaned;

  const remainingContext = contextLines.filter((line) => line !== objective);
  const keywordTags = keywords.length > 0 ? keywords.map((k) => `\`${k}\``).join(' · ') : '_None specified_';
  const customGuidance = input.customInstruction?.trim();

  const roleByTone: Record<TransformTone, string> = {
    standard: 'Act as a clear, thoughtful assistant helping execute the request below accurately.',
    technical: 'Act as a senior software engineer focused on correctness, edge cases, and maintainability.',
    executive: 'Act as a concise strategic advisor prioritizing decisions, impact, and next steps.',
    direct: 'Respond directly and concisely with actionable output and zero fluff.',
  };

  let prompt = '';

  if (input.format === 't3-note') {
    const lines: string[] = [
      `# ${title}`,
      '',
      `**Keywords:** ${keywordTags}  `,
      `**Tone:** ${input.tone.charAt(0).toUpperCase() + input.tone.slice(1)}`,
      '',
      '## TL;DR Summary',
      objective,
    ];

    if (remainingContext.length > 0) {
      lines.push('', '## Key Context', ...remainingContext.map((c) => `- ${c}`));
    }
    if (actionItems.length > 0) {
      lines.push('', '## Action Items', ...actionItems.map((item) => `- [ ] ${item}`));
    }
    if (constraints.length > 0) {
      lines.push('', '## Guardrails & Constraints', ...constraints.map((c) => `- ${c}`));
    }
    if (questions.length > 0) {
      lines.push('', '## Open Questions', ...questions.map((q) => `- ${q}`));
    }
    if (customGuidance) {
      lines.push('', '## Additional Guidance', customGuidance);
    }
    prompt = lines.join('\n');
  } else if (input.format === 'engineering-task') {
    const lines: string[] = [
      `# Task: ${title}`,
      '',
      '## Problem & Context',
      [objective, ...remainingContext].join(' '),
      '',
      '## Focus Keywords & Scope',
      keywords.length > 0 ? keywords.map((k) => `- ${k}`).join('\n') : '- General implementation',
      '',
      '## Requirements',
      ...(actionItems.length > 0
        ? actionItems.map((item, idx) => `${idx + 1}. ${item}`)
        : [`1. ${objective}`]),
    ];

    if (constraints.length > 0) {
      lines.push('', '## Constraints & Non-Regressions', ...constraints.map((c) => `- ${c}`));
    }
    if (questions.length > 0) {
      lines.push('', '## Open Questions to Resolve', ...questions.map((q) => `- ${q}`));
    }
    if (customGuidance) {
      lines.push('', '## Additional Instructions', customGuidance);
    }
    lines.push(
      '',
      '## Acceptance Criteria',
      '- All listed requirements are implemented and verified.',
      '- Edge cases and existing behavior remain intact.',
      '- Report concrete verification output before finishing.',
    );
    prompt = lines.join('\n');
  } else if (input.format === 'concise-brief') {
    const lines: string[] = [
      `**${title}**`,
      `Keywords: ${keywords.length > 0 ? keywords.join(', ') : 'General'}`,
      '',
      cleaned,
    ];
    if (actionItems.length > 0) {
      lines.push('', 'Next steps:', ...actionItems.map((item) => `- ${item}`));
    }
    if (customGuidance) {
      lines.push('', `Guidance: ${customGuidance}`);
    }
    prompt = lines.join('\n');
  } else {
    // 'structured-prompt'
    const lines: string[] = [
      `# ${title}`,
      '',
      '## Role & Tone',
      roleByTone[input.tone],
      '',
      '## Objective',
      objective,
    ];

    if (remainingContext.length > 0) {
      lines.push('', '## Background Context', ...remainingContext.map((c) => `- ${c}`));
    }

    lines.push(
      '',
      '## Focus Keywords',
      keywords.length > 0 ? keywords.map((k) => `- **${k}**`).join('\n') : '- General clarity and completeness',
    );

    if (actionItems.length > 0) {
      lines.push(
        '',
        '## Requested Actions',
        ...actionItems.map((item, idx) => `${idx + 1}. ${item}`),
      );
    }

    if (constraints.length > 0) {
      lines.push('', '## Constraints', ...constraints.map((c) => `- ${c}`));
    }

    if (questions.length > 0) {
      lines.push('', '## Questions to Address', ...questions.map((q) => `- ${q}`));
    }

    if (customGuidance) {
      lines.push('', '## Additional Guidance', customGuidance);
    }

    lines.push(
      '',
      '## Expected Output',
      input.tone === 'direct'
        ? 'Provide a concise, actionable answer covering every requested action and keyword above.'
        : 'Provide a clear, well-structured response that addresses the objective, incorporates the focus keywords, and respects all constraints.',
    );

    prompt = lines.join('\n');
  }

  return {
    title,
    prompt,
    objective,
    actionItems,
    constraints,
    questions,
    keywords,
    engine: 'local',
    providerLabel: 'Smart Local Polish',
  };
}

export function buildT3NotePayload(
  note: T3NoteRecord,
  config: T3NoteBotConfig,
): T3NotePayload {
  return {
    id: note.id,
    title: note.title,
    content: note.polishedPrompt,
    rawText: config.autoIncludeRaw ? note.rawText : '',
    keywords: [...note.keywords],
    format: note.format,
    tone: note.tone,
    channel: note.channel || config.channel || '#t3-notes',
    author: config.authorName.trim() || 'Open Flow User',
    source: 'open-flow-transform',
    createdAt: new Date(note.createdAt).toISOString(),
    createdAtMs: note.createdAt,
    metadata: {
      wordCountRaw: countWords(note.rawText),
      wordCountPolished: countWords(note.polishedPrompt),
      polishEngine: note.polishEngine,
    },
  };
}

export function formatT3NoteMarkdown(note: T3NoteRecord): string {
  const tags = note.keywords.length > 0 ? note.keywords.map((k) => `#${k.replace(/\s+/g, '-')}`).join(' ') : '';
  const meta = [
    `> T3 Note · Channel: ${note.channel || '#t3-notes'} · Created: ${new Date(note.createdAt).toLocaleString()}`,
    tags ? `> Tags: ${tags}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return `${meta}\n\n${note.polishedPrompt.trim()}\n`;
}

/* ==========================================================================
   Storage & Optional AI Polish Helpers
   ========================================================================== */

function readStoredNotes(): T3NoteRecord[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is T3NoteRecord => {
      return (
        isRecord(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.polishedPrompt === 'string'
      );
    });
  } catch {
    return [];
  }
}

function writeStoredNotes(notes: readonly T3NoteRecord[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      NOTES_STORAGE_KEY,
      JSON.stringify(notes.slice(0, MAX_STORED_NOTES)),
    );
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

function readStoredBotConfig(): T3NoteBotConfig {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_BOT_CONFIG };
    const raw = window.localStorage.getItem(BOT_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BOT_CONFIG };
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return { ...DEFAULT_BOT_CONFIG };
    return {
      endpointUrl: typeof parsed.endpointUrl === 'string' ? parsed.endpointUrl : '',
      apiToken: typeof parsed.apiToken === 'string' ? parsed.apiToken : '',
      channel: typeof parsed.channel === 'string' && parsed.channel.trim() ? parsed.channel : '#t3-notes',
      authorName: typeof parsed.authorName === 'string' ? parsed.authorName : '',
      autoIncludeRaw: typeof parsed.autoIncludeRaw === 'boolean' ? parsed.autoIncludeRaw : true,
    };
  } catch {
    return { ...DEFAULT_BOT_CONFIG };
  }
}

function writeStoredBotConfig(config: T3NoteBotConfig): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(BOT_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors.
  }
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback.
  }

  try {
    if (typeof document !== 'undefined') {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', 'true');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      el.remove();
      return ok;
    }
  } catch {
    return false;
  }
  return false;
}

async function tryPolishWithConfiguredLlm(
  input: PolishVoiceInput,
  settings: Settings,
): Promise<{ prompt: string; providerLabel: string } | null> {
  const formatting = settings.formatting;
  const transcription = settings.transcription;
  const provider = formatting.llmProvider;
  if (!provider || provider === 'none') {
    return null;
  }

  const systemPrompt = [
    'You transform messy spoken voice messages into crisp, structured prompts or T3 notes.',
    `Format: ${input.format}`,
    `Tone: ${input.tone}`,
    input.keywords.length > 0
      ? `Focus keywords that MUST be woven in and highlighted: ${input.keywords.join(', ')}`
      : 'No extra keywords forced.',
    input.customInstruction?.trim()
      ? `Additional guidance: ${input.customInstruction.trim()}`
      : '',
    'Return only clean Markdown starting with a # Title heading. Do not invent facts absent from the voice message.',
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = `Raw voice message:\n"""\n${input.rawText.trim()}\n"""`;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 20_000);

  try {
    if (provider === 'openai' || provider === 'groq' || provider === 'custom') {
      const apiKey =
        provider === 'groq' ? transcription.groqApiKey : transcription.openaiApiKey;
      const endpoint =
        provider === 'groq'
          ? 'https://api.groq.com/openai/v1/chat/completions'
          : provider === 'custom'
            ? normalizeEndpointUrl(formatting.customLlmEndpointUrl)
            : 'https://api.openai.com/v1/chat/completions';

      if (!endpoint) return null;
      if (provider !== 'custom' && !apiKey.trim()) return null;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey.trim()) {
        headers.Authorization = `Bearer ${apiKey.trim()}`;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: formatting.llmModel || (provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini'),
          temperature: 0.25,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!response.ok) {
        throw new Error(`LLM HTTP ${response.status}`);
      }
      const data = (await response.json()) as unknown;
      if (
        isRecord(data) &&
        Array.isArray(data.choices) &&
        isRecord(data.choices[0]) &&
        isRecord(data.choices[0].message) &&
        typeof data.choices[0].message.content === 'string'
      ) {
        return {
          prompt: data.choices[0].message.content.trim(),
          providerLabel: `${provider} (${formatting.llmModel || 'default'})`,
        };
      }
      return null;
    }

    if (provider === 'anthropic') {
      const apiKey = formatting.anthropicApiKey.trim();
      if (!apiKey) return null;
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: formatting.llmModel || 'claude-3-5-haiku-latest',
          max_tokens: 1400,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (!response.ok) {
        throw new Error(`Anthropic HTTP ${response.status}`);
      }
      const data = (await response.json()) as unknown;
      if (
        isRecord(data) &&
        Array.isArray(data.content) &&
        isRecord(data.content[0]) &&
        typeof data.content[0].text === 'string'
      ) {
        return {
          prompt: data.content[0].text.trim(),
          providerLabel: `anthropic (${formatting.llmModel || 'claude'})`,
        };
      }
      return null;
    }

    if (provider === 'ollama') {
      const base = normalizeEndpointUrl(formatting.ollamaBaseUrl || 'http://127.0.0.1:11434');
      if (!base) return null;
      const endpoint = `${base.replace(/\/+$/, '')}/api/chat`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: formatting.llmModel || 'llama3.2',
          stream: false,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!response.ok) {
        throw new Error(`Ollama HTTP ${response.status}`);
      }
      const data = (await response.json()) as unknown;
      if (isRecord(data) && isRecord(data.message) && typeof data.message.content === 'string') {
        return {
          prompt: data.message.content.trim(),
          providerLabel: `ollama (${formatting.llmModel || 'local'})`,
        };
      }
      return null;
    }
  } finally {
    window.clearTimeout(timeoutId);
  }

  return null;
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

/* ==========================================================================
   Inline Icons (Lightweight, Crisp 1.6px Stroke)
   ========================================================================== */

function IconMic() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="2" width="6" height="11" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <path d="M12 17v4" />
      <path d="M8 21h8" />
    </svg>
  );
}

function IconStop() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
    </svg>
  );
}

function IconSparkle() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3 1.9 5.3L19 10.2l-5.1 1.9L12 17.4l-1.9-5.3L5 10.2l5.1-1.9Z" />
      <path d="M19 3v4" />
      <path d="M21 5h-4" />
    </svg>
  );
}

function IconSend() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </svg>
  );
}

function IconBookmark() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function IconCopy() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function IconClipboard() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" />
    </svg>
  );
}

function IconBot() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="8" width="16" height="12" rx="3" />
      <path d="M12 4v4" />
      <circle cx="12" cy="3" r="1" />
      <circle cx="9.5" cy="14" r="1" fill="currentColor" />
      <circle cx="14.5" cy="14" r="1" fill="currentColor" />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    </svg>
  );
}

function IconDownload() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

/* ==========================================================================
   Main Component
   ========================================================================== */

export function TransformView({
  initialRawText = '',
  initialKeywords = [],
  initialFormat = 'structured-prompt',
  initialNotes,
  initialBotConfig,
  onPolish,
  onSaveNote,
  onSendToT3NoteBot,
  onStartRecording,
  onStopRecording,
  className = '',
}: TransformViewProps) {
  const titleInputId = useId();
  const rawInputId = useId();
  const keywordInputId = useId();
  const customGuideId = useId();

  // Core studio state
  const [rawText, setRawText] = useState<string>(initialRawText);
  const [interimText, setInterimText] = useState<string>('');
  const [appendOnRecord, setAppendOnRecord] = useState<boolean>(true);
  const [selectedKeywords, setSelectedKeywords] = useState<string[]>(() =>
    Array.from(new Set(initialKeywords.map(normalizeKeyword).filter(Boolean))).slice(0, MAX_KEYWORDS),
  );
  const [customKeywordInput, setCustomKeywordInput] = useState<string>('');
  const [keywordTab, setKeywordTab] = useState<KeywordCategoryTab>('suggested');

  // Polishing state
  const [promptFormat, setPromptFormat] = useState<TransformPromptFormat>(initialFormat);
  const [tone, setTone] = useState<TransformTone>('standard');
  const [polishMode, setPolishMode] = useState<'local' | 'ai'>('local');
  const [customInstruction, setCustomInstruction] = useState<string>('');
  const [showCustomGuide, setShowCustomGuide] = useState<boolean>(false);
  const [promptTitle, setPromptTitle] = useState<string>('');
  const [polishedPrompt, setPolishedPrompt] = useState<string>('');
  const [lastPolishEngine, setLastPolishEngine] = useState<TransformPolishEngine>('local');
  const [lastProviderLabel, setLastProviderLabel] = useState<string>('Smart Local Polish');
  const [outputMode, setOutputMode] = useState<'edit' | 'preview'>('edit');
  const [isPolishing, setIsPolishing] = useState<boolean>(false);
  const [isDirtySincePolish, setIsDirtySincePolish] = useState<boolean>(false);

  // Recording & audio state
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(() =>
    Array.from({ length: WAVEFORM_BAR_COUNT }, () => 0.14),
  );
  const [recordNotice, setRecordNotice] = useState<string | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);

  // Bridge context data (dictionary terms, recent history, settings)
  const [dictionaryTerms, setDictionaryTerms] = useState<string[]>([]);
  const [recentTranscripts, setRecentTranscripts] = useState<TranscriptItem[]>([]);
  const [showHistoryPicker, setShowHistoryPicker] = useState<boolean>(false);
  const [cachedSettings, setCachedSettings] = useState<Settings | null>(null);
  const [hasBridgeInject, setHasBridgeInject] = useState<boolean>(false);

  // T3 Note Bot configuration & vault state
  const [botConfig, setBotConfig] = useState<T3NoteBotConfig>(() => ({
    ...readStoredBotConfig(),
    ...initialBotConfig,
  }));
  const [showBotConfig, setShowBotConfig] = useState<boolean>(false);
  const [notes, setNotes] = useState<T3NoteRecord[]>(() =>
    initialNotes ? [...initialNotes] : readStoredNotes(),
  );
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [isSendingToBot, setIsSendingToBot] = useState<boolean>(false);
  const [noteSearch, setNoteSearch] = useState<string>('');
  const [noteFilter, setNoteFilter] = useState<'all' | T3NoteDeliveryStatus>('all');
  const [toast, setToast] = useState<ToastState | null>(null);

  // Refs for lifecycle & cleanup
  const isMountedRef = useRef<boolean>(true);
  const isRecordingRef = useRef<boolean>(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRecorderRef = useRef<AudioRecorder | null>(null);
  const recordModeUsedRef = useRef<'custom' | 'bridge' | 'speech' | 'audio' | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const recordedAudioUrlRef = useRef<string | null>(null);

  const showToast = useCallback((kind: ToastState['kind'], text: string) => {
    if (!isMountedRef.current) return;
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, kind, text });
    toastTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) {
        setToast((prev) => (prev?.id === id ? null : prev));
      }
      toastTimerRef.current = null;
    }, 4200);
  }, []);

  const appendCapturedText = useCallback(
    (incoming: string) => {
      const trimmed = incoming.trim();
      if (!trimmed) return;
      setRawText((prev) => {
        if (!appendOnRecord || !prev.trim()) {
          return trimmed;
        }
        const sep = prev.endsWith('\n') ? '' : ' ';
        return `${prev.trimEnd()}${sep}${trimmed}`;
      });
      setIsDirtySincePolish(true);
    },
    [appendOnRecord],
  );

  // Mount / unmount & Electron bridge hydration
  useEffect(() => {
    isMountedRef.current = true;
    const bridge = getBridge();
    setHasBridgeInject(Boolean(bridge?.text?.inject));

    const loadContext = async () => {
      if (!bridge) return;
      try {
        const [dictList, historyList, settingsObj] = await Promise.all([
          bridge.dictionary?.list?.().catch(() => null),
          bridge.transcripts?.list?.({ limit: 8 }).catch(() => null),
          bridge.settings?.get?.().catch(() => null),
        ]);

        if (!isMountedRef.current) return;

        if (Array.isArray(dictList)) {
          const terms = dictList
            .map((d) => (isRecord(d) && typeof d.phrase === 'string' ? d.phrase : ''))
            .filter(Boolean);
          setDictionaryTerms(terms);
        }

        if (Array.isArray(historyList)) {
          const items = historyList.filter(
            (item): item is TranscriptItem =>
              isRecord(item) &&
              typeof item.id === 'string' &&
              (typeof item.formattedText === 'string' || typeof item.rawText === 'string'),
          );
          setRecentTranscripts(items);
        }

        if (isRecord(settingsObj) && isRecord(settingsObj.formatting)) {
          setCachedSettings(settingsObj as unknown as Settings);
          if (
            typeof settingsObj.formatting.llmProvider === 'string' &&
            settingsObj.formatting.llmProvider !== 'none'
          ) {
            setPolishMode('ai');
          }
        }
      } catch {
        // Bridge context is optional.
      }
    };

    void loadContext();

    const unsubs: Array<() => void> = [];
    if (bridge?.events?.onPartialTranscript) {
      const unsub = bridge.events.onPartialTranscript((payload) => {
        if (!isMountedRef.current || !isRecordingRef.current) return;
        if (isRecord(payload) && typeof payload.text === 'string') {
          setInterimText(payload.text);
        }
      });
      if (typeof unsub === 'function') unsubs.push(unsub);
    }

    if (bridge?.events?.onTranscriptCreated) {
      const unsub = bridge.events.onTranscriptCreated((payload) => {
        if (!isMountedRef.current || recordModeUsedRef.current !== 'bridge') return;
        if (isRecord(payload)) {
          const text =
            typeof payload.formattedText === 'string' && payload.formattedText.trim()
              ? payload.formattedText
              : typeof payload.rawText === 'string'
                ? payload.rawText
                : '';
          if (text) {
            appendCapturedText(text);
          }
        }
        setInterimText('');
        setIsRecording(false);
        isRecordingRef.current = false;
        recordModeUsedRef.current = null;
      });
      if (typeof unsub === 'function') unsubs.push(unsub);
    }

    if (bridge?.events?.onAudioLevel) {
      const unsub = bridge.events.onAudioLevel((payload) => {
        if (!isMountedRef.current || !isRecordingRef.current) return;
        if (isRecord(payload)) {
          const bands = payload.bands;
          if (Array.isArray(bands) && bands.length > 0) {
            const nextBars = Array.from({ length: WAVEFORM_BAR_COUNT }, (_, idx) => {
              const rawVal = Number(bands[idx % bands.length] ?? 0.15);
              return Math.max(0.1, Math.min(1, Number.isFinite(rawVal) ? rawVal : 0.15));
            });
            setWaveformBars(nextBars);
          } else if (typeof payload.level === 'number') {
            const lvl = Math.max(0.1, Math.min(1, payload.level));
            setWaveformBars((prev) =>
              prev.map((_, idx) => {
                const wave = 0.65 + 0.35 * Math.sin(Date.now() / 110 + idx * 0.7);
                return Math.max(0.1, Math.min(1, lvl * wave));
              }),
            );
          }
        }
      });
      if (typeof unsub === 'function') unsubs.push(unsub);
    }

    if (bridge?.events?.onError) {
      const unsub = bridge.events.onError((payload) => {
        if (!isMountedRef.current || recordModeUsedRef.current !== 'bridge') return;
        const msg =
          isRecord(payload) && typeof payload.message === 'string'
            ? payload.message
            : 'Dictation error';
        setRecordNotice(msg);
        setIsRecording(false);
        isRecordingRef.current = false;
        recordModeUsedRef.current = null;
      });
      if (typeof unsub === 'function') unsubs.push(unsub);
    }

    return () => {
      isMountedRef.current = false;
      isRecordingRef.current = false;
      for (const unsub of unsubs) {
        try {
          unsub();
        } catch {
          // Ignore unsubscribe errors.
        }
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors.
        }
        recognitionRef.current = null;
      }
      if (audioRecorderRef.current) {
        void audioRecorderRef.current.dispose().catch(() => {});
        audioRecorderRef.current = null;
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (recordedAudioUrlRef.current) {
        URL.revokeObjectURL(recordedAudioUrlRef.current);
        recordedAudioUrlRef.current = null;
      }
    };
  }, [appendCapturedText]);

  // Recording elapsed timer + gentle waveform animation when SpeechRecognition has no analyser
  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      setWaveformBars(Array.from({ length: WAVEFORM_BAR_COUNT }, () => 0.14));
      return;
    }

    const startMs = Date.now();
    const timer = window.setInterval(() => {
      setRecordingSeconds(Math.floor((Date.now() - startMs) / 1000));
      if (recordModeUsedRef.current === 'speech' || recordModeUsedRef.current === 'custom') {
        setWaveformBars((prev) =>
          prev.map((_, idx) =>
            Math.max(0.14, Math.min(0.92, 0.3 + 0.45 * Math.abs(Math.sin(Date.now() / 180 + idx * 0.6)))),
          ),
        );
      }
    }, 220);

    return () => window.clearInterval(timer);
  }, [isRecording]);

  // Persist notes in localStorage unless controlled via initialNotes only? Always persist cleanly.
  useEffect(() => {
    if (initialNotes === undefined) {
      writeStoredNotes(notes);
    }
  }, [notes, initialNotes]);

  // Suggested keywords computed from raw voice message + Open Flow dictionary
  const suggestedKeywords = useMemo(
    () => extractKeywordSuggestions(rawText, dictionaryTerms, 12),
    [rawText, dictionaryTerms],
  );

  const selectedKeywordSet = useMemo(
    () => new Set(selectedKeywords.map((k) => k.toLowerCase())),
    [selectedKeywords],
  );

  const toggleKeyword = useCallback((keyword: string) => {
    const clean = normalizeKeyword(keyword);
    if (!clean) return;
    setSelectedKeywords((prev) => {
      const lower = clean.toLowerCase();
      const exists = prev.some((k) => k.toLowerCase() === lower);
      if (exists) {
        return prev.filter((k) => k.toLowerCase() !== lower);
      }
      if (prev.length >= MAX_KEYWORDS) {
        return prev;
      }
      return [...prev, clean];
    });
    setIsDirtySincePolish(true);
  }, []);

  const handleAddCustomKeyword = useCallback(() => {
    const parts = customKeywordInput
      .split(',')
      .map(normalizeKeyword)
      .filter(Boolean);
    if (parts.length === 0) return;

    setSelectedKeywords((prev) => {
      const next = [...prev];
      const seen = new Set(prev.map((k) => k.toLowerCase()));
      for (const part of parts) {
        if (next.length >= MAX_KEYWORDS) break;
        const key = part.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          next.push(part);
        }
      }
      return next;
    });
    setCustomKeywordInput('');
    setIsDirtySincePolish(true);
  }, [customKeywordInput]);

  // Recording controls
  const stopRecording = useCallback(async () => {
    const mode = recordModeUsedRef.current;
    isRecordingRef.current = false;
    setIsRecording(false);
    setInterimText('');

    if (mode === 'custom' && onStopRecording) {
      recordModeUsedRef.current = null;
      try {
        const result = await onStopRecording();
        if (typeof result === 'string' && result.trim()) {
          appendCapturedText(result);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to stop recording';
        setRecordNotice(msg);
      }
      return;
    }

    if (mode === 'speech' && recognitionRef.current) {
      recordModeUsedRef.current = null;
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors.
      }
      recognitionRef.current = null;
      return;
    }

    if (mode === 'audio' && audioRecorderRef.current) {
      recordModeUsedRef.current = null;
      try {
        const result = await audioRecorderRef.current.stop();
        if (recordedAudioUrlRef.current) {
          URL.revokeObjectURL(recordedAudioUrlRef.current);
        }
        const url = URL.createObjectURL(result.blob);
        recordedAudioUrlRef.current = url;
        if (isMountedRef.current) {
          setRecordedAudioUrl(url);
          setRecordNotice(
            'Audio clip captured. Paste/type transcript below or configure STT in Settings.',
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Audio capture stopped';
        setRecordNotice(msg);
      } finally {
        await audioRecorderRef.current.dispose().catch(() => {});
        audioRecorderRef.current = null;
      }
      return;
    }

    const bridge = getBridge();
    if (mode === 'bridge' && bridge?.dictation?.stop) {
      recordModeUsedRef.current = null;
      try {
        const item = await bridge.dictation.stop();
        if (isRecord(item)) {
          const text =
            typeof item.formattedText === 'string' && item.formattedText.trim()
              ? item.formattedText
              : typeof item.rawText === 'string'
                ? item.rawText
                : '';
          if (text) {
            appendCapturedText(text);
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to stop dictation';
        setRecordNotice(msg);
      }
    }
  }, [appendCapturedText, onStopRecording]);

  const startRecording = useCallback(async () => {
    setRecordNotice(null);

    if (onStartRecording) {
      try {
        recordModeUsedRef.current = 'custom';
        isRecordingRef.current = true;
        setIsRecording(true);
        await onStartRecording();
      } catch (err) {
        isRecordingRef.current = false;
        setIsRecording(false);
        recordModeUsedRef.current = null;
        setRecordNotice(err instanceof Error ? err.message : 'Unable to start recording');
      }
      return;
    }

    const bridge = getBridge();
    if (bridge?.dictation?.start) {
      try {
        recordModeUsedRef.current = 'bridge';
        isRecordingRef.current = true;
        setIsRecording(true);
        await bridge.dictation.start({ mode: 'toggle' });
        return;
      } catch {
        isRecordingRef.current = false;
        setIsRecording(false);
        recordModeUsedRef.current = null;
        // Fall through to Web Speech / AudioRecorder.
      }
    }

    const win = getBridgeWindow();
    const SpeechRec = win?.SpeechRecognition ?? win?.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = typeof navigator !== 'undefined' ? navigator.language || 'en-US' : 'en-US';

        rec.onresult = (event) => {
          let finalPart = '';
          let interimPart = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const res = event.results[i];
            const text = res?.[0]?.transcript ?? '';
            if (res?.isFinal) {
              finalPart += text;
            } else {
              interimPart += text;
            }
          }
          if (finalPart.trim()) {
            appendCapturedText(finalPart);
          }
          if (isMountedRef.current) {
            setInterimText(interimPart);
          }
        };

        rec.onerror = (event) => {
          if (!isMountedRef.current) return;
          const reason = event.error || event.message || 'microphone error';
          setRecordNotice(`Speech capture stopped (${reason}). You can paste or type your message below.`);
          isRecordingRef.current = false;
          setIsRecording(false);
          setInterimText('');
          recordModeUsedRef.current = null;
        };

        rec.onend = () => {
          if (!isMountedRef.current) return;
          isRecordingRef.current = false;
          setIsRecording(false);
          setInterimText('');
          recognitionRef.current = null;
          recordModeUsedRef.current = null;
        };

        recognitionRef.current = rec;
        recordModeUsedRef.current = 'speech';
        isRecordingRef.current = true;
        setIsRecording(true);
        rec.start();
        return;
      } catch {
        recognitionRef.current = null;
        isRecordingRef.current = false;
        setIsRecording(false);
        recordModeUsedRef.current = null;
      }
    }

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      try {
        const recorder = new AudioRecorder({ format: 'wav', waveformBars: WAVEFORM_BAR_COUNT });
        recorder.on('level', (level) => {
          if (!isMountedRef.current || !isRecordingRef.current) return;
          if (level.bars.length > 0) {
            setWaveformBars(
              Array.from({ length: WAVEFORM_BAR_COUNT }, (_, idx) => {
                const v = level.bars[idx % level.bars.length] ?? 0.14;
                return Math.max(0.1, Math.min(1, v));
              }),
            );
          }
        });
        audioRecorderRef.current = recorder;
        recordModeUsedRef.current = 'audio';
        isRecordingRef.current = true;
        setIsRecording(true);
        await recorder.start();
        return;
      } catch (err) {
        audioRecorderRef.current = null;
        isRecordingRef.current = false;
        setIsRecording(false);
        recordModeUsedRef.current = null;
        const msg = err instanceof Error ? err.message : 'Microphone unavailable';
        setRecordNotice(`${msg}. Paste or type your voice message below.`);
        return;
      }
    }

    setRecordNotice(
      'Live microphone recording is unavailable in this environment — paste or type your voice message below.',
    );
  }, [appendCapturedText, onStartRecording]);

  const handleToggleRecording = useCallback(() => {
    if (isRecording) {
      void stopRecording();
    } else {
      void startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  const handlePasteFromClipboard = useCallback(async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
        showToast('info', 'Use Cmd/Ctrl+V inside the voice message box to paste.');
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('info', 'Clipboard is empty.');
        return;
      }
      appendCapturedText(text);
      showToast('success', 'Pasted voice message from clipboard.');
    } catch {
      showToast('info', 'Clipboard access blocked — press Cmd/Ctrl+V inside the text box.');
    }
  }, [appendCapturedText, showToast]);

  const handleFileImport = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.txt') || lower.endsWith('.md')) {
        const text = await file.text();
        if (text.trim()) {
          appendCapturedText(text);
          showToast('success', `Loaded "${file.name}".`);
        }
        return;
      }
      if (/\.(wav|mp3|m4a|webm|ogg)$/i.test(lower)) {
        if (recordedAudioUrlRef.current) {
          URL.revokeObjectURL(recordedAudioUrlRef.current);
        }
        const url = URL.createObjectURL(file);
        recordedAudioUrlRef.current = url;
        setRecordedAudioUrl(url);
        showToast('info', `Attached audio "${file.name}". Paste transcript or polish notes below.`);
        return;
      }
      showToast('error', 'Unsupported file. Drop a .txt, .md, or audio file.');
    },
    [appendCapturedText, showToast],
  );

  // Polish Voice Message -> Structured Prompt
  const runPolish = useCallback(
    async (overrideInput?: Partial<PolishVoiceInput>): Promise<PolishVoiceResult | null> => {
      const effectiveRaw = overrideInput?.rawText ?? rawText;
      const effectiveKeywords = overrideInput?.keywords ?? selectedKeywords;
      const effectiveFormat = overrideInput?.format ?? promptFormat;
      const effectiveTone = overrideInput?.tone ?? tone;
      const effectiveGuide = overrideInput?.customInstruction ?? customInstruction;

      if (!effectiveRaw.trim()) {
        showToast('info', 'Record or paste a voice message first.');
        return null;
      }

      const input: PolishVoiceInput = {
        rawText: effectiveRaw,
        keywords: effectiveKeywords,
        format: effectiveFormat,
        tone: effectiveTone,
        customInstruction: effectiveGuide,
        titleHint: promptTitle.trim() || undefined,
      };

      setIsPolishing(true);
      try {
        if (onPolish) {
          const customResult = await onPolish(input);
          if (!isMountedRef.current) return null;
          const localFallback = polishVoiceMessage(input);
          const resolved: PolishVoiceResult =
            typeof customResult === 'string'
              ? {
                  ...localFallback,
                  prompt: customResult,
                  engine: 'custom',
                  providerLabel: 'Custom Polish',
                }
              : {
                  ...localFallback,
                  ...customResult,
                  prompt: customResult.prompt ?? localFallback.prompt,
                  title: customResult.title ?? localFallback.title,
                  engine: customResult.engine ?? 'custom',
                  providerLabel: customResult.providerLabel ?? 'Custom Polish',
                };
          setPromptTitle(resolved.title);
          setPolishedPrompt(resolved.prompt);
          setLastPolishEngine(resolved.engine);
          setLastProviderLabel(resolved.providerLabel || 'Custom Polish');
          setIsDirtySincePolish(false);
          return resolved;
        }

        if (polishMode === 'ai') {
          let settings = cachedSettings;
          if (!settings) {
            const bridge = getBridge();
            const fetched = await bridge?.settings?.get?.().catch(() => null);
            if (isRecord(fetched) && isRecord(fetched.formatting)) {
              settings = fetched as unknown as Settings;
              if (isMountedRef.current) {
                setCachedSettings(settings);
              }
            }
          }

          if (settings) {
            try {
              const llmResult = await tryPolishWithConfiguredLlm(input, settings);
              if (llmResult && llmResult.prompt) {
                const headingMatch = llmResult.prompt.match(/^#\s+(.+)$/m);
                const derivedTitle =
                  promptTitle.trim() ||
                  headingMatch?.[1]?.trim() ||
                  extractPromptTitle(effectiveRaw, effectiveKeywords);
                const resultObj: PolishVoiceResult = {
                  ...polishVoiceMessage(input),
                  title: derivedTitle,
                  prompt: llmResult.prompt,
                  engine: 'llm',
                  providerLabel: llmResult.providerLabel,
                };
                if (isMountedRef.current) {
                  setPromptTitle(resultObj.title);
                  setPolishedPrompt(resultObj.prompt);
                  setLastPolishEngine('llm');
                  setLastProviderLabel(llmResult.providerLabel);
                  setIsDirtySincePolish(false);
                  showToast('success', `Polished with ${llmResult.providerLabel}.`);
                }
                return resultObj;
              }
            } catch {
              if (isMountedRef.current) {
                showToast('info', 'AI provider unreachable — used Smart Local Polish instead.');
              }
            }
          } else {
            showToast('info', 'No LLM configured in Settings — using Smart Local Polish.');
          }
        }

        const localResult = polishVoiceMessage(input);
        if (isMountedRef.current) {
          setPromptTitle(localResult.title);
          setPolishedPrompt(localResult.prompt);
          setLastPolishEngine('local');
          setLastProviderLabel('Smart Local Polish');
          setIsDirtySincePolish(false);
        }
        return localResult;
      } finally {
        if (isMountedRef.current) {
          setIsPolishing(false);
        }
      }
    },
    [
      cachedSettings,
      customInstruction,
      onPolish,
      polishMode,
      promptFormat,
      promptTitle,
      rawText,
      selectedKeywords,
      showToast,
      tone,
    ],
  );

  // Save / Send to T3 Note Bot
  const upsertNoteRecord = useCallback((record: T3NoteRecord) => {
    setNotes((prev) => {
      const idx = prev.findIndex((n) => n.id === record.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [record, ...prev].slice(0, MAX_STORED_NOTES);
    });
  }, []);

  const buildCurrentNoteRecord = useCallback(
    async (forceNew = false): Promise<T3NoteRecord | null> => {
      let effectivePrompt = polishedPrompt.trim();
      let effectiveTitle = promptTitle.trim();
      let effectiveEngine = lastPolishEngine;

      if (!effectivePrompt || isDirtySincePolish) {
        if (!rawText.trim() && !effectivePrompt) {
          showToast('info', 'Record or paste a voice message first.');
          return null;
        }
        if (rawText.trim()) {
          const polished = await runPolish();
          if (polished) {
            effectivePrompt = polished.prompt;
            effectiveTitle = effectiveTitle || polished.title;
            effectiveEngine = polished.engine;
          }
        }
      }

      if (!effectivePrompt) {
        showToast('info', 'Nothing to save yet.');
        return null;
      }

      const now = Date.now();
      const existing = !forceNew && activeNoteId
        ? notes.find((n) => n.id === activeNoteId) ?? null
        : null;

      return {
        id: existing ? existing.id : generateId('t3note'),
        title: effectiveTitle || extractPromptTitle(rawText || effectivePrompt, selectedKeywords),
        rawText: rawText.trim(),
        polishedPrompt: effectivePrompt,
        keywords: [...selectedKeywords],
        format: promptFormat,
        tone,
        channel: botConfig.channel.trim() || '#t3-notes',
        status: existing?.status ?? 'saved',
        polishEngine: effectiveEngine,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        sentAt: existing?.sentAt ?? null,
        endpointUsed: existing?.endpointUsed ?? null,
        errorMessage: null,
      };
    },
    [
      activeNoteId,
      botConfig.channel,
      isDirtySincePolish,
      lastPolishEngine,
      notes,
      polishedPrompt,
      promptFormat,
      promptTitle,
      rawText,
      runPolish,
      selectedKeywords,
      showToast,
      tone,
    ],
  );

  const handleSaveNote = useCallback(
    async (forceNew = false) => {
      const record = await buildCurrentNoteRecord(forceNew);
      if (!record) return;

      const savedRecord: T3NoteRecord = {
        ...record,
        status: record.status === 'sent' ? 'sent' : 'saved',
        errorMessage: null,
      };

      try {
        if (onSaveNote) {
          const customSaved = await onSaveNote(savedRecord);
          if (customSaved && isMountedRef.current) {
            upsertNoteRecord(customSaved);
            setActiveNoteId(customSaved.id);
            showToast('success', `Saved "${customSaved.title}" to T3 Notes.`);
            return;
          }
        }
        const bridge = getBridge();
        if (bridge?.t3NoteBot?.save) {
          await bridge.t3NoteBot.save(savedRecord);
        } else if (bridge?.notes?.save) {
          await bridge.notes.save(savedRecord);
        }
      } catch {
        // Still keep in local vault even if external save throws.
      }

      if (isMountedRef.current) {
        upsertNoteRecord(savedRecord);
        setActiveNoteId(savedRecord.id);
        showToast('success', `Saved "${savedRecord.title}" to T3 Notes.`);
      }
    },
    [buildCurrentNoteRecord, onSaveNote, showToast, upsertNoteRecord],
  );

  const deliverNoteToT3Bot = useCallback(
    async (targetRecord: T3NoteRecord) => {
      setIsSendingToBot(true);
      const payload = buildT3NotePayload(targetRecord, botConfig);
      const bridge = getBridge();
      const validEndpoint = normalizeEndpointUrl(botConfig.endpointUrl);

      try {
        if (onSendToT3NoteBot) {
          const result = await onSendToT3NoteBot(payload, targetRecord);
          const ok =
            result === undefined ||
            result === true ||
            (isRecord(result) && result.ok !== false);
          if (!ok) {
            const errMsg =
              isRecord(result) && typeof result.message === 'string'
                ? result.message
                : 'T3 note bot rejected the note.';
            throw new Error(errMsg);
          }

          const sentRecord: T3NoteRecord = {
            ...targetRecord,
            status: 'sent',
            sentAt: Date.now(),
            updatedAt: Date.now(),
            endpointUsed: 'custom-handler',
            errorMessage: null,
          };
          if (isMountedRef.current) {
            upsertNoteRecord(sentRecord);
            setActiveNoteId(sentRecord.id);
            showToast('success', `Sent "${sentRecord.title}" to T3 note bot.`);
          }
          return;
        }

        if (bridge?.t3NoteBot?.send || bridge?.notes?.send || bridge?.t3?.sendNote) {
          const res = bridge.t3NoteBot?.send
            ? await bridge.t3NoteBot.send(payload)
            : bridge.notes?.send
              ? await bridge.notes.send(payload)
              : await bridge.t3!.sendNote!({
                  id: targetRecord.id,
                  title: targetRecord.title,
                  body: targetRecord.polishedPrompt,
                  rawTranscript: botConfig.autoIncludeRaw ? targetRecord.rawText : undefined,
                  kind:
                    targetRecord.format === 'engineering-task'
                      ? 'task'
                      : targetRecord.format === 't3-note'
                        ? 'meeting-note'
                        : 'note',
                  tags: [...targetRecord.keywords],
                  project: targetRecord.channel,
                  createdAt: targetRecord.createdAt,
                });
          if (isRecord(res) && res.ok === false) {
            throw new Error(typeof res.error === 'string' ? res.error : 'T3 note bridge error');
          }
          const sentRecord: T3NoteRecord = {
            ...targetRecord,
            status: 'sent',
            sentAt: Date.now(),
            updatedAt: Date.now(),
            endpointUsed: 'ipc-bridge',
            errorMessage: null,
          };
          if (isMountedRef.current) {
            upsertNoteRecord(sentRecord);
            setActiveNoteId(sentRecord.id);
            showToast('success', `Sent "${sentRecord.title}" to T3 note bot.`);
          }
          return;
        }

        if (validEndpoint) {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 15_000);
          try {
            const headers: Record<string, string> = {
              'Content-Type': 'application/json',
            };
            if (botConfig.apiToken.trim()) {
              headers.Authorization = `Bearer ${botConfig.apiToken.trim()}`;
            }
            const res = await fetch(validEndpoint, {
              method: 'POST',
              headers,
              signal: controller.signal,
              body: JSON.stringify(payload),
            });
            if (!res.ok) {
              throw new Error(`T3 bot webhook returned HTTP ${res.status}`);
            }
          } finally {
            window.clearTimeout(timer);
          }

          const sentRecord: T3NoteRecord = {
            ...targetRecord,
            status: 'sent',
            sentAt: Date.now(),
            updatedAt: Date.now(),
            endpointUsed: validEndpoint,
            errorMessage: null,
          };
          if (isMountedRef.current) {
            upsertNoteRecord(sentRecord);
            setActiveNoteId(sentRecord.id);
            showToast('success', `Sent "${sentRecord.title}" to T3 note bot.`);
          }
          return;
        }

        if (bridge?.invoke) {
          try {
            const res = await bridge.invoke('t3:send-note', {
              id: targetRecord.id,
              title: targetRecord.title,
              body: targetRecord.polishedPrompt,
              rawTranscript: botConfig.autoIncludeRaw ? targetRecord.rawText : undefined,
              kind:
                targetRecord.format === 'engineering-task'
                  ? 'task'
                  : targetRecord.format === 't3-note'
                    ? 'meeting-note'
                    : 'note',
              tags: [...targetRecord.keywords],
              project: targetRecord.channel,
              createdAt: targetRecord.createdAt,
            });
            if (!isRecord(res) || res.ok !== false) {
              const sentRecord: T3NoteRecord = {
                ...targetRecord,
                status: 'sent',
                sentAt: Date.now(),
                updatedAt: Date.now(),
                endpointUsed: 't3:send-note',
                errorMessage: null,
              };
              if (isMountedRef.current) {
                upsertNoteRecord(sentRecord);
                setActiveNoteId(sentRecord.id);
                showToast('success', `Sent "${sentRecord.title}" to T3 note bot.`);
              }
              return;
            }
          } catch (ipcErr) {
            const msg = ipcErr instanceof Error ? ipcErr.message : '';
            if (msg && !/unauthorized ipc|no handler registered/i.test(msg)) {
              throw ipcErr;
            }
          }
        }

        // No external webhook/bridge configured: save locally + copy formatted T3 Note to clipboard.
        const savedRecord: T3NoteRecord = {
          ...targetRecord,
          status: 'saved',
          updatedAt: Date.now(),
          endpointUsed: 'local-vault',
          errorMessage: null,
        };
        const copied = await copyTextToClipboard(formatT3NoteMarkdown(savedRecord));
        if (isMountedRef.current) {
          upsertNoteRecord(savedRecord);
          setActiveNoteId(savedRecord.id);
          showToast(
            'info',
            copied
              ? 'Saved to T3 Notes & copied to clipboard. Add a Bot Webhook URL in Bot Settings to auto-post.'
              : 'Saved to T3 Notes. Configure a Bot Webhook URL in Bot Settings to auto-post.',
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to send to T3 note bot';
        const failedRecord: T3NoteRecord = {
          ...targetRecord,
          status: 'failed',
          updatedAt: Date.now(),
          endpointUsed: validEndpoint ?? 't3-note-bot',
          errorMessage: message,
        };
        if (isMountedRef.current) {
          upsertNoteRecord(failedRecord);
          setActiveNoteId(failedRecord.id);
          showToast('error', `Send failed (note saved locally): ${message}`);
        }
      } finally {
        if (isMountedRef.current) {
          setIsSendingToBot(false);
        }
      }
    },
    [botConfig, onSendToT3NoteBot, showToast, upsertNoteRecord],
  );

  const handleSendToBot = useCallback(async () => {
    const record = await buildCurrentNoteRecord(false);
    if (!record) return;
    await deliverNoteToT3Bot(record);
  }, [buildCurrentNoteRecord, deliverNoteToT3Bot]);

  const handleUpdateBotConfig = useCallback(
    (patch: Partial<T3NoteBotConfig>) => {
      setBotConfig((prev) => {
        const next = { ...prev, ...patch };
        writeStoredBotConfig(next);
        return next;
      });
    },
    [],
  );

  const handleCopyPrompt = useCallback(async () => {
    const text = polishedPrompt.trim();
    if (!text) {
      showToast('info', 'Polish your voice message first.');
      return;
    }
    const ok = await copyTextToClipboard(text);
    showToast(ok ? 'success' : 'error', ok ? 'Polished prompt copied to clipboard.' : 'Copy failed.');
  }, [polishedPrompt, showToast]);

  const handleInjectToActiveApp = useCallback(async () => {
    const text = polishedPrompt.trim();
    if (!text) {
      showToast('info', 'Polish your voice message first.');
      return;
    }
    const bridge = getBridge();
    if (!bridge?.text?.inject) {
      showToast('info', 'Direct app injection requires the Open Flow desktop app.');
      return;
    }
    try {
      const ok = await bridge.text.inject(text);
      showToast(ok ? 'success' : 'error', ok ? 'Injected into active app.' : 'Injection failed.');
    } catch {
      showToast('error', 'Unable to inject text into active app.');
    }
  }, [polishedPrompt, showToast]);

  const handleExportMarkdown = useCallback(() => {
    if (!polishedPrompt.trim()) {
      showToast('info', 'Polish your voice message first.');
      return;
    }
    const tempRecord: T3NoteRecord = {
      id: activeNoteId || 'draft',
      title: promptTitle.trim() || extractPromptTitle(rawText, selectedKeywords),
      rawText,
      polishedPrompt,
      keywords: selectedKeywords,
      format: promptFormat,
      tone,
      channel: botConfig.channel || '#t3-notes',
      status: 'saved',
      polishEngine: lastPolishEngine,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      sentAt: null,
      endpointUsed: null,
      errorMessage: null,
    };
    const md = formatT3NoteMarkdown(tempRecord);
    const slug = tempRecord.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 't3-note';
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('info', `Downloaded ${slug}.md`);
  }, [
    activeNoteId,
    botConfig.channel,
    lastPolishEngine,
    polishedPrompt,
    promptFormat,
    promptTitle,
    rawText,
    selectedKeywords,
    showToast,
    tone,
  ]);

  const handleLoadNoteIntoEditor = useCallback(
    (note: T3NoteRecord) => {
      setActiveNoteId(note.id);
      setRawText(note.rawText);
      setPromptTitle(note.title);
      setPolishedPrompt(note.polishedPrompt);
      setSelectedKeywords([...note.keywords]);
      setPromptFormat(note.format);
      setTone(note.tone);
      setLastPolishEngine(note.polishEngine);
      setIsDirtySincePolish(false);
      showToast('info', `Loaded "${note.title}" into editor.`);
    },
    [showToast],
  );

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    setActiveNoteId((prev) => (prev === id ? null : prev));
  }, []);

  const handleClearWorkspace = useCallback(() => {
    setActiveNoteId(null);
    setRawText('');
    setInterimText('');
    setSelectedKeywords([]);
    setCustomKeywordInput('');
    setPromptTitle('');
    setPolishedPrompt('');
    setCustomInstruction('');
    setIsDirtySincePolish(false);
    setRecordNotice(null);
    if (recordedAudioUrlRef.current) {
      URL.revokeObjectURL(recordedAudioUrlRef.current);
      recordedAudioUrlRef.current = null;
      setRecordedAudioUrl(null);
    }
  }, []);

  // Filtered outbox notes
  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return notes.filter((note) => {
      if (noteFilter !== 'all' && note.status !== noteFilter) return false;
      if (!q) return true;
      return (
        note.title.toLowerCase().includes(q) ||
        note.polishedPrompt.toLowerCase().includes(q) ||
        note.rawText.toLowerCase().includes(q) ||
        note.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [notes, noteFilter, noteSearch]);

  const rawWordCount = useMemo(() => countWords(rawText), [rawText]);
  const polishedWordCount = useMemo(() => countWords(polishedPrompt), [polishedPrompt]);
  const isWebhookConfigured = Boolean(normalizeEndpointUrl(botConfig.endpointUrl));

  const activePresetChips =
    keywordTab === 'suggested'
      ? suggestedKeywords
      : KEYWORD_PRESETS[keywordTab];

  return (
    <div
      className={`of-tr-root ${className}`}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer?.files?.[0];
        if (file) {
          void handleFileImport(file);
        }
      }}
    >
      <style>{TRANSFORM_STYLES}</style>

      {/* Header */}
      <header className="of-tr-header">
        <div>
          <h1 className="of-tr-title">Transform &amp; T3 Notes</h1>
          <p className="of-tr-subtitle">
            Record or paste voice messages, pick focus keywords, polish into a structured prompt,
            and save or send directly to T3 note bot.
          </p>
        </div>

        <div className="of-tr-header-actions">
          <button
            type="button"
            className={`of-tr-btn ${showBotConfig ? 'is-active' : ''}`}
            aria-expanded={showBotConfig}
            onClick={() => setShowBotConfig((prev) => !prev)}
          >
            <span
              className={`of-tr-dot ${isWebhookConfigured ? 'is-connected' : 'is-local'}`}
              aria-hidden="true"
            />
            <IconBot />
            <span>T3 Bot Settings</span>
          </button>

          <button
            type="button"
            className="of-tr-btn"
            onClick={handleClearWorkspace}
            disabled={!rawText && !polishedPrompt && selectedKeywords.length === 0}
          >
            Clear Workspace
          </button>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`of-tr-toast of-tr-toast--${toast.kind}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            className="of-tr-toast-close"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      {/* Collapsible T3 Note Bot Settings */}
      {showBotConfig && (
        <section className="of-tr-card of-tr-config-panel" aria-label="T3 Note Bot settings">
          <div className="of-tr-card-head">
            <div>
              <h2 className="of-tr-card-title">
                <IconBot />
                <span>T3 Note Bot Connection</span>
              </h2>
              <p className="of-tr-card-desc">
                Configure an HTTP webhook for T3 note bot, or leave blank to save locally and copy
                formatted notes to clipboard.
              </p>
            </div>
            <span className="of-tr-pill">
              {isWebhookConfigured ? 'Webhook Ready' : 'Local Vault + Clipboard'}
            </span>
          </div>

          <div className="of-tr-config-grid">
            <label className="of-tr-field">
              <span className="of-tr-field-label">T3 Bot Webhook URL</span>
              <input
                type="url"
                className="of-tr-input"
                placeholder="https://your-t3-bot.example.com/notes"
                value={botConfig.endpointUrl}
                onChange={(e) => handleUpdateBotConfig({ endpointUrl: e.target.value })}
              />
            </label>

            <label className="of-tr-field">
              <span className="of-tr-field-label">Target Channel / Tag</span>
              <input
                type="text"
                className="of-tr-input"
                placeholder="#t3-notes"
                value={botConfig.channel}
                onChange={(e) => handleUpdateBotConfig({ channel: e.target.value })}
              />
            </label>

            <label className="of-tr-field">
              <span className="of-tr-field-label">Author Name</span>
              <input
                type="text"
                className="of-tr-input"
                placeholder="Open Flow User"
                value={botConfig.authorName}
                onChange={(e) => handleUpdateBotConfig({ authorName: e.target.value })}
              />
            </label>

            <label className="of-tr-field">
              <span className="of-tr-field-label">Bearer Token (optional)</span>
              <input
                type="password"
                className="of-tr-input"
                placeholder="Optional auth token"
                value={botConfig.apiToken}
                onChange={(e) => handleUpdateBotConfig({ apiToken: e.target.value })}
              />
            </label>
          </div>

          <label className="of-tr-checkbox-row">
            <input
              type="checkbox"
              checked={botConfig.autoIncludeRaw}
              onChange={(e) => handleUpdateBotConfig({ autoIncludeRaw: e.target.checked })}
            />
            <span>Include raw voice transcript alongside polished prompt in T3 bot payload</span>
          </label>
        </section>
      )}

      {/* Main 2-Column Studio */}
      <div className="of-tr-grid">
        {/* LEFT COLUMN: Voice Capture & Keywords */}
        <div className="of-tr-col">
          {/* Card 1: Record or Paste Voice Message */}
          <section className="of-tr-card" aria-label="Voice message input">
            <div className="of-tr-card-head">
              <div>
                <span className="of-tr-step-badge">Step 1</span>
                <h2 className="of-tr-card-title">Record or Paste Voice Message</h2>
              </div>

              <div className="of-tr-btn-group">
                <button
                  type="button"
                  className={`of-tr-btn ${isRecording ? 'of-tr-btn--recording' : 'of-tr-btn--primary'}`}
                  aria-pressed={isRecording}
                  onClick={handleToggleRecording}
                >
                  {isRecording ? <IconStop /> : <IconMic />}
                  <span>
                    {isRecording
                      ? `Stop (${formatDurationSeconds(recordingSeconds)})`
                      : 'Record Voice'}
                  </span>
                </button>
              </div>
            </div>

            {/* Live Waveform Strip when recording */}
            {isRecording && (
              <div className="of-tr-waveform-bar" role="status" aria-live="polite">
                <span className="of-tr-live-pill">
                  <span className="of-tr-live-dot" aria-hidden="true" />
                  Listening
                </span>
                <div className="of-tr-wave-bars" aria-hidden="true">
                  {waveformBars.map((bar, idx) => (
                    <span
                      key={idx}
                      className="of-tr-wave-col"
                      style={{ height: `${Math.round(bar * 22)}px` }}
                    />
                  ))}
                </div>
                <span className="of-tr-timer">{formatDurationSeconds(recordingSeconds)}</span>
              </div>
            )}

            {/* Quick Input Toolbar */}
            <div className="of-tr-toolbar">
              <button
                type="button"
                className="of-tr-btn of-tr-btn--sm"
                onClick={() => void handlePasteFromClipboard()}
              >
                <IconClipboard />
                <span>Paste</span>
              </button>

              {recentTranscripts.length > 0 && (
                <div className="of-tr-dropdown-wrap">
                  <button
                    type="button"
                    className={`of-tr-btn of-tr-btn--sm ${showHistoryPicker ? 'is-active' : ''}`}
                    aria-expanded={showHistoryPicker}
                    onClick={() => setShowHistoryPicker((prev) => !prev)}
                  >
                    Recent Dictations ({recentTranscripts.length})
                  </button>

                  {showHistoryPicker && (
                    <div className="of-tr-dropdown" role="menu">
                      {recentTranscripts.map((item) => {
                        const text = (item.formattedText || item.rawText || '').trim();
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className="of-tr-dropdown-item"
                            onClick={() => {
                              appendCapturedText(text);
                              setShowHistoryPicker(false);
                              showToast('info', 'Inserted recent dictation.');
                            }}
                          >
                            <span className="of-tr-dropdown-text">
                              {text.slice(0, 88)}
                              {text.length > 88 ? '…' : ''}
                            </span>
                            <span className="of-tr-dropdown-meta">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                className="of-tr-btn of-tr-btn--sm"
                onClick={() => {
                  setRawText(SAMPLE_VOICE_MESSAGE);
                  setIsDirtySincePolish(true);
                  setRecordNotice(null);
                }}
              >
                Load Sample
              </button>

              <label className="of-tr-inline-toggle">
                <input
                  type="checkbox"
                  checked={appendOnRecord}
                  onChange={(e) => setAppendOnRecord(e.target.checked)}
                />
                <span>Append</span>
              </label>

              {rawText && (
                <button
                  type="button"
                  className="of-tr-btn of-tr-btn--sm of-tr-btn--ghost"
                  onClick={() => {
                    setRawText('');
                    setInterimText('');
                    setIsDirtySincePolish(true);
                  }}
                >
                  Clear
                </button>
              )}
            </div>

            {recordNotice && (
              <div className="of-tr-notice" role="status">
                {recordNotice}
              </div>
            )}

            {recordedAudioUrl && (
              <div className="of-tr-audio-preview">
                <audio controls src={recordedAudioUrl} className="of-tr-audio-player" />
              </div>
            )}

            <label className="of-tr-sr-only" htmlFor={rawInputId}>
              Raw voice message transcript
            </label>
            <textarea
              id={rawInputId}
              className="of-tr-textarea"
              placeholder="Click Record Voice to speak, paste a voice note transcript here, or drop a .txt / .md file…"
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setIsDirtySincePolish(true);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void runPolish();
                }
              }}
            />

            {interimText.trim() && (
              <div className="of-tr-interim" aria-live="polite">
                <strong>Live:</strong> {interimText}
              </div>
            )}

            <div className="of-tr-meta-row">
              <span>
                {rawWordCount} {rawWordCount === 1 ? 'word' : 'words'} · {rawText.length} chars
              </span>
              <span>Tip: Press ⌘Enter to polish</span>
            </div>
          </section>

          {/* Card 2: Pick Keywords */}
          <section className="of-tr-card" aria-label="Pick focus keywords">
            <div className="of-tr-card-head">
              <div>
                <span className="of-tr-step-badge">Step 2</span>
                <h2 className="of-tr-card-title">Pick Keywords</h2>
                <p className="of-tr-card-desc">
                  Choose keywords extracted from your message or add your own to steer the prompt.
                </p>
              </div>
              {selectedKeywords.length > 0 && (
                <button
                  type="button"
                  className="of-tr-btn of-tr-btn--sm of-tr-btn--ghost"
                  onClick={() => {
                    setSelectedKeywords([]);
                    setIsDirtySincePolish(true);
                  }}
                >
                  Clear ({selectedKeywords.length})
                </button>
              )}
            </div>

            {/* Selected Keywords Tray */}
            <div className="of-tr-selected-tray" aria-label="Selected keywords">
              {selectedKeywords.length === 0 ? (
                <span className="of-tr-muted">
                  No keywords selected yet — click any chip below or type your own.
                </span>
              ) : (
                selectedKeywords.map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    className="of-tr-chip is-selected"
                    onClick={() => toggleKeyword(kw)}
                    aria-label={`Remove keyword ${kw}`}
                  >
                    <span>{kw}</span>
                    <span className="of-tr-chip-x" aria-hidden="true">×</span>
                  </button>
                ))
              )}
            </div>

            {/* Custom Keyword Input */}
            <div className="of-tr-keyword-add-row">
              <label className="of-tr-sr-only" htmlFor={keywordInputId}>
                Add custom keyword
              </label>
              <input
                id={keywordInputId}
                type="text"
                className="of-tr-input"
                placeholder="Add custom keyword (e.g. OAuth, Sprint 14, P0)…"
                value={customKeywordInput}
                onChange={(e) => setCustomKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    handleAddCustomKeyword();
                  }
                }}
              />
              <button
                type="button"
                className="of-tr-btn"
                onClick={handleAddCustomKeyword}
                disabled={!customKeywordInput.trim()}
              >
                Add
              </button>
            </div>

            {/* Keyword Category Tabs */}
            <div className="of-tr-tabs" role="tablist" aria-label="Keyword categories">
              {(
                [
                  { id: 'suggested', label: `Suggested (${suggestedKeywords.length})` },
                  { id: 'action', label: 'Action' },
                  { id: 'format', label: 'Format' },
                  { id: 'context', label: 'Context' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={keywordTab === tab.id}
                  className={`of-tr-tab ${keywordTab === tab.id ? 'is-active' : ''}`}
                  onClick={() => setKeywordTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Keyword Chip Cloud */}
            <div className="of-tr-chip-cloud">
              {activePresetChips.length === 0 ? (
                <span className="of-tr-muted">
                  Type or record a voice message to auto-extract suggested keywords.
                </span>
              ) : (
                activePresetChips.map((chip) => {
                  const active = selectedKeywordSet.has(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      className={`of-tr-chip ${active ? 'is-picked' : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleKeyword(chip)}
                    >
                      <span>{active ? '✓' : '+'}</span>
                      <span>{chip}</span>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Polish into Structured Prompt & Send to T3 Note Bot */}
        <div className="of-tr-col">
          <section className="of-tr-card of-tr-card--output" aria-label="Prompt polishing workspace">
            <div className="of-tr-card-head">
              <div>
                <span className="of-tr-step-badge">Step 3</span>
                <h2 className="of-tr-card-title">Polish into Structured Prompt</h2>
              </div>

              <button
                type="button"
                className="of-tr-btn of-tr-btn--primary"
                onClick={() => void runPolish()}
                disabled={isPolishing || !rawText.trim()}
              >
                <IconSparkle />
                <span>{isPolishing ? 'Polishing…' : 'Polish Prompt'}</span>
              </button>
            </div>

            {/* Format, Tone & Engine Controls */}
            <div className="of-tr-controls-row">
              <label className="of-tr-select-wrap">
                <span className="of-tr-field-label">Structure</span>
                <select
                  className="of-tr-select"
                  value={promptFormat}
                  onChange={(e) => {
                    const nextFormat = e.target.value as TransformPromptFormat;
                    setPromptFormat(nextFormat);
                    if (rawText.trim() && polishedPrompt.trim()) {
                      void runPolish({ format: nextFormat });
                    } else {
                      setIsDirtySincePolish(true);
                    }
                  }}
                >
                  {FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="of-tr-select-wrap">
                <span className="of-tr-field-label">Tone</span>
                <select
                  className="of-tr-select"
                  value={tone}
                  onChange={(e) => {
                    const nextTone = e.target.value as TransformTone;
                    setTone(nextTone);
                    if (rawText.trim() && polishedPrompt.trim()) {
                      void runPolish({ tone: nextTone });
                    } else {
                      setIsDirtySincePolish(true);
                    }
                  }}
                >
                  {TONE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="of-tr-select-wrap">
                <span className="of-tr-field-label">Engine</span>
                <div className="of-tr-segmented" role="group" aria-label="Polishing engine">
                  <button
                    type="button"
                    className={`of-tr-seg-btn ${polishMode === 'local' ? 'is-active' : ''}`}
                    onClick={() => setPolishMode('local')}
                  >
                    Smart Local
                  </button>
                  <button
                    type="button"
                    className={`of-tr-seg-btn ${polishMode === 'ai' ? 'is-active' : ''}`}
                    onClick={() => setPolishMode('ai')}
                  >
                    AI Polish
                  </button>
                </div>
              </div>
            </div>

            <div className="of-tr-guide-toggle-row">
              <button
                type="button"
                className="of-tr-link-btn"
                aria-expanded={showCustomGuide}
                onClick={() => setShowCustomGuide((prev) => !prev)}
              >
                {showCustomGuide ? 'Hide extra guidance' : '+ Add extra guidance'}
              </button>

              {polishedPrompt && (
                <span className="of-tr-engine-badge">
                  {lastProviderLabel}
                  {isDirtySincePolish ? ' · Out of sync (click Polish)' : ''}
                </span>
              )}
            </div>

            {showCustomGuide && (
              <div className="of-tr-field">
                <label className="of-tr-sr-only" htmlFor={customGuideId}>
                  Additional polishing guidance
                </label>
                <input
                  id={customGuideId}
                  type="text"
                  className="of-tr-input"
                  placeholder="Optional guidance (e.g. Highlight migration risks, keep under 150 words)"
                  value={customInstruction}
                  onChange={(e) => {
                    setCustomInstruction(e.target.value);
                    setIsDirtySincePolish(true);
                  }}
                />
              </div>
            )}

            {/* Prompt Title & Edit/Preview Switcher */}
            <div className="of-tr-title-row">
              <label className="of-tr-sr-only" htmlFor={titleInputId}>
                Note or prompt title
              </label>
              <input
                id={titleInputId}
                type="text"
                className="of-tr-input of-tr-input--title"
                placeholder="Prompt / T3 Note Title…"
                value={promptTitle}
                onChange={(e) => setPromptTitle(e.target.value)}
              />

              <div className="of-tr-segmented" role="group" aria-label="Prompt editor mode">
                <button
                  type="button"
                  className={`of-tr-seg-btn ${outputMode === 'edit' ? 'is-active' : ''}`}
                  onClick={() => setOutputMode('edit')}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={`of-tr-seg-btn ${outputMode === 'preview' ? 'is-active' : ''}`}
                  onClick={() => setOutputMode('preview')}
                >
                  Preview
                </button>
              </div>
            </div>

            {outputMode === 'edit' ? (
              <textarea
                aria-label="Polished structured prompt"
                className="of-tr-textarea of-tr-textarea--output"
                placeholder="Your polished structured prompt will appear here. Click Polish Prompt after recording or pasting a voice message."
                value={polishedPrompt}
                onChange={(e) => setPolishedPrompt(e.target.value)}
              />
            ) : (
              <div className="of-tr-preview-box" aria-label="Structured prompt preview">
                {polishedPrompt.trim() ? (
                  polishedPrompt.split('\n').map((line, index) => {
                    if (line.startsWith('# ')) {
                      return <h3 key={index} className="of-tr-md-h1">{line.slice(2)}</h3>;
                    }
                    if (line.startsWith('## ')) {
                      return <h4 key={index} className="of-tr-md-h2">{line.slice(3)}</h4>;
                    }
                    if (line.startsWith('- [ ] ')) {
                      return (
                        <div key={index} className="of-tr-md-check">
                          <span aria-hidden="true">☐</span>
                          <span>{line.slice(6)}</span>
                        </div>
                      );
                    }
                    if (line.startsWith('- ')) {
                      return <div key={index} className="of-tr-md-li">• {line.slice(2)}</div>;
                    }
                    if (!line.trim()) {
                      return <div key={index} className="of-tr-md-gap" />;
                    }
                    return <p key={index} className="of-tr-md-p">{line}</p>;
                  })
                ) : (
                  <p className="of-tr-muted">No polished prompt yet.</p>
                )}
              </div>
            )}

            {/* Output Utility Row */}
            <div className="of-tr-meta-row">
              <span>
                {polishedWordCount} {polishedWordCount === 1 ? 'word' : 'words'}
              </span>

              <div className="of-tr-btn-group">
                <button
                  type="button"
                  className="of-tr-btn of-tr-btn--sm"
                  onClick={() => void handleCopyPrompt()}
                  disabled={!polishedPrompt.trim()}
                >
                  <IconCopy />
                  <span>Copy</span>
                </button>

                {hasBridgeInject && (
                  <button
                    type="button"
                    className="of-tr-btn of-tr-btn--sm"
                    onClick={() => void handleInjectToActiveApp()}
                    disabled={!polishedPrompt.trim()}
                  >
                    Paste to App
                  </button>
                )}

                <button
                  type="button"
                  className="of-tr-btn of-tr-btn--sm"
                  onClick={handleExportMarkdown}
                  disabled={!polishedPrompt.trim()}
                >
                  <IconDownload />
                  <span>.md</span>
                </button>
              </div>
            </div>

            {/* Step 4: Save & Send to T3 Note Bot */}
            <div className="of-tr-bot-bar">
              <div className="of-tr-bot-target">
                <span className="of-tr-step-badge">Step 4</span>
                <div>
                  <div className="of-tr-bot-title">T3 Note Bot</div>
                  <div className="of-tr-bot-sub">
                    Target: <strong>{botConfig.channel || '#t3-notes'}</strong> ·{' '}
                    {isWebhookConfigured ? 'Webhook active' : 'Saves to vault + copies note'}
                  </div>
                </div>
              </div>

              <div className="of-tr-btn-group">
                <button
                  type="button"
                  className="of-tr-btn"
                  onClick={() => void handleSaveNote(false)}
                  disabled={(!rawText.trim() && !polishedPrompt.trim()) || isPolishing}
                >
                  <IconBookmark />
                  <span>{activeNoteId ? 'Update Note' : 'Save Note'}</span>
                </button>

                <button
                  type="button"
                  className="of-tr-btn of-tr-btn--primary"
                  onClick={() => void handleSendToBot()}
                  disabled={
                    (!rawText.trim() && !polishedPrompt.trim()) || isSendingToBot || isPolishing
                  }
                >
                  <IconSend />
                  <span>{isSendingToBot ? 'Sending…' : 'Send to T3 Note Bot'}</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Saved & Sent T3 Notes Outbox */}
      <section className="of-tr-card of-tr-outbox" aria-label="Saved and sent T3 notes">
        <div className="of-tr-card-head">
          <div>
            <h2 className="of-tr-card-title">T3 Notes Vault &amp; Outbox ({notes.length})</h2>
            <p className="of-tr-card-desc">
              Review saved prompts, copy formatted notes, or retry sending to T3 note bot.
            </p>
          </div>

          <div className="of-tr-outbox-controls">
            <input
              type="search"
              className="of-tr-input of-tr-search"
              placeholder="Search notes or keywords…"
              aria-label="Search T3 notes"
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
            />

            <div className="of-tr-segmented" role="group" aria-label="Filter T3 notes by status">
              {(['all', 'sent', 'saved', 'failed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`of-tr-seg-btn ${noteFilter === status ? 'is-active' : ''}`}
                  onClick={() => setNoteFilter(status)}
                >
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="of-tr-empty">
            {notes.length === 0
              ? 'No T3 notes yet. Polish a voice message above and click Save Note or Send to T3 Note Bot.'
              : 'No T3 notes match your current search or filter.'}
          </div>
        ) : (
          <div className="of-tr-notes-list">
            {filteredNotes.map((note) => (
              <article
                key={note.id}
                className={`of-tr-note-item ${activeNoteId === note.id ? 'is-active' : ''}`}
              >
                <div className="of-tr-note-top">
                  <div className="of-tr-note-heading">
                    <h3 className="of-tr-note-title">{note.title}</h3>
                    <span className={`of-tr-status of-tr-status--${note.status}`}>
                      {note.status === 'sent'
                        ? 'Sent to T3'
                        : note.status === 'failed'
                          ? 'Send Failed'
                          : 'Saved'}
                    </span>
                    <span className="of-tr-note-channel">{note.channel}</span>
                  </div>

                  <span className="of-tr-note-time">{formatRelativeTime(note.updatedAt)}</span>
                </div>

                {note.keywords.length > 0 && (
                  <div className="of-tr-note-tags">
                    {note.keywords.slice(0, 8).map((kw) => (
                      <span key={kw} className="of-tr-mini-tag">
                        {kw}
                      </span>
                    ))}
                    {note.keywords.length > 8 && (
                      <span className="of-tr-mini-tag">+{note.keywords.length - 8}</span>
                    )}
                  </div>
                )}

                <p className="of-tr-note-snippet">
                  {note.polishedPrompt.replace(/\s+/g, ' ').slice(0, 190)}
                  {note.polishedPrompt.length > 190 ? '…' : ''}
                </p>

                {note.errorMessage && (
                  <p className="of-tr-note-error">{note.errorMessage}</p>
                )}

                <div className="of-tr-note-actions">
                  <button
                    type="button"
                    className="of-tr-btn of-tr-btn--sm"
                    onClick={() => handleLoadNoteIntoEditor(note)}
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    className="of-tr-btn of-tr-btn--sm"
                    onClick={() => {
                      void copyTextToClipboard(formatT3NoteMarkdown(note)).then((ok) => {
                        showToast(ok ? 'success' : 'error', ok ? 'Copied T3 note.' : 'Copy failed.');
                      });
                    }}
                  >
                    Copy
                  </button>
                  {(note.status === 'failed' || note.status === 'saved') && (
                    <button
                      type="button"
                      className="of-tr-btn of-tr-btn--sm of-tr-btn--primary"
                      disabled={isSendingToBot}
                      onClick={() => void deliverNoteToT3Bot(note)}
                    >
                      {note.status === 'failed' ? 'Retry Send' : 'Send to T3'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="of-tr-btn of-tr-btn--sm of-tr-btn--ghost"
                    aria-label={`Delete note ${note.title}`}
                    onClick={() => handleDeleteNote(note.id)}
                  >
                    <IconTrash />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* ==========================================================================
   Scoped Styles (Follows Hub Light & Dark Palette Tokens)
   ========================================================================== */

const TRANSFORM_STYLES = `
.of-tr-root {
  --tr-bg: var(--hub-bg-canvas, #f7f7fa);
  --tr-surface: var(--hub-bg-surface, #ffffff);
  --tr-surface-subtle: var(--hub-bg-surface-subtle, #f4f4f7);
  --tr-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  --tr-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.15));
  --tr-text: var(--hub-text-primary, #141418);
  --tr-text-muted: var(--hub-text-secondary, #5c5c66);
  --tr-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --tr-accent: var(--hub-accent, #007aff);
  --tr-accent-hover: var(--hub-accent-hover, #0066dc);
  --tr-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --tr-accent-fg: var(--hub-accent-fg, #ffffff);
  --tr-success: var(--hub-status-ready, #188038);
  --tr-success-bg: rgba(40, 205, 65, 0.13);
  --tr-danger: var(--hub-danger, #dc2626);
  --tr-danger-bg: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --tr-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.05));

  color: var(--tr-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  user-select: text;
}

@media (prefers-color-scheme: dark) {
  .of-tr-root {
    --tr-bg: var(--hub-bg-canvas, #131316);
    --tr-surface: var(--hub-bg-surface, #1b1b1f);
    --tr-surface-subtle: var(--hub-bg-surface-subtle, #222227);
    --tr-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.09));
    --tr-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --tr-text: var(--hub-text-primary, #f5f5f7);
    --tr-text-muted: var(--hub-text-secondary, #a1a1aa);
    --tr-text-tertiary: var(--hub-text-tertiary, #71717a);
    --tr-accent: var(--hub-accent, #0a84ff);
    --tr-accent-hover: var(--hub-accent-hover, #3399ff);
    --tr-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --tr-success: var(--hub-status-ready, #30d158);
    --tr-success-bg: rgba(48, 209, 88, 0.16);
    --tr-danger: var(--hub-danger, #ff453a);
    --tr-danger-bg: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
  }
}

[data-theme="light"] .of-tr-root {
  --tr-bg: var(--hub-bg-canvas, #f7f7fa);
  --tr-surface: var(--hub-bg-surface, #ffffff);
  --tr-surface-subtle: var(--hub-bg-surface-subtle, #f4f4f7);
  --tr-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  --tr-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.15));
  --tr-text: var(--hub-text-primary, #141418);
  --tr-text-muted: var(--hub-text-secondary, #5c5c66);
}

[data-theme="dark"] .of-tr-root {
  --tr-bg: var(--hub-bg-canvas, #131316);
  --tr-surface: var(--hub-bg-surface, #1b1b1f);
  --tr-surface-subtle: var(--hub-bg-surface-subtle, #222227);
  --tr-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.09));
  --tr-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --tr-text: var(--hub-text-primary, #f5f5f7);
  --tr-text-muted: var(--hub-text-secondary, #a1a1aa);
}

.of-tr-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-tr-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.2;
}

.of-tr-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--tr-text-muted);
  max-width: 640px;
}

.of-tr-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-tr-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: 16px;
  align-items: stretch;
}

@media (max-width: 880px) {
  .of-tr-grid {
    grid-template-columns: 1fr;
  }
}

.of-tr-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.of-tr-card {
  background: var(--tr-surface);
  border: 1px solid var(--tr-border);
  border-radius: 14px;
  padding: 16px 18px;
  box-shadow: var(--tr-shadow);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.of-tr-card--output {
  flex: 1;
}

.of-tr-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-tr-step-badge {
  display: inline-block;
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--tr-accent);
  background: var(--tr-accent-soft);
  padding: 2px 7px;
  border-radius: 999px;
  margin-bottom: 4px;
}

.of-tr-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  letter-spacing: -0.015em;
  display: flex;
  align-items: center;
  gap: 7px;
}

.of-tr-card-desc {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--tr-text-muted);
}

.of-tr-btn-group {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-tr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 560;
  font-family: inherit;
  border: 1px solid var(--tr-border-strong);
  background: var(--tr-surface);
  color: var(--tr-text);
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-tr-btn:hover:not(:disabled) {
  background: var(--tr-surface-subtle);
}

.of-tr-btn:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}

.of-tr-btn.is-active {
  border-color: var(--tr-accent);
  background: var(--tr-accent-soft);
  color: var(--tr-accent);
}

.of-tr-btn--sm {
  padding: 5px 9px;
  font-size: 12px;
  border-radius: 7.5px;
}

.of-tr-btn--ghost {
  border-color: transparent;
  background: transparent;
  color: var(--tr-text-muted);
}

.of-tr-btn--ghost:hover:not(:disabled) {
  color: var(--tr-text);
  background: var(--tr-surface-subtle);
}

.of-tr-btn--primary {
  background: var(--tr-accent);
  color: var(--tr-accent-fg);
  border-color: transparent;
}

.of-tr-btn--primary:hover:not(:disabled) {
  background: var(--tr-accent-hover);
}

.of-tr-btn--recording {
  background: var(--tr-danger);
  color: #ffffff;
  border-color: transparent;
}

.of-tr-btn--recording:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--tr-danger);
}

.of-tr-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
}

.of-tr-dot.is-connected {
  background: var(--tr-success);
}

.of-tr-dot.is-local {
  background: var(--tr-text-tertiary);
}

.of-tr-pill {
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--tr-surface-subtle);
  border: 1px solid var(--tr-border);
  color: var(--tr-text-muted);
}

.of-tr-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 12.5px;
  font-weight: 500;
  border: 1px solid var(--tr-border);
}

.of-tr-toast--success {
  background: var(--tr-success-bg);
  color: var(--tr-success);
}

.of-tr-toast--error {
  background: var(--tr-danger-bg);
  color: var(--tr-danger);
}

.of-tr-toast--info {
  background: var(--tr-accent-soft);
  color: var(--tr-accent);
}

.of-tr-toast-close {
  border: none;
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.of-tr-waveform-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--tr-danger-bg);
  border: 1px solid rgba(255, 59, 48, 0.2);
}

.of-tr-live-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 650;
  color: var(--tr-danger);
}

.of-tr-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--tr-danger);
  animation: of-tr-pulse 1.1s ease-in-out infinite;
}

@keyframes of-tr-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.8); }
}

.of-tr-wave-bars {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 24px;
  flex: 1;
  justify-content: center;
}

.of-tr-wave-col {
  width: 3px;
  min-height: 4px;
  border-radius: 999px;
  background: var(--tr-danger);
  transition: height 120ms ease;
}

.of-tr-timer {
  font-family: var(--hub-font-mono, monospace);
  font-size: 12px;
  font-weight: 600;
  color: var(--tr-danger);
}

.of-tr-toolbar {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-tr-inline-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--tr-text-muted);
  margin-left: auto;
  cursor: pointer;
}

.of-tr-dropdown-wrap {
  position: relative;
}

.of-tr-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  width: 300px;
  max-height: 240px;
  overflow-y: auto;
  background: var(--tr-surface);
  border: 1px solid var(--tr-border-strong);
  border-radius: 10px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.16);
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.of-tr-dropdown-item {
  text-align: left;
  border: none;
  background: transparent;
  color: var(--tr-text);
  padding: 7px 9px;
  border-radius: 7px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.of-tr-dropdown-item:hover {
  background: var(--tr-surface-subtle);
}

.of-tr-dropdown-text {
  font-size: 12px;
  line-height: 1.35;
}

.of-tr-dropdown-meta {
  font-size: 11px;
  color: var(--tr-text-tertiary);
}

.of-tr-notice {
  padding: 8px 11px;
  border-radius: 8px;
  font-size: 12px;
  background: var(--tr-surface-subtle);
  color: var(--tr-text-muted);
  border: 1px solid var(--tr-border);
}

.of-tr-audio-preview {
  display: flex;
  align-items: center;
}

.of-tr-audio-player {
  width: 100%;
  height: 34px;
}

.of-tr-textarea {
  width: 100%;
  min-height: 148px;
  resize: vertical;
  border-radius: 10px;
  border: 1px solid var(--tr-border-strong);
  background: var(--tr-surface-subtle);
  color: var(--tr-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.5;
  padding: 10px 12px;
  box-sizing: border-box;
}

.of-tr-textarea--output {
  min-height: 250px;
  flex: 1;
  font-family: var(--hub-font-mono, ui-monospace, monospace);
  font-size: 12.5px;
  line-height: 1.55;
}

.of-tr-textarea:focus,
.of-tr-input:focus,
.of-tr-select:focus {
  outline: 2px solid var(--tr-accent);
  outline-offset: 1px;
}

.of-tr-interim {
  font-size: 12.5px;
  color: var(--tr-accent);
  background: var(--tr-accent-soft);
  padding: 7px 10px;
  border-radius: 8px;
}

.of-tr-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--tr-text-tertiary);
}

.of-tr-selected-tray {
  min-height: 38px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--tr-surface-subtle);
  border: 1px dashed var(--tr-border-strong);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.of-tr-muted {
  margin: 0;
  font-size: 12px;
  color: var(--tr-text-tertiary);
}

.of-tr-keyword-add-row {
  display: flex;
  gap: 8px;
}

.of-tr-input,
.of-tr-select {
  width: 100%;
  border-radius: 8px;
  border: 1px solid var(--tr-border-strong);
  background: var(--tr-surface-subtle);
  color: var(--tr-text);
  font-family: inherit;
  font-size: 12.5px;
  padding: 7px 10px;
  box-sizing: border-box;
}

.of-tr-input--title {
  font-weight: 600;
  font-size: 13px;
}

.of-tr-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--tr-border);
  padding-bottom: 6px;
  flex-wrap: wrap;
}

.of-tr-tab {
  border: none;
  background: transparent;
  color: var(--tr-text-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 560;
  padding: 5px 9px;
  border-radius: 7px;
  cursor: pointer;
}

.of-tr-tab:hover {
  background: var(--tr-surface-subtle);
  color: var(--tr-text);
}

.of-tr-tab.is-active {
  background: var(--tr-accent-soft);
  color: var(--tr-accent);
}

.of-tr-chip-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.of-tr-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 540;
  font-family: inherit;
  border: 1px solid var(--tr-border-strong);
  background: var(--tr-surface);
  color: var(--tr-text);
  cursor: pointer;
  transition: all 120ms ease;
}

.of-tr-chip:hover {
  border-color: var(--tr-accent);
}

.of-tr-chip.is-selected,
.of-tr-chip.is-picked {
  background: var(--tr-accent);
  color: var(--tr-accent-fg);
  border-color: transparent;
}

.of-tr-chip-x {
  font-size: 14px;
  line-height: 1;
  opacity: 0.85;
}

.of-tr-controls-row {
  display: grid;
  grid-template-columns: 1fr 0.8fr auto;
  gap: 10px;
  align-items: end;
}

@media (max-width: 600px) {
  .of-tr-controls-row {
    grid-template-columns: 1fr;
  }
}

.of-tr-select-wrap,
.of-tr-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.of-tr-field-label {
  font-size: 11.5px;
  font-weight: 560;
  color: var(--tr-text-muted);
}

.of-tr-segmented {
  display: inline-flex;
  padding: 2px;
  border-radius: 8px;
  background: var(--tr-surface-subtle);
  border: 1px solid var(--tr-border);
}

.of-tr-seg-btn {
  border: none;
  background: transparent;
  color: var(--tr-text-muted);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 560;
  padding: 5px 9px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}

.of-tr-seg-btn.is-active {
  background: var(--tr-surface);
  color: var(--tr-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.of-tr-guide-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.of-tr-link-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--tr-accent);
  font-family: inherit;
  font-size: 12px;
  font-weight: 560;
  cursor: pointer;
}

.of-tr-engine-badge {
  font-size: 11.5px;
  color: var(--tr-text-tertiary);
}

.of-tr-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-tr-preview-box {
  min-height: 250px;
  flex: 1;
  overflow-y: auto;
  border-radius: 10px;
  border: 1px solid var(--tr-border);
  background: var(--tr-surface-subtle);
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.5;
}

.of-tr-md-h1 {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 700;
}

.of-tr-md-h2 {
  margin: 10px 0 4px;
  font-size: 13.5px;
  font-weight: 650;
  color: var(--tr-accent);
}

.of-tr-md-p {
  margin: 2px 0;
}

.of-tr-md-li,
.of-tr-md-check {
  margin: 2px 0;
  padding-left: 8px;
  display: flex;
  gap: 6px;
}

.of-tr-md-gap {
  height: 6px;
}

.of-tr-bot-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 11px 13px;
  border-radius: 11px;
  background: var(--tr-surface-subtle);
  border: 1px solid var(--tr-border);
}

.of-tr-bot-target {
  display: flex;
  align-items: center;
  gap: 10px;
}

.of-tr-bot-title {
  font-size: 13px;
  font-weight: 650;
}

.of-tr-bot-sub {
  font-size: 11.5px;
  color: var(--tr-text-muted);
}

.of-tr-config-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 680px) {
  .of-tr-config-grid {
    grid-template-columns: 1fr;
  }
}

.of-tr-checkbox-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--tr-text-muted);
  cursor: pointer;
}

.of-tr-outbox-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-tr-search {
  width: 210px;
}

.of-tr-empty {
  padding: 20px;
  text-align: center;
  font-size: 12.5px;
  color: var(--tr-text-tertiary);
  background: var(--tr-surface-subtle);
  border-radius: 10px;
}

.of-tr-notes-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 10px;
}

.of-tr-note-item {
  border: 1px solid var(--tr-border);
  border-radius: 11px;
  padding: 12px 14px;
  background: var(--tr-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-tr-note-item.is-active {
  border-color: var(--tr-accent);
}

.of-tr-note-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.of-tr-note-heading {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-tr-note-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
}

.of-tr-status {
  font-size: 10.5px;
  font-weight: 650;
  padding: 2px 7px;
  border-radius: 999px;
}

.of-tr-status--sent {
  background: var(--tr-success-bg);
  color: var(--tr-success);
}

.of-tr-status--saved {
  background: var(--tr-accent-soft);
  color: var(--tr-accent);
}

.of-tr-status--failed {
  background: var(--tr-danger-bg);
  color: var(--tr-danger);
}

.of-tr-note-channel {
  font-size: 11px;
  color: var(--tr-text-tertiary);
}

.of-tr-note-time {
  font-size: 11px;
  color: var(--tr-text-tertiary);
  white-space: nowrap;
}

.of-tr-note-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.of-tr-mini-tag {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--tr-surface);
  border: 1px solid var(--tr-border);
  color: var(--tr-text-muted);
}

.of-tr-note-snippet {
  margin: 0;
  font-size: 12px;
  color: var(--tr-text-muted);
  line-height: 1.4;
}

.of-tr-note-error {
  margin: 0;
  font-size: 11.5px;
  color: var(--tr-danger);
}

.of-tr-note-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: auto;
}

.of-tr-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
`;

export default TransformView;
