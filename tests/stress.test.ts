import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  LocalStore,
  StoreValidationError,
  createLocalStore,
  type CreateDictionaryEntryInput,
  type CreateSnippetInput,
  type HistoryEntry,
} from '../src/main/store';
import {
  Transcriber,
  TranscriberError,
  applyDictionary,
  applySnippets,
  applySpokenFormatting,
  cleanupTranscript,
  fixTextPunctuation,
  removeFillerWords,
  type DictionaryEntry as TranscriberDictionaryEntry,
  type SnippetEntry as TranscriberSnippetEntry,
} from '../src/main/transcriber';

const REGEX_META_TOKENS = [
  'C++',
  '$100',
  '(test)',
  '[a-z]+',
  'a|b',
  '^start$',
  '.*',
  '\\d+',
  'foo??',
  'x{1,3}',
  'node.js',
  'a\\b',
];

function makeHistoryItem(index: number, overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  const ts = 1_700_000_000_000 + index * 1000;
  const text = `Transcript item ${index} from app ${index % 5} with unique_token_${index}`;
  return {
    id: `hist-${index}`,
    createdAt: ts,
    updatedAt: ts,
    rawText: text,
    formattedText: text,
    language: 'en',
    durationMs: 1200 + (index % 500),
    wordCount: 9,
    appName: `App${index % 12}`,
    appBundleId: `com.example.app${index % 12}`,
    windowTitle: `Window ${index}`,
    provider: 'mock',
    model: 'mock-whisper',
    mode: 'push-to-talk',
    starred: index % 10 === 0,
    error: null,
    ...overrides,
  };
}

