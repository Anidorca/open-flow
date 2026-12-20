import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeywordRule, Settings } from '../../../shared/types';

/* ==========================================================================
   Public Types & Contracts (preserved for full compatibility)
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
  initialRawText?: string;
  initialKeywords?: string[];
  initialFormat?: TransformPromptFormat;
  initialNotes?: T3NoteRecord[];
  initialBotConfig?: Partial<T3NoteBotConfig>;
  onPolish?: (
    input: PolishVoiceInput,
  ) => Promise<string | Partial<PolishVoiceResult>> | string | Partial<PolishVoiceResult>;
  onSaveNote?: (note: T3NoteRecord) => Promise<T3NoteRecord | void> | T3NoteRecord | void;
  onSendToT3NoteBot?: (
    payload: T3NotePayload,
    note: T3NoteRecord,
  ) => Promise<T3SendResult | boolean | void> | T3SendResult | boolean | void;
  onStartRecording?: () => Promise<void> | void;
  onStopRecording?: () => Promise<string | void> | string | void;
  className?: string;
}

/* ==========================================================================
   Keyword Card Model (Built-in + Custom User Keywords)
   ========================================================================== */

interface SimpleKeywordRule {
  id: string;
  trigger: string;
  instruction: string;
  exampleInput: string;
  kind: 'email' | 'coding-prompt' | 'bullet-points' | 't3-note' | 'custom';
  builtIn: boolean;
}

interface KeywordTransformOutcome {
  matchedRule: SimpleKeywordRule | null;
  matchedText: string;
  matchStart: number;
  matchEnd: number;
  cleanedBody: string;
  finalPrompt: string;
  title: string;
  format: TransformPromptFormat;
}

const BUILTIN_KEYWORD_RULES: readonly SimpleKeywordRule[] = [
  {
    id: 'kw-email',
    trigger: 'email',
    instruction: 'Turns your voice into a polite email with greeting & sign-off',
    exampleInput: 'email tell Sarah Friday at 4 works great for our call',
    kind: 'email',
    builtIn: true,
  },
  {
    id: 'kw-coding-prompt',
    trigger: 'coding prompt',
    instruction: 'Turns rough ideas into a clear, step-by-step AI coding prompt',
    exampleInput: 'coding prompt build a dark login page with email and magic link',
    kind: 'coding-prompt',
    builtIn: true,
  },
  {
    id: 'kw-bullet-points',
    trigger: 'bullet points',
    instruction: 'Organizes your words into a crisp checklist',
    exampleInput: 'bullet points pick my mic, record calls automatically, and keep the app simple',
    kind: 'bullet-points',
    builtIn: true,
  },
  {
    id: 'kw-t3-note',
    trigger: 't3 note',
    instruction: 'Polishes your thought and saves it straight to your T3 Note Bot',
    exampleInput: 't3 note check why oauth login retries twice before Friday release',
    kind: 't3-note',
    builtIn: true,
  },
];

/* ==========================================================================
   Internal Bridge & Speech Types
   ========================================================================== */

interface SpeechRecognitionAltLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAltLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface TransformPreloadBridge {
  isWebShim?: boolean;
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  on?: (channel: string, cb: (payload: unknown) => void) => (() => void) | void;
  dictation?: {
    start?: (options?: { mode?: string }) => Promise<void>;
    stop?: () => Promise<unknown>;
    cancel?: () => Promise<void>;
  };
  settings?: {
    get?: () => Promise<unknown>;
  };
  keywordRules?: {
    list?: () => Promise<KeywordRule[]>;
    add?: (input: Record<string, unknown>) => Promise<KeywordRule>;
    delete?: (id: string) => Promise<boolean>;
  };
  t3?: {
    sendNote?: (payload: Record<string, unknown>) => Promise<unknown>;
  };
  events?: {
    onStateChanged?: (
      cb: (state: { status?: string; isRecording?: boolean }) => void,
    ) => (() => void) | void;
    onRecordingStop?: (cb: (payload: unknown) => void) => (() => void) | void;
    onPartialTranscript?: (cb: (update: { text?: string }) => void) => (() => void) | void;
    onTranscriptCreated?: (cb: (item: { formattedText?: string; rawText?: string }) => void) => (() => void) | void;
  };
}

interface BridgeWindowLike {
  openflow?: TransformPreloadBridge;
  openFlow?: TransformPreloadBridge;
  electronAPI?: TransformPreloadBridge;
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

/* ==========================================================================
   Constants & Pure Helpers
   ========================================================================== */

const NOTES_STORAGE_KEY = 'open-flow:t3-notes:v1';
const CUSTOM_KEYWORDS_STORAGE_KEY = 'open-flow:transform-keywords:v1';
const MAX_KEYWORDS = 24;
const MAX_KEYWORD_LENGTH = 44;
const MAX_STORED_NOTES = 100;

const DEFAULT_BOT_CONFIG: T3NoteBotConfig = {
  endpointUrl: '',
  apiToken: '',
  channel: '#t3-notes',
  authorName: '',
  autoIncludeRaw: true,
};

const DEFAULT_LIVE_SAMPLE =
  'coding prompt build a dark login page with email and magic link';

const STOP_WORDS = new Set<string>([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from', 'has', 'have', 'he',
  'i', 'in', 'is', 'it', 'just', 'like', 'me', 'my', 'of', 'on', 'or', 'our', 'so', 'that',
  'the', 'this', 'to', 'uh', 'um', 'we', 'with', 'you', 'your',
]);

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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeKeyword(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_KEYWORD_LENGTH);
}

