import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  IPC_CHANNELS,
  type CreateDictionaryEntryInput,
  type DictionaryCategory,
  type DictionaryEntry,
  type UpdateDictionaryEntryInput,
} from '../../../shared/types';

export type DictionaryFilterTab = 'all' | 'words' | 'corrections';
export type DictionaryStatusFilter = 'all' | 'enabled' | 'disabled' | 'starred';
export type DictionarySortOrder = 'newest' | 'oldest' | 'alphabetical' | 'most-used' | 'starred';

export interface DictionaryAddWordRequest {
  nonce: number;
  phrase?: string;
  replacement?: string;
  category?: DictionaryCategory;
}

export interface DictionaryViewProps {
  entries?: DictionaryEntry[];
  initialEntries?: DictionaryEntry[];
  loading?: boolean;
  onLoad?: () => Promise<DictionaryEntry[]> | DictionaryEntry[];
  onAdd?: (
    input: CreateDictionaryEntryInput,
  ) => Promise<DictionaryEntry | void> | DictionaryEntry | void;
  onUpdate?: (
    input: UpdateDictionaryEntryInput,
  ) => Promise<DictionaryEntry | void> | DictionaryEntry | void;
  onDelete?: (id: string) => Promise<boolean | void> | boolean | void;
  addWordRequest?: DictionaryAddWordRequest | null;
  onAddWordRequestHandled?: () => void;
  className?: string;
}

const STORAGE_KEY = 'open-flow:dictionary:v1';
const VALID_CATEGORIES = new Set<DictionaryCategory>([
  'general',
  'name',
  'technical',
  'acronym',
  'custom',
]);

const STARTER_WORDS: ReadonlyArray<{
  phrase: string;
  replacement?: string;
  category: DictionaryCategory;
}> = [
  { phrase: 'Open Flow', category: 'general' },
  { phrase: 'Anthropic', category: 'name' },
  { phrase: 'PostgreSQL', replacement: 'post gres', category: 'technical' },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function cleanText(value: string): string {
  return value.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g, '');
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

  const rawRep = typeof raw.replacement === 'string' ? cleanText(raw.replacement) : '';
  const category =
    typeof raw.category === 'string' && VALID_CATEGORIES.has(raw.category as DictionaryCategory)
      ? (raw.category as DictionaryCategory)
      : 'general';
  const now = Date.now();
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : generateId(),
    phrase,
    replacement: rawRep || null,
    aliases: Array.isArray(raw.aliases)
      ? raw.aliases.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
      : [],
    caseSensitive: typeof raw.caseSensitive === 'boolean' ? raw.caseSensitive : false,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    category,
    usageCount:
      typeof raw.usageCount === 'number' && Number.isFinite(raw.usageCount) ? raw.usageCount : 0,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function readLocalEntries(): DictionaryEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeEntry).filter((x): x is DictionaryEntry => x !== null);
  } catch {
    return [];
  }
}

function writeLocalEntries(entries: readonly DictionaryEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage errors.
  }
}

interface DictionaryBridge {
  list: () => Promise<DictionaryEntry[]>;
  add: (input: CreateDictionaryEntryInput) => Promise<DictionaryEntry>;
  update: (input: UpdateDictionaryEntryInput, current: DictionaryEntry) => Promise<DictionaryEntry>;
  remove: (id: string) => Promise<boolean>;
}

function buildFallback(input: CreateDictionaryEntryInput): DictionaryEntry {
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
}

