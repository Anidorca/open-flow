import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  IPC_CHANNELS,
  type CreateDictionaryEntryInput,
  type DictionaryCategory,
  type DictionaryEntry,
  type UpdateDictionaryEntryInput,
} from '../../../shared/types';

export type DictionaryFilterTab = 'all' | 'words' | 'corrections';
export type DictionarySortOrder = 'newest' | 'oldest' | 'alphabetical' | 'most-used' | 'starred';

export interface DictionaryAddWordRequest {
  nonce: number;
  phrase?: string;
  replacement?: string;
  category?: DictionaryCategory;
}

export interface DictionaryViewProps {
  /** Controlled list of dictionary entries from parent state. */
  entries?: DictionaryEntry[];
  /** Initial entries used in uncontrolled mode when storage/IPC is empty. */
  initialEntries?: DictionaryEntry[];
  /** Optional loading state override. */
  loading?: boolean;
  /** Custom loader callback (overrides IPC/localStorage loading). */
  onLoad?: () => Promise<DictionaryEntry[]> | DictionaryEntry[];
  /** Custom create callback. */
  onAdd?: (
    input: CreateDictionaryEntryInput,
  ) => Promise<DictionaryEntry | void> | DictionaryEntry | void;
  /** Custom update callback. */
  onUpdate?: (
    input: UpdateDictionaryEntryInput,
  ) => Promise<DictionaryEntry | void> | DictionaryEntry | void;
  /** Custom delete callback. */
  onDelete?: (id: string) => Promise<boolean | void> | boolean | void;
  /** Optional external request to open the Add Word modal pre-filled. */
  addWordRequest?: DictionaryAddWordRequest | null;
  /** Called after `addWordRequest` has opened the modal. */
  onAddWordRequestHandled?: () => void;
  /** Optional extra CSS class on the root container. */
  className?: string;
}

