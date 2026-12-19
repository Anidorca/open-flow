import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  IPC_CHANNELS,
  type CreateSnippetEntryInput,
  type SnippetEntry,
  type SnippetMatchMode,
  type UpdateSnippetEntryInput,
} from '../../../shared/types';

export type SnippetsFilterTab = 'all' | 'active' | 'paused';
export type SnippetsSortOrder = 'newest' | 'oldest' | 'alphabetical' | 'most-used';

export interface SnippetAddRequest {
  nonce: number;
  trigger?: string;
  expansion?: string;
  description?: string;
  matchMode?: SnippetMatchMode;
}

export interface SnippetsViewProps {
  /** Controlled list of snippet entries from parent state. */
  entries?: SnippetEntry[];
  /** Initial entries used in uncontrolled mode when storage/IPC is empty. */
  initialEntries?: SnippetEntry[];
  /** Optional loading state override. */
  loading?: boolean;
  /** Custom loader callback (overrides IPC/localStorage loading). */
  onLoad?: () => Promise<SnippetEntry[]> | SnippetEntry[];
  /** Custom create callback. */
  onAdd?: (
    input: CreateSnippetEntryInput,
  ) => Promise<SnippetEntry | void> | SnippetEntry | void;
  /** Custom update callback. */
  onUpdate?: (
    input: UpdateSnippetEntryInput,
  ) => Promise<SnippetEntry | void> | SnippetEntry | void;
  /** Custom delete callback. */
  onDelete?: (id: string) => Promise<boolean | void> | boolean | void;
  /** Optional external request to open the Add Snippet modal pre-filled. */
  addSnippetRequest?: SnippetAddRequest | null;
  /** Called after `addSnippetRequest` has opened the modal. */
  onAddSnippetRequestHandled?: () => void;
  /** Optional extra CSS class on the root container. */
  className?: string;
}

