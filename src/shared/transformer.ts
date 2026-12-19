/**
 * Shared types and pure prompt-transformation helpers for Open Flow
 * (safe for main, preload, and renderer processes).
 *
 * Uses erasable TypeScript syntax only (no `enum` or `namespace`).
 */

import type {
  ActiveAppContext,
  KeywordRule,
  KeywordRuleMatch,
  WritingStyle,
} from './types';

// ---------------------------------------------------------------------------
// Types & Constants
// ---------------------------------------------------------------------------

export type TransformPreset =
  | 'structured-prompt'
  | 'coding-task'
  | 'note'
  | 'summary'
  | 'action-items'
  | 'custom';

export type TransformProvider =
  | 'auto'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'ollama'
  | 'custom'
  | 'heuristic';

export type T3DeliveryMode = 'auto' | 'cli' | 'http' | 'clipboard';
export type NoteBotDeliveryMode = 'auto' | 'file' | 'webhook' | 'both';
export type NoteFormat = 'markdown' | 'json';

export interface TransformAppContext {
  appName?: string | null;
  bundleId?: string | null;
  processName?: string | null;
  windowTitle?: string | null;
  url?: string | null;
  selectedText?: string | null;
}

export interface T3DeliveryConfig {
  enabled?: boolean;
  mode?: T3DeliveryMode;
  /** Existing T3 thread ID (`t3 thread send <threadId> <message>`). */
  threadId?: string;
  /** Project ID or path (`t3 thread start <project> <message>`). */
  project?: string;
  /** Optional explicit T3 data dir (`--base-dir`). */
  baseDir?: string;
  /** Optional thread title (`--title`). */
  title?: string;
  /** CLI command/binary path (defaults to `'t3'`). */
  cliCommand?: string;
  /** Optional provider instance ID passed to `t3 thread start --provider`. */
  provider?: string;
  /** Optional model slug passed to `t3 thread start --model`. */
  model?: string;
  /** Wait for T3 reply (`--wait`). Defaults to false. */
  wait?: boolean;
  /** HTTP endpoint URL for `'http'` delivery mode. */
  endpointUrl?: string;
  /** Optional Bearer auth token for HTTP delivery. */
  authToken?: string;
  /** Additional headers for HTTP delivery. */
  headers?: Record<string, string>;
  /** Extra CLI flags inserted before positional args. */
  extraArgs?: string[];
}

export interface NoteBotDeliveryConfig {
  enabled?: boolean;
  mode?: NoteBotDeliveryMode;
  /** Directory where standalone Markdown/JSON notes will be saved. */
  outputDir?: string;
  /** Specific note file path (e.g. an inbox or daily note). */
  filePath?: string;
  /** Append to `filePath` when it already exists (default: true). */
  append?: boolean;
  /** File output format (`'markdown'` or `'json'`). Default: `'markdown'`. */
  format?: NoteFormat;
  /** Webhook URL for a note-taking bot (Slack, Discord, custom HTTP bot, etc.). */
  webhookUrl?: string;
  /** Optional Bearer token for webhook auth. */
  authToken?: string;
  /** Additional HTTP headers for webhook delivery. */
  headers?: Record<string, string>;
  /** Extra tags merged with keywords in note metadata/payload. */
  tags?: string[];
}

export interface TransformRequest {
  transcript: string;
  keywords?: string[] | string | null;
  preset?: TransformPreset;
  title?: string;
  customInstructions?: string;
  language?: string;
  writingStyle?: WritingStyle;
  context?: TransformAppContext | ActiveAppContext | null;
  provider?: TransformProvider;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  allowFallback?: boolean;
  extractInlineHashtags?: boolean;
  removeFillers?: boolean;
  t3?: T3DeliveryConfig;
  noteBot?: NoteBotDeliveryConfig;
  throwOnDeliveryError?: boolean;
}

export interface StructuredPromptSections {
  title: string;
  goal: string;
  keywords: string[];
  context: string | null;
  requirements: string[];
  constraints: string[];
  acceptanceCriteria: string[];
  notes: string[];
  rawTranscript: string;
}

export interface DeliveryOutcome {
  target: 't3' | 'note-bot';
  attempted: boolean;
  success: boolean;
  method?: string;
  location?: string;
  threadId?: string;
  responseText?: string;
  statusCode?: number;
  error?: string;
  timestamp: number;
}

