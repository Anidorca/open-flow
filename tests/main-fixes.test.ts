import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockClipboardState,
  MockClipboardItem,
  mockClipboard,
  mockSystemPreferences,
  mockExecFile,
} = vi.hoisted(() => {
  const state = {
    text: '',
    items: [] as Array<MockClipboardItemType>,
  };

  interface MockClipboardItemType {
    types: string[];
    getType(type: string): Promise<Blob | { title: string; url: string }>;
  }

  class HoistedMockClipboardItem implements MockClipboardItemType {
    private readonly entries: Record<string, string | { title: string; url: string } | Blob>;
    public readonly types: string[];

    constructor(items: Record<string, string | { title: string; url: string } | Blob>) {
      this.entries = { ...items };
      this.types = Object.keys(items);
    }

    async getType(type: string): Promise<Blob | { title: string; url: string }> {
      const val = this.entries[type];
      if (val === undefined) {
        throw new Error(`Missing type ${type}`);
      }
      if (type === 'electron application/bookmark') {
        return val as { title: string; url: string };
      }
      if (val instanceof Blob) {
        return val;
      }
      return new Blob([String(val)], { type });
    }
  }

  const clipboardMock = {
    clear: vi.fn(() => {
      state.text = '';
      state.items = [];
    }),
    has: vi.fn(async (mimetype: string) =>
      state.items.some((item) => item.types.includes(mimetype)),
    ),
    read: vi.fn(async () => [...state.items]),
    readText: vi.fn(async () => state.text),
    write: vi.fn(async (items: HoistedMockClipboardItem[]) => {
      state.items = [...items];
      const first = items[0];
      if (first && first.types.includes('text/plain')) {
        const blob = (await first.getType('text/plain')) as Blob;
        state.text = await blob.text();
      } else {
        state.text = '';
      }
    }),
    writeText: vi.fn(async (text: string) => {
      state.text = text;
      state.items = [
        new HoistedMockClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }) }),
      ];
    }),
  };

  const sysPrefMock = {
    isTrustedAccessibilityClient: vi.fn(() => true),
  };

  const execFileMock = vi.fn(
    (
      _file: string,
      _args: string[],
      _opts: unknown,
      cb?: (err: Error | null, stdout: string, stderr: string) => void,
    ) => {
      if (typeof _opts === 'function') {
        (_opts as (err: Error | null, stdout: string, stderr: string) => void)(null, '', '');
      } else if (cb) {
        cb(null, '', '');
      }
    },
  );

  return {
    mockClipboardState: state,
    MockClipboardItem: HoistedMockClipboardItem,
    mockClipboard: clipboardMock,
    mockSystemPreferences: sysPrefMock,
    mockExecFile: execFileMock,
  };
});

vi.mock('electron', () => ({
  clipboard: mockClipboard,
  ClipboardItem: MockClipboardItem,
  systemPreferences: mockSystemPreferences,
}));

vi.mock('child_process', () => ({
  execFile: mockExecFile,
}));

import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import {
  classifyEditableFocus,
  injectText,
  restoreClipboard,
  saveClipboard,
} from '../src/main/injector';
import { needsLocalLlmPass, polishWithLocalRules } from '../src/main/localLlm';
import { LocalWhisperServer } from '../src/main/localWhisper';
import { NativeInputHelper } from '../src/main/nativeInputHelper';
import {
  LocalStore,
  StoreValidationError,
  createLocalStore,
} from '../src/main/store';
import {
  Transcriber,
  TranscriberError,
  applySnippets,
  cleanupTranscript,
  fixTextPunctuation,
  removeFillerWords,
} from '../src/main/transcriber';