export function cleanVoiceTranscript(rawText: string): string {
  if (!rawText || !rawText.trim()) return '';
  const normalizedLines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const cleanedLines = normalizedLines
    .map((line) => {
      let next = line.trim();
      if (!next) return '';
      next = next
        .replace(/\b(um+|uh+|er+|ah+|hmm+)\b[,\s]*/gi, ' ')
        .replace(/(?:^|[,\s])(you know|i mean|sort of|kind of|basically|literally)(?:[,\s]|$)/gi, ' ')
        .replace(/\b([a-zA-Z]{2,})\s+\1\b/gi, '$1')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/([,.;:!?])([^\s\d"'”’)\]])/g, '$1 $2')
        .replace(/,\s*([.!?])/g, '$1')
        .replace(/^[,\s]+/, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (!next) return '';
      next = next.replace(/(^|[.!?]\s+)([a-z])/g, (_m, prefix: string, ch: string) => {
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

export function extractKeywordSuggestions(
  rawText: string,
  dictionaryTerms: readonly string[] = [],
  maxCount = 12,
): string[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];
  const scores = new Map<string, { label: string; score: number }>();
  const bump = (label: string, points: number) => {
    const clean = normalizeKeyword(label);
    if (!clean || clean.length < 2) return;
    const key = clean.toLowerCase();
    if (STOP_WORDS.has(key)) return;
    const prev = scores.get(key);
    if (prev) prev.score += points;
    else scores.set(key, { label: clean, score: points });
  };
  const lower = trimmed.toLowerCase();
  for (const term of dictionaryTerms) {
    const cleanTerm = normalizeKeyword(term);
    if (cleanTerm.length >= 2 && lower.includes(cleanTerm.toLowerCase())) bump(cleanTerm, 6);
  }
  const tokens = trimmed.match(/[A-Za-z0-9][A-Za-z0-9._/-]{2,28}/g) ?? [];
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^[._/-]+|[.,!?;:'")\]_/-]+$/g, '');
    if (tok.length < 3 || STOP_WORDS.has(tok.toLowerCase())) continue;
    bump(tok.charAt(0).toUpperCase() + tok.slice(1), 1.5);
  }
  return Array.from(scores.values())
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, maxCount)
    .map((x) => x.label);
}

export function extractPromptTitle(rawText: string, keywords: readonly string[] = []): string {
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
      if (joined.length >= 3) {
        const titled = joined.charAt(0).toUpperCase() + joined.slice(1);
        return firstSentence.split(/\s+/).length > 8 ? `${titled}…` : titled;
      }
    }
  }
  if (keywords.length > 0) return `${keywords.slice(0, 3).join(' · ')} Note`;
  return 'Voice Prompt';
}

export function polishVoiceMessage(input: PolishVoiceInput): PolishVoiceResult {
  const keywords = Array.from(
    new Set(input.keywords.map(normalizeKeyword).filter((k) => k.length > 0)),
  ).slice(0, MAX_KEYWORDS);
  const cleaned = cleanVoiceTranscript(input.rawText);
  const title = input.titleHint?.trim() || extractPromptTitle(cleaned || input.rawText, keywords);
  const sentences = cleaned
    ? cleaned
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const objective = sentences[0] ?? 'Add or speak a message.';
  const actionItems = sentences.filter((s) =>
    /\b(build|add|create|fix|check|send|update|write|make|ship|test)\b/i.test(s),
  );
  const constraints = sentences.filter((s) =>
    /\b(don't|do not|never|avoid|without|before|make sure|ensure)\b/i.test(s),
  );
  const questions = sentences.filter((s) => s.endsWith('?'));

  let prompt = cleaned;
  if (input.format === 't3-note') {
    prompt = [
      `# ${title}`,
      '',
      '## Summary',
      objective,
      ...(actionItems.length > 0
        ? ['', '## Next Steps', ...actionItems.map((item) => `- [ ] ${item}`)]
        : []),
    ].join('\n');
  } else if (input.format === 'engineering-task' || input.format === 'structured-prompt') {
    prompt = [
      `# ${title}`,
      '',
      '## Goal',
      cleaned || objective,
      ...(keywords.length > 0 ? ['', '## Keywords', ...keywords.map((k) => `- ${k}`)] : []),
      ...(input.customInstruction?.trim()
        ? ['', '## Rule', input.customInstruction.trim()]
        : []),
    ].join('\n');
  } else {
    prompt = `**${title}**\n\n${cleaned}`;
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
    providerLabel: 'Local Polish',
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
  const tags =
    note.keywords.length > 0
      ? note.keywords.map((k) => `#${k.replace(/\s+/g, '-')}`).join(' ')
      : '';
  const meta = [
    `> T3 Note · ${new Date(note.createdAt).toLocaleString()}`,
    tags ? `> Keywords: ${tags}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return `${meta}\n\n${note.polishedPrompt.trim()}\n`;
}

/* ==========================================================================
   Crystal-Clear Keyword Detection & Rewriting Engine
   ========================================================================== */

function splitIntoChecklistItems(body: string): string[] {
  const stripped = body.replace(/[.!?]+$/, '').trim();
  if (!stripped) return [];
  const rawParts = stripped
    .split(/(?:,\s*and\s+|,\s+|\s+and\s+|\n+|;\s*)/i)
    .map((p) => p.trim())
    .filter(Boolean);
  const items = rawParts.length > 1 ? rawParts : [stripped];
  return items.map((item) => {
    const cap = item.charAt(0).toUpperCase() + item.slice(1);
    return cap.replace(/[.]+$/, '');
  });
}

function buildEmailPrompt(cleanedBody: string): string {
  const trimmed = cleanedBody.trim();
  const tellMatch = trimmed.match(/^(?:tell|ask|let|write(?:\s+to)?|message)\s+([A-Z][a-z]+)\s+(?:that\s+)?(.+)$/i);
  if (tellMatch) {
    const recipient = tellMatch[1]!.charAt(0).toUpperCase() + tellMatch[1]!.slice(1);
    let rest = tellMatch[2]!.trim();
    rest = rest.charAt(0).toUpperCase() + rest.slice(1);
    if (!/[.!?]$/.test(rest)) rest = `${rest}.`;
    return `Hi ${recipient},\n\n${rest}\n\nBest,`;
  }
  const hiMatch = trimmed.match(/^(hi|hello|hey|dear)\s+([A-Z][a-z]+)[,:\s]+(.+)$/i);
  if (hiMatch) {
    const recipient = hiMatch[2]!.charAt(0).toUpperCase() + hiMatch[2]!.slice(1);
    let rest = hiMatch[3]!.trim();
    rest = rest.charAt(0).toUpperCase() + rest.slice(1);
    if (!/[.!?]$/.test(rest)) rest = `${rest}.`;
    return `Hi ${recipient},\n\n${rest}\n\nBest,`;
  }
  return `Hi there,\n\n${trimmed}\n\nBest,`;
}

function buildCodingPrompt(cleanedBody: string, title: string): string {
  const details = splitIntoChecklistItems(cleanedBody);
  const requirements =
    details.length > 1
      ? details.map((d, i) => `${i + 1}. ${d}.`)
      : [
          `1. ${cleanedBody}`,
          '2. Keep the code clean, typed, and easy to maintain.',
          '3. Handle loading, empty, and error states gracefully.',
        ];

  return [
    `# ${title}`,
    '',
    '## Goal',
    cleanedBody,
    '',
    '## Step-by-Step Requirements',
    ...requirements,
    '',
    '## Done When',
    '- Everything works end-to-end with zero console or TypeScript errors.',
  ].join('\n');
}

function buildBulletPointsPrompt(cleanedBody: string): string {
  const items = splitIntoChecklistItems(cleanedBody);
  if (items.length === 0) return '';
  return items.map((item) => `- [ ] ${item}`).join('\n');
}

function buildT3NotePrompt(cleanedBody: string, title: string): string {
  const items = splitIntoChecklistItems(cleanedBody);
  return [
    `# ${title}`,
    '',
    '## Summary',
    cleanedBody,
    '',
    '## Action Items',
    ...items.map((item) => `- [ ] ${item}`),
  ].join('\n');
}

function buildCustomRulePrompt(
  rule: SimpleKeywordRule,
  cleanedBody: string,
  title: string,
): string {
  const instrLower = rule.instruction.toLowerCase();
  if (/\bemail|polite|greeting|sign-?off\b/.test(instrLower)) {
    return buildEmailPrompt(cleanedBody);
  }
  if (/\bbullet|checklist|list|steps|decisions|next steps\b/.test(instrLower)) {
    const items = splitIntoChecklistItems(cleanedBody);
    return [
      `# ${title}`,
      '',
      `_${rule.instruction}_`,
      '',
      ...items.map((item) => `- ${item}`),
    ].join('\n');
  }
  return [
    `# ${title}`,
    '',
    `## Instruction (${rule.trigger})`,
    rule.instruction,
    '',
    '## Your Message',
    cleanedBody,
  ].join('\n');
}

function detectAndTransformByKeyword(
  rawText: string,
  rules: readonly SimpleKeywordRule[],
): KeywordTransformOutcome {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      matchedRule: null,
      matchedText: '',
      matchStart: -1,
      matchEnd: -1,
      cleanedBody: '',
      finalPrompt: '',
      title: 'Voice Prompt',
      format: 'structured-prompt',
    };
  }

  let best: {
    rule: SimpleKeywordRule;
    start: number;
    end: number;
    text: string;
    score: number;
  } | null = null;

  for (const rule of rules) {
    const trig = rule.trigger.trim();
    if (!trig) continue;
    const regex = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(trig)}(?![A-Za-z0-9])`, 'i');
    const match = regex.exec(trimmed);
    if (!match || match.index === undefined) continue;
    const start = match.index;
    const end = start + match[0].length;
    // Prefer keywords spoken right at the beginning, then longer multi-word keywords, then custom keywords
    const atStartBonus = start <= 8 ? 1000 : 0;
    const customBonus = !rule.builtIn ? 50 : 0;
    const lengthBonus = trig.length * 4;
    const positionPenalty = start * 0.5;
    const score = atStartBonus + customBonus + lengthBonus - positionPenalty;
    if (!best || score > best.score) {
      best = { rule, start, end, text: match[0], score };
    }
  }

  if (!best) {
    const cleaned = cleanVoiceTranscript(trimmed);
    return {
      matchedRule: null,
      matchedText: '',
      matchStart: -1,
      matchEnd: -1,
      cleanedBody: cleaned,
      finalPrompt: cleaned,
      title: extractPromptTitle(cleaned),
      format: 'concise-brief',
    };
  }

  const before = trimmed.slice(0, best.start).trim();
  const after = trimmed.slice(best.end).replace(/^[\s,:;-]+/, '').trim();
  const strippedRaw = [before, after].filter(Boolean).join(' ').trim() || trimmed;
  const cleanedBody = cleanVoiceTranscript(strippedRaw);
  const title = extractPromptTitle(cleanedBody, [best.rule.trigger]);

  let finalPrompt = cleanedBody;
  let format: TransformPromptFormat = 'structured-prompt';

  switch (best.rule.kind) {
    case 'email':
      finalPrompt = buildEmailPrompt(cleanedBody);
      format = 'concise-brief';
      break;
    case 'coding-prompt':
      finalPrompt = buildCodingPrompt(cleanedBody, title);
      format = 'engineering-task';
      break;
    case 'bullet-points':
      finalPrompt = buildBulletPointsPrompt(cleanedBody);
      format = 'concise-brief';
      break;
    case 't3-note':
      finalPrompt = buildT3NotePrompt(cleanedBody, title);
      format = 't3-note';
      break;
    default:
      finalPrompt = buildCustomRulePrompt(best.rule, cleanedBody, title);
      format = 'structured-prompt';
      break;
  }

  return {
    matchedRule: best.rule,
    matchedText: best.text,
    matchStart: best.start,
    matchEnd: best.end,
    cleanedBody,
    finalPrompt,
    title,
    format,
  };
}

/* ==========================================================================
   Storage Helpers
   ========================================================================== */

function readStoredCustomKeywords(): SimpleKeywordRule[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CUSTOM_KEYWORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => isRecord(item))
      .map((item): SimpleKeywordRule | null => {
        const trigger = typeof item.trigger === 'string' ? normalizeKeyword(item.trigger) : '';
        const instruction = typeof item.instruction === 'string' ? item.instruction.trim() : '';
        if (!trigger || !instruction) return null;
        return {
          id: typeof item.id === 'string' && item.id ? item.id : generateId('kw'),
          trigger,
          instruction,
          exampleInput:
            typeof item.exampleInput === 'string' && item.exampleInput.trim()
              ? item.exampleInput
              : `${trigger} organize these ideas clearly`,
          kind: 'custom',
          builtIn: false,
        };
      })
      .filter((x): x is SimpleKeywordRule => x !== null);
  } catch {
    return [];
  }
}

function writeStoredCustomKeywords(rules: readonly SimpleKeywordRule[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CUSTOM_KEYWORDS_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage errors.
  }
}

function readStoredNotes(): T3NoteRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is T3NoteRecord =>
        isRecord(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.polishedPrompt === 'string',
    );
  } catch {
    return [];
  }
}

function writeStoredNotes(notes: readonly T3NoteRecord[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      NOTES_STORAGE_KEY,
      JSON.stringify(notes.slice(0, MAX_STORED_NOTES)),
    );
  } catch {
    // Ignore storage errors.
  }
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through.
    }
  }
  if (typeof document !== 'undefined' && document.body) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      document.body.removeChild(ta);
    }
  }
  return false;
}

/* ==========================================================================
   Inline Icons
   ========================================================================== */

function MicIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.75" y="2" width="4.5" height="7" rx="2.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.5 7.75a4.5 4.5 0 009 0M8 12.25v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8.5" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.5 5.5V3.6A1.6 1.6 0 008.9 2H3.6A1.6 1.6 0 002 3.6v6.3a1.6 1.6 0 001.6 1.6h1.9" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.25 8.5l3 3 6.5-6.75" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ==========================================================================
   Main TransformView Component
   ========================================================================== */

export function TransformView({
  initialRawText,
  initialNotes,
  initialBotConfig,
  onSaveNote,
  onSendToT3NoteBot,
  onStartRecording,
  onStopRecording,
  className,
}: TransformViewProps = {}): React.ReactElement {
  const triggerInputId = useId();
  const ruleInputId = useId();
  const speechInputId = useId();

  const [customRules, setCustomRules] = useState<SimpleKeywordRule[]>(() =>
    readStoredCustomKeywords(),
  );
  const [newTrigger, setNewTrigger] = useState<string>('');
  const [newInstruction, setNewInstruction] = useState<string>('');
  const [addError, setAddError] = useState<string>('');

  const [rawText, setRawText] = useState<string>(
    initialRawText !== undefined ? initialRawText : DEFAULT_LIVE_SAMPLE,
  );
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [selectedMicId, setSelectedMicId] = useState<string>('default');
  const [copied, setCopied] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string>('');
  const [notes, setNotes] = useState<T3NoteRecord[]>(() =>
    initialNotes ? [...initialNotes] : readStoredNotes(),
  );

  const botConfig = useMemo<T3NoteBotConfig>(
    () => ({ ...DEFAULT_BOT_CONFIG, ...initialBotConfig }),
    [initialBotConfig],
  );

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const awaitingTimerRef = useRef<number | null>(null);
  const isRecordingRef = useRef<boolean>(false);
  const awaitingTranscriptRef = useRef<boolean>(false);
  const unsubBridgeRef = useRef<Array<() => void>>([]);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  // Load user's chosen microphone + any saved keyword rules from Electron bridge
  useEffect(() => {
    let cancelled = false;
    const bridge = getBridge();
    const hydrate = async () => {
      try {
        const settings = (await bridge?.settings?.get?.()) as Settings | undefined;
        if (!cancelled && settings?.audio?.inputDeviceId) {
          setSelectedMicId(settings.audio.inputDeviceId);
        }
      } catch {
        // Non-fatal.
      }
      try {
        const remoteRules = await bridge?.keywordRules?.list?.();
        if (!cancelled && Array.isArray(remoteRules) && remoteRules.length > 0) {
          setCustomRules((prev) => {
            const remoteByTrigger = new Map<string, KeywordRule>();
            for (const item of remoteRules) {
              const trig = item.keywords?.[0]?.trim();
              if (trig) remoteByTrigger.set(trig.toLowerCase(), item);
            }
            // Reconcile any locally-cached rule IDs with their real backend IDs
            const reconciledPrev = prev.map((existing) => {
              const match = remoteByTrigger.get(existing.trigger.toLowerCase());
              return match && match.id && match.id !== existing.id
                ? { ...existing, id: match.id }
                : existing;
            });
            const existingTriggers = new Set([
              ...BUILTIN_KEYWORD_RULES.map((r) => r.trigger.toLowerCase()),
              ...reconciledPrev.map((r) => r.trigger.toLowerCase()),
            ]);
            const extras: SimpleKeywordRule[] = [];
            for (const item of remoteRules) {
              const trig = item.keywords?.[0]?.trim();
              const instr = item.replacementText?.trim() || item.name?.trim();
              if (!trig || !instr || existingTriggers.has(trig.toLowerCase())) continue;
              existingTriggers.add(trig.toLowerCase());
              extras.push({
                id: item.id,
                trigger: trig,
                instruction: instr,
                exampleInput: `${trig} organize my thoughts cleanly`,
                kind: 'custom',
                builtIn: false,
              });
            }
            const next = extras.length > 0 ? [...reconciledPrev, ...extras] : reconciledPrev;
            writeStoredCustomKeywords(next);
            return next;
          });
        }
      } catch {
        // Non-fatal.
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const stopSpeechCapture = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore.
      }
      recognitionRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore.
        }
      }
      micStreamRef.current = null;
    }
    for (const unsub of unsubBridgeRef.current) {
      try {
        unsub();
      } catch {
        // Ignore.
      }
    }
    unsubBridgeRef.current = [];
  }, []);

  // Subscribe to Electron dictation lifecycle events so stopping via Bottom Pill or Escape
  // immediately resets the "Stop Speaking" button back to "Speak" while still receiving the transcript
  useEffect(() => {
    const bridge = getBridge();
    if (!bridge || bridge.isWebShim) return;

    const cleanups: Array<() => void> = [];
    const register = (unsub: (() => void) | void) => {
      if (typeof unsub === 'function') cleanups.push(unsub);
    };

    const handleStateUpdate = (state: unknown) => {
      if (!isRecord(state)) return;
      const stopped =
        state.isRecording === false ||
        (typeof state.status === 'string' && state.status !== 'listening');
      if (stopped && isRecordingRef.current) {
        isRecordingRef.current = false;
        setIsRecording(false);
        if (state.status === 'error') {
          awaitingTranscriptRef.current = false;
          stopSpeechCapture();
        }
      }
    };

    const handleRecordingStop = (payload: unknown) => {
      const wasActive = isRecordingRef.current;
      isRecordingRef.current = false;
      setIsRecording(false);
      if (isRecord(payload) && payload.reason === 'cancelled') {
        awaitingTranscriptRef.current = false;
        stopSpeechCapture();
      } else if (wasActive) {
        awaitingTranscriptRef.current = true;
        if (awaitingTimerRef.current !== null) window.clearTimeout(awaitingTimerRef.current);
        awaitingTimerRef.current = window.setTimeout(() => {
          awaitingTranscriptRef.current = false;
          stopSpeechCapture();
        }, 20_000);
      }
    };

    if (typeof bridge.events?.onStateChanged === 'function') {
      register(bridge.events.onStateChanged(handleStateUpdate));
    } else if (typeof bridge.on === 'function') {
      register(bridge.on('event:state-changed', handleStateUpdate));
    }

    if (typeof bridge.events?.onRecordingStop === 'function') {
      register(bridge.events.onRecordingStop(handleRecordingStop));
    } else if (typeof bridge.on === 'function') {
      register(bridge.on('event:recording-stop', handleRecordingStop));
    }

    if (typeof bridge.events?.onPartialTranscript === 'function') {
      register(
        bridge.events.onPartialTranscript((upd) => {
          if (!isRecordingRef.current && !awaitingTranscriptRef.current) return;
          if (upd?.text?.trim()) setRawText(upd.text.trim());
        }),
      );
    }

    if (typeof bridge.events?.onTranscriptCreated === 'function') {
      register(
        bridge.events.onTranscriptCreated((item) => {
          if (!isRecordingRef.current && !awaitingTranscriptRef.current) return;
          const txt = (item?.rawText || item?.formattedText || '').trim();
          if (txt) setRawText(txt);
          awaitingTranscriptRef.current = false;
          if (awaitingTimerRef.current !== null) {
            window.clearTimeout(awaitingTimerRef.current);
            awaitingTimerRef.current = null;
          }
        }),
      );
    }

    return () => {
      for (const fn of cleanups) {
        try {
          fn();
        } catch {
          // Ignore cleanup errors.
        }
      }
    };
  }, [stopSpeechCapture]);

  useEffect(() => {
    return () => {
      awaitingTranscriptRef.current = false;
      stopSpeechCapture();
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (awaitingTimerRef.current !== null) window.clearTimeout(awaitingTimerRef.current);
    };
  }, [stopSpeechCapture]);

  const allRules = useMemo<SimpleKeywordRule[]>(
    () => [...BUILTIN_KEYWORD_RULES, ...customRules],
    [customRules],
  );

  const outcome = useMemo(
    () => detectAndTransformByKeyword(rawText, allRules),
    [allRules, rawText],
  );

  const showNotice = useCallback((msg: string) => {
    setSavedNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setSavedNotice(''), 2600);
  }, []);

  const handleAddKeyword = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trigger = normalizeKeyword(newTrigger);
      const instruction = newInstruction.trim();
      if (!trigger) {
        setAddError('Type the word or phrase you will say.');
        return;
      }
      if (!instruction) {
        setAddError('Describe how your prompt should change.');
        return;
      }
      if (allRules.some((r) => r.trigger.toLowerCase() === trigger.toLowerCase())) {
        setAddError(`"${trigger}" already exists.`);
        return;
      }

      const tempId = generateId('kw');
      const created: SimpleKeywordRule = {
        id: tempId,
        trigger,
        instruction,
        exampleInput: `${trigger} organize these notes cleanly`,
        kind: 'custom',
        builtIn: false,
      };

      setCustomRules((prev) => {
        const next = [...prev, created];
        writeStoredCustomKeywords(next);
        return next;
      });
      setNewTrigger('');
      setNewInstruction('');
      setAddError('');
      showNotice(`Added keyword "${trigger}" ✓`);

      const bridge = getBridge();
      try {
        const saved = await bridge?.keywordRules?.add?.({
          name: trigger,
          keywords: [trigger],
          action: 'transform',
          replacementText: instruction,
          matchPosition: 'anywhere',
          stripKeyword: true,
          enabled: true,
        });
        const realId =
          saved && typeof saved.id === 'string' && saved.id.trim() ? saved.id.trim() : null;
        if (realId && realId !== tempId) {
          setCustomRules((prev) => {
            // If user deleted the rule before the IPC call resolved, delete the real backend ID too
            if (!prev.some((r) => r.id === tempId)) {
              void Promise.resolve(bridge?.keywordRules?.delete?.(realId)).catch(() => undefined);
              return prev;
            }
            const reconciled = prev.map((r) => (r.id === tempId ? { ...r, id: realId } : r));
            writeStoredCustomKeywords(reconciled);
            return reconciled;
          });
        }
      } catch {
        // Local persistence already succeeded.
      }
    },
    [allRules, newInstruction, newTrigger, showNotice],
  );

  const handleRemoveCustomKeyword = useCallback(async (id: string) => {
    setCustomRules((prev) => {
      const next = prev.filter((r) => r.id !== id);
      writeStoredCustomKeywords(next);
      return next;
    });
    const bridge = getBridge();
    try {
      await bridge?.keywordRules?.delete?.(id);
    } catch {
      // Ignore.
    }
  }, []);

  const handleToggleSpeak = useCallback(async () => {
    if (isRecording) {
      isRecordingRef.current = false;
      setIsRecording(false);
      if (onStopRecording) {
        const res = await onStopRecording();
        if (typeof res === 'string' && res.trim()) setRawText(res.trim());
        stopSpeechCapture();
        return;
      }
      const bridge = getBridge();
      if (bridge && !bridge.isWebShim && bridge.dictation?.stop) {
        try {
          const item = (await bridge.dictation.stop()) as {
            rawText?: string;
            formattedText?: string;
          } | null;
          const spoken = (item?.rawText || item?.formattedText || '').trim();
          if (spoken) setRawText(spoken);
        } catch {
          // Ignore.
        }
        awaitingTranscriptRef.current = false;
      }
      stopSpeechCapture();
      return;
    }

    isRecordingRef.current = true;
    setIsRecording(true);
    if (onStartRecording) {
      await onStartRecording();
      return;
    }

    const bridge = getBridge();
    if (bridge && !bridge.isWebShim && bridge.dictation?.start) {
      try {
        awaitingTranscriptRef.current = true;
        await bridge.dictation.start({ mode: 'toggle' });
        return;
      } catch {
        awaitingTranscriptRef.current = false;
        // Fall through to browser mic + Web Speech.
      }
    }

    // Browser / Web mode: open user's chosen mic and run SpeechRecognition if supported
    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const constraints: MediaStreamConstraints =
          selectedMicId && selectedMicId !== 'default'
            ? { audio: { deviceId: { exact: selectedMicId } } }
            : { audio: true };
        try {
          micStreamRef.current = await navigator.mediaDevices.getUserMedia(constraints);
        } catch {
          micStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
      }

      const win = getBridgeWindow();
      const SpeechCtor = win?.SpeechRecognition ?? win?.webkitSpeechRecognition;
      if (SpeechCtor) {
        const rec = new SpeechCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (event) => {
          const parts: string[] = [];
          for (let i = 0; i < event.results.length; i += 1) {
            const seg = (event.results[i]?.[0]?.transcript ?? '').trim();
            if (seg) parts.push(seg);
          }
          const combined = parts.join(' ').trim();
          if (combined) setRawText(combined);
        };
        rec.onerror = () => {
          setIsRecording(false);
          stopSpeechCapture();
        };
        rec.onend = () => {
          setIsRecording(false);
          stopSpeechCapture();
        };
        rec.start();
        recognitionRef.current = rec;
      }
    } catch {
      setIsRecording(false);
      stopSpeechCapture();
    }
  }, [isRecording, onStartRecording, onStopRecording, selectedMicId, stopSpeechCapture]);

  const handleCopyPrompt = useCallback(async () => {
    if (!outcome.finalPrompt.trim()) return;
    await copyText(outcome.finalPrompt);
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
  }, [outcome.finalPrompt]);

  const handleSaveToT3 = useCallback(async () => {
    if (!outcome.finalPrompt.trim()) return;
    const now = Date.now();
    const record: T3NoteRecord = {
      id: generateId('t3'),
      title: outcome.title,
      rawText: rawText.trim(),
      polishedPrompt: outcome.finalPrompt,
      keywords: outcome.matchedRule ? [outcome.matchedRule.trigger] : [],
      format: outcome.format,
      tone: 'standard',
      channel: botConfig.channel || '#t3-notes',
      status: 'saved',
      polishEngine: 'local',
      createdAt: now,
      updatedAt: now,
      sentAt: null,
      endpointUsed: null,
      errorMessage: null,
    };

    const payload = buildT3NotePayload(record, botConfig);

    try {
      if (onSaveNote) await onSaveNote(record);
      if (onSendToT3NoteBot) {
        await onSendToT3NoteBot(payload, record);
        record.status = 'sent';
        record.sentAt = Date.now();
      } else {
        const bridge = getBridge();
        if (bridge?.t3?.sendNote) {
          await bridge.t3.sendNote({
            id: record.id,
            title: record.title,
            body: record.polishedPrompt,
            rawTranscript: record.rawText,
            tags: record.keywords,
            createdAt: now,
          });
          record.status = 'sent';
          record.sentAt = Date.now();
        }
      }
    } catch {
      // Still save locally so nothing is ever lost.
    }

    setNotes((prev) => {
      const next = [record, ...prev].slice(0, MAX_STORED_NOTES);
      writeStoredNotes(next);
      return next;
    });
    showNotice('Saved to T3 Notes ✓');
  }, [botConfig, onSaveNote, onSendToT3NoteBot, outcome, rawText, showNotice]);

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== id);
      writeStoredNotes(next);
      return next;
    });
  }, []);

  // Render "What You Said" with the matched keyword highlighted in glowing mint
  const renderHighlightedSpeech = () => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      return (
        <span className="akai-tf-muted">
          Speak or type a sentence starting with a keyword like &ldquo;coding prompt&rdquo; or
          &ldquo;email&rdquo;.
        </span>
      );
    }
    if (!outcome.matchedRule || outcome.matchStart < 0) {
      return <span>{trimmed}</span>;
    }
    const before = trimmed.slice(0, outcome.matchStart);
    const match = trimmed.slice(outcome.matchStart, outcome.matchEnd);
    const after = trimmed.slice(outcome.matchEnd);
    return (
      <>
        {before}
        <mark className="akai-tf-keyword-mark">{match}</mark>
        {after}
      </>
    );
  };

  return (
    <div className={`akai-tf-root${className ? ` ${className}` : ''}`} data-testid="transform-view">
      <style>{TRANSFORM_AKAI_STYLES}</style>

      {/* Calm 1-Line Explanation (topbar already displays "Keywords") */}
      <header className="akai-tf-header">
        <p className="akai-tf-subtitle">
          Say a keyword while talking → Open Flow spots it and rewrites your voice into a polished
          prompt.
        </p>
        {savedNotice ? (
          <span className="akai-tf-toast" role="status">
            {savedNotice}
          </span>
        ) : null}
      </header>

      {/* Visual Keyword Cards: IF YOU SAY → HOW YOUR PROMPT CHANGES */}
      <section className="akai-tf-cards" aria-label="Voice keywords">
        {allRules.map((rule) => {
          const isMatchedNow = outcome.matchedRule?.id === rule.id;
          return (
            <div
              key={rule.id}
              className={`akai-tf-card${isMatchedNow ? ' is-matched' : ''}`}
            >
              <div className="akai-tf-card-top">
                <span className="akai-tf-card-say-label">If you say</span>
                <span className="akai-tf-keyword-pill">&ldquo;{rule.trigger}&rdquo;</span>
                {!rule.builtIn ? (
                  <button
                    type="button"
                    className="akai-tf-card-remove"
                    aria-label={`Remove keyword ${rule.trigger}`}
                    onClick={() => void handleRemoveCustomKeyword(rule.id)}
                  >
                    ×
                  </button>
                ) : null}
              </div>

              <p className="akai-tf-card-arrow" aria-hidden="true">
                ↓ How your prompt changes
              </p>
              <p className="akai-tf-card-desc">{rule.instruction}</p>

              <button
                type="button"
                className="akai-tf-try-btn"
                onClick={() => setRawText(rule.exampleInput)}
              >
                Try &ldquo;{rule.trigger}&rdquo;
              </button>
            </div>
          );
        })}
      </section>

      {/* Dead-Simple + Add Keyword Bar (2 fields + Add) */}
      <form className="akai-tf-add-bar" onSubmit={(e) => void handleAddKeyword(e)}>
        <div className="akai-tf-add-field">
          <label htmlFor={triggerInputId} className="akai-tf-field-label">
            When I say:
          </label>
          <input
            id={triggerInputId}
            type="text"
            className="akai-tf-input"
            placeholder='e.g. "meeting summary"'
            value={newTrigger}
            onChange={(e) => {
              setAddError('');
              setNewTrigger(e.target.value);
            }}
          />
        </div>

        <div className="akai-tf-add-field is-wide">
          <label htmlFor={ruleInputId} className="akai-tf-field-label">
            Change prompt like this:
          </label>
          <input
            id={ruleInputId}
            type="text"
            className="akai-tf-input"
            placeholder='e.g. "List key decisions and next steps"'
            value={newInstruction}
            onChange={(e) => {
              setAddError('');
              setNewInstruction(e.target.value);
            }}
          />
        </div>

        <button type="submit" className="akai-tf-add-btn">
          + Add
        </button>
      </form>
      {addError ? (
        <p className="akai-tf-error" role="alert">
          {addError}
        </p>
      ) : null}

      {/* Live Before → After Split Card */}
      <section className="akai-tf-live-card" aria-label="Live keyword preview">
        <div className="akai-tf-live-toolbar">
          <div className="akai-tf-live-toolbar-left">
            <button
              type="button"
              className={`akai-tf-speak-btn${isRecording ? ' is-recording' : ''}`}
              onClick={() => void handleToggleSpeak()}
            >
              <MicIcon />
              <span>{isRecording ? 'Stop Speaking' : 'Speak'}</span>
            </button>
            <span className="akai-tf-live-hint">or type below to test any keyword live</span>
          </div>
          {rawText ? (
            <button
              type="button"
              className="akai-tf-subtle-btn"
              onClick={() => setRawText('')}
            >
              Clear
            </button>
          ) : null}
        </div>

        <label htmlFor={speechInputId} className="akai-tf-sr-only">
          What you say
        </label>
        <textarea
          id={speechInputId}
          rows={2}
          className="akai-tf-textarea"
          placeholder='Try: "coding prompt build a dark login page with email and magic link"'
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
        />

        <div className="akai-tf-split">
          {/* LEFT: What You Said (with matched keyword highlighted in glowing mint!) */}
          <div className="akai-tf-pane">
            <div className="akai-tf-pane-head">
              <span className="akai-tf-pane-title">What You Said</span>
              {outcome.matchedRule ? (
                <span className="akai-tf-spot-pill">
                  Spotted &ldquo;{outcome.matchedRule.trigger}&rdquo;
                </span>
              ) : (
                <span className="akai-tf-spot-pill is-idle">No keyword yet</span>
              )}
            </div>
            <div className="akai-tf-said-box" data-testid="transform-what-you-said">
              {renderHighlightedSpeech()}
            </div>
          </div>

          {/* RIGHT: Your Final Prompt (with exact badge + Copy + Save to T3 Notes) */}
          <div className="akai-tf-pane is-output">
            <div className="akai-tf-pane-head">
              <span className="akai-tf-pane-title">Your Final Prompt</span>
              {outcome.matchedRule ? (
                <span
                  className="akai-tf-changed-badge"
                  data-testid="transform-changed-badge"
                >
                  Changed by keyword: &ldquo;{outcome.matchedRule.trigger}&rdquo;
                </span>
              ) : (
                <span className="akai-tf-spot-pill is-idle">Cleaned voice</span>
              )}
            </div>

            <pre className="akai-tf-final-box" data-testid="transform-final-prompt">
              {outcome.finalPrompt || 'Your rewritten prompt appears here.'}
            </pre>

            <div className="akai-tf-pane-actions">
              <button
                type="button"
                className="akai-tf-btn-mint"
                disabled={!outcome.finalPrompt.trim()}
                onClick={() => void handleCopyPrompt()}
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
                <span>{copied ? 'Copied ✓' : 'Copy'}</span>
              </button>

              <button
                type="button"
                className="akai-tf-btn-outline"
                disabled={!outcome.finalPrompt.trim()}
                onClick={() => void handleSaveToT3()}
              >
                <span>Save to T3 Notes</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Saved T3 Notes (only shown when user has saved at least one note) */}
      {notes.length > 0 ? (
        <section className="akai-tf-notes" aria-label="Saved T3 Notes">
          <h3 className="akai-tf-notes-heading">Saved T3 Notes ({notes.length})</h3>
          <div className="akai-tf-notes-list">
            {notes.slice(0, 6).map((note) => (
              <div key={note.id} className="akai-tf-note-row">
                <div className="akai-tf-note-main">
                  <strong className="akai-tf-note-title">{note.title}</strong>
                  <p className="akai-tf-note-preview">{note.polishedPrompt}</p>
                </div>
                <div className="akai-tf-note-actions">
                  <button
                    type="button"
                    className="akai-tf-subtle-btn"
                    onClick={() => void copyText(note.polishedPrompt).then(() => showNotice('Copied note ✓'))}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="akai-tf-subtle-btn"
                    onClick={() => handleDeleteNote(note.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

const TRANSFORM_AKAI_STYLES = `
.akai-tf-root {
  display: flex;
  flex-direction: column;
  gap: 20px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-tf-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}

.akai-tf-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.akai-tf-subtitle {
  margin: 0;
  font-size: 14px;
  color: rgba(244, 244, 242, 0.62);
}

.akai-tf-toast {
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(44, 232, 144, 0.14);
  border: 1px solid rgba(44, 232, 144, 0.35);
  color: #2ce890;
  font-size: 12.5px;
  font-weight: 500;
}

.akai-tf-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.akai-tf-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.akai-tf-card.is-matched {
  border-color: rgba(194, 234, 224, 0.55);
  box-shadow: 0 0 24px rgba(194, 234, 224, 0.12);
}

.akai-tf-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.akai-tf-card-say-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(244, 244, 242, 0.45);
}

.akai-tf-keyword-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.13);
  border: 1px solid rgba(194, 234, 224, 0.38);
  color: #c2eae0;
  font-size: 12.5px;
  font-weight: 600;
}

.akai-tf-card-remove {
  margin-left: auto;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: rgba(244, 244, 242, 0.45);
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
}

.akai-tf-card-remove:hover {
  color: #ff6b6b;
  background: rgba(255, 107, 107, 0.12);
}

.akai-tf-card-arrow {
  margin: 2px 0 0;
  font-size: 11px;
  color: rgba(194, 234, 224, 0.65);
}

.akai-tf-card-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.45;
  color: rgba(244, 244, 242, 0.86);
  flex: 1;
}

.akai-tf-try-btn {
  align-self: flex-start;
  margin-top: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #f4f4f2;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.akai-tf-try-btn:hover {
  border-color: rgba(194, 234, 224, 0.5);
  color: #c2eae0;
  background: rgba(194, 234, 224, 0.09);
}

.akai-tf-add-bar {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
  flex-wrap: wrap;
}

.akai-tf-add-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1 1 180px;
  min-width: 0;
}

