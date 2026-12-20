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
  entries?: SnippetEntry[];
  initialEntries?: SnippetEntry[];
  loading?: boolean;
  onLoad?: () => Promise<SnippetEntry[]> | SnippetEntry[];
  onAdd?: (
    input: CreateSnippetEntryInput,
  ) => Promise<SnippetEntry | void> | SnippetEntry | void;
  onUpdate?: (
    input: UpdateSnippetEntryInput,
  ) => Promise<SnippetEntry | void> | SnippetEntry | void;
  onDelete?: (id: string) => Promise<boolean | void> | boolean | void;
  addSnippetRequest?: SnippetAddRequest | null;
  onAddSnippetRequestHandled?: () => void;
  className?: string;
}

interface TriggerMatchResult {
  snippet: SnippetEntry;
  matchedPhrase: string;
  expandedText: string;
}

const STORAGE_KEY = 'open-flow:snippets:v1';
const VALID_MATCH_MODES = new Set<SnippetMatchMode>(['exact', 'prefix', 'contains']);

const STARTER_SNIPPETS: ReadonlyArray<{
  trigger: string;
  expansion: string;
  matchMode: SnippetMatchMode;
}> = [
  {
    trigger: 'my LinkedIn',
    expansion: 'https://www.linkedin.com/in/your-name/',
    matchMode: 'exact',
  },
  {
    trigger: 'intro email',
    expansion:
      'Hey! Thanks for connecting — would love to find 20 minutes to chat later this week.',
    matchMode: 'exact',
  },
  {
    trigger: 'my calendar',
    expansion: 'https://cal.com/your-name',
    matchMode: 'contains',
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function cleanInline(value: string): string {
  return value.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g, '');
}

function normalizeForSpeechMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

  const matchMode =
    typeof raw.matchMode === 'string' && VALID_MATCH_MODES.has(raw.matchMode as SnippetMatchMode)
      ? (raw.matchMode as SnippetMatchMode)
      : 'exact';
  const now = Date.now();
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : generateId(),
    trigger,
    expansion: rawExpansion,
    description: typeof raw.description === 'string' ? cleanInline(raw.description) : '',
    aliases: Array.isArray(raw.aliases)
      ? raw.aliases.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
      : [],
    matchMode,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    usageCount:
      typeof raw.usageCount === 'number' && Number.isFinite(raw.usageCount) ? raw.usageCount : 0,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function readLocalSnippets(): SnippetEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeSnippet).filter((x): x is SnippetEntry => x !== null);
  } catch {
    return [];
  }
}

function writeLocalSnippets(entries: readonly SnippetEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage errors.
  }
}

interface SnippetsBridge {
  list: () => Promise<SnippetEntry[]>;
  add: (input: CreateSnippetEntryInput) => Promise<SnippetEntry>;
  update: (input: UpdateSnippetEntryInput, current: SnippetEntry) => Promise<SnippetEntry>;
  remove: (id: string) => Promise<boolean>;
}

function buildFallbackSnippet(input: CreateSnippetEntryInput): SnippetEntry {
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
}