export interface TransformResult {
  rawTranscript: string;
  cleanedTranscript: string;
  keywords: string[];
  preset: TransformPreset;
  title: string;
  structuredPrompt: string;
  sections: StructuredPromptSections;
  providerUsed: Exclude<TransformProvider, 'auto'>;
  modelUsed: string;
  fallbackUsed: boolean;
  durationMs: number;
  warnings: string[];
  deliveries: {
    t3?: DeliveryOutcome;
    noteBot?: DeliveryOutcome;
  };
}

export interface TransformPresetMeta {
  id: TransformPreset;
  label: string;
  description: string;
}

export const TRANSFORM_PRESETS: Readonly<Record<TransformPreset, TransformPresetMeta>> = {
  'structured-prompt': {
    id: 'structured-prompt',
    label: 'Structured Prompt',
    description: 'Polishes spoken dictation and keywords into a clear AI prompt.',
  },
  'coding-task': {
    id: 'coding-task',
    label: 'Coding Task',
    description: 'Formats dictation into an engineering spec with requirements and constraints.',
  },
  note: {
    id: 'note',
    label: 'Structured Note',
    description: 'Organizes thoughts into a titled note with summary, key points, and tasks.',
  },
  summary: {
    id: 'summary',
    label: 'Summary',
    description: 'Condenses spoken input into a TL;DR and key takeaways.',
  },
  'action-items': {
    id: 'action-items',
    label: 'Action Items',
    description: 'Extracts concrete checklist tasks and owners/constraints.',
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    description: 'Follows user custom instructions alongside keywords and context.',
  },
} as const;

const DEFAULT_MAX_KEYWORDS = 32;
const DEFAULT_MAX_TITLE_CHARS = 72;

const CONSTRAINT_CUE_RE =
  /\b(?:do not|don't|must not|never|avoid|without|except|only touch|only modify|outside(?:\s+your)?\s+scope|limit to|do not change|keep\s+.*\s+intact)\b/i;

const ACCEPTANCE_CUE_RE =
  /\b(?:verify|make sure|ensure|must pass|tests?\s+(?:pass|should)|acceptance|done when|check that|confirm that|proof)\b/i;

// ---------------------------------------------------------------------------
// Text & Keyword Helpers
// ---------------------------------------------------------------------------

/** Normalize line endings and collapse excess horizontal/vertical whitespace. */
export function normalizeTransformText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Parse a keyword array or delimited string (`"react, #TypeScript; auth"`),
 * trimming entries, stripping leading `#`, and deduplicating case-insensitively.
 */
export function parseKeywords(
  input?: string | readonly string[] | null,
  options?: { maxKeywords?: number },
): string[] {
  if (!input) {
    return [];
  }

  const maxKeywords = Math.max(1, options?.maxKeywords ?? DEFAULT_MAX_KEYWORDS);
  const rawItems =
    typeof input === 'string'
      ? input.split(/[\n,;|]+/)
      : Array.from(input).flatMap((entry) =>
          typeof entry === 'string' ? entry.split(/[\n,;|]+/) : [],
        );

  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawItems) {
    const cleaned = raw
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxKeywords) {
      break;
    }
  }

  return result;
}

/** Merge multiple keyword sources into a single deduplicated list. */
export function mergeKeywords(
  ...sources: Array<string | readonly string[] | null | undefined>
): string[] {
  const combined: string[] = [];
  for (const source of sources) {
    combined.push(...parseKeywords(source));
  }
  return parseKeywords(combined);
}

/**
 * Extract explicit `keywords:` / `tags:` lines and standalone `#hashtags` from spoken/pasted
 * text while keeping normal URLs (`https://...#anchor`) and `#123` issue numbers intact.
 */