interface ToastState {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface ParsedCsvImport {
  validItems: CreateDictionaryEntryInput[];
  duplicateCount: number;
  skippedInvalidCount: number;
}

interface ModalFormState {
  mode: 'add' | 'edit';
  editingId: string | null;
  isCorrection: boolean;
  phrase: string;
  replacement: string;
  aliasesText: string;
  category: DictionaryCategory;
  caseSensitive: boolean;
  enabled: boolean;
}

const STORAGE_KEY = 'open-flow:dictionary:v1';
const STARRED_STORAGE_KEY = 'open-flow:dictionary-starred:v1';
const MAX_PHRASE_LENGTH = 120;
const MAX_IMPORT_BYTES = 3 * 1024 * 1024;
const MAX_IMPORT_ENTRIES = 2000;

const CATEGORY_OPTIONS: readonly { value: DictionaryCategory; label: string }[] = [
  { value: 'general', label: 'General' },
  { value: 'name', label: 'Name' },
  { value: 'technical', label: 'Technical' },
  { value: 'acronym', label: 'Acronym' },
  { value: 'custom', label: 'Custom' },
];

const STARTER_EXAMPLES: readonly {
  phrase: string;
  replacement?: string;
  category: DictionaryCategory;
}[] = [
  { phrase: 'Open Flow', category: 'general' },
  { phrase: 'Kubernetes', category: 'technical' },
  { phrase: 'Anthropic', category: 'name' },
  { phrase: 'gRPC', category: 'acronym' },
  { phrase: 'PostgreSQL', replacement: 'post gres QL', category: 'technical' },
];

const VALID_CATEGORIES = new Set<DictionaryCategory>([
  'general',
  'name',
  'technical',
  'acronym',
  'custom',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function cleanText(value: string): string {
  return value.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g, '');
}

function normalizeLookup(value: string): string {
  return cleanText(value).toLowerCase();
}

function parseAliases(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = cleanText(part);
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
  return `dict-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeEntry(raw: unknown): DictionaryEntry | null {
  if (!isRecord(raw)) return null;
  const rawPhrase =
    typeof raw.phrase === 'string'
      ? raw.phrase
      : typeof raw.word === 'string'
        ? raw.word
        : typeof raw.term === 'string'
          ? raw.term
          : '';
  const phrase = cleanText(rawPhrase);
  if (!phrase) return null;

  const rawReplacement =
    typeof raw.replacement === 'string' ? cleanText(raw.replacement) : '';
  const replacement = rawReplacement.length > 0 ? rawReplacement : null;

  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases
        .filter((item): item is string => typeof item === 'string')
        .map(cleanText)
        .filter(Boolean)
    : [];

  const category =
    typeof raw.category === 'string' && VALID_CATEGORIES.has(raw.category as DictionaryCategory)
      ? (raw.category as DictionaryCategory)
      : 'general';

  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : generateId(),
    phrase,
    replacement,
    aliases,
    caseSensitive: typeof raw.caseSensitive === 'boolean' ? raw.caseSensitive : false,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    category,
    usageCount:
      typeof raw.usageCount === 'number' && Number.isFinite(raw.usageCount) ? raw.usageCount : 0,
    createdAt,
    updatedAt,
  };
}

function readLocalEntries(): DictionaryEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeEntry).filter((item): item is DictionaryEntry => item !== null);
  } catch {
    return [];
  }
}

function writeLocalEntries(entries: DictionaryEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function readStarredIds(): Set<string> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(STARRED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

function writeStarredIds(ids: Set<string>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STARRED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage errors.
  }
}

interface DictionaryBridge {
  hasIpc: boolean;
  list: () => Promise<DictionaryEntry[]>;
  add: (input: CreateDictionaryEntryInput) => Promise<DictionaryEntry>;
  update: (input: UpdateDictionaryEntryInput, current: DictionaryEntry) => Promise<DictionaryEntry>;
  remove: (id: string) => Promise<boolean>;
}

function getWindowRecord(): Record<string, unknown> | undefined {
  if (typeof window === 'undefined') return undefined;
  return window as unknown as Record<string, unknown>;
}

function resolveDictionaryBridge(): DictionaryBridge {
  const win = getWindowRecord();
  const candidates = win
    ? [win.openflow, win.openFlow, win.electronAPI, win.api].filter(isRecord)
    : [];

  // 1. Canonical OpenFlowApi.invoke (src/shared/types.ts)
  for (const candidate of candidates) {
    if (typeof candidate.invoke === 'function') {
      const invoke = candidate.invoke as (channel: string, ...args: unknown[]) => Promise<unknown>;
      return {
        hasIpc: true,
        list: async () => {
          const res = await invoke(IPC_CHANNELS.DICTIONARY_LIST);
          return Array.isArray(res)
            ? res.map(normalizeEntry).filter((item): item is DictionaryEntry => item !== null)
            : [];
        },
        add: async (input) => {
          const res = await invoke(IPC_CHANNELS.DICTIONARY_ADD, input);
          const normalized = normalizeEntry(res);
          if (normalized) return normalized;
          const now = Date.now();
          return {
            id: generateId(),
            phrase: input.phrase,
            replacement: input.replacement ?? null,
            aliases: input.aliases ?? [],
            caseSensitive: input.caseSensitive ?? false,
            enabled: input.enabled ?? true,
            category: input.category ?? 'general',
            usageCount: 0,
            createdAt: now,
            updatedAt: now,
          };
        },
        update: async (input, current) => {
          const res = await invoke(IPC_CHANNELS.DICTIONARY_UPDATE, input);
          return (
            normalizeEntry(res) ?? {
              ...current,
              ...input,
              updatedAt: Date.now(),
            }
          );
        },
        remove: async (id) => {
          const res = await invoke(IPC_CHANNELS.DICTIONARY_DELETE, id);
          return typeof res === 'boolean' ? res : true;
        },
      };
    }
  }

  // 2. Preload domain namespace (`window.openflow.dictionary`)
  for (const candidate of candidates) {
    const dict = candidate.dictionary;
    if (isRecord(dict) && typeof dict.list === 'function') {
      const listFn = dict.list as () => Promise<unknown[]>;
      const addFn = typeof dict.add === 'function' ? (dict.add as (entry: unknown) => Promise<unknown>) : null;
      const updateFn =
        typeof dict.update === 'function' ? (dict.update as (entry: unknown) => Promise<unknown>) : null;
      const removeFn =
        typeof dict.remove === 'function'
          ? (dict.remove as (id: string) => Promise<unknown>)
          : typeof dict.delete === 'function'
            ? (dict.delete as (id: string) => Promise<unknown>)
            : null;

      return {
        hasIpc: true,
        list: async () => {
          const res = await listFn();
          return Array.isArray(res)
            ? res.map(normalizeEntry).filter((item): item is DictionaryEntry => item !== null)
            : [];
        },
        add: async (input) => {
          const now = Date.now();
          if (addFn) {
            const payload = {
              phrase: input.phrase,
              word: input.phrase,
              replacement: input.replacement ?? undefined,
              aliases: input.aliases ?? [],
              caseSensitive: input.caseSensitive ?? false,
              enabled: input.enabled ?? true,
              category: input.category ?? 'general',
            };
            const res = await addFn(payload);
            const normalized = normalizeEntry(res);
            if (normalized) return normalized;
          }
          return {
            id: generateId(),
            phrase: input.phrase,
            replacement: input.replacement ?? null,
            aliases: input.aliases ?? [],
            caseSensitive: input.caseSensitive ?? false,
            enabled: input.enabled ?? true,
            category: input.category ?? 'general',
            usageCount: 0,
            createdAt: now,
            updatedAt: now,
          };
        },
        update: async (input, current) => {
          if (updateFn) {
            const res = await updateFn({
              ...input,
              word: input.phrase ?? current.phrase,
            });
            const normalized = normalizeEntry(res);
            if (normalized) return normalized;
          }
          // Preload fallback if only remove + add exist
          if (removeFn && addFn) {
            await removeFn(current.id);
            const nextPhrase = input.phrase ?? current.phrase;
            const res = await addFn({
              phrase: nextPhrase,
              word: nextPhrase,
              replacement:
                input.replacement !== undefined ? (input.replacement ?? undefined) : (current.replacement ?? undefined),
              aliases: input.aliases ?? current.aliases,
              caseSensitive: input.caseSensitive ?? current.caseSensitive,
              enabled: input.enabled ?? current.enabled,
              category: input.category ?? current.category,
            });
            const normalized = normalizeEntry(res);
            if (normalized) return normalized;
          }
          return {
            ...current,
            ...input,
            updatedAt: Date.now(),
          };
        },
        remove: async (id) => {
          if (!removeFn) return true;
          const res = await removeFn(id);
          return typeof res === 'boolean' ? res : true;
        },
      };
    }
  }

  // 3. Fallback localStorage bridge
  return {
    hasIpc: false,
    list: async () => readLocalEntries(),
    add: async (input) => {
      const now = Date.now();
      const created: DictionaryEntry = {
        id: generateId(),
        phrase: input.phrase,
        replacement: input.replacement ?? null,
        aliases: input.aliases ?? [],
        caseSensitive: input.caseSensitive ?? false,
        enabled: input.enabled ?? true,
        category: input.category ?? 'general',
        usageCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const next = [created, ...readLocalEntries()];
      writeLocalEntries(next);
      return created;
    },
    update: async (input, current) => {
      const updated: DictionaryEntry = {
        ...current,
        ...input,
        updatedAt: Date.now(),
      };
      const next = readLocalEntries().map((item) => (item.id === current.id ? updated : item));
      writeLocalEntries(next);
      return updated;
    },
    remove: async (id) => {
      const existing = readLocalEntries();
      const next = existing.filter((item) => item.id !== id);
      writeLocalEntries(next);
      return next.length !== existing.length;
    },
  };
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function parseDictionaryCsv(
  text: string,
  existingPhrases: Set<string>,
): ParsedCsvImport {
  const rows = parseCsvRows(text).filter((cols) => cols.some((c) => cleanText(c).length > 0));
  if (rows.length === 0) {
    return { validItems: [], duplicateCount: 0, skippedInvalidCount: 0 };
  }

  const headerLower = rows[0].map((col) => cleanText(col).toLowerCase());
  const hasHeader =
    headerLower.some((h) =>
      ['phrase', 'word', 'term', 'correct', 'replacement', 'misspelling', 'category'].includes(h),
    );

  let phraseCol = 0;
  let replacementCol = 1;
  let categoryCol = 2;
  let caseCol = 3;
  let startIndex = 0;

  if (hasHeader) {
    startIndex = 1;
    const pIdx = headerLower.findIndex((h) => ['phrase', 'word', 'term', 'correct'].includes(h));
    const rIdx = headerLower.findIndex((h) => ['replacement', 'misspelling', 'spoken', 'from'].includes(h));
    const cIdx = headerLower.findIndex((h) => h === 'category');
    const sIdx = headerLower.findIndex((h) => ['casesensitive', 'case_sensitive', 'case'].includes(h));
    phraseCol = pIdx >= 0 ? pIdx : 0;
    replacementCol = rIdx;
    categoryCol = cIdx;
    caseCol = sIdx;
  }

  const seenInFile = new Set<string>();
  const validItems: CreateDictionaryEntryInput[] = [];
  let duplicateCount = 0;
  let skippedInvalidCount = 0;

  for (let i = startIndex; i < rows.length; i += 1) {
    const cols = rows[i];
    const phrase = cleanText(cols[phraseCol] ?? '').slice(0, MAX_PHRASE_LENGTH);
    if (!phrase) {
      skippedInvalidCount += 1;
      continue;
    }

    const key = normalizeLookup(phrase);
    if (existingPhrases.has(key) || seenInFile.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seenInFile.add(key);

    const rawReplacement = replacementCol >= 0 ? cleanText(cols[replacementCol] ?? '') : '';
    const replacement = rawReplacement ? rawReplacement.slice(0, MAX_PHRASE_LENGTH) : null;

    const rawCat = categoryCol >= 0 ? cleanText(cols[categoryCol] ?? '').toLowerCase() : '';
    const category = VALID_CATEGORIES.has(rawCat as DictionaryCategory)
      ? (rawCat as DictionaryCategory)
      : 'general';

    const rawCase = caseCol >= 0 ? cleanText(cols[caseCol] ?? '').toLowerCase() : '';
    const caseSensitive = rawCase === 'true' || rawCase === '1' || rawCase === 'yes';

    validItems.push({
      phrase,
      replacement,
      category,
      caseSensitive,
      enabled: true,
      aliases: [],
    });
  }

  return { validItems, duplicateCount, skippedInvalidCount };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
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
      <mark key={`${idx}-${cursor}`} className="of-dict-highlight">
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

function IconStar({ filled }: { filled: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill={filled ? 'currentColor' : 'none'} aria-hidden="true">
      <path
        d="M8 2.25l1.75 3.55 3.92.57-2.83 2.76.67 3.9L8 11.2l-3.51 1.84.67-3.9L2.33 6.37l3.92-.57L8 2.25z"
        stroke="currentColor"
        strokeWidth="1.35"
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

export function DictionaryView({
  entries: controlledEntries,
  initialEntries,
  loading: controlledLoading,
  onLoad,
  onAdd,
  onUpdate,
  onDelete,
  addWordRequest,
  onAddWordRequestHandled,
  className = '',
}: DictionaryViewProps = {}) {
  const baseId = useId();
  const isControlled = controlledEntries !== undefined;
  const bridge = useMemo(() => resolveDictionaryBridge(), []);

  const [internalEntries, setInternalEntries] = useState<DictionaryEntry[]>(() => {
    if (controlledEntries) return controlledEntries;
    if (initialEntries) return initialEntries;
    return readLocalEntries();
  });
  const [isLoading, setIsLoading] = useState<boolean>(!isControlled && !initialEntries);
  const [starredIds, setStarredIds] = useState<Set<string>>(() => readStarredIds());

  const [activeTab, setActiveTab] = useState<DictionaryFilterTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<DictionaryCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<DictionarySortOrder>('newest');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const lastClickedIndexRef = useRef<number | null>(null);
  const lastShiftKeyRef = useRef<boolean>(false);

  const [modalForm, setModalForm] = useState<ModalFormState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'single'; entry: DictionaryEntry }
    | { kind: 'bulk'; entries: DictionaryEntry[] }
    | null
  >(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importDragActive, setImportDragActive] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ParsedCsvImport | null>(null);
  const [importDoneCount, setImportDoneCount] = useState<number | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const modalPhraseRef = useRef<HTMLInputElement | null>(null);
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

  const loadEntries = useCallback(async () => {
    if (isControlled) return;
    setIsLoading(true);
    try {
      const loaded = onLoad ? await onLoad() : await bridge.list();
      if (!isMountedRef.current) return;
      setInternalEntries(loaded);
      if (!bridge.hasIpc) {
        writeLocalEntries(loaded);
      }
    } catch {
      if (isMountedRef.current) {
        showToast('error', 'Failed to load dictionary entries.');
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

  const openAddModal = useCallback(
    (prefill?: { phrase?: string; replacement?: string; category?: DictionaryCategory }) => {
      const hasReplacement = Boolean(prefill?.replacement);
      setModalForm({
        mode: 'add',
        editingId: null,
        isCorrection: hasReplacement,
        phrase: prefill?.phrase ?? '',
        replacement: prefill?.replacement ?? '',
        aliasesText: '',
        category: prefill?.category ?? 'general',
        caseSensitive: false,
        enabled: true,
      });
    },
    [],
  );

  const openEditModal = useCallback((entry: DictionaryEntry) => {
    setModalForm({
      mode: 'edit',
      editingId: entry.id,
      isCorrection: Boolean(entry.replacement),
      phrase: entry.phrase,
      replacement: entry.replacement ?? '',
      aliasesText: entry.aliases.join(', '),
      category: entry.category,
      caseSensitive: entry.caseSensitive,
      enabled: entry.enabled,
    });
  }, []);

  useEffect(() => {
    if (!addWordRequest) return;
    if (handledAddNonceRef.current === addWordRequest.nonce) return;
    handledAddNonceRef.current = addWordRequest.nonce;
    openAddModal({
      phrase: addWordRequest.phrase,
      replacement: addWordRequest.replacement,
      category: addWordRequest.category,
    });
    onAddWordRequestHandled?.();
  }, [addWordRequest, onAddWordRequestHandled, openAddModal]);

  const isModalOpen = modalForm !== null;

  useEffect(() => {
    if (!isModalOpen) return;
    const timer = window.setTimeout(() => {
      modalPhraseRef.current?.focus();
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
          setDeleteTarget(null);
          return;
        }
        if (modalForm) {
          setModalForm(null);
          return;
        }
        if (importOpen) {
          setImportOpen(false);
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
  }, [deleteTarget, importOpen, modalForm, openAddModal, searchQuery, selectedIds.size]);

  const counts = useMemo(() => {
    let words = 0;
    let corrections = 0;
    for (const entry of entries) {
      if (entry.replacement) corrections += 1;
      else words += 1;
    }
    return { all: entries.length, words, corrections };
  }, [entries]);

  const existingPhraseKeys = useMemo(
    () => new Set(entries.map((entry) => normalizeLookup(entry.phrase))),
    [entries],
  );

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (activeTab === 'words' && entry.replacement) return false;
      if (activeTab === 'corrections' && !entry.replacement) return false;
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!query) return true;

      return (
        entry.phrase.toLowerCase().includes(query) ||
        (entry.replacement?.toLowerCase().includes(query) ?? false) ||
        entry.aliases.some((alias) => alias.toLowerCase().includes(query)) ||
        entry.category.toLowerCase().includes(query)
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
            a.phrase.localeCompare(b.phrase) ||
            (a.replacement ?? '').localeCompare(b.replacement ?? ''),
        );
        break;
      case 'most-used':
        sorted.sort((a, b) => b.usageCount - a.usageCount || b.updatedAt - a.updatedAt);
        break;
      case 'starred':
        sorted.sort((a, b) => {
          const aStar = starredIds.has(a.id) ? 1 : 0;
          const bStar = starredIds.has(b.id) ? 1 : 0;
          if (aStar !== bStar) return bStar - aStar;
          return b.updatedAt - a.updatedAt;
        });
        break;
      case 'newest':
      default:
        sorted.sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
        break;
    }
    return sorted;
  }, [activeTab, categoryFilter, entries, searchQuery, sortOrder, starredIds]);

  // Clear stale selections when filtered list changes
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

  const toggleStar = useCallback((id: string) => {
    setStarredIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeStarredIds(next);
      return next;
    });
  }, []);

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

  const persistCreate = useCallback(
    async (input: CreateDictionaryEntryInput): Promise<DictionaryEntry> => {
      let created: DictionaryEntry;
      if (onAdd) {
        const result = await onAdd(input);
        const now = Date.now();
        created = result ?? {
          id: generateId(),
          phrase: input.phrase,
          replacement: input.replacement ?? null,
          aliases: input.aliases ?? [],
          caseSensitive: input.caseSensitive ?? false,
          enabled: input.enabled ?? true,
          category: input.category ?? 'general',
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
          if (!onAdd && !bridge.hasIpc) writeLocalEntries(next);
          return next;
        });
      }
      return created;
    },
    [bridge, isControlled, onAdd],
  );

  const persistUpdate = useCallback(
    async (input: UpdateDictionaryEntryInput, current: DictionaryEntry): Promise<DictionaryEntry> => {
      let updated: DictionaryEntry;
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
          if (!onUpdate && !bridge.hasIpc) writeLocalEntries(next);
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
          if (!bridge.hasIpc) writeLocalEntries(next);
          return next;
        });
      }
      setStarredIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        writeStarredIds(next);
        return next;
      });
      return true;
    },
    [bridge, isControlled, onDelete],
  );

  const handleToggleEnabled = useCallback(
    async (entry: DictionaryEntry) => {
      try {
        await persistUpdate({ id: entry.id, enabled: !entry.enabled }, entry);
        showToast(
          'info',
          entry.enabled ? `Disabled “${entry.phrase}”.` : `Enabled “${entry.phrase}”.`,
        );
      } catch {
        showToast('error', `Failed to update “${entry.phrase}”.`);
      }
    },
    [persistUpdate, showToast],
  );

  const handleSubmitModal = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!modalForm || isSubmitting) return;

      const phrase = cleanText(modalForm.phrase);
      const replacement = modalForm.isCorrection ? cleanText(modalForm.replacement) : '';
      const aliases = parseAliases(modalForm.aliasesText);

      if (!phrase) {
        showToast('error', 'Please enter a word or phrase.');
        modalPhraseRef.current?.focus();
        return;
      }
      if (modalForm.isCorrection && !replacement) {
        showToast('error', 'Please enter the misspelled or spoken form to replace.');
        return;
      }

      const duplicate = entries.find(
        (item) =>
          item.id !== modalForm.editingId &&
          (modalForm.caseSensitive && item.caseSensitive
            ? item.phrase === phrase
            : normalizeLookup(item.phrase) === normalizeLookup(phrase)),
      );
      if (duplicate) {
        showToast('error', `“${phrase}” already exists in your dictionary.`);
        return;
      }

      setIsSubmitting(true);
      try {
        if (modalForm.mode === 'add') {
          await persistCreate({
            phrase,
            replacement: modalForm.isCorrection ? replacement : null,
            aliases,
            category: modalForm.category,
            caseSensitive: modalForm.caseSensitive,
            enabled: modalForm.enabled,
          });
          if (!isMountedRef.current) return;
          showToast(
            'success',
            modalForm.isCorrection
              ? `Added rule: “${replacement}” → “${phrase}”.`
              : `Added “${phrase}” to your dictionary.`,
          );
        } else if (modalForm.editingId) {
          const current = entries.find((item) => item.id === modalForm.editingId);
          if (!current) {
            setModalForm(null);
            return;
          }
          await persistUpdate(
            {
              id: current.id,
              phrase,
              replacement: modalForm.isCorrection ? replacement : null,
              aliases,
              category: modalForm.category,
              caseSensitive: modalForm.caseSensitive,
              enabled: modalForm.enabled,
            },
            current,
          );
          if (!isMountedRef.current) return;
          showToast('success', `Updated “${phrase}”.`);
        }
        setModalForm(null);
      } catch {
        if (isMountedRef.current) {
          showToast('error', 'Could not save dictionary entry. Please try again.');
        }
      } finally {
        if (isMountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [entries, isSubmitting, modalForm, persistCreate, persistUpdate, showToast],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget || isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (deleteTarget.kind === 'single') {
        const ok = await persistDelete(deleteTarget.entry.id);
        if (ok) {
          showToast('success', `Deleted “${deleteTarget.entry.phrase}”.`);
        } else {
          showToast('error', `Failed to delete “${deleteTarget.entry.phrase}”.`);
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
          showToast('error', `Deleted ${removed}, failed to delete ${failed} entries.`);
        } else {
          showToast(
            'success',
            `Deleted ${removed} ${removed === 1 ? 'word' : 'words'}.`,
          );
        }
      }
      if (!isMountedRef.current) return;
      setDeleteTarget(null);
    } catch {
      if (isMountedRef.current) {
        showToast('error', 'Failed to delete selected entries.');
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
          `${nextEnabled ? 'Enabled' : 'Disabled'} ${targets.length} ${targets.length === 1 ? 'entry' : 'entries'}.`,
        );
      } catch {
        showToast('error', 'Failed to update some selected entries.');
      }
    },
    [filteredEntries, persistUpdate, selectedIds, showToast],
  );

  const handleExportCsv = useCallback(() => {
    const header = ['phrase', 'replacement', 'category', 'caseSensitive'];
    const lines = [
      header.join(','),
      ...entries.map((entry) =>
        [
          escapeCsvCell(entry.phrase),
          escapeCsvCell(entry.replacement ?? ''),
          escapeCsvCell(entry.category),
          entry.caseSensitive ? 'true' : 'false',
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'open-flow-dictionary.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('info', `Exported ${entries.length} dictionary entries.`);
  }, [entries, showToast]);

  const processImportFile = useCallback(
    async (file: File) => {
      setImportError(null);
      setImportDoneCount(null);

      if (!file.name.toLowerCase().endsWith('.csv')) {
        setImportError('Incorrect file type. Please choose a .csv file.');
        return;
      }
      if (file.size > MAX_IMPORT_BYTES) {
        setImportError('File is too large (max 3 MB).');
        return;
      }

      try {
        const text = await file.text();
        const parsed = parseDictionaryCsv(text, existingPhraseKeys);
        if (parsed.validItems.length === 0 && parsed.duplicateCount === 0) {
          setImportError('No valid words were found in this CSV file.');
          return;
        }
        if (parsed.validItems.length > MAX_IMPORT_ENTRIES) {
          setImportError(`Cannot import more than ${MAX_IMPORT_ENTRIES.toLocaleString()} entries at once.`);
          return;
        }
        setImportPreview(parsed);
      } catch {
        setImportError('Could not read the selected CSV file.');
      }
    },
    [existingPhraseKeys],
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
        `Imported ${imported} ${imported === 1 ? 'word' : 'words'} into your dictionary.`,
      );
    } catch {
      if (isMountedRef.current) {
        setImportError('Import interrupted while saving entries. Please try again.');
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

  const modalCanSubmit =
    modalForm !== null &&
    cleanText(modalForm.phrase).length > 0 &&
    (!modalForm.isCorrection || cleanText(modalForm.replacement).length > 0);

  return (
    <div className={`of-dict-root ${className}`}>
      <style>{DICTIONARY_STYLES}</style>

      {/* Header */}
      <header className="of-dict-header">
        <div>
          <h1 className="of-dict-title">Dictionary</h1>
          <p className="of-dict-subtitle">
            Teach Open Flow uncommon names, technical terms, and automatic spelling corrections.
          </p>
        </div>

        <div className="of-dict-header-actions">
          <button
            type="button"
            className="of-dict-btn"
            onClick={() => {
              setImportError(null);
              setImportPreview(null);
              setImportDoneCount(null);
              setImportOpen(true);
            }}
          >
            <IconUpload />
            <span>Import CSV</span>
          </button>
          {entries.length > 0 && (
            <button type="button" className="of-dict-btn" onClick={handleExportCsv}>
              <IconDownload />
              <span>Export</span>
            </button>
          )}
          <button
            type="button"
            className="of-dict-btn of-dict-btn-primary"
            onClick={() => openAddModal()}
            data-testid="dictionary-add-new-button"
          >
            <IconPlus />
            <span>Add word</span>
          </button>
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div role="status" aria-live="polite" className={`of-dict-toast is-${toast.kind}`}>
          <span>{toast.text}</span>
          <button
            type="button"
            className="of-dict-toast-close"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <IconClose />
          </button>
        </div>
      )}

      {/* Starter Banner (when empty or not dismissed) */}
      {!effectiveLoading && entries.length === 0 && !bannerDismissed && (
        <section className="of-dict-banner" aria-label="Dictionary quick start">
          <button
            type="button"
            className="of-dict-banner-dismiss"
            aria-label="Dismiss quick start"
            onClick={() => setBannerDismissed(true)}
          >
            <IconClose />
          </button>
          <h2 className="of-dict-banner-title">
            Open Flow spells the way <em>you</em> do.
          </h2>
          <p className="of-dict-banner-desc">
            Add personal terms, company jargon, or correction rules so every dictation and transcript
            uses the right spelling automatically.
          </p>
          <div className="of-dict-banner-chips">
            <button
              type="button"
              className="of-dict-btn of-dict-btn-primary"
              onClick={() => openAddModal()}
            >
              <IconPlus />
              <span>Add new word</span>
            </button>
            {STARTER_EXAMPLES.map((example) => (
              <button
                key={example.phrase}
                type="button"
                className="of-dict-example-chip"
                onClick={() => openAddModal(example)}
              >
                {example.replacement ? (
                  <>
                    <s className="of-dict-example-old">{example.replacement}</s>
                    <span aria-hidden="true">→</span>
                    <span>{example.phrase}</span>
                  </>
                ) : (
                  <span>+ {example.phrase}</span>
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Controls Card */}
      <section className="of-dict-card">
        <div className="of-dict-controls-top">
          {/* Segmented Tabs */}
          <div className="of-dict-tabs" role="tablist" aria-label="Dictionary view filter">
            {(
              [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'words', label: 'Words', count: counts.words },
                { id: 'corrections', label: 'Corrections', count: counts.corrections },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`of-dict-tab ${active ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <span>{tab.label}</span>
                  <span className="of-dict-tab-count">{tab.count}</span>
                </button>
              );
            })}
          </div>

          {/* Search & Sort or Bulk Action Toolbar */}
          {selectedEntries.length > 0 ? (
            <div className="of-dict-bulk-bar" role="toolbar" aria-label="Bulk dictionary actions">
              <span className="of-dict-bulk-count">{selectedEntries.length} selected</span>
              <button
                type="button"
                className="of-dict-btn of-dict-btn-sm"
                onClick={() => void handleBulkToggleEnabled(true)}
              >
                Enable
              </button>
              <button
                type="button"
                className="of-dict-btn of-dict-btn-sm"
                onClick={() => void handleBulkToggleEnabled(false)}
              >
                Disable
              </button>
              <button
                type="button"
                className="of-dict-btn of-dict-btn-sm of-dict-btn-danger"
                onClick={() => setDeleteTarget({ kind: 'bulk', entries: selectedEntries })}
              >
                <IconTrash />
                <span>Delete ({selectedEntries.length})</span>
              </button>
              <button
                type="button"
                className="of-dict-btn of-dict-btn-sm"
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </button>
            </div>
          ) : (
            <div className="of-dict-tools">
              <div className="of-dict-search-wrap">
                <span className="of-dict-search-icon">
                  <IconSearch />
                </span>
                <input
                  ref={searchInputRef}
                  type="search"
                  className="of-dict-search-input"
                  placeholder="Search vocabulary… (/)"
                  aria-label="Search dictionary"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="of-dict-search-clear"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                  >
                    <IconClose />
                  </button>
                )}
              </div>

              <select
                aria-label="Sort dictionary entries"
                className="of-dict-select"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as DictionarySortOrder)}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="alphabetical">Alphabetical (A–Z)</option>
                <option value="most-used">Most used</option>
                <option value="starred">Starred first</option>
              </select>
            </div>
          )}
        </div>

        {/* Category Filter Strip */}
        <div className="of-dict-category-bar">
          <div className="of-dict-category-pills" role="group" aria-label="Filter by category">
            <button
              type="button"
              className={`of-dict-pill-btn ${categoryFilter === 'all' ? 'is-active' : ''}`}
              onClick={() => setCategoryFilter('all')}
            >
              All categories
            </button>
            {CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat.value}
                type="button"
                className={`of-dict-pill-btn ${categoryFilter === cat.value ? 'is-active' : ''}`}
                onClick={() => setCategoryFilter(cat.value)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {filteredEntries.length > 0 && (
            <label className="of-dict-select-all">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
              />
              <span>Select all ({filteredEntries.length})</span>
            </label>
          )}
        </div>

        {/* List / Empty / Loading */}
        {effectiveLoading ? (
          <div className="of-dict-loading" aria-busy="true">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="of-dict-skeleton-row" />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="of-dict-empty">
            <p className="of-dict-empty-title">
              {searchQuery.trim() || categoryFilter !== 'all' || activeTab !== 'all'
                ? 'No matching dictionary entries'
                : 'No custom words yet'}
            </p>
            <p className="of-dict-empty-desc">
              {searchQuery.trim() || categoryFilter !== 'all' || activeTab !== 'all'
                ? 'Try adjusting your search query, tab, or category filter.'
                : 'Add names, industry jargon, acronyms, or misspelling rules using the Add word button.'}
            </p>
            {(searchQuery.trim() || categoryFilter !== 'all' || activeTab !== 'all') && (
              <button
                type="button"
                className="of-dict-btn"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setActiveTab('all');
                }}
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <ul className="of-dict-list" aria-label="Dictionary entries">
            {filteredEntries.map((entry, index) => {
              const isSelected = selectedIds.has(entry.id);
              const isStarred = starredIds.has(entry.id);
              return (
                <li
                  key={entry.id}
                  className={`of-dict-row ${isSelected ? 'is-selected' : ''} ${!entry.enabled ? 'is-disabled' : ''}`}
                >
                  <div className="of-dict-row-left">
                    <input
                      type="checkbox"
                      className="of-dict-checkbox"
                      aria-label={`Select ${entry.phrase}`}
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
                    <div className="of-dict-row-body">
                      <div className="of-dict-row-phrase-line">
                        {entry.replacement ? (
                          <span className="of-dict-rule-text">
                            <span className="of-dict-misspelling">
                              <HighlightedText text={entry.replacement} query={searchQuery} />
                            </span>
                            <span className="of-dict-arrow" aria-hidden="true">
                              →
                            </span>
                            <span className="of-dict-phrase">
                              <HighlightedText text={entry.phrase} query={searchQuery} />
                            </span>
                          </span>
                        ) : (
                          <span className="of-dict-phrase">
                            <HighlightedText text={entry.phrase} query={searchQuery} />
                          </span>
                        )}

                        <span className="of-dict-badge of-dict-badge-cat">{entry.category}</span>
                        {entry.caseSensitive && (
                          <span className="of-dict-badge">Case-sensitive</span>
                        )}
                        {!entry.enabled && (
                          <span className="of-dict-badge is-muted">Disabled</span>
                        )}
                        {entry.usageCount > 0 && (
                          <span className="of-dict-badge is-muted">
                            {entry.usageCount} {entry.usageCount === 1 ? 'use' : 'uses'}
                          </span>
                        )}
                      </div>

                      {entry.aliases.length > 0 && (
                        <div className="of-dict-aliases">
                          <span className="of-dict-aliases-label">Variants:</span>
                          {entry.aliases.map((alias) => (
                            <span key={alias} className="of-dict-alias-chip">
                              <HighlightedText text={alias} query={searchQuery} />
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="of-dict-row-actions">
                    <button
                      type="button"
                      className={`of-dict-icon-btn ${isStarred ? 'is-starred' : ''}`}
                      aria-label={isStarred ? `Unstar ${entry.phrase}` : `Star ${entry.phrase}`}
                      title={isStarred ? 'Unstar' : 'Star'}
                      onClick={() => toggleStar(entry.id)}
                    >
                      <IconStar filled={isStarred} />
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={entry.enabled}
                      aria-label={`${entry.enabled ? 'Disable' : 'Enable'} ${entry.phrase}`}
                      title={entry.enabled ? 'Enabled' : 'Disabled'}
                      className={`of-dict-switch ${entry.enabled ? 'is-on' : ''}`}
                      onClick={() => void handleToggleEnabled(entry)}
                    >
                      <span className="of-dict-switch-thumb" />
                    </button>

                    <button
                      type="button"
                      className="of-dict-icon-btn"
                      aria-label={`Edit ${entry.phrase}`}
                      title="Edit"
                      onClick={() => openEditModal(entry)}
                    >
                      <IconEdit />
                    </button>

                    <button
                      type="button"
                      className="of-dict-icon-btn is-danger"
                      aria-label={`Delete ${entry.phrase}`}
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

      {/* Add / Edit Word Modal */}
      {modalForm && (
        <div
          className="of-dict-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setModalForm(null);
          }}
        >
          <div
            className="of-dict-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-modal-title`}
          >
            <div className="of-dict-modal-header">
              <h2 id={`${baseId}-modal-title`} className="of-dict-modal-title">
                {modalForm.mode === 'add'
                  ? 'Add to dictionary'
                  : modalForm.isCorrection
                    ? 'Edit correction rule'
                    : 'Edit word'}
              </h2>
              <button
                type="button"
                className="of-dict-icon-btn"
                aria-label="Close modal"
                onClick={() => !isSubmitting && setModalForm(null)}
              >
                <IconClose />
              </button>
            </div>

            <form className="of-dict-modal-form" onSubmit={(e) => void handleSubmitModal(e)}>
              {/* Misspelling toggle */}
              <div className="of-dict-toggle-row">
                <div>
                  <div className="of-dict-toggle-title">Correct a misspelling</div>
                  <div className="of-dict-toggle-desc">
                    Automatically replace a commonly misheard word with the right spelling.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={modalForm.isCorrection}
                  aria-label="Correct a misspelling"
                  className={`of-dict-switch ${modalForm.isCorrection ? 'is-on' : ''}`}
                  onClick={() =>
                    setModalForm((prev) =>
                      prev ? { ...prev, isCorrection: !prev.isCorrection } : prev,
                    )
                  }
                >
                  <span className="of-dict-switch-thumb" />
                </button>
              </div>

              {/* Word inputs */}
              <div className={`of-dict-field-pair ${modalForm.isCorrection ? 'is-split' : ''}`}>
                {modalForm.isCorrection && (
                  <div className="of-dict-field">
                    <label htmlFor={`${baseId}-misspelling`} className="of-dict-label">
                      Misspelling / spoken form
                    </label>
                    <input
                      id={`${baseId}-misspelling`}
                      type="text"
                      className="of-dict-input"
                      placeholder="e.g. whisper flow"
                      maxLength={MAX_PHRASE_LENGTH}
                      value={modalForm.replacement}
                      onChange={(e) =>
                        setModalForm((prev) =>
                          prev ? { ...prev, replacement: e.target.value } : prev,
                        )
                      }
                    />
                  </div>
                )}

                {modalForm.isCorrection && (
                  <span className="of-dict-pair-arrow" aria-hidden="true">
                    →
                  </span>
                )}

                <div className="of-dict-field">
                  <label htmlFor={`${baseId}-phrase`} className="of-dict-label">
                    {modalForm.isCorrection ? 'Correct spelling' : 'Word or phrase'}
                  </label>
                  <input
                    ref={modalPhraseRef}
                    id={`${baseId}-phrase`}
                    type="text"
                    className="of-dict-input"
                    placeholder={
                      modalForm.isCorrection ? 'e.g. Open Flow' : 'Add a new word or name'
                    }
                    maxLength={MAX_PHRASE_LENGTH}
                    value={modalForm.phrase}
                    onChange={(e) =>
                      setModalForm((prev) => (prev ? { ...prev, phrase: e.target.value } : prev))
                    }
                    data-testid="add-word-input"
                  />
                </div>
              </div>

              {/* Category + Aliases */}
              <div className="of-dict-field-pair is-split-meta">
                <div className="of-dict-field">
                  <label htmlFor={`${baseId}-category`} className="of-dict-label">
                    Category
                  </label>
                  <select
                    id={`${baseId}-category`}
                    className="of-dict-input"
                    value={modalForm.category}
                    onChange={(e) =>
                      setModalForm((prev) =>
                        prev
                          ? { ...prev, category: e.target.value as DictionaryCategory }
                          : prev,
                      )
                    }
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="of-dict-field">
                  <label htmlFor={`${baseId}-aliases`} className="of-dict-label">
                    Phonetic variants / aliases (optional)
                  </label>
                  <input
                    id={`${baseId}-aliases`}
                    type="text"
                    className="of-dict-input"
                    placeholder="Comma-separated (e.g. kube, k8s)"
                    value={modalForm.aliasesText}
                    onChange={(e) =>
                      setModalForm((prev) =>
                        prev ? { ...prev, aliasesText: e.target.value } : prev,
                      )
                    }
                  />
                </div>
              </div>

              {/* Options */}
              <div className="of-dict-check-row">
                <label className="of-dict-check-label">
                  <input
                    type="checkbox"
                    checked={modalForm.caseSensitive}
                    onChange={(e) =>
                      setModalForm((prev) =>
                        prev ? { ...prev, caseSensitive: e.target.checked } : prev,
                      )
                    }
                  />
                  <span>Case-sensitive matching</span>
                </label>

                <label className="of-dict-check-label">
                  <input
                    type="checkbox"
                    checked={modalForm.enabled}
                    onChange={(e) =>
                      setModalForm((prev) => (prev ? { ...prev, enabled: e.target.checked } : prev))
                    }
                  />
                  <span>Enabled</span>
                </label>
              </div>

              <div className="of-dict-modal-actions">
                <button
                  type="button"
                  className="of-dict-btn"
                  disabled={isSubmitting}
                  onClick={() => setModalForm(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="of-dict-btn of-dict-btn-primary"
                  disabled={isSubmitting || !modalCanSubmit}
                  data-testid="add-word-submit-button"
                >
                  {isSubmitting
                    ? 'Saving…'
                    : modalForm.mode === 'add'
                      ? 'Add word'
                      : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="of-dict-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setDeleteTarget(null);
          }}
        >
          <div
            className="of-dict-modal of-dict-modal-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-delete-title`}
          >
            <h2 id={`${baseId}-delete-title`} className="of-dict-modal-title">
              {deleteTarget.kind === 'single'
                ? 'Delete from dictionary?'
                : `Delete ${deleteTarget.entries.length} ${deleteTarget.entries.length === 1 ? 'word' : 'words'}?`}
            </h2>
            <p className="of-dict-delete-subtitle">
              {deleteTarget.kind === 'single'
                ? `“${
                    deleteTarget.entry.replacement
                      ? `${deleteTarget.entry.replacement} → ${deleteTarget.entry.phrase}`
                      : deleteTarget.entry.phrase
                  }” will be removed permanently.`
                : 'The selected dictionary entries will be removed permanently.'}
            </p>
            <div className="of-dict-modal-actions">
              <button
                type="button"
                className="of-dict-btn"
                disabled={isSubmitting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="of-dict-btn of-dict-btn-danger-solid"
                disabled={isSubmitting}
                onClick={() => void handleConfirmDelete()}
              >
                {isSubmitting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {importOpen && (
        <div
          className="of-dict-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isImporting) setImportOpen(false);
          }}
        >
          <div
            className="of-dict-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-import-title`}
          >
            <div className="of-dict-modal-header">
              <h2 id={`${baseId}-import-title`} className="of-dict-modal-title">
                Import dictionary from CSV
              </h2>
              <button
                type="button"
                className="of-dict-icon-btn"
                aria-label="Close import modal"
                onClick={() => !isImporting && setImportOpen(false)}
              >
                <IconClose />
              </button>
            </div>

            {importDoneCount !== null ? (
              <div className="of-dict-import-done">
                <p className="of-dict-import-done-title">
                  Imported {importDoneCount} {importDoneCount === 1 ? 'word' : 'words'}!
                </p>
                <div className="of-dict-modal-actions">
                  <button
                    type="button"
                    className="of-dict-btn of-dict-btn-primary"
                    onClick={() => setImportOpen(false)}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : importPreview ? (
              <div className="of-dict-import-preview">
                <p className="of-dict-import-summary">
                  Ready to import <strong>{importPreview.validItems.length}</strong>{' '}
                  {importPreview.validItems.length === 1 ? 'entry' : 'entries'}
                  {importPreview.duplicateCount > 0
                    ? ` (${importPreview.duplicateCount} duplicate${importPreview.duplicateCount === 1 ? '' : 's'} skipped)`
                    : ''}
                  .
                </p>
                {importPreview.validItems.length > 0 && (
                  <ul className="of-dict-import-list">
                    {importPreview.validItems.slice(0, 50).map((item) => (
                      <li key={item.phrase} className="of-dict-import-item">
                        {item.replacement ? (
                          <span>
                            <s>{item.replacement}</s> → <strong>{item.phrase}</strong>
                          </span>
                        ) : (
                          <strong>{item.phrase}</strong>
                        )}
                        <span className="of-dict-badge of-dict-badge-cat">{item.category}</span>
                      </li>
                    ))}
                    {importPreview.validItems.length > 50 && (
                      <li className="of-dict-import-more">
                        …and {importPreview.validItems.length - 50} more
                      </li>
                    )}
                  </ul>
                )}
                {importError && <p className="of-dict-import-error">{importError}</p>}
                <div className="of-dict-modal-actions">
                  <button
                    type="button"
                    className="of-dict-btn"
                    disabled={isImporting}
                    onClick={() => setImportPreview(null)}
                  >
                    Choose another file
                  </button>
                  <button
                    type="button"
                    className="of-dict-btn of-dict-btn-primary"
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
                  className={`of-dict-dropzone ${importDragActive ? 'is-dragging' : ''}`}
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
                  <p className="of-dict-dropzone-title">
                    Drop a <strong>.csv</strong> file here or click to browse
                  </p>
                  <p className="of-dict-dropzone-hint">
                    Columns: <code>phrase,replacement,category,caseSensitive</code> (max 3 MB)
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processImportFile(file);
                    e.target.value = '';
                  }}
                />
                {importError && <p className="of-dict-import-error">{importError}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default DictionaryView;

const DICTIONARY_STYLES = `
.of-dict-root {
  --d-bg-surface: var(--hub-bg-surface, #ffffff);
  --d-bg-subtle: var(--hub-bg-surface-subtle, #f7f7fa);
  --d-bg-hover: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.045));
  --d-bg-pill: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  --d-text: var(--hub-text-primary, #141418);
  --d-text-secondary: var(--hub-text-secondary, #5c5c66);
  --d-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --d-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  --d-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  --d-accent: var(--hub-accent, #007aff);
  --d-accent-hover: var(--hub-accent-hover, #0066dc);
  --d-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --d-accent-fg: var(--hub-accent-fg, #ffffff);
  --d-danger: var(--hub-danger, #ff3b30);
  --d-danger-soft: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --d-success: var(--hub-status-ready, #28cd41);
  --d-focus: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.3));
  --d-shadow-sm: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.06));
  --d-shadow-md: var(--hub-shadow-md, 0 12px 32px rgba(0, 0, 0, 0.16));

  color: var(--d-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  box-sizing: border-box;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .of-dict-root {
    --d-bg-surface: var(--hub-bg-surface, #1b1b1f);
    --d-bg-subtle: var(--hub-bg-surface-subtle, #222227);
    --d-bg-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
    --d-bg-pill: var(--hub-bg-pill, rgba(255, 255, 255, 0.08));
    --d-text: var(--hub-text-primary, #f5f5f7);
    --d-text-secondary: var(--hub-text-secondary, #a1a1aa);
    --d-text-tertiary: var(--hub-text-tertiary, #71717a);
    --d-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --d-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --d-accent: var(--hub-accent, #0a84ff);
    --d-accent-hover: var(--hub-accent-hover, #3399ff);
    --d-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --d-danger: var(--hub-danger, #ff453a);
    --d-danger-soft: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
    --d-status-ready: var(--hub-status-ready, #30d158);
  }
}

[data-theme="dark"] .of-dict-root {
  --d-bg-surface: var(--hub-bg-surface, #1b1b1f);
  --d-bg-subtle: var(--hub-bg-surface-subtle, #222227);
  --d-bg-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
  --d-bg-pill: var(--hub-bg-pill, rgba(255, 255, 255, 0.08));
  --d-text: var(--hub-text-primary, #f5f5f7);
  --d-text-secondary: var(--hub-text-secondary, #a1a1aa);
  --d-text-tertiary: var(--hub-text-tertiary, #71717a);
  --d-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --d-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --d-accent: var(--hub-accent, #0a84ff);
  --d-accent-hover: var(--hub-accent-hover, #3399ff);
  --d-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --d-danger: var(--hub-danger, #ff453a);
  --d-danger-soft: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
}

.of-dict-root *,
.of-dict-root *::before,
.of-dict-root *::after {
  box-sizing: border-box;
}

.of-dict-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-dict-title {
  margin: 0;
  font-size: 22px;
  font-weight: 680;
  letter-spacing: -0.02em;
  color: var(--d-text);
}

.of-dict-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--d-text-secondary);
}

.of-dict-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-dict-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-dict-btn:hover:not(:disabled) {
  background: var(--d-bg-hover);
}

.of-dict-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.of-dict-btn:focus-visible {
  outline: none;
  box-shadow: var(--d-focus);
}

.of-dict-btn-sm {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

.of-dict-btn-primary {
  background: var(--d-accent);
  border-color: var(--d-accent);
  color: var(--d-accent-fg);
}

.of-dict-btn-primary:hover:not(:disabled) {
  background: var(--d-accent-hover);
  border-color: var(--d-accent-hover);
}

.of-dict-btn-danger {
  color: var(--d-danger);
  border-color: rgba(255, 59, 48, 0.32);
  background: var(--d-danger-soft);
}

.of-dict-btn-danger:hover:not(:disabled) {
  background: rgba(255, 59, 48, 0.18);
}

.of-dict-btn-danger-solid {
  background: var(--d-danger);
  border-color: var(--d-danger);
  color: #ffffff;
}

.of-dict-btn-danger-solid:hover:not(:disabled) {
  opacity: 0.92;
}

.of-dict-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  border: 1px solid var(--d-border);
  background: var(--d-bg-subtle);
}

.of-dict-toast.is-success {
  border-color: rgba(40, 205, 65, 0.35);
  background: rgba(40, 205, 65, 0.1);
}

.of-dict-toast.is-error {
  border-color: rgba(255, 59, 48, 0.38);
  background: var(--d-danger-soft);
  color: var(--d-danger);
}

.of-dict-toast.is-info {
  border-color: rgba(0, 122, 255, 0.32);
  background: var(--d-accent-soft);
}

.of-dict-toast-close {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 2px;
  display: inline-flex;
  opacity: 0.75;
}

.of-dict-toast-close:hover {
  opacity: 1;
}

.of-dict-banner {
  position: relative;
  padding: 20px 22px;
  border-radius: 14px;
  border: 1px solid var(--d-border);
  background: linear-gradient(135deg, var(--d-bg-surface) 0%, var(--d-bg-subtle) 100%);
  box-shadow: var(--d-shadow-sm);
}

.of-dict-banner-dismiss {
  position: absolute;
  top: 12px;
  right: 12px;
  border: none;
  background: transparent;
  color: var(--d-text-tertiary);
  cursor: pointer;
  padding: 4px;
  border-radius: 6px;
  display: inline-flex;
}

.of-dict-banner-dismiss:hover {
  background: var(--d-bg-hover);
  color: var(--d-text);
}

.of-dict-banner-title {
  margin: 0 0 6px;
  font-size: 16.5px;
  font-weight: 650;
}

.of-dict-banner-desc {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--d-text-secondary);
  max-width: 600px;
}

.of-dict-banner-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.of-dict-example-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.of-dict-example-chip:hover {
  background: var(--d-bg-hover);
  border-color: var(--d-accent);
}

.of-dict-example-old {
  color: var(--d-text-tertiary);
}

.of-dict-card {
  border-radius: 12px;
  border: 1px solid var(--d-border);
  background: var(--d-bg-surface);
  box-shadow: var(--d-shadow-sm);
  overflow: hidden;
}

.of-dict-controls-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--d-border);
  flex-wrap: wrap;
}

.of-dict-tabs {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9px;
  background: var(--d-bg-pill);
  border: 1px solid var(--d-border);
}

.of-dict-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--d-text-secondary);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-dict-tab.is-active {
  background: var(--d-bg-surface);
  color: var(--d-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.of-dict-tab-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--d-text-tertiary);
}

.of-dict-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  justify-content: flex-end;
  min-width: 220px;
}

.of-dict-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  max-width: 280px;
  min-width: 160px;
}

.of-dict-search-icon {
  position: absolute;
  left: 10px;
  color: var(--d-text-tertiary);
  pointer-events: none;
  display: inline-flex;
}

.of-dict-search-input {
  width: 100%;
  height: 32px;
  padding: 0 28px 0 31px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 12.5px;
}

.of-dict-search-input:focus {
  outline: none;
  border-color: var(--d-accent);
  box-shadow: var(--d-focus);
}

.of-dict-search-clear {
  position: absolute;
  right: 6px;
  border: none;
  background: transparent;
  color: var(--d-text-tertiary);
  cursor: pointer;
  padding: 3px;
  display: inline-flex;
  border-radius: 4px;
}

.of-dict-search-clear:hover {
  color: var(--d-text);
}

.of-dict-select {
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.of-dict-bulk-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-dict-bulk-count {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--d-text-secondary);
  margin-right: 4px;
}

.of-dict-category-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 16px;
  border-bottom: 1px solid var(--d-border);
  background: var(--d-bg-subtle);
  flex-wrap: wrap;
}

.of-dict-category-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-dict-pill-btn {
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--d-text-secondary);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-dict-pill-btn:hover {
  background: var(--d-bg-hover);
  color: var(--d-text);
}

.of-dict-pill-btn.is-active {
  background: var(--d-accent-soft);
  border-color: rgba(0, 122, 255, 0.25);
  color: var(--d-accent);
}

.of-dict-select-all {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--d-text-secondary);
  cursor: pointer;
}

.of-dict-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.of-dict-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--d-border);
  transition: background-color 120ms ease;
}

.of-dict-row:last-child {
  border-bottom: none;
}

.of-dict-row:hover {
  background: var(--d-bg-hover);
}

.of-dict-row.is-selected {
  background: var(--d-accent-soft);
}

.of-dict-row.is-disabled .of-dict-row-body {
  opacity: 0.6;
}

.of-dict-row-left {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.of-dict-checkbox {
  margin-top: 3px;
  cursor: pointer;
}

.of-dict-row-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.of-dict-row-phrase-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-dict-rule-text {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-dict-misspelling {
  font-size: 13.5px;
  color: var(--d-text-secondary);
  text-decoration: line-through;
}

.of-dict-arrow {
  font-size: 12.5px;
  color: var(--d-text-tertiary);
}

.of-dict-phrase {
  font-size: 14px;
  font-weight: 600;
  color: var(--d-text);
  word-break: break-word;
}

.of-dict-highlight {
  background: rgba(255, 204, 0, 0.35);
  color: inherit;
  border-radius: 3px;
  padding: 0 1px;
}

.of-dict-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 550;
  background: var(--d-bg-pill);
  color: var(--d-text-secondary);
  text-transform: capitalize;
}

.of-dict-badge-cat {
  background: var(--d-accent-soft);
  color: var(--d-accent);
}

.of-dict-badge.is-muted {
  color: var(--d-text-tertiary);
}

.of-dict-aliases {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-dict-aliases-label {
  font-size: 11.5px;
  color: var(--d-text-tertiary);
}

.of-dict-alias-chip {
  font-size: 11.5px;
  padding: 1px 7px;
  border-radius: 6px;
  border: 1px solid var(--d-border);
  background: var(--d-bg-subtle);
  color: var(--d-text-secondary);
}

.of-dict-row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.of-dict-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--d-text-secondary);
  cursor: pointer;
}

.of-dict-icon-btn:hover {
  background: var(--d-bg-hover);
  color: var(--d-text);
}

.of-dict-icon-btn.is-starred {
  color: #e8a800;
}

.of-dict-icon-btn.is-danger:hover {
  background: var(--d-danger-soft);
  color: var(--d-danger);
}

.of-dict-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 34px;
  height: 20px;
  padding: 2px;
  border: none;
  border-radius: 999px;
  background: var(--d-border-strong);
  cursor: pointer;
  transition: background-color 140ms ease;
}

.of-dict-switch.is-on {
  background: var(--d-accent);
}

.of-dict-switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transform: translateX(0);
  transition: transform 140ms ease;
}

.of-dict-switch.is-on .of-dict-switch-thumb {
  transform: translateX(14px);
}

.of-dict-loading {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-dict-skeleton-row {
  height: 44px;
  border-radius: 8px;
  background: var(--d-bg-pill);
  opacity: 0.65;
}

.of-dict-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  padding: 42px 20px;
}

.of-dict-empty-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--d-text);
}

.of-dict-empty-desc {
  margin: 0;
  font-size: 13px;
  color: var(--d-text-secondary);
  max-width: 400px;
}

/* Modal */
.of-dict-modal-backdrop {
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

.of-dict-modal {
  width: 100%;
  max-width: 520px;
  border-radius: 14px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  padding: 20px 22px;
  box-shadow: var(--d-shadow-md);
}

.of-dict-modal-sm {
  max-width: 400px;
}

.of-dict-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.of-dict-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
}

.of-dict-modal-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.of-dict-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 11px 13px;
  border-radius: 10px;
  background: var(--d-bg-subtle);
  border: 1px solid var(--d-border);
}

.of-dict-toggle-title {
  font-size: 13px;
  font-weight: 600;
}

.of-dict-toggle-desc {
  font-size: 12px;
  color: var(--d-text-secondary);
  margin-top: 2px;
}

.of-dict-field-pair {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
  align-items: end;
}

.of-dict-field-pair.is-split {
  grid-template-columns: 1fr auto 1fr;
}

.of-dict-field-pair.is-split-meta {
  grid-template-columns: 150px 1fr;
}

.of-dict-pair-arrow {
  padding-bottom: 8px;
  color: var(--d-text-tertiary);
  font-weight: 600;
}

.of-dict-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.of-dict-label {
  font-size: 12px;
  font-weight: 550;
  color: var(--d-text-secondary);
}

.of-dict-input {
  width: 100%;
  height: 34px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 13px;
}

.of-dict-input:focus {
  outline: none;
  border-color: var(--d-accent);
  box-shadow: var(--d-focus);
}

.of-dict-check-row {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
}

.of-dict-check-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--d-text-secondary);
  cursor: pointer;
}

.of-dict-modal-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 6px;
}

.of-dict-delete-subtitle {
  margin: 8px 0 16px;
  font-size: 13px;
  color: var(--d-text-secondary);
}

.of-dict-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 6px;
  padding: 28px 18px;
  border-radius: 12px;
  border: 1.5px dashed var(--d-border-strong);
  background: var(--d-bg-subtle);
  cursor: pointer;
}

.of-dict-dropzone.is-dragging,
.of-dict-dropzone:hover {
  border-color: var(--d-accent);
  background: var(--d-accent-soft);
}

.of-dict-dropzone-title {
  margin: 4px 0 0;
  font-size: 13.5px;
}

.of-dict-dropzone-hint {
  margin: 0;
  font-size: 12px;
  color: var(--d-text-secondary);
}

.of-dict-import-error {
  margin: 10px 0 0;
  font-size: 12.5px;
  color: var(--d-danger);
}

.of-dict-import-summary {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--d-text-secondary);
}

.of-dict-import-list {
  list-style: none;
  margin: 0 0 12px;
  padding: 0;
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid var(--d-border);
  border-radius: 8px;
}

.of-dict-import-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  font-size: 12.5px;
  border-bottom: 1px solid var(--d-border);
}

.of-dict-import-item:last-child {
  border-bottom: none;
}

.of-dict-import-more {
  padding: 8px 12px;
  font-size: 12px;
  color: var(--d-text-tertiary);
}

.of-dict-import-done-title {
  margin: 6px 0 16px;
  font-size: 14px;
  font-weight: 600;
}

@media (max-width: 640px) {
  .of-dict-field-pair.is-split,
  .of-dict-field-pair.is-split-meta {
    grid-template-columns: 1fr;
  }

  .of-dict-pair-arrow {
    display: none;
  }
}
`;