describe('injector.ts async Electron 45 Clipboard fixes', () => {
  beforeEach(() => {
    mockClipboardState.text = '';
    mockClipboardState.items = [];
    vi.clearAllMocks();
    mockSystemPreferences.isTrustedAccessibilityClient.mockReturnValue(true);
  });

  it('saves and restores empty clipboard properly', async () => {
    const snap = await saveClipboard();
    expect(snap.wasEmpty).toBe(true);
    expect(snap.text).toBe('');
    expect(snap.items).toEqual([]);

    await mockClipboard.writeText('temporary');
    expect(mockClipboardState.text).toBe('temporary');

    await restoreClipboard(snap);
    expect(mockClipboard.clear).toHaveBeenCalledTimes(1);
    expect(mockClipboardState.text).toBe('');
  });

  it('saves and restores multi-format ClipboardItems including HTML and bookmark', async () => {
    mockClipboardState.text = 'Hello';
    mockClipboardState.items = [
      new MockClipboardItem({
        'text/plain': new Blob(['Hello'], { type: 'text/plain' }),
        'text/html': new Blob(['<b>Hello</b>'], { type: 'text/html' }),
        'electron application/bookmark': { title: 'Open Flow', url: 'https://example.com' },
      }),
    ];

    const snap = await saveClipboard();
    expect(snap.wasEmpty).toBe(false);
    expect(snap.text).toBe('Hello');
    expect(snap.items).toHaveLength(1);
    expect(snap.items[0].map((e) => e.type)).toEqual([
      'text/plain',
      'text/html',
      'electron application/bookmark',
    ]);

    await mockClipboard.writeText('dictated text');
    expect(mockClipboardState.text).toBe('dictated text');

    await restoreClipboard(snap);
    expect(mockClipboard.write).toHaveBeenCalledTimes(1);
    expect(mockClipboardState.text).toBe('Hello');
    expect(mockClipboardState.items).toHaveLength(1);
    const restoredBookmark = await mockClipboardState.items[0].getType('electron application/bookmark');
    expect(restoredBookmark).toEqual({ title: 'Open Flow', url: 'https://example.com' });
  });

  it('injectText awaits clipboard write/read and handles accessibility denial & non-string input', async () => {
    const badInput = await injectText(123 as unknown as string);
    expect(badInput.success).toBe(false);
    expect(badInput.error).toContain('must be a string');

    const emptyRes = await injectText('   ', { trim: true });
    expect(emptyRes.success).toBe(true);
    expect(emptyRes.skippedReason).toBe('empty-text');

    mockSystemPreferences.isTrustedAccessibilityClient.mockReturnValue(false);
    const denied = await injectText('hello', { checkAccessibility: true });
    expect(denied.success).toBe(false);
    expect(denied.skippedReason).toBe('accessibility-denied');

    if (process.platform === 'darwin') {
      mockSystemPreferences.isTrustedAccessibilityClient.mockReturnValue(true);
      await mockClipboard.writeText('prior clipboard');
      const okRes = await injectText('new text', {
        prePasteDelayMs: 0,
        restoreDelayMs: 0,
      });
      expect(okRes.success).toBe(true);
      expect(okRes.injected).toBe(true);
      expect(okRes.restored).toBe(true);
      expect(mockClipboardState.text).toBe('prior clipboard');
      expect(mockExecFile).toHaveBeenCalled();

      // If another app modified clipboard during paste, skip restoring
      await mockClipboard.writeText('prior clipboard');
      mockExecFile.mockImplementationOnce((_f, _a, _o, cb) => {
        mockClipboardState.text = 'copied by user';
        if (typeof _o === 'function') {
          (_o as (err: Error | null, stdout: string, stderr: string) => void)(null, '', '');
        } else if (cb) {
          cb(null, '', '');
        }
      });
      const modifiedRes = await injectText('new text', {
        prePasteDelayMs: 0,
        restoreDelayMs: 0,
        skipRestoreIfModified: true,
      });
      expect(modifiedRes.success).toBe(true);
      expect(modifiedRes.restored).toBe(false);
      expect(mockClipboardState.text).toBe('copied by user');
    }
  });
});