function resolveBridge(): SnippetsBridge {
  const win = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : undefined;
  const candidates = win
    ? [win.openflow, win.openFlow, win.electronAPI, win.api].filter(isRecord)
    : [];

  for (const cand of candidates) {
    if (typeof cand.invoke === 'function') {
      const invoke = cand.invoke as (ch: string, ...args: unknown[]) => Promise<unknown>;
      return {
        list: async () => {
          const res = await invoke(IPC_CHANNELS.SNIPPETS_LIST);
          return Array.isArray(res)
            ? res.map(normalizeSnippet).filter((x): x is SnippetEntry => x !== null)
            : [];
        },
        add: async (input) => {
          const res = await invoke(IPC_CHANNELS.SNIPPETS_ADD, input);
          return normalizeSnippet(res) ?? buildFallbackSnippet(input);
        },
        update: async (input, current) => {
          const res = await invoke(IPC_CHANNELS.SNIPPETS_UPDATE, input);
          return normalizeSnippet(res) ?? { ...current, ...input, updatedAt: Date.now() };
        },
        remove: async (id) => {
          const res = await invoke(IPC_CHANNELS.SNIPPETS_DELETE, id);
          return typeof res === 'boolean' ? res : true;
        },
      };
    }
    if (isRecord(cand.snippets) && typeof cand.snippets.list === 'function') {
      const ns = cand.snippets;
      return {
        list: async () => {
          const res = await (ns.list as () => Promise<unknown[]>)();
          return Array.isArray(res)
            ? res.map(normalizeSnippet).filter((x): x is SnippetEntry => x !== null)
            : [];
        },
        add: async (input) => {
          if (typeof ns.add === 'function') {
            const res = await (ns.add as (x: unknown) => Promise<unknown>)(input);
            return normalizeSnippet(res) ?? buildFallbackSnippet(input);
          }
          return buildFallbackSnippet(input);
        },
        update: async (input, current) => {
          if (typeof ns.update === 'function') {
            const res = await (ns.update as (x: unknown) => Promise<unknown>)(input);
            return normalizeSnippet(res) ?? { ...current, ...input, updatedAt: Date.now() };
          }
          return { ...current, ...input, updatedAt: Date.now() };
        },
        remove: async (id) => {
          const fn =
            typeof ns.delete === 'function'
              ? (ns.delete as (i: string) => Promise<unknown>)
              : typeof ns.remove === 'function'
                ? (ns.remove as (i: string) => Promise<unknown>)
                : null;
          if (!fn) return true;
          const res = await fn(id);
          return typeof res === 'boolean' ? res : true;
        },
      };
    }
  }

  return {
    list: async () => readLocalSnippets(),
    add: async (input) => {
      const created = buildFallbackSnippet(input);
      writeLocalSnippets([created, ...readLocalSnippets()]);
      return created;
    },
    update: async (input, current) => {
      const updated: SnippetEntry = { ...current, ...input, updatedAt: Date.now() };
      writeLocalSnippets(readLocalSnippets().map((x) => (x.id === current.id ? updated : x)));
      return updated;
    },
    remove: async (id) => {
      const existing = readLocalSnippets();
      const next = existing.filter((x) => x.id !== id);
      writeLocalSnippets(next);
      return next.length !== existing.length;
    },
  };
}

function matchUtteranceToSnippet(
  utterance: string,
  snippets: readonly SnippetEntry[],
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
          .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
          .join('[\\s\\p{P}]+');
        const prefixRegex = new RegExp(`^[\\s\\p{P}]*${triggerWordsPattern}(?:[\\s\\p{P}]+(.*))?$`, 'iu');
        const match = prefixRegex.exec(utterance);
        const remainder = match?.[1]?.trim() ?? '';
        return {
          snippet,
          matchedPhrase: candidate,
          expandedText: remainder ? `${snippet.expansion} ${remainder}` : snippet.expansion,
        };
      }
      if (snippet.matchMode === 'contains') {
        const padded = ` ${normalizedUtterance} `;
        if (padded.includes(` ${normalizedTrigger} `)) {
          const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const startsWord = /^[\p{L}\p{N}_]/u.test(candidate);
          const endsWord = /[\p{L}\p{N}_]$/u.test(candidate);
          const pattern = `${startsWord ? '(?<![\\p{L}\\p{N}_])' : ''}${escaped}${endsWord ? '(?![\\p{L}\\p{N}_])' : ''}`;
          const regex = new RegExp(pattern, 'giu');
          // Function replacement preserves literal `$100` / `$&` tokens safely!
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

async function copySnippetText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore.
    }
  }
}