describe('LocalStore stress tests', () => {
  let tmpDir: string;
  let store: LocalStore;

  beforeEach(async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'openflow-stress-'));
    store = createLocalStore({ userDataDir: tmpDir });
    await store.init();
  });

  afterEach(async () => {
    await store.close();
    await fsp.rm(tmpDir, { recursive: true, force: true });
  });

  it('handles 1,500+ history items via importAll, reload, search, pagination, and stats', async () => {
    const count = 1500;
    const baseNow = Date.now() - 10_000;
    const entries: HistoryEntry[] = Array.from({ length: count }, (_, i) =>
      makeHistoryItem(i, {
        createdAt: baseNow + i,
        updatedAt: baseNow + i,
      }),
    );

    const tImportStart = performance.now();
    await store.importAll({ history: entries }, 'replace');
    const importMs = performance.now() - tImportStart;

    // Reload in a brand-new LocalStore instance to verify disk persistence
    const reloaded = createLocalStore({ userDataDir: tmpDir });
    const tReloadStart = performance.now();
    await reloaded.init();
    const reloadMs = performance.now() - tReloadStart;

    const all = await reloaded.listHistory();
    expect(all.total).toBe(count);
    expect(all.items).toHaveLength(count);
    expect(all.hasMore).toBe(false);
    // Sorted newest first
    expect(all.items[0].id).toBe(`hist-${count - 1}`);
    expect(all.items[count - 1].id).toBe('hist-0');

    // Pagination check
    const page2 = await reloaded.listHistory({ offset: 500, limit: 250 });
    expect(page2.total).toBe(count);
    expect(page2.items).toHaveLength(250);
    expect(page2.hasMore).toBe(true);
    expect(page2.items[0].id).toBe(`hist-${count - 1 - 500}`);

    // Search query across 1,500 items
    const tSearchStart = performance.now();
    const searchRes = await reloaded.listHistory({ query: 'unique_token_1499' });
    const searchMs = performance.now() - tSearchStart;
    expect(searchRes.total).toBe(1);
    expect(searchRes.items[0].id).toBe('hist-1499');

    // Starred + appName filter
    const starredApp0 = await reloaded.listHistory({ starredOnly: true, appName: 'App0' });
    expect(starredApp0.total).toBeGreaterThan(0);
    expect(starredApp0.items.every((e) => e.starred && e.appName === 'App0')).toBe(true);

    // Stats check
    const stats = await reloaded.getHistoryStats();
    expect(stats.totalEntries).toBe(count);
    expect(stats.totalWords).toBe(count * 9);
    expect(stats.starredCount).toBe(150);
    expect(stats.topApps).toHaveLength(10);

    await reloaded.close();

    console.info(
      `[BENCH store 1500 import/reload/search] import=${importMs.toFixed(1)}ms reload=${reloadMs.toFixed(1)}ms search=${searchMs.toFixed(1)}ms`,
    );
    expect(importMs).toBeLessThan(5000);
    expect(reloadMs).toBeLessThan(5000);
  });

  it(
    'benchmarks 1,050 concurrent addHistoryEntry calls (per-write atomic fsync + O(N^2) serialization)',
    async () => {
      const count = 1050;
      const tStart = performance.now();
      await Promise.all(
        Array.from({ length: count }, (_, i) =>
          store.addHistoryEntry({
            id: `burst-${i}`,
            rawText: `Burst entry number ${i} with some words.`,
            createdAt: Date.now() + i,
            durationMs: 500,
          }),
        ),
      );
      const elapsedMs = performance.now() - tStart;

      const list = await store.listHistory();
      expect(list.total).toBe(count);

      // Ensure no leftover .tmp files
      const files = await fsp.readdir(tmpDir);
      const leftoverTemps = files.filter((f) => f.endsWith('.tmp'));
      expect(leftoverTemps).toEqual([]);

      console.info(
        `[BENCH store 1050 concurrent addHistoryEntry] total=${elapsedMs.toFixed(1)}ms (${(elapsedMs / count).toFixed(2)}ms/write)`,
      );
    },
    60_000,
  );

  it('prunes 1,300+ history items under maxHistoryEntries and retention cutoff, preserving starred entries', async () => {
    const now = Date.now();
    const oldTs = now - 100 * 24 * 60 * 60 * 1000; // 100 days old
    const entries: HistoryEntry[] = [
      // 300 old starred entries (must survive retention cutoff)
      ...Array.from({ length: 300 }, (_, i) =>
        makeHistoryItem(i, { id: `old-star-${i}`, createdAt: oldTs + i, starred: true }),
      ),
      // 200 old unstarred entries (must be dropped by 90-day retention)
      ...Array.from({ length: 200 }, (_, i) =>
        makeHistoryItem(i, { id: `old-plain-${i}`, createdAt: oldTs + i, starred: false }),
      ),
      // 800 recent unstarred entries
      ...Array.from({ length: 800 }, (_, i) =>
        makeHistoryItem(i, { id: `recent-plain-${i}`, createdAt: now - 1000 + i, starred: false }),
      ),
    ];

    // First import with high limit & 0 retention so all 1300 land
    await store.updateSettings({ maxHistoryEntries: 5000, historyRetentionDays: 0 });
    await store.importAll({ history: entries }, 'replace');
    expect((await store.listHistory()).total).toBe(1300);

    // Lowering settings does NOT auto-prune until pruneHistory() is called
    await store.updateSettings({ maxHistoryEntries: 1000, historyRetentionDays: 90 });
    expect((await store.listHistory()).total).toBe(1300);

    const removed = await store.pruneHistory();
    expect(removed).toBe(300); // 200 old-plain dropped by cutoff, plus 100 oldest recent-plain dropped by max=1000
    const after = await store.listHistory();
    expect(after.total).toBe(1000);
    expect(after.items.filter((e) => e.starred)).toHaveLength(300);
    expect(after.items.some((e) => e.id.startsWith('old-plain-'))).toBe(false);
  });

  it('handles empty strings and huge (1 MB+) history strings across save, search, and reload', async () => {
    // Empty history text is permitted and counts 0 words
    const emptyEntry = await store.addHistoryEntry({ rawText: '' });
    expect(emptyEntry.rawText).toBe('');
    expect(emptyEntry.formattedText).toBe('');
    expect(emptyEntry.wordCount).toBe(0);

    const whitespaceEntry = await store.addHistoryEntry({ rawText: '   \n\t  ', formattedText: '' });
    expect(whitespaceEntry.wordCount).toBe(0);

    // Validation rejections for empty dictionary/snippet
    await expect(store.addDictionaryEntry({ word: '   ' })).rejects.toThrow(StoreValidationError);
    await expect(store.addSnippet({ trigger: '  ', content: 'abc' })).rejects.toThrow(StoreValidationError);
    await expect(store.addSnippet({ trigger: 'abc', content: '' })).rejects.toThrow(StoreValidationError);
    expect(await store.applySnippets('')).toEqual({ text: '', matchedIds: [] });

    // 1 MB string (~100k words)
    const hugeChunk = 'alpha beta gamma delta epsilon zeta eta theta iota kappa ';
    const hugeText = hugeChunk.repeat(18_000) + 'NEEDLE_AT_END';
    expect(hugeText.length).toBeGreaterThan(1_000_000);

    const tWriteStart = performance.now();
    const hugeEntry = await store.addHistoryEntry({ rawText: hugeText });
    const writeMs = performance.now() - tWriteStart;
    expect(hugeEntry.wordCount).toBe(180_001);

    const tQueryStart = performance.now();
    const found = await store.listHistory({ query: 'NEEDLE_AT_END' });
    const queryMs = performance.now() - tQueryStart;
    expect(found.total).toBe(1);
    expect(found.items[0].id).toBe(hugeEntry.id);

    const reloaded = createLocalStore({ userDataDir: tmpDir });
    await reloaded.init();
    const fetched = await reloaded.getHistoryEntry(hugeEntry.id);
    expect(fetched?.rawText.length).toBe(hugeText.length);
    await reloaded.close();

    console.info(
      `[BENCH store 1MB entry] write=${writeMs.toFixed(1)}ms search=${queryMs.toFixed(1)}ms`,
    );
  });

  it('recovers 1,000+ history entries from .bak when primary history.json is corrupted', async () => {
    const now = Date.now();
    const entries = Array.from({ length: 1005 }, (_, i) =>
      makeHistoryItem(i, { createdAt: now - 1000 + i }),
    );
    await store.importAll({ history: entries }, 'replace');
    // Second write guarantees history.json.bak is populated with previous 1005 entries
    await store.addHistoryEntry({ id: 'extra-1006', rawText: 'extra entry', createdAt: now + 5000 });
    const paths = await store.getStorePaths();
    await store.close();

    // Corrupt primary history.json
    await fsp.writeFile(paths.historyPath, '{"version": 1, "data": [CORRUPT', 'utf8');

    const warnings: unknown[] = [];
    const recoveredStore = createLocalStore({
      userDataDir: tmpDir,
      logger: { warn: (...args) => warnings.push(args), error: () => {} },
    });
    await recoveredStore.init();
    const res = await recoveredStore.listHistory();
    expect(res.total).toBe(1005);
    expect(warnings.length).toBe(1);
    await recoveredStore.close();

    // Re-open clean store for afterEach
    store = createLocalStore({ userDataDir: tmpDir });
    await store.init();
  });

  it('handles 1,200 dictionary entries & 1,050 snippets with special regex characters and $-tokens', async () => {
    const dictInputs: CreateDictionaryEntryInput[] = Array.from({ length: 1200 }, (_, i) => ({
      word: `Term_${i}_[x]+`,
      spokenForms: [`spoken ${i}`, `alt (${i})`],
      replacement: `term ${i}`,
    }));

    const tDictStart = performance.now();
    const importedDict = await store.importDictionary(dictInputs, 'replace');
    const dictMs = performance.now() - tDictStart;
    expect(importedDict).toHaveLength(1200);

    const specialSnippets: CreateSnippetInput[] = REGEX_META_TOKENS.map((tok, i) => ({
      trigger: tok,
      content: `REPLACED_${i}_$&$$1$'$\``,
      wholeWord: true,
    }));
    const bulkSnippets: SnippetEntryLike[] = Array.from({ length: 1050 }, (_, i) => ({
      id: `snip-${i}`,
      trigger: `trig_${i}`,
      content: `expanded_${i}_$&`,
      description: '',
      caseSensitive: false,
      wholeWord: true,
      enabled: true,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }));

    await store.importAll({
      snippets: [
        ...specialSnippets.map((s, i) => ({
          id: `spec-${i}`,
          trigger: s.trigger,
          content: s.content,
          description: '',
          caseSensitive: false,
          wholeWord: true,
          enabled: true,
          usageCount: 0,
          lastUsedAt: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })),
        ...bulkSnippets,
      ],
    });

    const inputText =
      'Use C++ and $100 and (test) and [a-z]+ and a|b and ^start$ and .* and \\d+ and foo?? and x{1,3} and node.js and a\\b plus trig_0 and trig_1049. ' +
      'padding '.repeat(5000);

    const tApplyStart = performance.now();
    const applied = await store.applySnippets(inputText);
    const applyMs = performance.now() - tApplyStart;

    expect(applied.matchedIds).toContain('spec-0');
    expect(applied.matchedIds).toContain('snip-0');
    expect(applied.matchedIds).toContain('snip-1049');
    expect(applied.text).toContain("REPLACED_0_$&$$1$'$`");
    expect(applied.text).toContain('expanded_0_$&');

    console.info(
      `[BENCH store 1200 dict + 1062 snippets] importDict=${dictMs.toFixed(1)}ms applySnippets(40KB)=${applyMs.toFixed(1)}ms`,
    );
  });

  // -------------------------------------------------------------------------
  // Brutal bug probes in LocalStore (expected to fail where store.ts has bugs)
  // -------------------------------------------------------------------------

  it('BUG PROBE [store.ts:1021]: listHistory({ limit: 0 }) should return 0 items, not clamp up to 1', async () => {
    await store.addHistoryEntry({ rawText: 'first' });
    await store.addHistoryEntry({ rawText: 'second' });
    const res = await store.listHistory({ limit: 0 });
    expect(res.items).toHaveLength(0);
  });

  it('BUG PROBE [store.ts:1578,1858]: adding case-insensitive duplicate of existing case-sensitive entry must conflict', async () => {
    await store.addDictionaryEntry({ word: 'API', caseSensitive: true });
    await expect(
      store.addDictionaryEntry({ word: 'api', caseSensitive: false }),
    ).rejects.toThrow(StoreValidationError);
  });

  it('BUG PROBE [store.ts:1795]: wholeWord snippet "C++" must NOT match prefix of "C+++"', async () => {
    await store.addSnippet({ trigger: 'C++', content: 'Cpp', wholeWord: true });
    const res = await store.applySnippets('Look at C+++ today');
    expect(res.text).toBe('Look at C+++ today');
  });
});