describe('LocalStore additional edge-case fixes', () => {
  let tmpDir: string;
  let store: LocalStore;

  beforeEach(async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'openflow-main-fixes-'));
    store = createLocalStore({ userDataDir: tmpDir });
    await store.init();
  });

  afterEach(async () => {
    await store.close();
    await fsp.rm(tmpDir, { recursive: true, force: true });
  });

  it('validates runtime types on updateDictionaryEntry and updateSnippet', async () => {
    const dict = await store.addDictionaryEntry({ word: 'OpenFlow' });
    await expect(
      store.updateDictionaryEntry(dict.id, { word: 123 as unknown as string }),
    ).rejects.toThrow(StoreValidationError);
    await expect(
      store.updateDictionaryEntry(dict.id, { word: null as unknown as string }),
    ).rejects.toThrow(StoreValidationError);

    const snip = await store.addSnippet({ trigger: 'sig', content: 'Best' });
    await expect(
      store.updateSnippet(snip.id, { trigger: null as unknown as string }),
    ).rejects.toThrow(StoreValidationError);
    await expect(
      store.updateSnippet(snip.id, { content: 42 as unknown as string }),
    ).rejects.toThrow(StoreValidationError);
  });

  it('detects bidirectional case-sensitivity conflicts across dictionary, snippets, import, and disk sanitize', async () => {
    // Existing case-insensitive, adding case-sensitive must conflict
    await store.addDictionaryEntry({ word: 'sdk', caseSensitive: false });
    await expect(
      store.addDictionaryEntry({ word: 'SDK', caseSensitive: true }),
    ).rejects.toThrow(StoreValidationError);

    // Existing case-sensitive, updating another entry to case-insensitive duplicate must conflict
    const second = await store.addDictionaryEntry({ word: 'other', caseSensitive: true });
    await expect(
      store.updateDictionaryEntry(second.id, { word: 'SDK', caseSensitive: false }),
    ).rejects.toThrow(StoreValidationError);

    // Two distinct case-sensitive entries must be allowed
    const cs1 = await store.addDictionaryEntry({ word: 'Go', caseSensitive: true });
    const cs2 = await store.addDictionaryEntry({ word: 'go', caseSensitive: true });
    expect(cs1.id).not.toBe(cs2.id);

    // Same for snippets
    await store.addSnippet({ trigger: 'API', content: 'Application Programming Interface', caseSensitive: true });
    await expect(
      store.addSnippet({ trigger: 'api', content: 'duplicate', caseSensitive: false }),
    ).rejects.toThrow(StoreValidationError);

    // importDictionary merges case-insensitive over existing case-sensitive instead of duplicating
    const merged = await store.importDictionary(
      [
        { word: 'JWT', caseSensitive: true, replacement: 'jwt' },
        { word: 'jwt', caseSensitive: false, spokenForms: ['jot'] },
      ],
      'replace',
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].spokenForms).toEqual(['jot']);

    // Disk reload deduplicates mixed caseSensitive / caseInsensitive entries
    const paths = await store.getStorePaths();
    await store.close();
    await fsp.writeFile(
      paths.dictionaryPath,
      JSON.stringify({
        version: 1,
        updatedAt: Date.now(),
        data: [
          { id: '1', word: 'API', caseSensitive: true },
          { id: '2', word: 'api', caseSensitive: false },
        ],
      }),
      'utf8',
    );
    const reloaded = createLocalStore({ userDataDir: tmpDir });
    await reloaded.init();
    expect(await reloaded.listDictionary()).toHaveLength(1);
    await reloaded.close();

    store = createLocalStore({ userDataDir: tmpDir });
    await store.init();
  });

  it('matches wholeWord symbol snippets before punctuation without matching extended symbols', async () => {
    await store.addSnippet({ trigger: 'C++', content: 'Cpp', wholeWord: true });
    await store.addSnippet({ trigger: '(test)', content: 'TEST', wholeWord: true });

    const res = await store.applySnippets('I use C++, (test). Not C+++ or ((test))');
    expect(res.text).toBe('I use Cpp, TEST. Not C+++ or ((test))');
  });

  it('persists showMilestonePopups setting cleanly with default true', async () => {
    const initial = await store.getSettings();
    expect(initial.showMilestonePopups).toBe(true);

    await store.updateSettings({ showMilestonePopups: false });
    const reloaded = createLocalStore({ userDataDir: tmpDir });
    await reloaded.init();
    expect((await reloaded.getSettings()).showMilestonePopups).toBe(false);
    await reloaded.close();

    store = createLocalStore({ userDataDir: tmpDir });
    await store.init();
  });
});