function resolveBridge(): DictionaryBridge {
  const win = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : undefined;
  const candidates = win
    ? [win.openflow, win.openFlow, win.electronAPI, win.api].filter(isRecord)
    : [];

  for (const cand of candidates) {
    if (typeof cand.invoke === 'function') {
      const invoke = cand.invoke as (ch: string, ...args: unknown[]) => Promise<unknown>;
      return {
        list: async () => {
          const res = await invoke(IPC_CHANNELS.DICTIONARY_LIST);
          return Array.isArray(res)
            ? res.map(normalizeEntry).filter((x): x is DictionaryEntry => x !== null)
            : [];
        },
        add: async (input) => {
          const res = await invoke(IPC_CHANNELS.DICTIONARY_ADD, input);
          return normalizeEntry(res) ?? buildFallback(input);
        },
        update: async (input, current) => {
          const res = await invoke(IPC_CHANNELS.DICTIONARY_UPDATE, input);
          return normalizeEntry(res) ?? { ...current, ...input, updatedAt: Date.now() };
        },
        remove: async (id) => {
          const res = await invoke(IPC_CHANNELS.DICTIONARY_DELETE, id);
          return typeof res === 'boolean' ? res : true;
        },
      };
    }
    if (isRecord(cand.dictionary) && typeof cand.dictionary.list === 'function') {
      const dict = cand.dictionary;
      return {
        list: async () => {
          const res = await (dict.list as () => Promise<unknown[]>)();
          return Array.isArray(res)
            ? res.map(normalizeEntry).filter((x): x is DictionaryEntry => x !== null)
            : [];
        },
        add: async (input) => {
          if (typeof dict.add === 'function') {
            const res = await (dict.add as (x: unknown) => Promise<unknown>)(input);
            return normalizeEntry(res) ?? buildFallback(input);
          }
          return buildFallback(input);
        },
        update: async (input, current) => {
          if (typeof dict.update === 'function') {
            const res = await (dict.update as (x: unknown) => Promise<unknown>)(input);
            return normalizeEntry(res) ?? { ...current, ...input, updatedAt: Date.now() };
          }
          return { ...current, ...input, updatedAt: Date.now() };
        },
        remove: async (id) => {
          const fn =
            typeof dict.delete === 'function'
              ? (dict.delete as (i: string) => Promise<unknown>)
              : typeof dict.remove === 'function'
                ? (dict.remove as (i: string) => Promise<unknown>)
                : null;
          if (!fn) return true;
          const res = await fn(id);
          return typeof res === 'boolean' ? res : true;
        },
      };
    }
  }

  return {
    list: async () => readLocalEntries(),
    add: async (input) => {
      const created = buildFallback(input);
      writeLocalEntries([created, ...readLocalEntries()]);
      return created;
    },
    update: async (input, current) => {
      const updated: DictionaryEntry = { ...current, ...input, updatedAt: Date.now() };
      writeLocalEntries(readLocalEntries().map((x) => (x.id === current.id ? updated : x)));
      return updated;
    },
    remove: async (id) => {
      const existing = readLocalEntries();
      const next = existing.filter((x) => x.id !== id);
      writeLocalEntries(next);
      return next.length !== existing.length;
    },
  };
}

function hasDuplicatePhrase(
  entries: readonly DictionaryEntry[],
  phrase: string,
  caseSensitive: boolean,
  ignoreId?: string | null,
): boolean {
  const trimmed = cleanText(phrase);
  const lower = trimmed.toLowerCase();
  return entries.some((entry) => {
    if (ignoreId && entry.id === ignoreId) return false;
    // Bidirectional case-sensitivity check:
    // If EITHER entry is case-insensitive, compare lowercased; if BOTH are case-sensitive, compare exact case.
    if (!entry.caseSensitive || !caseSensitive) {
      return entry.phrase.toLowerCase() === lower;
    }
    return entry.phrase === trimmed;
  });
}