export function SnippetsView({
  entries: controlledEntries,
  initialEntries,
  onLoad,
  onAdd,
  onUpdate,
  onDelete,
  addSnippetRequest,
  onAddSnippetRequestHandled,
  className,
}: SnippetsViewProps = {}): React.ReactElement {
  const baseId = useId();
  const [internalEntries, setInternalEntries] = useState<SnippetEntry[]>(() =>
    initialEntries ? [...initialEntries] : readLocalSnippets(),
  );
  const entries = controlledEntries ?? internalEntries;

  const [search, setSearch] = useState<string>('');
  const [testerOpen, setTesterOpen] = useState<boolean>(false);
  const [testPhrase, setTestPhrase] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingEntry, setEditingEntry] = useState<SnippetEntry | null>(null);
  const [triggerDraft, setTriggerDraft] = useState<string>('');
  const [expansionDraft, setExpansionDraft] = useState<string>('');
  const [modeDraft, setModeDraft] = useState<SnippetMatchMode>('exact');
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
        // Keep local snippets.
      }
    };
    void load();
    return () => {
      cancelled = true;
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, [controlledEntries, initialEntries, onLoad]);

  useEffect(() => {
    if (!addSnippetRequest) return;
    setEditingEntry(null);
    setTriggerDraft(addSnippetRequest.trigger ?? '');
    setExpansionDraft(addSnippetRequest.expansion ?? '');
    setModeDraft(addSnippetRequest.matchMode ?? 'exact');
    setModalError('');
    setModalOpen(true);
    onAddSnippetRequestHandled?.();
  }, [addSnippetRequest, onAddSnippetRequestHandled]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.trigger.toLowerCase().includes(q) ||
        e.expansion.toLowerCase().includes(q),
    );
  }, [entries, search]);

  const testResult = useMemo(
    () => (testPhrase.trim() ? matchUtteranceToSnippet(testPhrase, entries) : null),
    [entries, testPhrase],
  );

  const createSnippet = useCallback(
    async (input: CreateSnippetEntryInput) => {
      const created = onAdd
        ? ((await onAdd(input)) ?? buildFallbackSnippet(input))
        : await resolveBridge().add(input);
      if (!controlledEntries) {
        setInternalEntries((prev) => {
          const next = [created, ...prev];
          writeLocalSnippets(next);
          return next;
        });
      }
    },
    [controlledEntries, onAdd],
  );

  const openAddModal = useCallback(() => {
    setEditingEntry(null);
    setTriggerDraft('');
    setExpansionDraft('');
    setModeDraft('exact');
    setModalError('');
    setModalOpen(true);
  }, []);

  const openEditModal = useCallback((entry: SnippetEntry) => {
    setEditingEntry(entry);
    setTriggerDraft(entry.trigger);
    setExpansionDraft(entry.expansion);
    setModeDraft(entry.matchMode);
    setModalError('');
    setModalOpen(true);
  }, []);

  const handleModalSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trigger = cleanInline(triggerDraft);
      const expansion = expansionDraft.trim();
      if (!trigger) {
        setModalError('Enter a short phrase to say.');
        return;
      }
      if (!expansion) {
        setModalError('Enter the text Open Flow should type.');
        return;
      }

      if (editingEntry) {
        const patch: UpdateSnippetEntryInput = {
          id: editingEntry.id,
          trigger,
          expansion,
          matchMode: modeDraft,
        };
        const updated = onUpdate
          ? ((await onUpdate(patch)) ?? { ...editingEntry, ...patch, updatedAt: Date.now() })
          : await resolveBridge().update(patch, editingEntry);
        if (!controlledEntries) {
          setInternalEntries((prev) => {
            const next = prev.map((x) => (x.id === editingEntry.id ? updated : x));
            writeLocalSnippets(next);
            return next;
          });
        }
      } else {
        await createSnippet({
          trigger,
          expansion,
          matchMode: modeDraft,
          enabled: true,
          aliases: [],
          description: '',
        });
      }
      setModalOpen(false);
    },
    [controlledEntries, createSnippet, editingEntry, expansionDraft, modeDraft, onUpdate, triggerDraft],
  );

  const handleToggleEnabled = useCallback(
    async (entry: SnippetEntry) => {
      const patch: UpdateSnippetEntryInput = { id: entry.id, enabled: !entry.enabled };
      const updated = onUpdate
        ? ((await onUpdate(patch)) ?? { ...entry, enabled: !entry.enabled, updatedAt: Date.now() })
        : await resolveBridge().update(patch, entry);
      if (!controlledEntries) {
        setInternalEntries((prev) => {
          const next = prev.map((x) => (x.id === entry.id ? updated : x));
          writeLocalSnippets(next);
          return next;
        });
      }
    },
    [controlledEntries, onUpdate],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (onDelete) await onDelete(id);
      else await resolveBridge().remove(id);
      if (!controlledEntries) {
        setInternalEntries((prev) => {
          const next = prev.filter((x) => x.id !== id);
          writeLocalSnippets(next);
          return next;
        });
      }
    },
    [controlledEntries, onDelete],
  );

  const handleCopy = useCallback(async (entry: SnippetEntry) => {
    await copySnippetText(entry.expansion);
    setCopiedId(entry.id);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1500);
  }, []);

  return (
    <div className={`akai-snip-root${className ? ` ${className}` : ''}`}>
      <style>{SNIPPETS_STYLES}</style>

      {/* Calm Header */}
      <header className="akai-snip-header">
        <div>
          <h2 className="akai-snip-title">Snippets</h2>
          <p className="akai-snip-subtitle">
            Say a short shortcut phrase → Open Flow types the full text for you.
          </p>
        </div>

        <div className="akai-snip-header-actions">
          <button
            type="button"
            className={`akai-snip-btn-outline${testerOpen ? ' is-active' : ''}`}
            onClick={() => setTesterOpen((prev) => !prev)}
          >
            Test trigger
          </button>
          <button
            type="button"
            className="akai-snip-btn-mint"
            data-testid="snippets-add-new-button"
            onClick={openAddModal}
          >
            + New snippet
          </button>
        </div>
      </header>

      {/* Optional Trigger Tester */}
      {testerOpen ? (
        <section className="akai-snip-tester" aria-label="Snippet trigger simulator">
          <input
            type="text"
            className="akai-snip-input"
            aria-label="Test a spoken phrase"
            placeholder="Type a spoken phrase to test your snippets…"
            value={testPhrase}
            onChange={(e) => setTestPhrase(e.target.value)}
          />
          {testPhrase.trim() ? (
            testResult ? (
              <div className="akai-snip-test-match">
                <span className="akai-snip-test-badge">
                  Matched &ldquo;{testResult.matchedPhrase}&rdquo;
                </span>
                <p className="akai-snip-test-out">{testResult.expandedText}</p>
              </div>
            ) : (
              <p className="akai-snip-test-miss">No active snippet matched that phrase.</p>
            )
          ) : null}
        </section>
      ) : null}

      {/* Simple Search (when snippets exist) */}
      {entries.length > 0 ? (
        <input
          type="search"
          className="akai-snip-input"
          aria-label="Search snippets"
          placeholder={`Search ${entries.length} ${entries.length === 1 ? 'snippet' : 'snippets'}…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      ) : null}

      {/* Quiet Snippets List */}
      {filteredEntries.length === 0 ? (
        <section className="akai-snip-empty">
          <p className="akai-snip-empty-title">
            {search.trim() ? 'No matching snippets' : 'No snippets yet'}
          </p>
          <p className="akai-snip-empty-sub">
            Great for links, email intros, or addresses you type all the time.
          </p>
          {!search.trim() ? (
            <div className="akai-snip-starters">
              {STARTER_SNIPPETS.map((item) => (
                <button
                  key={item.trigger}
                  type="button"
                  className="akai-snip-starter-chip"
                  onClick={() =>
                    void createSnippet({
                      trigger: item.trigger,
                      expansion: item.expansion,
                      matchMode: item.matchMode,
                      enabled: true,
                      aliases: [],
                      description: '',
                    })
                  }
                >
                  + &ldquo;{item.trigger}&rdquo;
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : (
        <ul className="akai-snip-list" aria-label="Voice snippets">
          {filteredEntries.map((entry) => (
            <li
              key={entry.id}
              className={`akai-snip-row${entry.enabled ? '' : ' is-paused'}`}
            >
              <div className="akai-snip-row-main">
                <div className="akai-snip-trigger-line">
                  <span className="akai-snip-trigger-pill">&ldquo;{entry.trigger}&rdquo;</span>
                  <span className="akai-snip-arrow" aria-hidden="true">
                    →
                  </span>
                </div>
                <p className="akai-snip-expansion">{entry.expansion}</p>
              </div>

              <div className="akai-snip-row-actions">
                <button
                  type="button"
                  className="akai-snip-icon-btn"
                  aria-label={`Copy expansion for ${entry.trigger}`}
                  onClick={() => void handleCopy(entry)}
                >
                  {copiedId === entry.id ? 'Copied ✓' : 'Copy'}
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-label={`${entry.enabled ? 'Pause' : 'Activate'} ${entry.trigger}`}
                  aria-checked={entry.enabled}
                  className={`akai-snip-switch${entry.enabled ? ' is-on' : ''}`}
                  onClick={() => void handleToggleEnabled(entry)}
                >
                  <span className="akai-snip-switch-thumb" />
                </button>
                <button
                  type="button"
                  className="akai-snip-icon-btn"
                  aria-label={`Edit ${entry.trigger}`}
                  onClick={() => openEditModal(entry)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="akai-snip-icon-btn is-danger"
                  aria-label={`Delete ${entry.trigger}`}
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
          className="akai-snip-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div
            className="akai-snip-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-modal-title`}
          >
            <div className="akai-snip-modal-head">
              <h3 id={`${baseId}-modal-title`} className="akai-snip-modal-title">
                {editingEntry ? 'Edit snippet' : 'New snippet'}
              </h3>
              <button
                type="button"
                className="akai-snip-icon-btn"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
              >
                ×
              </button>
            </div>

            <form className="akai-snip-modal-form" onSubmit={(e) => void handleModalSubmit(e)}>
              <label className="akai-snip-field">
                <span>When I say</span>
                <input
                  type="text"
                  className="akai-snip-input"
                  placeholder='e.g. "my calendar"'
                  value={triggerDraft}
                  onChange={(e) => {
                    setModalError('');
                    setTriggerDraft(e.target.value);
                  }}
                />
              </label>

              <label className="akai-snip-field">
                <span>Type this instead</span>
                <textarea
                  rows={3}
                  className="akai-snip-textarea"
                  placeholder="https://cal.com/your-name"
                  value={expansionDraft}
                  onChange={(e) => {
                    setModalError('');
                    setExpansionDraft(e.target.value);
                  }}
                />
              </label>

              <label className="akai-snip-field">
                <span>Match when</span>
                <select
                  className="akai-snip-input"
                  value={modeDraft}
                  onChange={(e) => setModeDraft(e.target.value as SnippetMatchMode)}
                >
                  <option value="exact">I say only this phrase</option>
                  <option value="prefix">I start my sentence with this phrase</option>
                  <option value="contains">This phrase appears anywhere</option>
                </select>
              </label>

              {modalError ? (
                <p className="akai-snip-error" role="alert">
                  {modalError}
                </p>
              ) : null}

              <div className="akai-snip-modal-foot">
                <button
                  type="button"
                  className="akai-snip-btn-outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="akai-snip-btn-mint"
                  data-testid="add-snippet-submit-button"
                >
                  {editingEntry ? 'Save' : 'Add snippet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const SNIPPETS_STYLES = `
.akai-snip-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-snip-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-snip-title {
  margin: 0;
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.akai-snip-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.58);
}

.akai-snip-header-actions {
  display: inline-flex;
  gap: 8px;
}

.akai-snip-btn-mint {
  height: 36px;
  padding: 0 15px;
  border-radius: 9px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}

.akai-snip-btn-outline {
  height: 36px;
  padding: 0 14px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #141413;
  color: #f4f4f2;
  font-size: 13px;
  cursor: pointer;
}

.akai-snip-btn-outline.is-active {
  border-color: rgba(194, 234, 224, 0.5);
  color: #c2eae0;
}

.akai-snip-input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: #090802;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.akai-snip-textarea {
  width: 100%;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: #090802;
  color: #ffffff;
  font-family: inherit;
  font-size: 13.5px;
  resize: vertical;
  outline: none;
}

.akai-snip-input:focus,
.akai-snip-textarea:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-snip-tester {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(194, 234, 224, 0.25);
}

.akai-snip-test-match {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.akai-snip-test-badge {
  align-self: flex-start;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.15);
  color: #c2eae0;
  font-size: 11.5px;
  font-weight: 600;
}

.akai-snip-test-out {
  margin: 0;
  font-size: 14px;
  color: #ffffff;
}

.akai-snip-test-miss {
  margin: 0;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.55);
}

.akai-snip-empty {
  padding: 36px 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  text-align: center;
}

.akai-snip-empty-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 500;
  color: #ffffff;
}