describe('classifyEditableFocus void-dictation classifier', () => {
  it('identifies text inputs as editable, leaf non-text UI controls (even with settable AXValue like AXSlider/AXScrollBar) as non-editable, and container/web/grid roles as fail-open null', () => {
    expect(classifyEditableFocus({ focusedRole: 'AXTextField', valueSettable: true })).toBe(true);
    expect(classifyEditableFocus({ focusedRole: 'AXTextArea', valueSettable: false })).toBe(true);
    expect(classifyEditableFocus({ focusedRole: 'AXSearchField' })).toBe(true);
    expect(classifyEditableFocus({ focusedRole: 'AXGroup', isEditable: true })).toBe(true);
    expect(classifyEditableFocus({ focusedRole: 'AXWebArea', valueSettable: true })).toBe(true);

    // Leaf non-text controls return false even when AXValue is settable (e.g. AXSlider/AXScrollBar)
    expect(
      classifyEditableFocus({ focusedRole: 'AXCheckBox', focusedSubrole: 'AXToggleButton', valueSettable: false }),
    ).toBe(false);
    expect(classifyEditableFocus({ focusedRole: 'AXButton', valueSettable: false })).toBe(false);
    expect(classifyEditableFocus({ focusedRole: 'AXSlider', valueSettable: true })).toBe(false);
    expect(classifyEditableFocus({ focusedRole: 'AXScrollBar', valueSettable: true })).toBe(false);

    // Fail-open null for container / web / terminal / spreadsheet / rich-text roles so pasting is never mistakenly blocked
    expect(classifyEditableFocus({ focusedRole: 'AXWindow', valueSettable: false })).toBeNull();
    expect(classifyEditableFocus({ focusedRole: 'AXScrollArea', valueSettable: false })).toBeNull();
    expect(classifyEditableFocus({ focusedRole: 'AXCell', valueSettable: false })).toBeNull();
    expect(classifyEditableFocus({ focusedRole: 'AXStaticText', valueSettable: false })).toBeNull();
    expect(classifyEditableFocus({ focusedRole: 'AXLink', valueSettable: false })).toBeNull();
    expect(classifyEditableFocus({ focusedRole: 'AXWebArea', valueSettable: false })).toBeNull();
    expect(classifyEditableFocus({ focusedRole: 'AXGroup', valueSettable: false })).toBeNull();
    expect(classifyEditableFocus({ focusedRole: null })).toBeNull();
  });

  it('uses customPasteTrigger (native-helper) for instant paste and falls back cleanly when it returns false', async () => {
    const customSpy = vi.fn(async () => true);
    const resFast = await injectText('Instant paste', {
      prePasteDelayMs: 0,
      restoreDelayMs: 0,
      restoreClipboard: false,
      customPasteTrigger: customSpy,
    });
    expect(resFast.injected).toBe(true);
    expect(resFast.method).toBe('native-helper');
    expect(customSpy).toHaveBeenCalledTimes(1);

    const failingSpy = vi.fn(async () => false);
    const resFallback = await injectText('Fallback paste', {
      prePasteDelayMs: 0,
      restoreDelayMs: 0,
      restoreClipboard: false,
      customPasteTrigger: failingSpy,
    });
    expect(failingSpy).toHaveBeenCalledTimes(1);
    expect(resFallback.injected).toBe(true);
    expect(resFallback.method).not.toBe('native-helper');
  });

  it('needsLocalLlmPass takes instant <1ms rules fast-path for clean everyday text and runs LLM for translation, rewrite styles, self-corrections, or forceLlm', () => {
    expect(
      needsLocalLlmPass('The app is working well, let us ship it today.', {
        style: 'natural',
        translateTo: null,
      }),
    ).toBe(false);
    expect(
      needsLocalLlmPass('Can we deploy agents on this task?', {
        style: 'work',
        translateTo: null,
      }),
    ).toBe(false);

    expect(
      needsLocalLlmPass('Meet me Friday.', { style: 'natural', translateTo: 'de' }),
    ).toBe(true);
    expect(
      needsLocalLlmPass('Meet me Friday.', { style: 'email', translateTo: null }),
    ).toBe(true);
    expect(
      needsLocalLlmPass('Meet me at 3, no actually 4.', { style: 'work', translateTo: null }),
    ).toBe(true);
    expect(
      needsLocalLlmPass('Simple test.', { style: 'natural', translateTo: null, forceLlm: true }),
    ).toBe(true);
  });

  it('polishWithLocalRules preserves URLs, emails, file paths, versions, and times verbatim without injecting spaces or caps', () => {
    const out = polishWithLocalRules({
      text: 'um email anid@orcainternational.ch and check https://github.com/Anidorca plus src/main/windows.ts for v0.5.2 at 4:30',
      keywords: ['Anidorca'],
      style: 'work',
    });
    expect(out).toContain('anid@orcainternational.ch');
    expect(out).toContain('https://github.com/Anidorca');
    expect(out).toContain('src/main/windows.ts');
    expect(out).toContain('v0.5.2');
    expect(out).toContain('4:30');
    expect(out).not.toMatch(/orcainternational\.\s+Ch/i);
    expect(out).not.toMatch(/https:\s+\/\//i);
  });

  it('LocalWhisperServer launches with -l auto on multilingual models, polls /health JSON, and keeps SIGKILL escalation armed after dispose()', async () => {
    vi.useFakeTimers();
    try {
      const killCalls: string[] = [];
      let spawnedArgs: string[] = [];
      const fakeChild = Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        killed: false,
        exitCode: null as number | null,
        kill: vi.fn((sig?: string) => {
          killCalls.push(String(sig ?? 'SIGTERM'));
          if (sig === 'SIGKILL') {
            fakeChild.exitCode = 137;
            fakeChild.killed = true;
            fakeChild.emit('exit', 137, 'SIGKILL');
          }
          return true;
        }),
      });

      const healthUrls: string[] = [];
      const server = new LocalWhisperServer({
        allowInTest: true,
        binaryPath: '/opt/homebrew/bin/whisper-server',
        modelPath: '/tmp/ggml-base.bin',
        port: 18599,
        spawnFn: ((_bin: string, args: string[]) => {
          spawnedArgs = args;
          return fakeChild;
        }) as never,
        fetchFn: (async (url: RequestInfo | URL) => {
          healthUrls.push(String(url));
          return new Response(JSON.stringify({ status: 'ok' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }) as typeof fetch,
      });

      const ok = await server.start('/tmp/ggml-base.bin');
      expect(ok).toBe(true);
      expect(server.getInferenceUrl()).toBe('http://127.0.0.1:18599/inference');
      expect(spawnedArgs).toContain('-l');
      expect(spawnedArgs[spawnedArgs.indexOf('-l') + 1]).toBe('auto');
      expect(healthUrls[0]).toBe('http://127.0.0.1:18599/health');

      // Dispose sends SIGTERM and keeps the 500ms SIGKILL escalation armed for slow-exiting children.
      server.dispose();
      expect(killCalls).toEqual(['SIGTERM']);
      vi.advanceTimersByTime(550);
      expect(killCalls).toEqual(['SIGTERM', 'SIGKILL']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('NativeInputHelper.triggerPaste requires canSuppress=true, resolves paste-result & active-context-result, and clears pending calls on child error', async () => {
    const stdinWrites: string[] = [];
    const fakeStdout = new PassThrough();
    const fakeStdin = Object.assign(new PassThrough(), {
      writable: true,
      destroyed: false,
      write: vi.fn((chunk: string) => {
        stdinWrites.push(chunk);
        return true;
      }),
    });
    const fakeChild = Object.assign(new EventEmitter(), {
      stdin: fakeStdin,
      stdout: fakeStdout,
      stderr: new PassThrough(),
      killed: false,
      exitCode: null as number | null,
      kill: vi.fn(() => true),
    });

    const helper = new NativeInputHelper({
      binaryPath: '/tmp/fake-helper',
      platform: 'darwin',
      spawnFn: (() => fakeChild) as never,
    });
    expect(helper.start()).toBe(true);

    // 1. listenOnly mode (canSuppress: false) MUST refuse triggerPaste so paste never silently fails
    fakeStdout.write(`${JSON.stringify({ type: 'status', ready: true, canSuppress: false, mode: 'listenOnly' })}\n`);
    expect(helper.isReady()).toBe(true);
    expect(helper.canPostEvents()).toBe(false);
    expect(await helper.triggerPaste(200)).toBe(false);

    // 2. Active defaultTap (canSuppress: true) sends paste & resolves true immediately on paste-result
    fakeStdout.write(`${JSON.stringify({ type: 'status', ready: true, canSuppress: true, mode: 'defaultTap' })}\n`);
    expect(helper.canPostEvents()).toBe(true);
    const pastePromise = helper.triggerPaste(200);
    const lastPasteCmd = JSON.parse(stdinWrites[stdinWrites.length - 1]);
    expect(lastPasteCmd.cmd).toBe('paste');
    fakeStdout.write(`${JSON.stringify({ type: 'paste-result', id: lastPasteCmd.id, ok: true })}\n`);
    expect(await pastePromise).toBe(true);

    // 3. active-context resolves cleanly from native helper
    const ctxPromise = helper.getActiveContext(200);
    const lastCtxCmd = JSON.parse(stdinWrites[stdinWrites.length - 1]);
    expect(lastCtxCmd.cmd).toBe('active-context');
    fakeStdout.write(
      `${JSON.stringify({ type: 'active-context-result', id: lastCtxCmd.id, ok: true, context: { appName: 'T3 Code (Beta)', focusedRole: 'AXTextArea' } })}\n`,
    );
    const ctx = await ctxPromise;
    expect(ctx?.appName).toBe('T3 Code (Beta)');

    // 4. Child error immediately rejects pending paste without waiting 500ms timeout
    const stuckPaste = helper.triggerPaste(500);
    fakeChild.emit('error', new Error('broken pipe'));
    expect(await stuckPaste).toBe(false);
    helper.dispose();
  });
});

describe('Transcriber additional edge-case fixes', () => {
  it('handles mixed case-sensitive and case-insensitive snippets without shadowing', () => {
    const res = applySnippets('FOO BAR and Foo Bar', [
      { id: 'long-cs', trigger: 'Foo Bar', content: 'EXACT_LONG', caseSensitive: true },
      { id: 'short-ci', trigger: 'foo', content: 'SHORT', caseSensitive: false },
    ]);
    expect(res.count).toBe(2);
    const restored = cleanupTranscript('FOO BAR and Foo Bar', {
      snippets: [
        { id: 'long-cs', trigger: 'Foo Bar', content: 'EXACT_LONG', caseSensitive: true },
        { id: 'short-ci', trigger: 'foo', content: 'SHORT', caseSensitive: false },
      ],
      fixPunctuation: false,
      autoCapitalization: false,
    });
    expect(restored.text).toBe('SHORT BAR and EXACT_LONG');
  });

  it('keeps prefix snippet tokens isolated from phrase snippets and restores sentinels safely', () => {
    const res = cleanupTranscript('note: triggerWord and \uE000OPENFLOW_SNIPPET_0\uE001', {
      snippets: [
        { id: 'p', trigger: 'note:', content: 'triggerWord', matchMode: 'prefix' },
        { id: 'w', trigger: 'triggerWord', content: 'REPLACED', matchMode: 'phrase' },
      ],
      fixPunctuation: false,
      autoCapitalization: false,
    });
    expect(res.text).toBe('triggerWord REPLACED and \uE000OPENFLOW_SNIPPET_0\uE001');
  });

  it('removes "er" and "erm" fillers while preserving "err" and mid-sentence clause fillers', () => {
    const r1 = removeFillerWords('Er, to err is human, erm, you know, I mean, right?');
    expect(r1.text).toBe('to err is human right?');

    const r1b = removeFillerWords('We, you know, I mean, went home.');
    expect(r1b.text).toBe('We went home.');

    const r2 = removeFillerWords('uh-huh, uhhuh, test');
    expect(r2.text).toBe('test');
  });

  it('preserves abbreviations, URLs, and emails while capitalizing consecutive sentences in fixTextPunctuation', () => {
    const res = fixTextPunctuation('dr. smith went to https://example.com. then he emailed a@b.com. finally done.');
    expect(res.text).toBe('Dr. smith went to https://example.com. Then he emailed a@b.com. Finally done.');
  });

  it('throws INVALID_RESPONSE when provider returns malformed JSON', async () => {
    const fetchFn: typeof fetch = async () =>
      new Response('<html>bad gateway</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });

    const transcriber = new Transcriber({
      provider: 'openai',
      openaiApiKey: 'sk-test',
      allowFallback: false,
      maxRetries: 0,
      fetchFn,
    });

    await expect(transcriber.transcribe({ buffer: Buffer.from('audio') })).rejects.toMatchObject({
      name: 'TranscriberError',
      code: 'INVALID_RESPONSE',
    } satisfies Partial<TranscriberError>);
  });
});