interface SnippetEntryLike {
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

describe('Transcriber & cleanup stress tests', () => {
  it('rejects empty audio buffers and handles empty/whitespace/filler-only transcripts cleanly', async () => {
    const transcriber = new Transcriber({ provider: 'mock', mockTranscript: '' });

    await expect(transcriber.transcribe({ buffer: Buffer.alloc(0) })).rejects.toThrow(TranscriberError);
    await expect(transcriber.transcribe({ buffer: new Uint8Array(0) })).rejects.toMatchObject({
      code: 'EMPTY_AUDIO',
    });

    const emptyMockRes = await transcriber.transcribe({ buffer: Buffer.from('audio-bytes') });
    expect(emptyMockRes.text).toBe('');

    transcriber.updateConfig({ mockTranscript: '   \r\n\t   ' });
    expect((await transcriber.transcribe({ buffer: Buffer.from('a') })).text).toBe('');

    transcriber.updateConfig({ mockTranscript: 'um, uh, erm' });
    expect((await transcriber.transcribe({ buffer: Buffer.from('a') })).text).toBe('');

    expect(removeFillerWords('')).toEqual({ text: '', count: 0, stuttersRemoved: 0 });
    expect(removeFillerWords('   \n\t  ')).toEqual({ text: '', count: 0, stuttersRemoved: 0 });
    expect(applySpokenFormatting('', 'aggressive')).toBe('');
    expect(applyDictionary('', [{ spoken: 'x', replacement: 'y' }])).toEqual({
      text: '',
      count: 0,
      appliedIds: [],
    });
    expect(applySnippets('', [{ trigger: 'x', content: 'y' }]).text).toBe('');
    expect(fixTextPunctuation('   \n  ')).toEqual({ text: '', changed: true });
    expect(cleanupTranscript('').text).toBe('');
  });

  it('survives 1 MB+ huge strings and pathological repetitive / ReDoS inputs without hanging', async () => {
    const hugeProse = 'the quick brown fox jumps over the lazy dog, and um we ship code. '.repeat(
      16_000,
    ); // ~1.04 MB
    expect(hugeProse.length).toBeGreaterThan(1_000_000);

    const tProseStart = performance.now();
    const proseRes = cleanupTranscript(hugeProse);
    const proseMs = performance.now() - tProseStart;
    expect(proseRes.text.length).toBeGreaterThan(500_000);
    expect(proseRes.stats.fillersRemoved).toBe(16_000);

    // Pathological inputs for regex backtracking
    const tRepStart = performance.now();
    const manyFillers = removeFillerWords('um, '.repeat(10_000) + 'hello');
    expect(manyFillers.text).toBe('hello');
    expect(manyFillers.count).toBe(10_000);

    const longUh = removeFillerWords(`u${'h'.repeat(50_000)}x`);
    expect(longUh.count).toBe(0);
    expect(longUh.text.length).toBe(50_002);

    const dotSpam = fixTextPunctuation('. '.repeat(10_000));
    expect(dotSpam.text.length).toBeGreaterThan(0);
    const repMs = performance.now() - tRepStart;

    const transcriber = new Transcriber({
      provider: 'mock',
      mockTranscript: hugeProse,
      cleanupMode: 'rules',
    });
    const tTransStart = performance.now();
    const transRes = await transcriber.transcribe({ buffer: Buffer.from('wav-bytes') });
    const transMs = performance.now() - tTransStart;
    expect(transRes.text.length).toBeGreaterThan(500_000);

    console.info(
      `[BENCH transcriber huge] 1MB_cleanup=${proseMs.toFixed(1)}ms pathological=${repMs.toFixed(1)}ms mock_transcribe=${transMs.toFixed(1)}ms`,
    );
    expect(proseMs).toBeLessThan(5000);
    expect(repMs).toBeLessThan(5000);
  });

  it('handles 1,200 dictionary entries & 1,000 snippets on a 100 KB transcript', () => {
    const dict: TranscriberDictionaryEntry[] = Array.from({ length: 1200 }, (_, i) => ({
      id: `d-${i}`,
      spoken: `spoken_term_${i}`,
      replacement: `CanonicalTerm_${i}`,
    }));
    const snippets: TranscriberSnippetEntry[] = Array.from({ length: 1000 }, (_, i) => ({
      id: `s-${i}`,
      trigger: `snippet_trigger_${i}`,
      content: `EXPANSION_${i}_$&`,
      matchMode: 'phrase',
    }));

    const text =
      Array.from({ length: 500 }, (_, i) => `we saw spoken_term_${i} and snippet_trigger_${i}`).join(
        '. ',
      ) +
      ' ' +
      'normal words here '.repeat(4000);

    const tStart = performance.now();
    const res = cleanupTranscript(text, { dictionary: dict, snippets });
    const elapsedMs = performance.now() - tStart;

    expect(res.stats.dictionaryReplacements).toBe(500);
    expect(res.stats.snippetExpansions).toBe(500);
    expect(res.text).toContain('CanonicalTerm_0');
    expect(res.text).toContain('EXPANSION_499_$&');

    console.info(
      `[BENCH transcriber 1200 dict + 1000 snippets on ${text.length} chars] elapsed=${elapsedMs.toFixed(1)}ms`,
    );
    expect(elapsedMs).toBeLessThan(5000);
  });

  it('does not crash RegExp compilation or corrupt $-tokens for all regex metacharacters', () => {
    const dict: TranscriberDictionaryEntry[] = REGEX_META_TOKENS.map((tok, i) => ({
      id: `meta-d-${i}`,
      spoken: tok,
      replacement: `DICT_${i}_$&$$1`,
    }));

    const input = REGEX_META_TOKENS.map((t) => ` ${t} `).join(' and ');
    const dictRes = applyDictionary(input, dict);
    expect(dictRes.count).toBe(REGEX_META_TOKENS.length);
    for (let i = 0; i < REGEX_META_TOKENS.length; i += 1) {
      expect(dictRes.text).toContain(`DICT_${i}_$&$$1`);
    }

    const snippets: TranscriberSnippetEntry[] = REGEX_META_TOKENS.map((tok, i) => ({
      id: `meta-s-${i}`,
      trigger: tok,
      content: `SNIP_${i}_$&$1$$`,
      matchMode: 'command',
    }));
    const snipRes = applySnippets(input, snippets);
    expect(snipRes.count).toBe(REGEX_META_TOKENS.length);
  });

  it('enforces LLM cleanup safety-length guard against huge hallucinated responses', async () => {
    const fetchFn: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'hallucination '.repeat(500) } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const transcriber = new Transcriber({
      provider: 'mock',
      mockTranscript: 'um hello world today',
      openaiApiKey: 'sk-test-key',
      cleanupMode: 'hybrid',
      fetchFn,
    });

    const res = await transcriber.transcribe({ buffer: Buffer.from('bytes') });
    expect(res.cleanupApplied.mode).toBe('rules');
    expect(res.text).toBe('Hello world today.');
    expect(res.warnings?.[0]).toContain('safety length ratio');
  });

  // -------------------------------------------------------------------------
  // Brutal bug probes in transcriber.ts (expected to fail where code has bugs)
  // -------------------------------------------------------------------------

  it('BUG PROBE [transcriber.ts:436-439]: dictionary/snippet tokens ending in non-\\w like "C++" or "(test)" must still match before punctuation', () => {
    const dictRes = applyDictionary('I love C++, and (test).', [
      { id: 'cpp', spoken: 'C++', replacement: 'Cpp' },
      { id: 'paren', spoken: '(test)', replacement: 'TEST' },
    ]);
    expect(dictRes.text).toBe('I love Cpp, and TEST.');
  });

  it('BUG PROBE [transcriber.ts:436-439]: Unicode word boundaries like "café," must match dictionary/snippets', () => {
    const dictRes = applyDictionary('Meet at the café, please.', [
      { id: 'cafe', spoken: 'café', replacement: 'Café' },
    ]);
    expect(dictRes.text).toBe('Meet at the Café, please.');
  });

  it('BUG PROBE [transcriber.ts:716,882]: longer caseSensitive entry must not shadow shorter case-insensitive entry', () => {
    const dictRes = applyDictionary('FOO BAR', [
      { id: 'long', spoken: 'Foo Bar', replacement: 'LONG', caseSensitive: true },
      { id: 'short', spoken: 'foo', replacement: 'SHORT', caseSensitive: false },
    ]);
    expect(dictRes.text).toBe('SHORT BAR');
  });

  it('BUG PROBE [transcriber.ts:565]: removeFillerWords e+r+m* must not delete real English word "err"', () => {
    const res = removeFillerWords('To err is human.');
    expect(res.text).toBe('To err is human.');
    expect(res.count).toBe(0);
  });

  it('BUG PROBE [transcriber.ts:573]: consecutive clause fillers "I mean, you know, test" must both be stripped', () => {
    const res = removeFillerWords('I mean, you know, test this.');
    expect(res.text).toBe('test this.');
  });

  it('BUG PROBE [transcriber.ts:970]: fixTextPunctuation must capitalize all consecutive sentences, not skip every other one', () => {
    const res = fixTextPunctuation('one. two. three. four.');
    expect(res.text).toBe('One. Two. Three. Four.');
  });

  it('BUG PROBE [transcriber.ts:970]: fixTextPunctuation must not suffer O(N^2) ReDoS on long unpunctuated token', () => {
    const tStart = performance.now();
    const res = fixTextPunctuation('a'.repeat(40_000));
    const elapsedMs = performance.now() - tStart;
    expect(res.text.length).toBe(40_000);
    console.info(`[BENCH O(N^2) ReDoS fixTextPunctuation 40k chars] elapsed=${elapsedMs.toFixed(1)}ms`);
    expect(elapsedMs).toBeLessThan(200);
  });

  it('BUG PROBE [transcriber.ts:565,573]: filler-only "um, uh... you know," must reduce to empty string', () => {
    const res = cleanupTranscript('um, uh... you know,');
    expect(res.text).toBe('');
  });

  it('BUG PROBE [transcriber.ts:255-256,900-907]: literal sentinel text in input must not be hijacked by snippet restoration', () => {
    const sentinel = '\uE000OPENFLOW_SNIPPET_0\uE001';
    const res = cleanupTranscript(`sig literal ${sentinel}`, {
      snippets: [{ id: 'sig', trigger: 'sig', content: 'SIGNATURE' }],
      fixPunctuation: false,
      autoCapitalization: false,
    });
    expect(res.text).toBe(`SIGNATURE literal ${sentinel}`);
  });
});