export function extractInlineKeywords(transcript: string): {
  cleanedTranscript: string;
  keywords: string[];
} {
  if (!transcript || !transcript.trim()) {
    return { cleanedTranscript: '', keywords: [] };
  }

  const extracted: string[] = [];
  const keptLines: string[] = [];

  for (const line of transcript.replace(/\r\n?/g, '\n').split('\n')) {
    const directiveMatch = line.match(/^\s*(?:keywords?|tags?)\s*:\s*(.+)$/i);
    if (directiveMatch) {
      extracted.push(...parseKeywords(directiveMatch[1]));
      continue;
    }
    keptLines.push(line);
  }

  const body = keptLines.join('\n');
  const hashtagRe = /(^|[\s(])#([A-Za-z][A-Za-z0-9_-]{1,39})\b/g;
  for (const match of body.matchAll(hashtagRe)) {
    if (match[2]) {
      extracted.push(match[2]);
    }
  }

  return {
    cleanedTranscript: normalizeTransformText(body),
    keywords: parseKeywords(extracted),
  };
}

/**
 * Lightweight, renderer-safe cleanup of raw spoken dictation.
 */
export function cleanSpokenTranscriptBasic(
  text: string,
  options?: { removeFillers?: boolean },
): string {
  const normalized = normalizeTransformText(text);
  if (!normalized) {
    return '';
  }

  let result = normalized;
  if (options?.removeFillers !== false) {
    result = result
      .replace(
        /(?<![A-Za-z0-9_'-])(?:u+h+(?:-h+u+h*|u+h*)?|u+m+|e+r+m+|e+r(?!r)|h+m+|a+h+|m+h+m)(?![A-Za-z0-9_'-])(?:\s*(?:,|\.{2,}|—|-))?/gi,
        ' ',
      )
      .replace(/(^|[.!?]|\n)(?:\s*(?:you know|i mean)[ \t]*,)+[ \t]*/gi, (_full, pre: string) =>
        pre === '.' || pre === '!' || pre === '?' ? `${pre} ` : pre,
      )
      .replace(/(?:\s*,\s*(?:you know|i mean))+\s*,/gi, ' ');
  }

  result = normalizeTransformText(result)
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,!?])(?=[A-Za-z])/g, '$1 ')
    .replace(/(?<![A-Za-z0-9_/.@-])\bi(?=(?:'(?:m|ve|ll|d))?\b)/g, 'I')
    .replace(/(^|\n)([a-z])/g, (_m, pre: string, ch: string) => `${pre}${ch.toUpperCase()}`);

  return normalizeTransformText(result);
}

/** Format active foreground app context into a compact one-line summary. */
export function formatContextSummary(
  context?: TransformAppContext | ActiveAppContext | null,
): string | null {
  if (!context) {
    return null;
  }

  const parts: string[] = [];
  if (context.appName?.trim()) {
    parts.push(`App: ${context.appName.trim()}`);
  }
  if (context.windowTitle?.trim()) {
    parts.push(`Window: ${context.windowTitle.trim()}`);
  }
  if (context.url?.trim()) {
    parts.push(`URL: ${context.url.trim()}`);
  }
  const selectedText = 'selectedText' in context ? context.selectedText?.trim() : undefined;
  if (selectedText) {
    const snippet = selectedText.length > 240 ? `${selectedText.slice(0, 237)}...` : selectedText;
    parts.push(`Selected Text: "${snippet}"`);
  }

  return parts.length > 0 ? parts.join(' | ') : null;
}

function splitSentences(text: string): string[] {
  const normalized = normalizeTransformText(text);
  if (!normalized) {
    return [];
  }

  const lines = normalized
    .split('\n')
    .map((line) => line.replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);

  const sentences: string[] = [];
  for (const line of lines) {
    const parts = line
      .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(\[])/)
      .map((part) => part.trim())
      .filter(Boolean);
    sentences.push(...parts);
  }

  return sentences;
}

function ensureSentenceEnding(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return '';
  }
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/** Derive a concise title from transcript text and keywords. */
export function derivePromptTitle(
  transcript: string,
  keywords: readonly string[] = [],
  preset: TransformPreset = 'structured-prompt',
): string {
  const sentences = splitSentences(transcript);
  const first = sentences[0] ?? normalizeTransformText(transcript);
  if (first) {
    const stripped = first
      .replace(
        /^(?:please|can you|could you|i want(?: you)? to|i need(?: you)? to|let's|help me(?:\s+to)?|we need to)\s+/i,
        '',
      )
      .replace(/[.!?]+$/, '')
      .trim();
    const candidate = stripped || first.replace(/[.!?]+$/, '').trim();
    if (candidate) {
      const capitalized = candidate.charAt(0).toUpperCase() + candidate.slice(1);
      if (capitalized.length <= DEFAULT_MAX_TITLE_CHARS) {
        return capitalized;
      }
      const cut = capitalized.slice(0, DEFAULT_MAX_TITLE_CHARS - 3);
      const lastSpace = cut.lastIndexOf(' ');
      return `${(lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trim()}...`;
    }
  }

  if (keywords.length > 0) {
    return `${TRANSFORM_PRESETS[preset].label}: ${keywords.slice(0, 3).join(', ')}`;
  }

  return TRANSFORM_PRESETS[preset].label;
}

// ---------------------------------------------------------------------------
// Deterministic Prompt Builder & Section Parser
// ---------------------------------------------------------------------------

/**
 * Deterministically transform a cleaned voice transcript + user keywords into a
 * polished, structured prompt (used offline or as a fallback when no LLM is available).
 */
export function buildStructuredPromptTemplate(params: {
  transcript: string;
  keywords?: string | readonly string[] | null;
  preset?: TransformPreset;
  title?: string;
  context?: TransformAppContext | ActiveAppContext | null;
  customInstructions?: string;
  writingStyle?: WritingStyle;
}): { prompt: string; sections: StructuredPromptSections } {
  const preset: TransformPreset = params.preset ?? 'structured-prompt';
  const keywords = parseKeywords(params.keywords);
  const cleaned = cleanSpokenTranscriptBasic(params.transcript);
  const title = params.title?.trim() || derivePromptTitle(cleaned, keywords, preset);
  const contextSummary = formatContextSummary(params.context);
  const sentences = splitSentences(cleaned);

  const goal = sentences[0] ? ensureSentenceEnding(sentences[0]) : ensureSentenceEnding(cleaned);
  const requirements: string[] = [];
  const constraints: string[] = [];
  const acceptanceCriteria: string[] = [];
  const notes: string[] = [];

  for (let i = 0; i < sentences.length; i += 1) {
    const sentence = ensureSentenceEnding(sentences[i]);
    if (!sentence) continue;
    if (i === 0 && sentences.length > 1) {
      // Keep the primary intent in Goal, unless it also carries explicit constraints.
      if (CONSTRAINT_CUE_RE.test(sentence)) {
        constraints.push(sentence);
      }
      continue;
    }

    if (CONSTRAINT_CUE_RE.test(sentence)) {
      constraints.push(sentence);
    } else if (ACCEPTANCE_CUE_RE.test(sentence)) {
      acceptanceCriteria.push(sentence);
    } else {
      requirements.push(sentence);
    }
  }

  if (requirements.length === 0 && goal && preset !== 'summary') {
    requirements.push(goal);
  }

  if (params.customInstructions?.trim()) {
    notes.push(params.customInstructions.trim());
  }
  if (params.writingStyle && params.writingStyle !== 'natural') {
    notes.push(`Preferred style: ${params.writingStyle}`);
  }

  const sections: StructuredPromptSections = {
    title,
    goal,
    keywords,
    context: contextSummary,
    requirements,
    constraints,
    acceptanceCriteria,
    notes,
    rawTranscript: params.transcript,
  };

  const lines: string[] = [`# ${title}`];

  if (preset === 'note') {
    if (keywords.length > 0) {
      lines.push('', `**Keywords:** ${keywords.join(', ')}`);
    }
    lines.push('', '## Summary', goal);
    if (requirements.length > 0) {
      lines.push('', '## Key Points', ...requirements.map((item) => `- ${item}`));
    }
    if (acceptanceCriteria.length > 0 || constraints.length > 0) {
      const actionItems = [...acceptanceCriteria, ...constraints];
      lines.push('', '## Action Items', ...actionItems.map((item) => `- [ ] ${item}`));
    }
    if (contextSummary) {
      lines.push('', '## Context', contextSummary);
    }
  } else if (preset === 'summary') {
    lines.push('', '## TL;DR', goal);
    if (keywords.length > 0) {
      lines.push('', '## Keywords', keywords.map((k) => `\`${k}\``).join(' '));
    }
    const takeaways = [...requirements, ...constraints, ...acceptanceCriteria];
    if (takeaways.length > 0) {
      lines.push('', '## Key Takeaways', ...takeaways.map((item) => `- ${item}`));
    }
    if (contextSummary) {
      lines.push('', '## Context', contextSummary);
    }
  } else if (preset === 'action-items') {
    if (keywords.length > 0) {
      lines.push('', `**Keywords:** ${keywords.join(', ')}`);
    }
    const items = Array.from(new Set([goal, ...requirements, ...acceptanceCriteria].filter(Boolean)));
    lines.push('', '## Action Items', ...items.map((item) => `- [ ] ${item}`));
    if (constraints.length > 0) {
      lines.push('', '## Constraints', ...constraints.map((item) => `- ${item}`));
    }
    if (contextSummary) {
      lines.push('', '## Context', contextSummary);
    }
  } else {
    // 'structured-prompt', 'coding-task', or 'custom'
    lines.push('', '## Goal', goal);
    if (keywords.length > 0) {
      lines.push('', '## Keywords & Focus', keywords.map((k) => `- ${k}`).join('\n'));
    }
    if (contextSummary) {
      lines.push('', '## Context', contextSummary);
    }
    if (requirements.length > 0) {
      lines.push(
        '',
        preset === 'coding-task' ? '## Implementation Requirements' : '## Requirements',
        ...requirements.map((item) => `- ${item}`),
      );
    }
    if (constraints.length > 0) {
      lines.push('', '## Constraints', ...constraints.map((item) => `- ${item}`));
    }
    if (acceptanceCriteria.length > 0) {
      lines.push('', '## Verification & Done Criteria', ...acceptanceCriteria.map((item) => `- ${item}`));
    }
    if (notes.length > 0) {
      lines.push('', '## Additional Instructions', ...notes.map((item) => `- ${item}`));
    }
  }

  return {
    prompt: lines.join('\n').trim(),
    sections,
  };
}

/**
 * Parse Markdown headings back into `StructuredPromptSections` after LLM polishing,
 * falling back cleanly when the LLM chooses slightly different section headings.
 */
export function parseStructuredPromptSections(
  promptText: string,
  fallback: {
    rawTranscript: string;
    keywords: readonly string[];
    title?: string;
    context?: string | null;
  },
): StructuredPromptSections {
  const normalized = normalizeTransformText(promptText);
  const lines = normalized.split('\n');

  let title = fallback.title?.trim() || '';
  const buckets = new Map<string, string[]>();
  let currentHeading = '_preamble';

  for (const line of lines) {
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1 && !title) {
      title = h1[1].trim();
      continue;
    }

    const h2 = line.match(/^#{2,3}\s+(.+)$/);
    if (h2) {
      currentHeading = h2[1].trim().toLowerCase();
      if (!buckets.has(currentHeading)) {
        buckets.set(currentHeading, []);
      }
      continue;
    }

    const list = buckets.get(currentHeading) ?? [];
    list.push(line);
    buckets.set(currentHeading, list);
  }

  const readSectionLines = (patterns: RegExp[]): string[] => {
    for (const [heading, content] of buckets.entries()) {
      if (patterns.some((re) => re.test(heading))) {
        return content
          .map((l) => l.replace(/^[-*•]\s+(?:\[[ xX]\]\s+)?/, '').trim())
          .filter(Boolean);
      }
    }
    return [];
  };

  const goalLines = readSectionLines([/^(?:goal|objective|summary|tl;?dr)$/i]);
  const keywordLines = readSectionLines([/keywords?/i, /tags?/i, /focus/i]);
  const contextLines = readSectionLines([/^context$/i]);
  const reqLines = readSectionLines([
    /requirements?/i,
    /key\s+points?/i,
    /takeaways?/i,
    /action\s+items?/i,
    /details?/i,
    /steps?/i,
  ]);
  const constraintLines = readSectionLines([/constraints?/i, /guardrails?/i, /scope/i]);
  const acceptanceLines = readSectionLines([/verification/i, /acceptance/i, /done/i, /testing/i]);
  const noteLines = readSectionLines([/notes?/i, /instructions?/i]);

  const rawPreambleLines = buckets.get('_preamble') ?? [];
  const inlineKeywordLines: string[] = [];
  const cleanPreambleLines: string[] = [];
  for (const line of rawPreambleLines) {
    const kwMatch = line.match(/^\*\*(?:Keywords?|Tags?)\s*:\*\*\s*(.+)$/i);
    if (kwMatch) {
      inlineKeywordLines.push(kwMatch[1]);
    } else {
      cleanPreambleLines.push(line);
    }
  }

  const parsedKeywords = mergeKeywords(
    fallback.keywords,
    keywordLines.map((l) => l.replace(/`/g, '')),
    inlineKeywordLines.map((l) => l.replace(/`/g, '')),
  );

  const preamble = cleanPreambleLines.join(' ').trim();
  const goal = goalLines.join(' ').trim() || preamble || normalized.split('\n')[0] || '';

  return {
    title: title || derivePromptTitle(goal || fallback.rawTranscript, parsedKeywords),
    goal,
    keywords: parsedKeywords,
    context: contextLines.length > 0 ? contextLines.join(' ') : (fallback.context ?? null),
    requirements: reqLines,
    constraints: constraintLines,
    acceptanceCriteria: acceptanceLines,
    notes: noteLines,
    rawTranscript: fallback.rawTranscript,
  };
}

/**
 * Build system & user chat messages for LLM-powered transcript-to-prompt transformation.
 */
export function buildTransformLlmMessages(params: {
  cleanedTranscript: string;
  keywords: readonly string[];
  preset: TransformPreset;
  title?: string;
  context?: TransformAppContext | ActiveAppContext | null;
  customInstructions?: string;
  writingStyle?: WritingStyle;
  language?: string;
}): { systemPrompt: string; userPrompt: string } {
  const presetMeta = TRANSFORM_PRESETS[params.preset];
  const contextSummary = formatContextSummary(params.context);

  const systemParts: string[] = [
    'You are Open Flow’s Transform & Prompt Engine.',
    'Convert raw spoken voice dictation and user keywords into a crisp, well-structured Markdown prompt or note.',
    'Rules:',
    '1. Preserve every requirement, constraint, technical term, and keyword from the speaker without inventing unrelated facts or answering questions inside the dictation.',
    '2. Fix spoken filler words, false starts, and mid-sentence self-corrections (e.g., "use Postgres, actually SQLite" -> "Use SQLite").',
    '3. Incorporate all provided user keywords accurately and preserve their exact technical spelling.',
    '4. Output ONLY the final structured Markdown document — no preamble, no explanations, and no outer ```markdown code fence.',
  ];

  if (params.preset === 'coding-task') {
    systemParts.push(
      '5. Structure with clear headings: `# <Title>`, `## Goal`, `## Keywords & Focus`, `## Implementation Requirements`, `## Constraints`, and `## Verification & Done Criteria`.',
    );
  } else if (params.preset === 'note') {
    systemParts.push(
      '5. Structure as a clean note with `# <Title>`, `**Keywords:** ...`, `## Summary`, `## Key Points`, and `## Action Items` (as `- [ ]` checkboxes if tasks exist).',
    );
  } else if (params.preset === 'summary') {
    systemParts.push(
      '5. Structure as `# <Title>`, `## TL;DR`, `## Keywords`, and `## Key Takeaways`.',
    );
  } else if (params.preset === 'action-items') {
    systemParts.push(
      '5. Structure as `# <Title>`, `**Keywords:** ...`, `## Action Items` (using `- [ ]` checkboxes), and `## Constraints` if applicable.',
    );
  } else {
    systemParts.push(
      '5. Structure with `# <Title>`, `## Goal`, `## Keywords & Focus`, `## Requirements`, and `## Constraints` / `## Verification` when applicable.',
    );
  }

  if (params.writingStyle && params.writingStyle !== 'natural') {
    systemParts.push(`Target writing style: ${params.writingStyle}.`);
  }
  if (params.language && params.language.toLowerCase() !== 'auto') {
    systemParts.push(`Output language: ${params.language}.`);
  }
  if (params.customInstructions?.trim()) {
    systemParts.push(`Custom instructions: ${params.customInstructions.trim()}`);
  }

  const userParts: string[] = [`Preset: ${presetMeta.label} (${params.preset})`];
  if (params.title?.trim()) {
    userParts.push(`Requested Title: ${params.title.trim()}`);
  }
  if (params.keywords.length > 0) {
    userParts.push(`User Keywords: ${params.keywords.join(', ')}`);
  }
  if (contextSummary) {
    userParts.push(`Active Context: ${contextSummary}`);
  }
  userParts.push(`<transcript>\n${params.cleanedTranscript}\n</transcript>`);

  return {
    systemPrompt: systemParts.join('\n'),
    userPrompt: userParts.join('\n\n'),
  };
}

/**
 * Format a transformed prompt/note as a standalone Markdown document with YAML frontmatter
 * suitable for local note vaults or note-taking bots.
 */
export function formatNoteMarkdown(params: {
  title: string;
  structuredPrompt: string;
  keywords: readonly string[];
  rawTranscript: string;
  preset: TransformPreset;
  createdAt?: number;
  appName?: string | null;
  tags?: readonly string[];
}): string {
  const createdIso = new Date(params.createdAt ?? Date.now()).toISOString();
  const allTags = mergeKeywords(params.keywords, params.tags);
  const yamlQuote = (value: string): string => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

  const frontmatter: string[] = [
    '---',
    `title: ${yamlQuote(params.title)}`,
    `createdAt: ${yamlQuote(createdIso)}`,
    `preset: ${yamlQuote(params.preset)}`,
    `source: "open-flow"`,
  ];

  if (params.appName?.trim()) {
    frontmatter.push(`app: ${yamlQuote(params.appName.trim())}`);
  }

  if (allTags.length > 0) {
    frontmatter.push(`keywords: [${allTags.map(yamlQuote).join(', ')}]`);
  } else {
    frontmatter.push('keywords: []');
  }
  frontmatter.push('---');

  const rawBlock = params.rawTranscript
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');

  return [
    frontmatter.join('\n'),
    '',
    params.structuredPrompt.trim(),
    '',
    '## Raw Voice Transcript',
    rawBlock,
    '',
  ].join('\n');
}

/** Create a filesystem-safe slug from a title. */
export function slugifyTitle(title: string, maxLength = 48): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, Math.max(8, maxLength))
    .replace(/-+$/g, '');
  return slug || 'voice-prompt';
}