export function DictionaryView({
  entries: controlledEntries,
  initialEntries,
  onLoad,
  onAdd,
  onUpdate,
  onDelete,
  addWordRequest,
  onAddWordRequestHandled,
  className,
}: DictionaryViewProps = {}): React.ReactElement {
  const baseId = useId();
  const [internalEntries, setInternalEntries] = useState<DictionaryEntry[]>(() =>
    initialEntries ? [...initialEntries] : readLocalEntries(),
  );
  const entries = controlledEntries ?? internalEntries;

  const [search, setSearch] = useState<string>('');
  const [quickPhrase, setQuickPhrase] = useState<string>('');
  const [quickMisheard, setQuickMisheard] = useState<string>('');
  const [inlineError, setInlineError] = useState<string>('');

  // Clean Modal state
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingEntry, setEditingEntry] = useState<DictionaryEntry | null>(null);
  const [modalPhrase, setModalPhrase] = useState<string>('');
  const [modalReplacement, setModalReplacement] = useState<string>('');
  const [modalCaseSensitive, setModalCaseSensitive] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string>('');

  useEffect(() => {
    if (controlledEntries || initialEntries) return;
    let cancelled = false;
    const load = async () => {
      try {
        const list = onLoad ? await onLoad() : await resolveBridge().list();
        if (!cancelled && Array.isArray(list)) {
          setInternalEntries(list);
        }
      } catch {
        // Keep local entries.
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [controlledEntries, initialEntries, onLoad]);

  useEffect(() => {
    if (!addWordRequest) return;
    setEditingEntry(null);
    setModalPhrase(addWordRequest.phrase ?? '');
    setModalReplacement(addWordRequest.replacement ?? '');
    setModalCaseSensitive(false);
    setModalError('');
    setModalOpen(true);
    onAddWordRequestHandled?.();
  }, [addWordRequest, onAddWordRequestHandled]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.phrase.toLowerCase().includes(q) ||
        (e.replacement?.toLowerCase().includes(q) ?? false),
    );
  }, [entries, search]);

  const createEntry = useCallback(
    async (input: CreateDictionaryEntryInput) => {
      const created = onAdd
        ? ((await onAdd(input)) ?? buildFallback(input))
        : await resolveBridge().add(input);
      if (!controlledEntries) {
        setInternalEntries((prev) => {
          const next = [created, ...prev];
          writeLocalEntries(next);
          return next;
        });
      }
    },
    [controlledEntries, onAdd],
  );

  const handleQuickAdd = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const phrase = cleanText(quickPhrase);
      if (!phrase) return;
      if (hasDuplicatePhrase(entries, phrase, false)) {
        setInlineError(`"${phrase}" already exists in your dictionary.`);
        return;
      }
      setInlineError('');
      await createEntry({
        phrase,
        replacement: cleanText(quickMisheard) || null,
        aliases: [],
        caseSensitive: false,
        enabled: true,
        category: 'general',
      });
      setQuickPhrase('');
      setQuickMisheard('');
    },
    [createEntry, entries, quickMisheard, quickPhrase],
  );

  const openAddModal = useCallback(() => {
    setEditingEntry(null);
    setModalPhrase('');
    setModalReplacement('');
    setModalCaseSensitive(false);
    setModalError('');
    setModalOpen(true);
  }, []);

  const openEditModal = useCallback((entry: DictionaryEntry) => {
    setEditingEntry(entry);
    setModalPhrase(entry.phrase);
    setModalReplacement(entry.replacement ?? '');
    setModalCaseSensitive(entry.caseSensitive);
    setModalError('');
    setModalOpen(true);
  }, []);

  const handleModalSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const phrase = cleanText(modalPhrase);
      if (!phrase) {
        setModalError('Enter a word or name.');
        return;
      }
      if (hasDuplicatePhrase(entries, phrase, modalCaseSensitive, editingEntry?.id ?? null)) {
        setModalError(`"${phrase}" already exists in your dictionary.`);
        return;
      }

      const replacement = cleanText(modalReplacement) || null;
      if (editingEntry) {
        const patch: UpdateDictionaryEntryInput = {
          id: editingEntry.id,
          phrase,
          replacement,
          caseSensitive: modalCaseSensitive,
        };
        const updated = onUpdate
          ? ((await onUpdate(patch)) ?? { ...editingEntry, ...patch, updatedAt: Date.now() })
          : await resolveBridge().update(patch, editingEntry);
        if (!controlledEntries) {
          setInternalEntries((prev) => {
            const next = prev.map((x) => (x.id === editingEntry.id ? updated : x));
            writeLocalEntries(next);
            return next;
          });
        }
      } else {
        await createEntry({
          phrase,
          replacement,
          aliases: [],
          caseSensitive: modalCaseSensitive,
          enabled: true,
          category: 'general',
        });
      }
      setModalOpen(false);
    },
    [
      controlledEntries,
      createEntry,
      editingEntry,
      entries,
      modalCaseSensitive,
      modalPhrase,
      modalReplacement,
      onUpdate,
    ],
  );

  const handleToggleEnabled = useCallback(
    async (entry: DictionaryEntry) => {
      const patch: UpdateDictionaryEntryInput = { id: entry.id, enabled: !entry.enabled };
      const updated = onUpdate
        ? ((await onUpdate(patch)) ?? { ...entry, enabled: !entry.enabled, updatedAt: Date.now() })
        : await resolveBridge().update(patch, entry);
      if (!controlledEntries) {
        setInternalEntries((prev) => {
          const next = prev.map((x) => (x.id === entry.id ? updated : x));
          writeLocalEntries(next);
          return next;
        });
      }
    },
    [controlledEntries, onUpdate],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (onDelete) {
        await onDelete(id);
      } else {
        await resolveBridge().remove(id);
      }
      if (!controlledEntries) {
        setInternalEntries((prev) => {
          const next = prev.filter((x) => x.id !== id);
          writeLocalEntries(next);
          return next;
        });
      }
    },
    [controlledEntries, onDelete],
  );

  return (
    <div className={`akai-dict-root${className ? ` ${className}` : ''}`}>
      <style>{DICTIONARY_STYLES}</style>

      {/* Calm Header */}
      <header className="akai-dict-header">
        <div>
          <h2 className="akai-dict-title">Dictionary</h2>
          <p className="akai-dict-subtitle">
            Teach Open Flow names and special words so it always spells them right.
          </p>
        </div>
        <button
          type="button"
          className="akai-dict-btn-mint"
          data-testid="dictionary-add-new-button"
          onClick={openAddModal}
        >
          + Add word
        </button>
      </header>

      {/* Simple Inline Quick-Add */}
      <form className="akai-dict-quickbar" onSubmit={(e) => void handleQuickAdd(e)}>
        <input
          type="text"
          className="akai-dict-input"
          aria-label="Quick add word or phrase"
          placeholder="Word to spell right (e.g. Anid, Orca)"
          value={quickPhrase}
          onChange={(e) => {
            setInlineError('');
            setQuickPhrase(e.target.value);
          }}
        />
        <input
          type="text"
          className="akai-dict-input"
          aria-label="Quick add spoken or misspelled form"
          placeholder="If misheard as… (optional)"
          value={quickMisheard}
          onChange={(e) => setQuickMisheard(e.target.value)}
        />
        <button type="submit" className="akai-dict-btn-outline">
          Add
        </button>
      </form>

      {inlineError ? (
        <p className="akai-dict-error" role="alert">
          {inlineError}
        </p>
      ) : null}

      {/* Simple Search (only when there are entries) */}
      {entries.length > 0 ? (
        <input
          type="search"
          className="akai-dict-search"
          aria-label="Search dictionary"
          placeholder={`Search ${entries.length} saved ${entries.length === 1 ? 'word' : 'words'}…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      ) : null}

      {/* Quiet Word List */}
      {filteredEntries.length === 0 ? (
        <section className="akai-dict-empty">
          <p className="akai-dict-empty-title">
            {search.trim() ? 'No matching words' : 'No custom words yet'}
          </p>
          <p className="akai-dict-empty-sub">
            Add names of people, companies, or words that get spelled wrong.
          </p>
          {!search.trim() ? (
            <div className="akai-dict-starters">
              {STARTER_WORDS.map((item) => (
                <button
                  key={item.phrase}
                  type="button"
                  className="akai-dict-starter-chip"
                  onClick={() =>
                    void createEntry({
                      phrase: item.phrase,
                      replacement: item.replacement ?? null,
                      category: item.category,
                      caseSensitive: false,
                      enabled: true,
                      aliases: [],
                    })
                  }
                >
                  + {item.phrase}
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : (
        <ul className="akai-dict-list" aria-label="Dictionary entries">
          {filteredEntries.map((entry) => (
            <li
              key={entry.id}
              className={`akai-dict-row${entry.enabled ? '' : ' is-paused'}`}
            >
              <div className="akai-dict-row-main">
                {entry.replacement ? (
                  <span className="akai-dict-pair">
                    <span className="akai-dict-from">{entry.replacement}</span>
                    <span className="akai-dict-arrow" aria-hidden="true">
                      →
                    </span>
                    <strong className="akai-dict-word">{entry.phrase}</strong>
                  </span>
                ) : (
                  <strong className="akai-dict-word">{entry.phrase}</strong>
                )}
                {entry.caseSensitive ? <span className="akai-dict-tag">Exact case</span> : null}
              </div>

              <div className="akai-dict-row-actions">
                <button
                  type="button"
                  role="switch"
                  aria-label={`${entry.enabled ? 'Disable' : 'Enable'} ${entry.phrase}`}
                  aria-checked={entry.enabled}
                  className={`akai-dict-switch${entry.enabled ? ' is-on' : ''}`}
                  onClick={() => void handleToggleEnabled(entry)}
                >
                  <span className="akai-dict-switch-thumb" />
                </button>
                <button
                  type="button"
                  className="akai-dict-icon-btn"
                  aria-label={`Edit ${entry.phrase}`}
                  onClick={() => openEditModal(entry)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="akai-dict-icon-btn is-danger"
                  aria-label={`Delete ${entry.phrase}`}
                  onClick={() => void handleDelete(entry.id)}
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Clean Akai Add/Edit Modal */}
      {modalOpen ? (
        <div
          className="akai-dict-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div
            className="akai-dict-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-modal-title`}
          >
            <div className="akai-dict-modal-head">
              <h3 id={`${baseId}-modal-title`} className="akai-dict-modal-title">
                {editingEntry ? 'Edit word' : 'Add word'}
              </h3>
              <button
                type="button"
                className="akai-dict-icon-btn"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
              >
                ×
              </button>
            </div>

            <form className="akai-dict-modal-form" onSubmit={(e) => void handleModalSubmit(e)}>
              <label className="akai-dict-field">
                <span>Correct spelling</span>
                <input
                  type="text"
                  className="akai-dict-input"
                  data-testid="add-word-input"
                  placeholder="e.g. Anid or PostgreSQL"
                  value={modalPhrase}
                  onChange={(e) => {
                    setModalError('');
                    setModalPhrase(e.target.value);
                  }}
                />
              </label>

              <label className="akai-dict-field">
                <span>If misheard as (optional)</span>
                <input
                  type="text"
                  className="akai-dict-input"
                  placeholder="e.g. post gres"
                  value={modalReplacement}
                  onChange={(e) => setModalReplacement(e.target.value)}
                />
              </label>

              <label className="akai-dict-check-row">
                <input
                  type="checkbox"
                  checked={modalCaseSensitive}
                  onChange={(e) => {
                    setModalError('');
                    setModalCaseSensitive(e.target.checked);
                  }}
                />
                <span>Case-sensitive matching</span>
              </label>

              {modalError ? (
                <p className="akai-dict-error" role="alert">
                  {modalError}
                </p>
              ) : null}

              <div className="akai-dict-modal-foot">
                <button
                  type="button"
                  className="akai-dict-btn-outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="akai-dict-btn-mint"
                  data-testid="add-word-submit-button"
                >
                  {editingEntry ? 'Save' : 'Add word'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const DICTIONARY_STYLES = `
.akai-dict-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-dict-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-dict-title {
  margin: 0;
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.akai-dict-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.58);
}

.akai-dict-quickbar {
  display: flex;
  gap: 8px;
  padding: 12px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
  flex-wrap: wrap;
}

.akai-dict-input,
.akai-dict-search {
  flex: 1 1 180px;
  min-width: 0;
  height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: #090802;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.akai-dict-input:focus,
.akai-dict-search:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-dict-input::placeholder,
.akai-dict-search::placeholder {
  color: rgba(244, 244, 242, 0.35);
}

.akai-dict-btn-mint {
  height: 38px;
  padding: 0 16px;
  border-radius: 9px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.akai-dict-btn-outline {
  height: 38px;
  padding: 0 15px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: #f4f4f2;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
}

.akai-dict-btn-outline:hover {
  border-color: rgba(194, 234, 224, 0.45);
  color: #c2eae0;
}

.akai-dict-error {
  margin: 0;
  font-size: 12.5px;
  color: #f5b961;
}

.akai-dict-empty {
  padding: 36px 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  text-align: center;
}

.akai-dict-empty-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 500;
  color: #ffffff;
}

.akai-dict-empty-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.54);
}

.akai-dict-starters {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.akai-dict-starter-chip {
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(194, 234, 224, 0.3);
  background: rgba(194, 234, 224, 0.08);
  color: #c2eae0;
  font-size: 12.5px;
  cursor: pointer;
}

.akai-dict-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.akai-dict-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 16px;
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-dict-row.is-paused {
  opacity: 0.52;
}

.akai-dict-row-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-wrap: wrap;
}

.akai-dict-pair {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.akai-dict-from {
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.52);
}

.akai-dict-arrow {
  color: #c2eae0;
}

.akai-dict-word {
  font-size: 14.5px;
  font-weight: 550;
  color: #ffffff;
}

.akai-dict-tag {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 11px;
}

.akai-dict-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.akai-dict-switch {
  position: relative;
  width: 36px;
  height: 20px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
}

.akai-dict-switch.is-on {
  background: #c2eae0;
  border-color: #c2eae0;
}

.akai-dict-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.15s ease;
}

.akai-dict-switch.is-on .akai-dict-switch-thumb {
  transform: translateX(16px);
  background: #090802;
}

.akai-dict-icon-btn {
  height: 28px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: rgba(244, 244, 242, 0.65);
  font-size: 12px;
  cursor: pointer;
}

.akai-dict-icon-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.25);
}

.akai-dict-icon-btn.is-danger:hover {
  color: #ff6b6b;
  border-color: rgba(255, 107, 107, 0.35);
}

.akai-dict-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(6px);
}

.akai-dict-modal {
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.akai-dict-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.akai-dict-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 550;
  color: #ffffff;
}

.akai-dict-modal-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.akai-dict-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.7);
}

.akai-dict-check-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.78);
  cursor: pointer;
}

.akai-dict-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 6px;
}
`;

export default DictionaryView;