interface ToastState {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface ParsedJsonImport {
  validItems: CreateSnippetEntryInput[];
  duplicateCount: number;
  skippedInvalidCount: number;
}

interface SnippetModalFormState {
  mode: 'add' | 'edit';
  editingId: string | null;
  trigger: string;
  expansion: string;
  description: string;
  aliasesText: string;
  matchMode: SnippetMatchMode;
  enabled: boolean;
}

interface TriggerMatchResult {
  snippet: SnippetEntry;
  matchedPhrase: string;
  expandedText: string;
}

const STORAGE_KEY = 'open-flow:snippets:v1';
const MAX_TRIGGER_LENGTH = 120;
const MAX_EXPANSION_LENGTH = 4000;
const MAX_IMPORT_BYTES = 3 * 1024 * 1024;
const MAX_IMPORT_ENTRIES = 2000;

const MATCH_MODE_OPTIONS: readonly {
  value: SnippetMatchMode;
  label: string;
  hint: string;
}[] = [
  {
    value: 'exact',
    label: 'Exact',
    hint: 'Expands when the spoken utterance matches the trigger exactly.',
  },
  {
    value: 'prefix',
    label: 'Prefix',
    hint: 'Expands when an utterance starts with the trigger phrase.',
  },
  {
    value: 'contains',
    label: 'Contains',
    hint: 'Expands whenever the trigger phrase appears anywhere in dictation.',
  },
];

const VALID_MATCH_MODES = new Set<SnippetMatchMode>(['exact', 'prefix', 'contains']);

const STARTER_EXAMPLES: readonly {
  id: string;
  trigger: string;
  expansion: string;
  description: string;
  matchMode: SnippetMatchMode;
}[] = [
  {
    id: 'linkedin',
    trigger: 'my LinkedIn',
    expansion: 'https://www.linkedin.com/in/your-name/',
    description: 'Share your profile link instantly',
    matchMode: 'exact',
  },
  {
    id: 'intro-email',
    trigger: 'intro email',
    expansion:
      'Hey! Thanks for connecting — would love to find 20 minutes to chat later this week. Let me know what times work best for you.',
    description: 'Friendly outreach opener',
    matchMode: 'exact',
  },
  {
    id: 'rewrite-prompt',
    trigger: 'rewrite prompt',
    expansion: 'Rewrite this to be clearer, warmer, and more concise while keeping all key facts:',
    description: 'Quick AI editing instruction',
    matchMode: 'prefix',
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function cleanInline(value: string): string {
  return value.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g, '');
}

function normalizeTriggerKey(value: string): string {
  return cleanInline(value).toLowerCase();
}

function normalizeForSpeechMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAliases(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = cleanInline(part);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `snip-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeSnippet(raw: unknown): SnippetEntry | null {
  if (!isRecord(raw)) return null;

  const rawTrigger =
    typeof raw.trigger === 'string'
      ? raw.trigger
      : typeof raw.phrase === 'string'
        ? raw.phrase
        : '';
  const trigger = cleanInline(rawTrigger);

  const rawExpansion =
    typeof raw.expansion === 'string'
      ? raw.expansion
      : typeof raw.content === 'string'
        ? raw.content
        : typeof raw.replacement === 'string'
          ? raw.replacement
          : '';

  if (!trigger || rawExpansion.trim().length === 0) return null;

  const description = typeof raw.description === 'string' ? cleanInline(raw.description) : '';
  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases
        .filter((item): item is string => typeof item === 'string')
        .map(cleanInline)
        .filter(Boolean)
    : [];

  const matchMode =
    typeof raw.matchMode === 'string' && VALID_MATCH_MODES.has(raw.matchMode as SnippetMatchMode)
      ? (raw.matchMode as SnippetMatchMode)
      : 'exact';

  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : generateId(),
    trigger,
    expansion: rawExpansion,
    description,
    aliases,
    matchMode,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    usageCount:
      typeof raw.usageCount === 'number' && Number.isFinite(raw.usageCount) ? raw.usageCount : 0,
    createdAt,
    updatedAt,
  };
}

function readLocalSnippets(): SnippetEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeSnippet).filter((item): item is SnippetEntry => item !== null);
  } catch {
    return [];
  }
}

function writeLocalSnippets(entries: SnippetEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage errors.
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  const win = getWindowRecord();
  const candidates = win
    ? [win.openflow, win.openFlow, win.electronAPI, win.api, win.electron].filter(isRecord)
    : [];

  for (const candidate of candidates) {
    const clipboardNs = candidate.clipboard;
    if (isRecord(clipboardNs) && typeof clipboardNs.writeText === 'function') {
      try {
        await (clipboardNs.writeText as (value: string) => Promise<void>)(text);
        return true;
      } catch {
        // Fall through to Web Clipboard API / textarea fallback.
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea copy fallback (e.g. non-HTTPS staging origins).
    }
  }

  if (typeof document !== 'undefined' && document.body) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      textarea.setSelectionRange(0, text.length);
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      document.body.removeChild(textarea);
    }
  }

  return false;
}

interface SnippetsBridge {
  hasIpc: boolean;
  isWebShim: boolean;
  list: () => Promise<SnippetEntry[]>;
  add: (input: CreateSnippetEntryInput) => Promise<SnippetEntry>;
  update: (input: UpdateSnippetEntryInput, current: SnippetEntry) => Promise<SnippetEntry>;
  remove: (id: string) => Promise<boolean>;
}

function getWindowRecord(): Record<string, unknown> | undefined {
  if (typeof window === 'undefined') return undefined;
  return window as unknown as Record<string, unknown>;
}

function resolveSnippetsBridge(): SnippetsBridge {
  const win = getWindowRecord();
  const candidates = win
    ? [win.openflow, win.openFlow, win.electronAPI, win.api, win.electron].filter(isRecord)
    : [];

  // 1. Canonical OpenFlowApi.invoke (src/shared/types.ts)
  for (const candidate of candidates) {
    if (typeof candidate.invoke === 'function') {
      const invoke = candidate.invoke as (channel: string, ...args: unknown[]) => Promise<unknown>;
      return {
        hasIpc: true,
        isWebShim: candidate.isWebShim === true,
        list: async () => {
          const res = await invoke(IPC_CHANNELS.SNIPPETS_LIST);
          return Array.isArray(res)
            ? res.map(normalizeSnippet).filter((item): item is SnippetEntry => item !== null)
            : [];
        },
        add: async (input) => {
          const res = await invoke(IPC_CHANNELS.SNIPPETS_ADD, input);
          const normalized = normalizeSnippet(res);
          if (normalized) return normalized;
          const now = Date.now();
          return {
            id: generateId(),
            trigger: input.trigger,
            expansion: input.expansion,
            description: input.description ?? '',
            aliases: input.aliases ?? [],
            matchMode: input.matchMode ?? 'exact',
            enabled: input.enabled ?? true,
            usageCount: 0,
            createdAt: now,
            updatedAt: now,
          };
        },
        update: async (input, current) => {
          const res = await invoke(IPC_CHANNELS.SNIPPETS_UPDATE, input);
          return (
            normalizeSnippet(res) ?? {
              ...current,
              ...input,
              updatedAt: Date.now(),
            }
          );
        },
        remove: async (id) => {
          const res = await invoke(IPC_CHANNELS.SNIPPETS_DELETE, id);
          return typeof res === 'boolean' ? res : true;
        },
      };
    }
  }

  // 2. Preload domain namespace (`window.openflow.snippets`)
  for (const candidate of candidates) {
    const snippetsNs = candidate.snippets;
    if (isRecord(snippetsNs) && typeof snippetsNs.list === 'function') {
      const listFn = snippetsNs.list as () => Promise<unknown[]>;
      const upsertFn =
        typeof snippetsNs.upsert === 'function'
          ? (snippetsNs.upsert as (input: unknown) => Promise<unknown>)
          : null;
      const addFn =
        typeof snippetsNs.add === 'function'
          ? (snippetsNs.add as (input: unknown) => Promise<unknown>)
          : null;
      const updateFn =
        typeof snippetsNs.update === 'function'
          ? (snippetsNs.update as (input: unknown) => Promise<unknown>)
          : null;
      const deleteFn =
        typeof snippetsNs.delete === 'function'
          ? (snippetsNs.delete as (id: string) => Promise<unknown>)
          : typeof snippetsNs.remove === 'function'
            ? (snippetsNs.remove as (id: string) => Promise<unknown>)
            : null;

      return {
        hasIpc: true,
        isWebShim: candidate.isWebShim === true,
        list: async () => {
          const res = await listFn();
          return Array.isArray(res)
            ? res.map(normalizeSnippet).filter((item): item is SnippetEntry => item !== null)
            : [];
        },
        add: async (input) => {
          const now = Date.now();
          const fn = addFn ?? upsertFn;
          if (fn) {
            const res = await fn({
              trigger: input.trigger,
              expansion: input.expansion,
              content: input.expansion,
              description: input.description ?? '',
              aliases: input.aliases ?? [],
              matchMode: input.matchMode ?? 'exact',
              enabled: input.enabled ?? true,
            });
            const normalized = normalizeSnippet(res);
            if (normalized) return normalized;
          }
          return {
            id: generateId(),
            trigger: input.trigger,
            expansion: input.expansion,
            description: input.description ?? '',
            aliases: input.aliases ?? [],
            matchMode: input.matchMode ?? 'exact',
            enabled: input.enabled ?? true,
            usageCount: 0,
            createdAt: now,
            updatedAt: now,
          };
        },
        update: async (input, current) => {
          const fn = updateFn ?? upsertFn;
          if (fn) {
            const nextTrigger = input.trigger ?? current.trigger;
            const nextExpansion = input.expansion ?? current.expansion;
            const res = await fn({
              id: current.id,
              trigger: nextTrigger,
              expansion: nextExpansion,
              content: nextExpansion,
              description: input.description ?? current.description,
              aliases: input.aliases ?? current.aliases,
              matchMode: input.matchMode ?? current.matchMode,
              enabled: input.enabled ?? current.enabled,
            });
            const normalized = normalizeSnippet(res);
            if (normalized) return normalized;
          }
          return {
            ...current,
            ...input,
            updatedAt: Date.now(),
          };
        },
        remove: async (id) => {
          if (!deleteFn) return true;
          const res = await deleteFn(id);
          return typeof res === 'boolean' ? res : true;
        },
      };
    }
  }

  // 3. Fallback localStorage bridge
  return {
    hasIpc: false,
    isWebShim: false,
    list: async () => readLocalSnippets(),
    add: async (input) => {
      const now = Date.now();
      const created: SnippetEntry = {
        id: generateId(),
        trigger: input.trigger,
        expansion: input.expansion,
        description: input.description ?? '',
        aliases: input.aliases ?? [],
        matchMode: input.matchMode ?? 'exact',
        enabled: input.enabled ?? true,
        usageCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const next = [created, ...readLocalSnippets()];
      writeLocalSnippets(next);
      return created;
    },
    update: async (input, current) => {
      const updated: SnippetEntry = {
        ...current,
        ...input,
        updatedAt: Date.now(),
      };
      const next = readLocalSnippets().map((item) => (item.id === current.id ? updated : item));
      writeLocalSnippets(next);
      return updated;
    },
    remove: async (id) => {
      const existing = readLocalSnippets();
      const next = existing.filter((item) => item.id !== id);
      writeLocalSnippets(next);
      return next.length !== existing.length;
    },
  };
}

function parseSnippetsJson(
  text: string,
  existingTriggers: Set<string>,
): ParsedJsonImport | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: 'Invalid JSON syntax. Please check the file and try again.' };
  }

  let rawItems: unknown[] = [];

  if (Array.isArray(parsed)) {
    rawItems = parsed;
  } else if (isRecord(parsed) && Array.isArray(parsed.snippets)) {
    rawItems = parsed.snippets;
  } else if (
    isRecord(parsed) &&
    ('trigger' in parsed || 'phrase' in parsed) &&
    ('expansion' in parsed || 'content' in parsed || 'replacement' in parsed)
  ) {
    rawItems = [parsed];
  } else if (isRecord(parsed)) {
    // Support simple key -> expansion map objects (e.g. {"my link": "https://..."})
    rawItems = Object.entries(parsed).map(([trigger, expansion]) => ({
      trigger,
      expansion,
    }));
  } else {
    return { error: 'Unsupported JSON structure. Expected an array of snippets or trigger map.' };
  }

  const seenInFile = new Set<string>();
  const validItems: CreateSnippetEntryInput[] = [];
  let duplicateCount = 0;
  let skippedInvalidCount = 0;

  for (const raw of rawItems) {
    if (!isRecord(raw)) {
      skippedInvalidCount += 1;
      continue;
    }

    const rawTrigger =
      typeof raw.trigger === 'string'
        ? raw.trigger
        : typeof raw.phrase === 'string'
          ? raw.phrase
          : '';
    const rawExpansion =
      typeof raw.expansion === 'string'
        ? raw.expansion
        : typeof raw.content === 'string'
          ? raw.content
          : typeof raw.replacement === 'string'
            ? raw.replacement
            : '';

    const trigger = cleanInline(rawTrigger).slice(0, MAX_TRIGGER_LENGTH);
    if (!trigger || rawExpansion.trim().length === 0) {
      skippedInvalidCount += 1;
      continue;
    }

    const expansion = rawExpansion.slice(0, MAX_EXPANSION_LENGTH);
    const key = normalizeTriggerKey(trigger);
    if (existingTriggers.has(key) || seenInFile.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seenInFile.add(key);

    const matchMode =
      typeof raw.matchMode === 'string' && VALID_MATCH_MODES.has(raw.matchMode as SnippetMatchMode)
        ? (raw.matchMode as SnippetMatchMode)
        : 'exact';

    const aliases = Array.isArray(raw.aliases)
      ? raw.aliases
          .filter((item): item is string => typeof item === 'string')
          .map(cleanInline)
          .filter(Boolean)
      : [];

    validItems.push({
      trigger,
      expansion,
      description: typeof raw.description === 'string' ? cleanInline(raw.description) : '',
      aliases,
      matchMode,
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    });
  }

  return { validItems, duplicateCount, skippedInvalidCount };
}

function matchUtteranceToSnippet(
  utterance: string,
  snippets: SnippetEntry[],
): TriggerMatchResult | null {
  const normalizedUtterance = normalizeForSpeechMatch(utterance);
  if (!normalizedUtterance) return null;

  for (const snippet of snippets) {
    if (!snippet.enabled) continue;
    const candidates = [snippet.trigger, ...snippet.aliases];
    for (const candidate of candidates) {
      const normalizedTrigger = normalizeForSpeechMatch(candidate);
      if (!normalizedTrigger) continue;

      if (snippet.matchMode === 'exact' && normalizedUtterance === normalizedTrigger) {
        return { snippet, matchedPhrase: candidate, expandedText: snippet.expansion };
      }
      if (
        snippet.matchMode === 'prefix' &&
        (normalizedUtterance === normalizedTrigger ||
          normalizedUtterance.startsWith(`${normalizedTrigger} `))
      ) {
        const triggerWordsPattern = normalizedTrigger
          .split(' ')
          .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
          .join('[\\s\\p{P}]+');
        const prefixRegex = new RegExp(`^[\\s\\p{P}]*${triggerWordsPattern}(?:[\\s\\p{P}]+(.*))?$`, 'iu');
        const match = prefixRegex.exec(utterance);
        const remainder = match?.[1]?.trim() ?? '';
        const expandedText = remainder
          ? `${snippet.expansion} ${remainder}`
          : snippet.expansion;
        return { snippet, matchedPhrase: candidate, expandedText };
      }
      if (snippet.matchMode === 'contains') {
        const padded = ` ${normalizedUtterance} `;
        if (padded.includes(` ${normalizedTrigger} `)) {
          const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const startsWord = /^[\p{L}\p{N}_]/u.test(candidate);
          const endsWord = /[\p{L}\p{N}_]$/u.test(candidate);
          const pattern = `${startsWord ? '(?<![\\p{L}\\p{N}_])' : ''}${escaped}${endsWord ? '(?![\\p{L}\\p{N}_])' : ''}`;
          const regex = new RegExp(pattern, 'giu');
          const expandedText = regex.test(utterance)
            ? utterance.replace(regex, () => snippet.expansion)
            : snippet.expansion;
          return { snippet, matchedPhrase: candidate, expandedText };
        }
      }
    }
  }
  return null;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) {
    return <>{text}</>;
  }
  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerQuery, cursor);
    if (idx === -1) {
      parts.push(text.slice(cursor));
      break;
    }
    if (idx > cursor) {
      parts.push(text.slice(cursor, idx));
    }
    parts.push(
      <mark key={`${idx}-${cursor}`} className="of-snip-highlight">
        {text.slice(idx, idx + trimmed.length)}
      </mark>,
    );
    cursor = idx + trimmed.length;
  }

  return <>{parts}</>;
}

/* ============================================================================
   Inline Icons
   ============================================================================ */

function IconSearch() {
  return (
    <svg width="14" height="14" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="4.75" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11.75 11.75L15 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3.25v9.5M3.25 8h9.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function IconUpload() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 10.5V3.25M5.25 5.75L8 3l2.75 2.75M3 11.75v1a1 1 0 001 1h8a1 1 0 001-1v-1"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconDownload() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2.75v7.25M5.25 7.5L8 10.25l2.75-2.75M3 11.75v1a1 1 0 001 1h8a1 1 0 001-1v-1"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconCopy() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.25" y="5.25" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M10.75 5.25V3.75a1 1 0 00-1-1h-6a1 1 0 00-1 1v6a1 1 0 001 1h1.5"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 8.5l3 3 6-6.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconEdit() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M11.4 2.6a1.4 1.4 0 012 2L5.5 12.5 2.75 13.25l.75-2.75 7.9-7.9z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.75 4.25h10.5M6 4.25V3a.75.75 0 01.75-.75h2.5A.75.75 0 0110 3v1.25M12 4.25l-.6 8.1a1.25 1.25 0 01-1.25 1.15H5.85a1.25 1.25 0 01-1.25-1.15L4 4.25"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconPlay() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4.5 3.25l8 4.75-8 4.75V3.25z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/* ============================================================================
   Main Component
   ============================================================================ */

export function SnippetsView({
  entries: controlledEntries,
  initialEntries,
  loading: controlledLoading,
  onLoad,
  onAdd,
  onUpdate,
  onDelete,
  addSnippetRequest,
  onAddSnippetRequestHandled,
  className = '',
}: SnippetsViewProps = {}) {
  const baseId = useId();
  const isControlled = controlledEntries !== undefined;
  const bridge = useMemo(() => resolveSnippetsBridge(), []);

  const [internalEntries, setInternalEntries] = useState<SnippetEntry[]>(() => {
    if (controlledEntries) return controlledEntries;
    if (initialEntries) return initialEntries;
    return bridge.hasIpc || onLoad ? [] : readLocalSnippets();
  });
  const [isLoading, setIsLoading] = useState<boolean>(!isControlled && !initialEntries);

  const [activeTab, setActiveTab] = useState<SnippetsFilterTab>('all');
  const [matchModeFilter, setMatchModeFilter] = useState<SnippetMatchMode | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SnippetsSortOrder>('newest');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [expandedRowIds, setExpandedRowIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const lastClickedIndexRef = useRef<number | null>(null);
  const lastShiftKeyRef = useRef<boolean>(false);

  const [showTester, setShowTester] = useState(false);
  const [testerInput, setTesterInput] = useState('');

  const [modalForm, setModalForm] = useState<SnippetModalFormState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'single'; entry: SnippetEntry }
    | { kind: 'bulk'; entries: SnippetEntry[] }
    | null
  >(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importDragActive, setImportDragActive] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ParsedJsonImport | null>(null);
  const [importDoneCount, setImportDoneCount] = useState<number | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const modalTriggerRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);
  const handledAddNonceRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const entries = controlledEntries ?? internalEntries;
  const effectiveLoading = controlledLoading ?? isLoading;

  const showToast = useCallback((kind: ToastState['kind'], text: string) => {
    setToast({ id: Date.now(), kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => {
      setCopiedId((current) => (current === copiedId ? null : current));
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const loadEntries = useCallback(async () => {
    if (isControlled) return;
    setIsLoading(true);
    try {
      const loaded = onLoad ? await onLoad() : await bridge.list();
      if (!isMountedRef.current) return;
      setInternalEntries(loaded);
      if (!onLoad && !bridge.hasIpc) {
        writeLocalSnippets(loaded);
      }
    } catch {
      if (isMountedRef.current) {
        showToast('error', 'Failed to load snippets.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [bridge, isControlled, onLoad, showToast]);

  useEffect(() => {
    if (!isControlled && !initialEntries) {
      void loadEntries();
    } else {
      setIsLoading(false);
    }
  }, [initialEntries, isControlled, loadEntries]);

  // Keep Web Staging tabs synchronized via localStorage storage events
  useEffect(() => {
    if (
      isControlled ||
      initialEntries ||
      (bridge.hasIpc && !bridge.isWebShim) ||
      onLoad ||
      typeof window === 'undefined'
    ) {
      return undefined;
    }
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        if (bridge.isWebShim) {
          void loadEntries();
        } else {
          setInternalEntries(readLocalSnippets());
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [bridge.hasIpc, bridge.isWebShim, initialEntries, isControlled, loadEntries, onLoad]);

  const openAddModal = useCallback(
    (prefill?: {
      trigger?: string;
      expansion?: string;
      description?: string;
      matchMode?: SnippetMatchMode;
    }) => {
      setModalForm({
        mode: 'add',
        editingId: null,
        trigger: prefill?.trigger ?? '',
        expansion: prefill?.expansion ?? '',
        description: prefill?.description ?? '',
        aliasesText: '',
        matchMode: prefill?.matchMode ?? 'exact',
        enabled: true,
      });
    },
    [],
  );

  const openEditModal = useCallback((entry: SnippetEntry) => {
    setModalForm({
      mode: 'edit',
      editingId: entry.id,
      trigger: entry.trigger,
      expansion: entry.expansion,
      description: entry.description,
      aliasesText: entry.aliases.join(', '),
      matchMode: entry.matchMode,
      enabled: entry.enabled,
    });
  }, []);

  useEffect(() => {
    if (!addSnippetRequest) return;
    if (handledAddNonceRef.current === addSnippetRequest.nonce) return;
    handledAddNonceRef.current = addSnippetRequest.nonce;
    openAddModal({
      trigger: addSnippetRequest.trigger,
      expansion: addSnippetRequest.expansion,
      description: addSnippetRequest.description,
      matchMode: addSnippetRequest.matchMode,
    });
    onAddSnippetRequestHandled?.();
  }, [addSnippetRequest, onAddSnippetRequestHandled, openAddModal]);

  const isModalOpen = modalForm !== null;

  useEffect(() => {
    if (!isModalOpen) return;
    const timer = window.setTimeout(() => {
      modalTriggerRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [isModalOpen]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      const target = event.target as HTMLElement | null;
      const isTypingTarget =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        if (deleteTarget) {
          if (!isSubmitting) setDeleteTarget(null);
          return;
        }
        if (modalForm) {
          if (!isSubmitting) setModalForm(null);
          return;
        }
        if (importOpen) {
          if (!isImporting) setImportOpen(false);
          return;
        }
        if (selectedIds.size > 0) {
          setSelectedIds(new Set());
          return;
        }
        if (searchQuery && document.activeElement === searchInputRef.current) {
          setSearchQuery('');
        }
        return;
      }

      if (modalForm || deleteTarget || importOpen) return;

      if ((mod && event.key.toLowerCase() === 'f') || (event.key === '/' && !mod && !isTypingTarget)) {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (mod && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        openAddModal();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget, importOpen, isImporting, isSubmitting, modalForm, openAddModal, searchQuery, selectedIds.size]);

  const counts = useMemo(() => {
    let active = 0;
    let paused = 0;
    for (const entry of entries) {
      if (entry.enabled) active += 1;
      else paused += 1;
    }
    return { all: entries.length, active, paused };
  }, [entries]);

  const existingTriggerKeys = useMemo(
    () => new Set(entries.map((entry) => normalizeTriggerKey(entry.trigger))),
    [entries],
  );

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (activeTab === 'active' && !entry.enabled) return false;
      if (activeTab === 'paused' && entry.enabled) return false;
      if (matchModeFilter !== 'all' && entry.matchMode !== matchModeFilter) return false;
      if (!query) return true;

      return (
        entry.trigger.toLowerCase().includes(query) ||
        entry.expansion.toLowerCase().includes(query) ||
        entry.description.toLowerCase().includes(query) ||
        entry.aliases.some((alias) => alias.toLowerCase().includes(query))
      );
    });

    const sorted = [...list];
    switch (sortOrder) {
      case 'oldest':
        sorted.sort((a, b) => a.createdAt - b.createdAt);
        break;
      case 'alphabetical':
        sorted.sort(
          (a, b) =>
            a.trigger.localeCompare(b.trigger) || a.expansion.localeCompare(b.expansion),
        );
        break;
      case 'most-used':
        sorted.sort((a, b) => b.usageCount - a.usageCount || b.updatedAt - a.updatedAt);
        break;
      case 'newest':
      default:
        sorted.sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
        break;
    }
    return sorted;
  }, [activeTab, entries, matchModeFilter, searchQuery, sortOrder]);

  useEffect(() => {
    const visibleSet = new Set(filteredEntries.map((entry) => entry.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (visibleSet.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [filteredEntries]);

  const testerResult = useMemo(() => {
    if (!showTester || !testerInput.trim()) return null;
    const activeMatch = matchUtteranceToSnippet(testerInput, entries);
    if (activeMatch) return { status: 'matched' as const, ...activeMatch };

    const pausedMatch = matchUtteranceToSnippet(
      testerInput,
      entries.map((item) => ({ ...item, enabled: true })),
    );
    if (pausedMatch) {
      return { status: 'paused' as const, ...pausedMatch };
    }
    return { status: 'none' as const };
  }, [entries, showTester, testerInput]);

  const handleToggleSelectRow = useCallback(
    (entryId: string, index: number, shiftKey: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastClickedIndexRef.current !== null) {
          const start = Math.min(lastClickedIndexRef.current, index);
          const end = Math.max(lastClickedIndexRef.current, index);
          for (let i = start; i <= end; i += 1) {
            const target = filteredEntries[i];
            if (target) next.add(target.id);
          }
        } else if (next.has(entryId)) {
          next.delete(entryId);
        } else {
          next.add(entryId);
        }
        return next;
      });
      lastClickedIndexRef.current = index;
    },
    [filteredEntries],
  );

  const allVisibleSelected =
    filteredEntries.length > 0 && filteredEntries.every((entry) => selectedIds.has(entry.id));

  const toggleSelectAllVisible = useCallback(() => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(filteredEntries.map((entry) => entry.id)));
  }, [allVisibleSelected, filteredEntries]);

  const toggleExpandRow = useCallback((id: string) => {
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleCopyExpansion = useCallback(
    async (entry: SnippetEntry) => {
      const ok = await copyTextToClipboard(entry.expansion);
      if (!isMountedRef.current) return;
      if (ok) {
        setCopiedId(entry.id);
      } else {
        showToast('error', 'Could not copy snippet text to clipboard.');
      }
    },
    [showToast],
  );

  const persistCreate = useCallback(
    async (input: CreateSnippetEntryInput): Promise<SnippetEntry> => {
      let created: SnippetEntry;
      if (onAdd) {
        const result = await onAdd(input);
        const now = Date.now();
        created = result ?? {
          id: generateId(),
          trigger: input.trigger,
          expansion: input.expansion,
          description: input.description ?? '',
          aliases: input.aliases ?? [],
          matchMode: input.matchMode ?? 'exact',
          enabled: input.enabled ?? true,
          usageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
      } else {
        created = await bridge.add(input);
      }

      if (!isControlled) {
        setInternalEntries((prev) => {
          const next = [created, ...prev];
          if (!onAdd && !bridge.hasIpc) writeLocalSnippets(next);
          return next;
        });
      }
      return created;
    },
    [bridge, isControlled, onAdd],
  );

  const persistUpdate = useCallback(
    async (input: UpdateSnippetEntryInput, current: SnippetEntry): Promise<SnippetEntry> => {
      let updated: SnippetEntry;
      if (onUpdate) {
        const result = await onUpdate(input);
        updated = result ?? {
          ...current,
          ...input,
          updatedAt: Date.now(),
        };
      } else {
        updated = await bridge.update(input, current);
      }

      if (!isControlled) {
        setInternalEntries((prev) => {
          const next = prev.map((item) => (item.id === current.id ? updated : item));
          if (!onUpdate && !bridge.hasIpc) writeLocalSnippets(next);
          return next;
        });
      }
      return updated;
    },
    [bridge, isControlled, onUpdate],
  );

  const persistDelete = useCallback(
    async (id: string): Promise<boolean> => {
      if (onDelete) {
        const result = await onDelete(id);
        if (result === false) return false;
      } else {
        const ok = await bridge.remove(id);
        if (!ok) return false;
      }
      if (!isControlled) {
        setInternalEntries((prev) => {
          const next = prev.filter((item) => item.id !== id);
          if (!onDelete && !bridge.hasIpc) writeLocalSnippets(next);
          return next;
        });
      }
      return true;
    },
    [bridge, isControlled, onDelete],
  );

  const handleToggleEnabled = useCallback(
    async (entry: SnippetEntry) => {
      try {
        await persistUpdate({ id: entry.id, enabled: !entry.enabled }, entry);
        showToast(
          'info',
          entry.enabled ? `Paused “${entry.trigger}”.` : `Activated “${entry.trigger}”.`,
        );
      } catch {
        showToast('error', `Failed to update “${entry.trigger}”.`);
      }
    },
    [persistUpdate, showToast],
  );

  const submitModalForm = useCallback(async () => {
    if (!modalForm || isSubmitting) return;

    const trigger = cleanInline(modalForm.trigger);
    const expansion = modalForm.expansion;
    const description = cleanInline(modalForm.description);
    const aliases = parseAliases(modalForm.aliasesText);

    if (!trigger) {
      showToast('error', 'Please enter a voice trigger phrase.');
      modalTriggerRef.current?.focus();
      return;
    }
    if (expansion.trim().length === 0) {
      showToast('error', 'Please enter the expanded text for this snippet.');
      return;
    }
    if (expansion.length > MAX_EXPANSION_LENGTH) {
      showToast(
        'error',
        `Expansion exceeds ${MAX_EXPANSION_LENGTH.toLocaleString()} characters.`,
      );
      return;
    }

    const normalizedNew = normalizeTriggerKey(trigger);
    const duplicate = entries.find(
      (item) =>
        item.id !== modalForm.editingId && normalizeTriggerKey(item.trigger) === normalizedNew,
    );
    if (duplicate) {
      showToast('error', `A snippet triggered by “${trigger}” already exists.`);
      return;
    }

    setIsSubmitting(true);
    try {
      if (modalForm.mode === 'add') {
        await persistCreate({
          trigger,
          expansion,
          description,
          aliases,
          matchMode: modalForm.matchMode,
          enabled: modalForm.enabled,
        });
        if (!isMountedRef.current) return;
        showToast('success', `Added snippet “${trigger}”.`);
      } else if (modalForm.editingId) {
        const current = entries.find((item) => item.id === modalForm.editingId);
        if (!current) {
          setModalForm(null);
          return;
        }
        await persistUpdate(
          {
            id: current.id,
            trigger,
            expansion,
            description,
            aliases,
            matchMode: modalForm.matchMode,
            enabled: modalForm.enabled,
          },
          current,
        );
        if (!isMountedRef.current) return;
        showToast('success', `Updated snippet “${trigger}”.`);
      }
      setModalForm(null);
    } catch {
      if (isMountedRef.current) {
        showToast('error', 'Could not save snippet. Please try again.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, [entries, isSubmitting, modalForm, persistCreate, persistUpdate, showToast]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget || isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (deleteTarget.kind === 'single') {
        const ok = await persistDelete(deleteTarget.entry.id);
        if (ok) {
          showToast('success', `Deleted snippet “${deleteTarget.entry.trigger}”.`);
        } else {
          showToast('error', `Failed to delete “${deleteTarget.entry.trigger}”.`);
        }
      } else {
        let removed = 0;
        let failed = 0;
        for (const entry of deleteTarget.entries) {
          const ok = await persistDelete(entry.id);
          if (ok) removed += 1;
          else failed += 1;
        }
        setSelectedIds(new Set());
        if (failed > 0) {
          showToast('error', `Deleted ${removed}, failed to delete ${failed} snippets.`);
        } else {
          showToast(
            'success',
            `Deleted ${removed} ${removed === 1 ? 'snippet' : 'snippets'}.`,
          );
        }
      }
      if (!isMountedRef.current) return;
      setDeleteTarget(null);
    } catch {
      if (isMountedRef.current) {
        showToast('error', 'Failed to delete selected snippets.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, [deleteTarget, isSubmitting, persistDelete, showToast]);

  const handleBulkToggleEnabled = useCallback(
    async (nextEnabled: boolean) => {
      const targets = filteredEntries.filter(
        (entry) => selectedIds.has(entry.id) && entry.enabled !== nextEnabled,
      );
      if (targets.length === 0) return;
      try {
        await Promise.all(
          targets.map((entry) => persistUpdate({ id: entry.id, enabled: nextEnabled }, entry)),
        );
        setSelectedIds(new Set());
        showToast(
          'success',
          `${nextEnabled ? 'Activated' : 'Paused'} ${targets.length} ${targets.length === 1 ? 'snippet' : 'snippets'}.`,
        );
      } catch {
        showToast('error', 'Failed to update some selected snippets.');
      }
    },
    [filteredEntries, persistUpdate, selectedIds, showToast],
  );

  const handleExportJson = useCallback(() => {
    const payload = entries.map((entry) => ({
      trigger: entry.trigger,
      expansion: entry.expansion,
      description: entry.description,
      aliases: entry.aliases,
      matchMode: entry.matchMode,
      enabled: entry.enabled,
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'open-flow-snippets.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('info', `Exported ${entries.length} ${entries.length === 1 ? 'snippet' : 'snippets'}.`);
  }, [entries, showToast]);

  const processImportFile = useCallback(
    async (file: File) => {
      setImportError(null);
      setImportDoneCount(null);

      if (!file.name.toLowerCase().endsWith('.json')) {
        setImportError('Incorrect file type. Please choose a .json file.');
        return;
      }
      if (file.size > MAX_IMPORT_BYTES) {
        setImportError('File is too large (max 3 MB).');
        return;
      }

      try {
        const text =
          typeof file.text === 'function' ? await file.text() : await new Response(file).text();
        const parsed = parseSnippetsJson(text, existingTriggerKeys);
        if ('error' in parsed) {
          setImportError(parsed.error);
          return;
        }
        if (parsed.validItems.length === 0 && parsed.duplicateCount === 0) {
          setImportError('No valid snippets were found in this JSON file.');
          return;
        }
        if (parsed.validItems.length > MAX_IMPORT_ENTRIES) {
          setImportError(`Cannot import more than ${MAX_IMPORT_ENTRIES.toLocaleString()} snippets at once.`);
          return;
        }
        setImportPreview(parsed);
      } catch {
        setImportError('Could not read the selected JSON file.');
      }
    },
    [existingTriggerKeys],
  );

  const handleConfirmImport = useCallback(async () => {
    if (!importPreview || importPreview.validItems.length === 0 || isImporting) return;
    setIsImporting(true);
    try {
      let imported = 0;
      for (const item of importPreview.validItems) {
        await persistCreate(item);
        imported += 1;
      }
      if (!isMountedRef.current) return;
      setImportDoneCount(imported);
      showToast(
        'success',
        `Imported ${imported} ${imported === 1 ? 'snippet' : 'snippets'}.`,
      );
    } catch {
      if (isMountedRef.current) {
        setImportError('Import interrupted while saving snippets. Please try again.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsImporting(false);
      }
    }
  }, [importPreview, isImporting, persistCreate, showToast]);

  const selectedEntries = useMemo(
    () => filteredEntries.filter((entry) => selectedIds.has(entry.id)),
    [filteredEntries, selectedIds],
  );

  const expansionLength = modalForm?.expansion.length ?? 0;
  const expansionOverLimit = expansionLength > MAX_EXPANSION_LENGTH;
  const modalCanSubmit =
    modalForm !== null &&
    cleanInline(modalForm.trigger).length > 0 &&
    modalForm.expansion.trim().length > 0 &&
    !expansionOverLimit;

  return (
    <div className={`of-snip-root ${className}`}>
      <style>{SNIPPETS_STYLES}</style>

      {/* Header */}
      <header className="of-snip-header">
        <div>
          <h1 className="of-snip-title">Snippets</h1>
          <p className="of-snip-subtitle">
            Save text you dictate or type often — say a trigger phrase to drop it in instantly.
          </p>
        </div>

        <div className="of-snip-header-actions">
          <button
            type="button"
            className={`of-snip-btn ${showTester ? 'is-active' : ''}`}
            aria-expanded={showTester}
            onClick={() => setShowTester((prev) => !prev)}
          >
            <IconPlay />
            <span>Test trigger</span>
          </button>
          <button
            type="button"
            className="of-snip-btn"
            onClick={() => {
              setImportError(null);
              setImportPreview(null);
              setImportDoneCount(null);
              setImportOpen(true);
            }}
          >
            <IconUpload />
            <span>Import JSON</span>
          </button>
          {entries.length > 0 && (
            <button type="button" className="of-snip-btn" onClick={handleExportJson}>
              <IconDownload />
              <span>Export</span>
            </button>
          )}
          <button
            type="button"
            className="of-snip-btn of-snip-btn-primary"
            onClick={() => openAddModal()}
            data-testid="snippets-add-new-button"
          >
            <IconPlus />
            <span>Add snippet</span>
          </button>
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div role="status" aria-live="polite" className={`of-snip-toast is-${toast.kind}`}>
          <span>{toast.text}</span>
          <button
            type="button"
            className="of-snip-toast-close"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <IconClose />
          </button>
        </div>
      )}

      {/* Live Trigger Tester */}
      {showTester && (
        <section className="of-snip-tester" aria-label="Snippet trigger simulator">
          <div className="of-snip-tester-top">
            <label htmlFor={`${baseId}-tester-input`} className="of-snip-tester-label">
              Test a spoken phrase
            </label>
            <input
              id={`${baseId}-tester-input`}
              type="text"
              className="of-snip-input"
              placeholder='Try saying or typing e.g. "my LinkedIn" or "rewrite prompt make this shorter"'
              value={testerInput}
              onChange={(e) => setTesterInput(e.target.value)}
            />
          </div>
          {testerResult && (
            <div className="of-snip-tester-result">
              {testerResult.status === 'matched' && (
                <>
                  <div className="of-snip-tester-status is-matched">
                    Matched <strong>“{testerResult.matchedPhrase}”</strong> (
                    {testerResult.snippet.matchMode})
                  </div>
                  <pre className="of-snip-tester-output">{testerResult.expandedText}</pre>
                </>
              )}
              {testerResult.status === 'paused' && (
                <div className="of-snip-tester-status is-paused">
                  Matches paused snippet <strong>“{testerResult.snippet.trigger}”</strong> — enable
                  it below to activate expansion.
                </div>
              )}
              {testerResult.status === 'none' && (
                <div className="of-snip-tester-status is-none">
                  No active snippet matched that phrase.
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Starter Banner (when empty or not dismissed) */}
      {!effectiveLoading && entries.length === 0 && !bannerDismissed && (
        <section className="of-snip-banner" aria-label="Snippets quick start">
          <button
            type="button"
            className="of-snip-banner-dismiss"
            aria-label="Dismiss quick start"
            onClick={() => setBannerDismissed(true)}
          >
            <IconClose />
          </button>
          <h2 className="of-snip-banner-title">
            The stuff <em>you</em> shouldn’t have to re-type.
          </h2>
          <p className="of-snip-banner-desc">
            Save emails, links, signatures, or AI prompts — then speak the short trigger to expand
            them anywhere. Click an example below to customize it:
          </p>
          <div className="of-snip-examples">
            {STARTER_EXAMPLES.map((example) => (
              <button
                key={example.id}
                type="button"
                className="of-snip-example-row"
                onClick={() => openAddModal(example)}
              >
                <span className="of-snip-example-trigger">“{example.trigger}”</span>
                <span className="of-snip-arrow" aria-hidden="true">
                  →
                </span>
                <span className="of-snip-example-expansion">{example.expansion}</span>
              </button>
            ))}
          </div>
          <div className="of-snip-banner-cta">
            <button
              type="button"
              className="of-snip-btn of-snip-btn-primary"
              onClick={() => openAddModal()}
            >
              <IconPlus />
              <span>Add new snippet</span>
            </button>
          </div>
        </section>
      )}

      {/* Main List Card */}
      <section className="of-snip-card">
        <div className="of-snip-controls-top">
          {/* Segmented Tabs */}
          <div className="of-snip-tabs" role="tablist" aria-label="Snippets status filter">
            {(
              [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'active', label: 'Active', count: counts.active },
                { id: 'paused', label: 'Paused', count: counts.paused },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`of-snip-tab ${active ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <span>{tab.label}</span>
                  <span className="of-snip-tab-count">{tab.count}</span>
                </button>
              );
            })}
          </div>

          {selectedEntries.length > 0 ? (
            <div className="of-snip-bulk-bar" role="toolbar" aria-label="Bulk snippet actions">
              <span className="of-snip-bulk-count">{selectedEntries.length} selected</span>
              <button
                type="button"
                className="of-snip-btn of-snip-btn-sm"
                onClick={() => void handleBulkToggleEnabled(true)}
              >
                Activate
              </button>
              <button
                type="button"
                className="of-snip-btn of-snip-btn-sm"
                onClick={() => void handleBulkToggleEnabled(false)}
              >
                Pause
              </button>
              <button
                type="button"
                className="of-snip-btn of-snip-btn-sm of-snip-btn-danger"
                onClick={() => setDeleteTarget({ kind: 'bulk', entries: selectedEntries })}
              >
                <IconTrash />
                <span>Delete ({selectedEntries.length})</span>
              </button>
              <button
                type="button"
                className="of-snip-btn of-snip-btn-sm"
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </button>
            </div>
          ) : (
            <div className="of-snip-tools">
              <div className="of-snip-search-wrap">
                <span className="of-snip-search-icon">
                  <IconSearch />
                </span>
                <input
                  ref={searchInputRef}
                  type="search"
                  className="of-snip-search-input"
                  placeholder="Search snippets… (/)"
                  aria-label="Search snippets"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="of-snip-search-clear"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                  >
                    <IconClose />
                  </button>
                )}
              </div>

              <select
                aria-label="Sort snippets"
                className="of-snip-select"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SnippetsSortOrder)}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="alphabetical">Alphabetical (A–Z)</option>
                <option value="most-used">Most used</option>
              </select>
            </div>
          )}
        </div>

        {/* Match Mode Filter Bar */}
        <div className="of-snip-mode-bar">
          <div className="of-snip-mode-pills" role="group" aria-label="Filter by match mode">
            <button
              type="button"
              className={`of-snip-pill-btn ${matchModeFilter === 'all' ? 'is-active' : ''}`}
              onClick={() => setMatchModeFilter('all')}
            >
              All modes
            </button>
            {MATCH_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`of-snip-pill-btn ${matchModeFilter === opt.value ? 'is-active' : ''}`}
                onClick={() => setMatchModeFilter(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {filteredEntries.length > 0 && (
            <label className="of-snip-select-all">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
              />
              <span>Select all ({filteredEntries.length})</span>
            </label>
          )}
        </div>

        {/* List / Loading / Empty */}
        {effectiveLoading ? (
          <div className="of-snip-loading" aria-busy="true">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="of-snip-skeleton-row" />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="of-snip-empty">
            <p className="of-snip-empty-title">
              {searchQuery.trim() || matchModeFilter !== 'all' || activeTab !== 'all'
                ? 'No matching snippets found'
                : 'No snippets yet'}
            </p>
            <p className="of-snip-empty-desc">
              {searchQuery.trim() || matchModeFilter !== 'all' || activeTab !== 'all'
                ? 'Try clearing your search or switching filter tabs.'
                : 'Create voice-activated shortcuts for email templates, links, signatures, or prompts.'}
            </p>
            {(searchQuery.trim() || matchModeFilter !== 'all' || activeTab !== 'all') && (
              <button
                type="button"
                className="of-snip-btn"
                onClick={() => {
                  setSearchQuery('');
                  setMatchModeFilter('all');
                  setActiveTab('all');
                }}
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <ul className="of-snip-list" aria-label="Voice snippets">
            {filteredEntries.map((entry, index) => {
              const isSelected = selectedIds.has(entry.id);
              const isExpanded = expandedRowIds.has(entry.id);
              const isLong =
                entry.expansion.length > 140 || entry.expansion.includes('\n');
              const isCopied = copiedId === entry.id;

              return (
                <li
                  key={entry.id}
                  className={`of-snip-row ${isSelected ? 'is-selected' : ''} ${!entry.enabled ? 'is-paused' : ''}`}
                >
                  <div className="of-snip-row-left">
                    <input
                      type="checkbox"
                      className="of-snip-checkbox"
                      aria-label={`Select snippet ${entry.trigger}`}
                      checked={isSelected}
                      onMouseDown={(e) => {
                        lastShiftKeyRef.current = e.shiftKey;
                      }}
                      onChange={() => {
                        const shiftKey = lastShiftKeyRef.current;
                        lastShiftKeyRef.current = false;
                        handleToggleSelectRow(entry.id, index, shiftKey);
                      }}
                    />

                    <div className="of-snip-row-body">
                      <div className="of-snip-row-head">
                        <span className="of-snip-trigger-chip">
                          “<HighlightedText text={entry.trigger} query={searchQuery} />”
                        </span>
                        <span className="of-snip-arrow" aria-hidden="true">
                          →
                        </span>
                        <span className="of-snip-badge of-snip-badge-mode">
                          {entry.matchMode}
                        </span>
                        {!entry.enabled && (
                          <span className="of-snip-badge is-muted">Paused</span>
                        )}
                        {entry.usageCount > 0 && (
                          <span className="of-snip-badge is-muted">
                            {entry.usageCount} {entry.usageCount === 1 ? 'use' : 'uses'}
                          </span>
                        )}
                      </div>

                      <div
                        className={`of-snip-expansion ${isExpanded ? 'is-expanded' : ''}`}
                      >
                        <HighlightedText text={entry.expansion} query={searchQuery} />
                      </div>

                      {isLong && (
                        <button
                          type="button"
                          className="of-snip-expand-link"
                          onClick={() => toggleExpandRow(entry.id)}
                        >
                          {isExpanded ? 'Show less' : 'Show full expansion'}
                        </button>
                      )}

                      {(entry.description || entry.aliases.length > 0) && (
                        <div className="of-snip-meta-line">
                          {entry.description && (
                            <span className="of-snip-desc">
                              <HighlightedText text={entry.description} query={searchQuery} />
                            </span>
                          )}
                          {entry.aliases.map((alias) => (
                            <span key={alias} className="of-snip-alias-chip">
                              aka “<HighlightedText text={alias} query={searchQuery} />”
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="of-snip-row-actions">
                    <button
                      type="button"
                      className={`of-snip-icon-btn ${isCopied ? 'is-copied' : ''}`}
                      aria-label={`Copy expansion for ${entry.trigger}`}
                      title={isCopied ? 'Copied!' : 'Copy expansion'}
                      onClick={() => void handleCopyExpansion(entry)}
                    >
                      {isCopied ? <IconCheck /> : <IconCopy />}
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={entry.enabled}
                      aria-label={`${entry.enabled ? 'Pause' : 'Activate'} ${entry.trigger}`}
                      title={entry.enabled ? 'Active' : 'Paused'}
                      className={`of-snip-switch ${entry.enabled ? 'is-on' : ''}`}
                      onClick={() => void handleToggleEnabled(entry)}
                    >
                      <span className="of-snip-switch-thumb" />
                    </button>

                    <button
                      type="button"
                      className="of-snip-icon-btn"
                      aria-label={`Edit ${entry.trigger}`}
                      title="Edit"
                      onClick={() => openEditModal(entry)}
                    >
                      <IconEdit />
                    </button>

                    <button
                      type="button"
                      className="of-snip-icon-btn is-danger"
                      aria-label={`Delete ${entry.trigger}`}
                      title="Delete"
                      onClick={() => setDeleteTarget({ kind: 'single', entry })}
                    >
                      <IconTrash />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Add / Edit Snippet Modal */}
      {modalForm && (
        <div
          className="of-snip-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setModalForm(null);
          }}
        >
          <div
            className="of-snip-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-modal-title`}
          >
            <div className="of-snip-modal-header">
              <h2 id={`${baseId}-modal-title`} className="of-snip-modal-title">
                {modalForm.mode === 'add' ? 'Add snippet' : 'Edit snippet'}
              </h2>
              <button
                type="button"
                className="of-snip-icon-btn"
                aria-label="Close modal"
                onClick={() => !isSubmitting && setModalForm(null)}
              >
                <IconClose />
              </button>
            </div>

            <form
              className="of-snip-modal-form"
              onSubmit={(e) => {
                e.preventDefault();
                void submitModalForm();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void submitModalForm();
                }
              }}
            >
              <div className="of-snip-field-grid">
                <div className="of-snip-field">
                  <label htmlFor={`${baseId}-trigger`} className="of-snip-label">
                    Voice trigger
                  </label>
                  <input
                    ref={modalTriggerRef}
                    id={`${baseId}-trigger`}
                    type="text"
                    className="of-snip-input"
                    placeholder="e.g. my calendar link"
                    maxLength={MAX_TRIGGER_LENGTH}
                    value={modalForm.trigger}
                    onChange={(e) =>
                      setModalForm((prev) => (prev ? { ...prev, trigger: e.target.value } : prev))
                    }
                  />
                </div>

                <div className="of-snip-field">
                  <label htmlFor={`${baseId}-match-mode`} className="of-snip-label">
                    Match mode
                  </label>
                  <select
                    id={`${baseId}-match-mode`}
                    className="of-snip-input"
                    value={modalForm.matchMode}
                    onChange={(e) =>
                      setModalForm((prev) =>
                        prev ? { ...prev, matchMode: e.target.value as SnippetMatchMode } : prev,
                      )
                    }
                  >
                    {MATCH_MODE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="of-snip-mode-hint">
                {MATCH_MODE_OPTIONS.find((opt) => opt.value === modalForm.matchMode)?.hint}
              </p>

              <div className="of-snip-field">
                <div className="of-snip-label-row">
                  <label htmlFor={`${baseId}-expansion`} className="of-snip-label">
                    Expanded text
                  </label>
                  <span
                    className={`of-snip-counter ${expansionOverLimit ? 'is-over' : ''}`}
                  >
                    {expansionLength}/{MAX_EXPANSION_LENGTH}
                  </span>
                </div>
                <textarea
                  id={`${baseId}-expansion`}
                  className="of-snip-textarea"
                  rows={6}
                  placeholder="Text inserted when you say the trigger phrase…"
                  value={modalForm.expansion}
                  onChange={(e) =>
                    setModalForm((prev) =>
                      prev ? { ...prev, expansion: e.target.value } : prev,
                    )
                  }
                />
              </div>

              <div className="of-snip-field-grid is-equal">
                <div className="of-snip-field">
                  <label htmlFor={`${baseId}-description`} className="of-snip-label">
                    Description (optional)
                  </label>
                  <input
                    id={`${baseId}-description`}
                    type="text"
                    className="of-snip-input"
                    placeholder="Short note for yourself"
                    value={modalForm.description}
                    onChange={(e) =>
                      setModalForm((prev) =>
                        prev ? { ...prev, description: e.target.value } : prev,
                      )
                    }
                  />
                </div>

                <div className="of-snip-field">
                  <label htmlFor={`${baseId}-aliases`} className="of-snip-label">
                    Trigger aliases (optional)
                  </label>
                  <input
                    id={`${baseId}-aliases`}
                    type="text"
                    className="of-snip-input"
                    placeholder="Comma-separated (e.g. booking link, cal link)"
                    value={modalForm.aliasesText}
                    onChange={(e) =>
                      setModalForm((prev) =>
                        prev ? { ...prev, aliasesText: e.target.value } : prev,
                      )
                    }
                  />
                </div>
              </div>

              <label className="of-snip-check-label">
                <input
                  type="checkbox"
                  checked={modalForm.enabled}
                  onChange={(e) =>
                    setModalForm((prev) => (prev ? { ...prev, enabled: e.target.checked } : prev))
                  }
                />
                <span>Snippet active</span>
              </label>

              <div className="of-snip-modal-actions">
                <span className="of-snip-shortcut-hint">⌘/Ctrl + Enter to save</span>
                <div className="of-snip-modal-buttons">
                  <button
                    type="button"
                    className="of-snip-btn"
                    disabled={isSubmitting}
                    onClick={() => setModalForm(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="of-snip-btn of-snip-btn-primary"
                    disabled={isSubmitting || !modalCanSubmit}
                    data-testid="add-snippet-submit-button"
                  >
                    {isSubmitting
                      ? 'Saving…'
                      : modalForm.mode === 'add'
                        ? 'Add snippet'
                        : 'Save changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="of-snip-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setDeleteTarget(null);
          }}
        >
          <div
            className="of-snip-modal of-snip-modal-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-delete-title`}
          >
            <h2 id={`${baseId}-delete-title`} className="of-snip-modal-title">
              {deleteTarget.kind === 'single'
                ? 'Delete snippet?'
                : `Delete ${deleteTarget.entries.length} ${deleteTarget.entries.length === 1 ? 'snippet' : 'snippets'}?`}
            </h2>
            <p className="of-snip-delete-subtitle">
              {deleteTarget.kind === 'single'
                ? `“${deleteTarget.entry.trigger}” will be deleted permanently.`
                : 'The selected snippets will be deleted permanently.'}
            </p>
            <div className="of-snip-modal-buttons">
              <button
                type="button"
                className="of-snip-btn"
                disabled={isSubmitting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="of-snip-btn of-snip-btn-danger-solid"
                disabled={isSubmitting}
                onClick={() => void handleConfirmDelete()}
              >
                {isSubmitting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* JSON Import Modal */}
      {importOpen && (
        <div
          className="of-snip-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isImporting) setImportOpen(false);
          }}
        >
          <div
            className="of-snip-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-import-title`}
          >
            <div className="of-snip-modal-header">
              <h2 id={`${baseId}-import-title`} className="of-snip-modal-title">
                Import snippets from JSON
              </h2>
              <button
                type="button"
                className="of-snip-icon-btn"
                aria-label="Close import modal"
                onClick={() => !isImporting && setImportOpen(false)}
              >
                <IconClose />
              </button>
            </div>

            {importDoneCount !== null ? (
              <div>
                <p className="of-snip-import-done-title">
                  Imported {importDoneCount} {importDoneCount === 1 ? 'snippet' : 'snippets'}!
                </p>
                <div className="of-snip-modal-buttons">
                  <button
                    type="button"
                    className="of-snip-btn of-snip-btn-primary"
                    onClick={() => setImportOpen(false)}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : importPreview ? (
              <div>
                <p className="of-snip-import-summary">
                  Ready to import <strong>{importPreview.validItems.length}</strong>{' '}
                  {importPreview.validItems.length === 1 ? 'snippet' : 'snippets'}
                  {importPreview.duplicateCount > 0
                    ? ` (${importPreview.duplicateCount} duplicate${importPreview.duplicateCount === 1 ? '' : 's'} skipped)`
                    : ''}
                  .
                </p>
                {importPreview.validItems.length > 0 && (
                  <ul className="of-snip-import-list">
                    {importPreview.validItems.slice(0, 50).map((item) => (
                      <li key={item.trigger} className="of-snip-import-item">
                        <strong className="of-snip-import-trigger">“{item.trigger}”</strong>
                        <span className="of-snip-arrow" aria-hidden="true">
                          →
                        </span>
                        <span className="of-snip-import-exp">{item.expansion}</span>
                      </li>
                    ))}
                    {importPreview.validItems.length > 50 && (
                      <li className="of-snip-import-more">
                        …and {importPreview.validItems.length - 50} more
                      </li>
                    )}
                  </ul>
                )}
                {importError && <p className="of-snip-import-error">{importError}</p>}
                <div className="of-snip-modal-buttons">
                  <button
                    type="button"
                    className="of-snip-btn"
                    disabled={isImporting}
                    onClick={() => setImportPreview(null)}
                  >
                    Choose another file
                  </button>
                  <button
                    type="button"
                    className="of-snip-btn of-snip-btn-primary"
                    disabled={isImporting || importPreview.validItems.length === 0}
                    onClick={() => void handleConfirmImport()}
                  >
                    {isImporting
                      ? 'Importing…'
                      : importPreview.validItems.length === 0
                        ? 'Nothing to import'
                        : `Import ${importPreview.validItems.length}`}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div
                  role="button"
                  tabIndex={0}
                  className={`of-snip-dropzone ${importDragActive ? 'is-dragging' : ''}`}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setImportDragActive(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setImportDragActive(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setImportDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void processImportFile(file);
                  }}
                >
                  <IconUpload />
                  <p className="of-snip-dropzone-title">
                    Drop a <strong>.json</strong> file here or click to browse
                  </p>
                  <p className="of-snip-dropzone-hint">
                    Supports arrays of <code>{`{ trigger, expansion }`}</code> or key-value maps (max 3 MB)
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processImportFile(file);
                    e.target.value = '';
                  }}
                />
                {importError && <p className="of-snip-import-error">{importError}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SnippetsView;

const SNIPPETS_STYLES = `
.of-snip-root {
  --s-bg-surface: var(--hub-bg-surface, #ffffff);
  --s-bg-subtle: var(--hub-bg-surface-subtle, #f7f7fa);
  --s-bg-hover: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.045));
  --s-bg-pill: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  --s-text: var(--hub-text-primary, #141418);
  --s-text-secondary: var(--hub-text-secondary, #5c5c66);
  --s-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --s-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  --s-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  --s-accent: var(--hub-accent, #007aff);
  --s-accent-hover: var(--hub-accent-hover, #0066dc);
  --s-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --s-accent-fg: var(--hub-accent-fg, #ffffff);
  --s-danger: var(--hub-danger, #ff3b30);
  --s-danger-soft: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --s-success: var(--hub-status-ready, #28cd41);
  --s-focus: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.3));
  --s-shadow-sm: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.06));
  --s-shadow-md: var(--hub-shadow-md, 0 12px 32px rgba(0, 0, 0, 0.16));

  color: var(--s-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  box-sizing: border-box;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .of-snip-root {
    --s-bg-surface: var(--hub-bg-surface, #1b1b1f);
    --s-bg-subtle: var(--hub-bg-surface-subtle, #222227);
    --s-bg-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
    --s-bg-pill: var(--hub-bg-pill, rgba(255, 255, 255, 0.08));
    --s-text: var(--hub-text-primary, #f5f5f7);
    --s-text-secondary: var(--hub-text-secondary, #a1a1aa);
    --s-text-tertiary: var(--hub-text-tertiary, #71717a);
    --s-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --s-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --s-accent: var(--hub-accent, #0a84ff);
    --s-accent-hover: var(--hub-accent-hover, #3399ff);
    --s-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --s-danger: var(--hub-danger, #ff453a);
    --s-danger-soft: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
  }
}

[data-theme="dark"] .of-snip-root {
  --s-bg-surface: var(--hub-bg-surface, #1b1b1f);
  --s-bg-subtle: var(--hub-bg-surface-subtle, #222227);
  --s-bg-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
  --s-bg-pill: var(--hub-bg-pill, rgba(255, 255, 255, 0.08));
  --s-text: var(--hub-text-primary, #f5f5f7);
  --s-text-secondary: var(--hub-text-secondary, #a1a1aa);
  --s-text-tertiary: var(--hub-text-tertiary, #71717a);
  --s-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --s-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --s-accent: var(--hub-accent, #0a84ff);
  --s-accent-hover: var(--hub-accent-hover, #3399ff);
  --s-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --s-danger: var(--hub-danger, #ff453a);
  --s-danger-soft: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
}

.of-snip-root *,
.of-snip-root *::before,
.of-snip-root *::after {
  box-sizing: border-box;
}

.of-snip-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-snip-title {
  margin: 0;
  font-size: 22px;
  font-weight: 680;
  letter-spacing: -0.02em;
  color: var(--s-text);
}

.of-snip-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--s-text-secondary);
}

.of-snip-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-snip-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-snip-btn:hover:not(:disabled) {
  background: var(--s-bg-hover);
}

.of-snip-btn.is-active {
  border-color: var(--s-accent);
  background: var(--s-accent-soft);
  color: var(--s-accent);
}

.of-snip-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.of-snip-btn:focus-visible {
  outline: none;
  box-shadow: var(--s-focus);
}

.of-snip-btn-sm {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

.of-snip-btn-primary {
  background: var(--s-accent);
  border-color: var(--s-accent);
  color: var(--s-accent-fg);
}

.of-snip-btn-primary:hover:not(:disabled) {
  background: var(--s-accent-hover);
  border-color: var(--s-accent-hover);
}

.of-snip-btn-danger {
  color: var(--s-danger);
  border-color: rgba(255, 59, 48, 0.32);
  background: var(--s-danger-soft);
}

.of-snip-btn-danger:hover:not(:disabled) {
  background: rgba(255, 59, 48, 0.18);
}

.of-snip-btn-danger-solid {
  background: var(--s-danger);
  border-color: var(--s-danger);
  color: #ffffff;
}

.of-snip-btn-danger-solid:hover:not(:disabled) {
  opacity: 0.92;
}

.of-snip-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  border: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
}

.of-snip-toast.is-success {
  border-color: rgba(40, 205, 65, 0.35);
  background: rgba(40, 205, 65, 0.1);
}

.of-snip-toast.is-error {
  border-color: rgba(255, 59, 48, 0.38);
  background: var(--s-danger-soft);
  color: var(--s-danger);
}

.of-snip-toast.is-info {
  border-color: rgba(0, 122, 255, 0.32);
  background: var(--s-accent-soft);
}

.of-snip-toast-close {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 2px;
  display: inline-flex;
  opacity: 0.75;
}

.of-snip-toast-close:hover {
  opacity: 1;
}

/* Trigger tester */
.of-snip-tester {
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-snip-tester-top {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.of-snip-tester-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--s-text-secondary);
  white-space: nowrap;
}

.of-snip-tester-top .of-snip-input {
  flex: 1;
  min-width: 220px;
}

.of-snip-tester-result {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-snip-tester-status {
  font-size: 12.5px;
  color: var(--s-text-secondary);
}

.of-snip-tester-status.is-matched {
  color: var(--s-success);
}

.of-snip-tester-output {
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
}

/* Banner */
.of-snip-banner {
  position: relative;
  padding: 20px 22px;
  border-radius: 14px;
  border: 1px solid var(--s-border);
  background: linear-gradient(135deg, var(--s-bg-surface) 0%, var(--s-bg-subtle) 100%);
  box-shadow: var(--s-shadow-sm);
}

.of-snip-banner-dismiss {
  position: absolute;
  top: 12px;
  right: 12px;
  border: none;
  background: transparent;
  color: var(--s-text-tertiary);
  cursor: pointer;
  padding: 4px;
  border-radius: 6px;
  display: inline-flex;
}

.of-snip-banner-dismiss:hover {
  background: var(--s-bg-hover);
  color: var(--s-text);
}

.of-snip-banner-title {
  margin: 0 0 6px;
  font-size: 16.5px;
  font-weight: 650;
}

.of-snip-banner-desc {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--s-text-secondary);
  max-width: 620px;
}

.of-snip-examples {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;
}

.of-snip-example-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 9px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}

.of-snip-example-row:hover {
  border-color: var(--s-accent);
  background: var(--s-bg-hover);
}

.of-snip-example-trigger {
  font-style: italic;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--s-bg-pill);
  white-space: nowrap;
}

.of-snip-example-expansion {
  color: var(--s-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.of-snip-banner-cta {
  display: flex;
  align-items: center;
}

/* Main Card */
.of-snip-card {
  border-radius: 12px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-surface);
  box-shadow: var(--s-shadow-sm);
  overflow: hidden;
}

.of-snip-controls-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--s-border);
  flex-wrap: wrap;
}

.of-snip-tabs {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9px;
  background: var(--s-bg-pill);
  border: 1px solid var(--s-border);
}

.of-snip-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--s-text-secondary);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-snip-tab.is-active {
  background: var(--s-bg-surface);
  color: var(--s-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.of-snip-tab-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--s-text-tertiary);
}

.of-snip-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  justify-content: flex-end;
  min-width: 220px;
}

.of-snip-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  max-width: 280px;
  min-width: 160px;
}

.of-snip-search-icon {
  position: absolute;
  left: 10px;
  color: var(--s-text-tertiary);
  pointer-events: none;
  display: inline-flex;
}

.of-snip-search-input {
  width: 100%;
  height: 32px;
  padding: 0 28px 0 31px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 12.5px;
}

.of-snip-search-input:focus {
  outline: none;
  border-color: var(--s-accent);
  box-shadow: var(--s-focus);
}

.of-snip-search-clear {
  position: absolute;
  right: 6px;
  border: none;
  background: transparent;
  color: var(--s-text-tertiary);
  cursor: pointer;
  padding: 3px;
  display: inline-flex;
  border-radius: 4px;
}

.of-snip-search-clear:hover {
  color: var(--s-text);
}

.of-snip-select {
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.of-snip-bulk-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-snip-bulk-count {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--s-text-secondary);
  margin-right: 4px;
}

.of-snip-mode-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 16px;
  border-bottom: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
  flex-wrap: wrap;
}

.of-snip-mode-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-snip-pill-btn {
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--s-text-secondary);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-snip-pill-btn:hover {
  background: var(--s-bg-hover);
  color: var(--s-text);
}

.of-snip-pill-btn.is-active {
  background: var(--s-accent-soft);
  border-color: rgba(0, 122, 255, 0.25);
  color: var(--s-accent);
}

.of-snip-select-all {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--s-text-secondary);
  cursor: pointer;
}

.of-snip-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.of-snip-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 16px;
  border-bottom: 1px solid var(--s-border);
  transition: background-color 120ms ease;
}

.of-snip-row:last-child {
  border-bottom: none;
}

.of-snip-row:hover {
  background: var(--s-bg-hover);
}

.of-snip-row.is-selected {
  background: var(--s-accent-soft);
}

.of-snip-row.is-paused .of-snip-row-body {
  opacity: 0.62;
}

.of-snip-row-left {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.of-snip-checkbox {
  margin-top: 4px;
  cursor: pointer;
}

.of-snip-row-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.of-snip-row-head {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-snip-trigger-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 7px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
  font-size: 13px;
  font-weight: 600;
  color: var(--s-text);
}

.of-snip-arrow {
  font-size: 12.5px;
  color: var(--s-text-tertiary);
}

.of-snip-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 550;
  background: var(--s-bg-pill);
  color: var(--s-text-secondary);
  text-transform: capitalize;
}

.of-snip-badge-mode {
  background: var(--s-accent-soft);
  color: var(--s-accent);
}

.of-snip-badge.is-muted {
  color: var(--s-text-tertiary);
}

.of-snip-expansion {
  font-size: 13px;
  line-height: 1.48;
  color: var(--s-text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.of-snip-expansion.is-expanded {
  display: block;
  -webkit-line-clamp: unset;
  overflow: visible;
}

.of-snip-expand-link {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--s-accent);
  font-family: inherit;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
}

.of-snip-expand-link:hover {
  text-decoration: underline;
}

.of-snip-meta-line {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-snip-desc {
  font-size: 12px;
  color: var(--s-text-tertiary);
}

.of-snip-alias-chip {
  font-size: 11.5px;
  padding: 1px 7px;
  border-radius: 6px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
  color: var(--s-text-secondary);
}

.of-snip-highlight {
  background: rgba(255, 204, 0, 0.35);
  color: inherit;
  border-radius: 3px;
  padding: 0 1px;
}

.of-snip-row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.of-snip-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--s-text-secondary);
  cursor: pointer;
}

.of-snip-icon-btn:hover {
  background: var(--s-bg-hover);
  color: var(--s-text);
}

.of-snip-icon-btn.is-copied {
  color: var(--s-success);
}

.of-snip-icon-btn.is-danger:hover {
  background: var(--s-danger-soft);
  color: var(--s-danger);
}

.of-snip-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 34px;
  height: 20px;
  padding: 2px;
  border: none;
  border-radius: 999px;
  background: var(--s-border-strong);
  cursor: pointer;
  transition: background-color 140ms ease;
}

.of-snip-switch.is-on {
  background: var(--s-accent);
}

.of-snip-switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transform: translateX(0);
  transition: transform 140ms ease;
}

.of-snip-switch.is-on .of-snip-switch-thumb {
  transform: translateX(14px);
}

.of-snip-loading {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-snip-skeleton-row {
  height: 54px;
  border-radius: 8px;
  background: var(--s-bg-pill);
  opacity: 0.65;
}

.of-snip-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  padding: 42px 20px;
}

.of-snip-empty-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
}

.of-snip-empty-desc {
  margin: 0;
  font-size: 13px;
  color: var(--s-text-secondary);
  max-width: 420px;
}

/* Modal */
.of-snip-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(4px);
}

.of-snip-modal {
  width: 100%;
  max-width: 560px;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  border-radius: 14px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  padding: 20px 22px;
  box-shadow: var(--s-shadow-md);
}

.of-snip-modal-sm {
  max-width: 400px;
}

.of-snip-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.of-snip-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
}

.of-snip-modal-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.of-snip-field-grid {
  display: grid;
  grid-template-columns: 1fr 140px;
  gap: 10px;
}

.of-snip-field-grid.is-equal {
  grid-template-columns: 1fr 1fr;
}

.of-snip-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.of-snip-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-snip-label {
  font-size: 12px;
  font-weight: 550;
  color: var(--s-text-secondary);
}

.of-snip-counter {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--s-text-tertiary);
}

.of-snip-counter.is-over {
  color: var(--s-danger);
  font-weight: 600;
}

.of-snip-mode-hint {
  margin: -4px 0 2px;
  font-size: 12px;
  color: var(--s-text-tertiary);
}

.of-snip-input {
  width: 100%;
  height: 34px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 13px;
}

.of-snip-textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.48;
  resize: vertical;
  min-height: 110px;
}

.of-snip-input:focus,
.of-snip-textarea:focus {
  outline: none;
  border-color: var(--s-accent);
  box-shadow: var(--s-focus);
}

.of-snip-check-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--s-text-secondary);
  cursor: pointer;
}

.of-snip-modal-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
}

.of-snip-shortcut-hint {
  font-size: 11.5px;
  color: var(--s-text-tertiary);
}

.of-snip-modal-buttons {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.of-snip-delete-subtitle {
  margin: 8px 0 16px;
  font-size: 13px;
  color: var(--s-text-secondary);
}

.of-snip-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 6px;
  padding: 28px 18px;
  border-radius: 12px;
  border: 1.5px dashed var(--s-border-strong);
  background: var(--s-bg-subtle);
  cursor: pointer;
}

.of-snip-dropzone.is-dragging,
.of-snip-dropzone:hover {
  border-color: var(--s-accent);
  background: var(--s-accent-soft);
}

.of-snip-dropzone-title {
  margin: 4px 0 0;
  font-size: 13.5px;
}

.of-snip-dropzone-hint {
  margin: 0;
  font-size: 12px;
  color: var(--s-text-secondary);
}

.of-snip-import-error {
  margin: 10px 0 0;
  font-size: 12.5px;
  color: var(--s-danger);
}

.of-snip-import-summary {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--s-text-secondary);
}

.of-snip-import-list {
  list-style: none;
  margin: 0 0 12px;
  padding: 0;
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid var(--s-border);
  border-radius: 8px;
}

.of-snip-import-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  font-size: 12.5px;
  border-bottom: 1px solid var(--s-border);
}

.of-snip-import-item:last-child {
  border-bottom: none;
}

.of-snip-import-trigger {
  white-space: nowrap;
}

.of-snip-import-exp {
  color: var(--s-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.of-snip-import-more {
  padding: 8px 12px;
  font-size: 12px;
  color: var(--s-text-tertiary);
}

.of-snip-import-done-title {
  margin: 6px 0 16px;
  font-size: 14px;
  font-weight: 600;
}

@media (max-width: 640px) {
  .of-snip-row {
    flex-wrap: wrap;
  }

  .of-snip-field-grid,
  .of-snip-field-grid.is-equal {
    grid-template-columns: 1fr;
  }

  .of-snip-modal-actions {
    flex-direction: column;
    align-items: stretch;
  }
}
`;