function escapeRegExpForKeyword(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Evaluate spoken `KeywordRule` triggers against a transcript (highest priority first)
 * and return the first match along with optional stripped remaining text.
 */
export function matchKeywordRules(
  transcript: string,
  rules: readonly KeywordRule[],
): KeywordRuleMatch | null {
  const trimmed = normalizeTransformText(transcript);
  if (!trimmed || rules.length === 0) {
    return null;
  }

  const ordered = rules
    .filter((r) => r.enabled && r.keywords.length > 0)
    .slice()
    .sort((a, b) => b.priority - a.priority);

  for (const rule of ordered) {
    const flags = rule.caseSensitive ? 'u' : 'iu';
    for (const rawKw of rule.keywords) {
      const kw = rawKw.trim();
      if (!kw) continue;

      let matchedText: string | null = null;
      let remainingText = trimmed;

      if (rule.matchPosition === 'regex') {
        try {
          const re = new RegExp(kw, flags);
          const m = re.exec(trimmed);
          if (m) {
            matchedText = m[0];
            if (rule.stripKeyword) {
              remainingText = normalizeTransformText(
                `${trimmed.slice(0, m.index)} ${trimmed.slice(m.index + m[0].length)}`,
              );
            }
          }
        } catch {
          continue;
        }
      } else {
        const escaped = escapeRegExpForKeyword(kw);
        let pattern: string;
        if (rule.matchPosition === 'exact') {
          pattern = `^${escaped}[.!?]?$`;
        } else if (rule.matchPosition === 'prefix') {
          pattern = `^${escaped}(?:[:,\\s-]+|$)`;
        } else if (rule.matchPosition === 'suffix') {
          pattern = `(?:^|[\\s,]+)${escaped}[.!?]?$`;
        } else {
          pattern = `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`;
        }
        const re = new RegExp(pattern, flags);
        const m = re.exec(trimmed);
        if (m) {
          matchedText = kw;
          if (rule.stripKeyword) {
            remainingText = normalizeTransformText(
              `${trimmed.slice(0, m.index)} ${trimmed.slice(m.index + m[0].length)}`,
            );
          }
        }
      }

      if (matchedText !== null) {
        return {
          rule,
          matchedKeyword: matchedText,
          remainingText,
        };
      }
    }
  }

  return null;
}