.akai-snip-empty-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.54);
}

.akai-snip-starters {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.akai-snip-starter-chip {
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(194, 234, 224, 0.3);
  background: rgba(194, 234, 224, 0.08);
  color: #c2eae0;
  font-size: 12.5px;
  cursor: pointer;
}

.akai-snip-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.akai-snip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-snip-row.is-paused {
  opacity: 0.52;
}

.akai-snip-row-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.akai-snip-trigger-line {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.akai-snip-trigger-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.13);
  border: 1px solid rgba(194, 234, 224, 0.35);
  color: #c2eae0;
  font-size: 12.5px;
  font-weight: 600;
}

.akai-snip-arrow {
  color: rgba(244, 244, 242, 0.4);
}

.akai-snip-expansion {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.45;
  color: rgba(244, 244, 242, 0.82);
  word-break: break-word;
}

.akai-snip-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.akai-snip-switch {
  position: relative;
  width: 36px;
  height: 20px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
}

.akai-snip-switch.is-on {
  background: #c2eae0;
  border-color: #c2eae0;
}

.akai-snip-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.15s ease;
}

.akai-snip-switch.is-on .akai-snip-switch-thumb {
  transform: translateX(16px);
  background: #090802;
}

.akai-snip-icon-btn {
  height: 28px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: rgba(244, 244, 242, 0.65);
  font-size: 12px;
  cursor: pointer;
}

.akai-snip-icon-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.25);
}

.akai-snip-icon-btn.is-danger:hover {
  color: #ff6b6b;
  border-color: rgba(255, 107, 107, 0.35);
}

.akai-snip-backdrop {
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

.akai-snip-modal {
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.akai-snip-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.akai-snip-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 550;
  color: #ffffff;
}

.akai-snip-modal-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.akai-snip-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.7);
}

.akai-snip-error {
  margin: 0;
  font-size: 12.5px;
  color: #f5b961;
}

.akai-snip-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 6px;
}
`;

export default SnippetsView;