.akai-tf-add-field.is-wide {
  flex: 2 1 260px;
}

.akai-tf-field-label {
  font-size: 12px;
  font-weight: 500;
  color: rgba(244, 244, 242, 0.65);
}

.akai-tf-input {
  height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #090802;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.akai-tf-input:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-tf-input::placeholder {
  color: rgba(244, 244, 242, 0.34);
}

.akai-tf-add-btn {
  height: 38px;
  padding: 0 18px;
  border-radius: 9px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
}

.akai-tf-add-btn:hover {
  filter: brightness(1.06);
}

.akai-tf-error {
  margin: -12px 0 0;
  font-size: 12.5px;
  color: #f5b961;
}

.akai-tf-live-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.09);
}

.akai-tf-live-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-tf-live-toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-tf-speak-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px;
  border-radius: 9px;
  border: 1px solid rgba(194, 234, 224, 0.4);
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.akai-tf-speak-btn.is-recording {
  background: #2ce890;
  border-color: #2ce890;
  color: #090802;
}

.akai-tf-live-hint {
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.48);
}

.akai-tf-textarea {
  width: 100%;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #090802;
  color: #ffffff;
  font-family: inherit;
  font-size: 14px;
  line-height: 1.5;
  resize: vertical;
  outline: none;
}

.akai-tf-textarea:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-tf-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 780px) {
  .akai-tf-split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-tf-pane {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-tf-pane.is-output {
  border-color: rgba(194, 234, 224, 0.25);
}

.akai-tf-pane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.akai-tf-pane-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: rgba(244, 244, 242, 0.55);
}

.akai-tf-spot-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 11.5px;
  font-weight: 500;
}

.akai-tf-spot-pill.is-idle {
  background: rgba(255, 255, 255, 0.06);
  color: rgba(244, 244, 242, 0.5);
}

.akai-tf-changed-badge {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.18);
  border: 1px solid rgba(194, 234, 224, 0.45);
  color: #c2eae0;
  font-size: 11.5px;
  font-weight: 600;
}

.akai-tf-said-box {
  min-height: 110px;
  font-size: 14.5px;
  line-height: 1.6;
  color: #f4f4f2;
  white-space: pre-wrap;
  word-break: break-word;
}

.akai-tf-keyword-mark {
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(194, 234, 224, 0.24);
  border: 1px solid rgba(194, 234, 224, 0.65);
  color: #c2eae0;
  font-weight: 600;
  box-shadow: 0 0 14px rgba(194, 234, 224, 0.25);
}

.akai-tf-muted {
  color: rgba(244, 244, 242, 0.4);
}

.akai-tf-final-box {
  margin: 0;
  min-height: 110px;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.55;
  color: #ffffff;
  white-space: pre-wrap;
  word-break: break-word;
  flex: 1;
}

.akai-tf-pane-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-tf-btn-mint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.akai-tf-btn-mint:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.akai-tf-btn-outline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: #f4f4f2;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.akai-tf-btn-outline:hover:not(:disabled) {
  border-color: rgba(194, 234, 224, 0.45);
  color: #c2eae0;
}

.akai-tf-btn-outline:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.akai-tf-subtle-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: rgba(244, 244, 242, 0.62);
  font-size: 12px;
  cursor: pointer;
}

.akai-tf-subtle-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.24);
}

.akai-tf-notes {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.akai-tf-notes-heading {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: rgba(244, 244, 242, 0.58);
}

.akai-tf-notes-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.akai-tf-note-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-tf-note-main {
  min-width: 0;
  flex: 1;
}

.akai-tf-note-title {
  display: block;
  font-size: 13.5px;
  color: #ffffff;
}

.akai-tf-note-preview {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.56);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.akai-tf-note-actions {
  display: inline-flex;
  gap: 6px;
  flex-shrink: 0;
}
`;

export default TransformView;
