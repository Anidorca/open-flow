import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import type http from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { createApp, startServer } = require('../server/index.js') as {
  createApp: (overrides?: Record<string, unknown>) => {
    app: unknown;
    config: Record<string, unknown>;
  };
  startServer: (overrides?: Record<string, unknown>) => http.Server;
};

const { ipcHandlers, ipcOnHandlers, mockApp, mockBrowserWindowInstances } = vi.hoisted(() => {
  const invokeMap = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const onMap = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const windows: Array<{ webContents: { send: ReturnType<typeof vi.fn>; isDestroyed: () => boolean } }> = [];

  const appObj = {
    getVersion: vi.fn(() => '0.1.0'),
    getPath: vi.fn(() => os.tmpdir()),
    getAppPath: vi.fn(() => process.cwd()),
    setLoginItemSettings: vi.fn(),
    focus: vi.fn(),
    quit: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    dock: {
      show: vi.fn(async () => undefined),
      hide: vi.fn(),
    },
  };

  return {
    ipcHandlers: invokeMap,
    ipcOnHandlers: onMap,
    mockApp: appObj,
    mockBrowserWindowInstances: windows,
  };
});

vi.mock('electron', () => {
  class MockBrowserWindow {
    public webContents = {
      send: vi.fn(),
      isDestroyed: () => false,
      on: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      getURL: () => '',
    };
    constructor() {
      mockBrowserWindowInstances.push(this);
    }
    once = vi.fn();
    on = vi.fn();
    loadURL = vi.fn(async () => undefined);
    loadFile = vi.fn(async () => undefined);
    show = vi.fn();
    showInactive = vi.fn();
    hide = vi.fn();
    focus = vi.fn();
    close = vi.fn();
    destroy = vi.fn();
    isDestroyed = vi.fn(() => false);
    isVisible = vi.fn(() => false);
    isMinimized = vi.fn(() => false);
    restore = vi.fn();
    setAlwaysOnTop = vi.fn();
    setVisibleOnAllWorkspaces = vi.fn();
    setFullScreenable = vi.fn();
    setMenuBarVisibility = vi.fn();
    setBounds = vi.fn();
    setPosition = vi.fn();
    getBounds = vi.fn(() => ({ x: 0, y: 0, width: 420, height: 88 }));
    setBackgroundColor = vi.fn();
    setIgnoreMouseEvents = vi.fn();
  }

  class MockTray {
    setImage = vi.fn();
    setToolTip = vi.fn();
    setContextMenu = vi.fn();
    destroy = vi.fn();
    isDestroyed = vi.fn(() => false);
  }

  return {
    app: mockApp,
    BrowserWindow: MockBrowserWindow,
    Tray: MockTray,
    Menu: { buildFromTemplate: vi.fn(() => ({})) },
    powerMonitor: {
      on: vi.fn(),
      off: vi.fn(),
    },
    clipboard: {
      readText: vi.fn(() => ''),
      writeText: vi.fn(),
      read: vi.fn(async () => []),
      write: vi.fn(async () => undefined),
      clear: vi.fn(),
    },
    globalShortcut: {
      register: vi.fn(() => true),
      unregister: vi.fn(),
      isRegistered: vi.fn(() => false),
    },
    ipcMain: {
      handle: vi.fn((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
        ipcHandlers.set(channel, fn);
      }),
      on: vi.fn((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
        ipcOnHandlers.set(channel, fn);
      }),
    },
    nativeImage: {
      createFromPath: vi.fn(() => ({ isEmpty: () => true, setTemplateImage: vi.fn() })),
      createFromBitmap: vi.fn(() => ({ isEmpty: () => false, setTemplateImage: vi.fn() })),
    },
    nativeTheme: {
      themeSource: 'system',
      shouldUseDarkColors: false,
      on: vi.fn(),
      off: vi.fn(),
    },
    screen: {
      getCursorScreenPoint: vi.fn(() => ({ x: 100, y: 100 })),
      getDisplayNearestPoint: vi.fn(() => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } })),
      getPrimaryDisplay: vi.fn(() => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } })),
      getDisplayMatching: vi.fn(() => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } })),
      on: vi.fn(),
      off: vi.fn(),
    },
    shell: {
      openExternal: vi.fn(async () => undefined),
    },
    systemPreferences: {
      getMediaAccessStatus: vi.fn(() => 'granted'),
      askForMediaAccess: vi.fn(async () => true),
      isTrustedAccessibilityClient: vi.fn(() => true),
    },
  };
});

import { IPC_CHANNELS, type IpcInvokeChannel } from '../src/shared/types';
import {
  OpenFlowMainController,
  buildStoreSettingsPatch,
  combineAudioChunksToWav,
  mapStoreSettingsToShared,
} from '../src/main/index';
import { DEFAULT_SETTINGS } from '../src/main/store';

async function listenServer(overrides: Record<string, unknown> = {}): Promise<{
  server: http.Server;
  baseUrl: string;
}> {
  const server = startServer({ port: 0, host: '127.0.0.1', ...overrides });
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  const addr = server.address() as AddressInfo;
  return {
    server,
    baseUrl: `http://127.0.0.1:${addr.port}`,
  };
}

async function closeServer(server: http.Server | null): Promise<void> {
  if (!server) return;
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
}

describe('Fix-2 Server & Main Process Fixes', () => {
  let tmpDir: string;
  let activeServer: http.Server | null = null;

  beforeEach(async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'openflow-fix2-'));
    ipcHandlers.clear();
    ipcOnHandlers.clear();
    mockBrowserWindowInstances.length = 0;
  });

  afterEach(async () => {
    await closeServer(activeServer);
    activeServer = null;
    vi.restoreAllMocks();
    await fsp.rm(tmpDir, { recursive: true, force: true });
  });

  describe('server/index.js HTTP server & endpoints', () => {
    it('boots on ephemeral port 0, serves health & dist-web static files', async () => {
      const { server, baseUrl } = await listenServer({ dataDir: tmpDir });
      activeServer = server;

      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as {
        status: string;
        capabilities: { staticWeb: boolean; calls: boolean; t3Notes: boolean; transform: boolean };
      };
      expect(health.status).toBe('ok');
      expect(health.capabilities.calls).toBe(true);
      expect(health.capabilities.t3Notes).toBe(true);
      expect(health.capabilities.transform).toBe(true);

      const rootRes = await fetch(`${baseUrl}/`);
      expect(rootRes.status).toBe(200);
      if (health.capabilities.staticWeb) {
        const html = await rootRes.text();
        expect(html.toLowerCase()).toContain('<!doctype html>');
      }
    });

    it('handles mock /api/transcribe for JSON, multipart/form-data, and raw audio', async () => {
      const { server, baseUrl } = await listenServer({ dataDir: tmpDir });
      activeServer = server;

      // 1. Multipart form-data with mockText field
      const form = new FormData();
      form.append('file', new Blob([Buffer.from('RIFF0000WAVE')], { type: 'audio/wav' }), 'test.wav');
      form.append('provider', 'mock');
      form.append('mockText', 'Hello from multipart mock');
      const mpRes = await fetch(`${baseUrl}/api/transcribe`, { method: 'POST', body: form });
      expect(mpRes.status).toBe(200);
      expect(await mpRes.json()).toMatchObject({
        text: 'Hello from multipart mock',
        provider: 'mock',
      });

      // 2. JSON base64
      const jsonRes = await fetch(`${baseUrl}/api/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'mock',
          mockText: 'Hello from json mock',
          audioBase64: Buffer.from('audio-bytes').toString('base64'),
        }),
      });
      expect(jsonRes.status).toBe(200);
      expect(await jsonRes.json()).toMatchObject({
        text: 'Hello from json mock',
        provider: 'mock',
      });

      // 3. Raw binary with query params
      const rawRes = await fetch(
        `${baseUrl}/api/transcribe?provider=mock&mockText=${encodeURIComponent('Hello from raw')}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'audio/wav' },
          body: Buffer.from('RIFF0000WAVE'),
        },
      );
      expect(rawRes.status).toBe(200);
      expect(await rawRes.json()).toMatchObject({
        text: 'Hello from raw',
        provider: 'mock',
      });

      // 4. Rejects invalid base64
      const badRes = await fetch(`${baseUrl}/api/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'mock', audioBase64: '***not-base64***' }),
      });
      expect(badRes.status).toBe(400);
    });

    it('supports /api/transform, /api/calls (+ segments transform), /api/t3-notes, and /api/sync with persistence & auth', async () => {
      const { server, baseUrl } = await listenServer({
        dataDir: tmpDir,
        proxyToken: 'secret-token',
      });
      activeServer = server;

      // Unauthenticated API call must return 401
      const unauthRes = await fetch(`${baseUrl}/api/calls`);
      expect(unauthRes.status).toBe(401);

      const authHeaders = {
        'Content-Type': 'application/json',
        'X-Proxy-Token': 'secret-token',
        'X-Sync-Key': 'workspace-a',
      };

      // Transform with null temperature and heuristic fallback
      const transformRes = await fetch(`${baseUrl}/api/transform`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          text: 'um ship release notes. update staging docs.',
          mode: 'action-items',
          temperature: null,
        }),
      });
      expect(transformRes.status).toBe(200);
      const transformJson = (await transformRes.json()) as { text: string; provider: string };
      expect(transformJson.provider).toBe('heuristic');
      expect(transformJson.text).toContain('- [ ]');

      // Create segment-only call without top-level transcript, then transform & save
      const callCreateRes = await fetch(`${baseUrl}/api/calls`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          segments: [
            { speaker: 'Alice', text: 'Let us launch the server fix today.' },
            { speaker: 'Bob', text: 'Agreed, verify health and sync endpoints.' },
          ],
        }),
      });
      expect(callCreateRes.status).toBe(201);
      const createdCall = (await callCreateRes.json()) as { id: string; transcript: string };
      expect(createdCall.transcript).toContain('Alice: Let us launch the server fix today.');

      const callTransformRes = await fetch(`${baseUrl}/api/calls/${createdCall.id}/transform`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ mode: 'summarize', save: true }),
      });
      expect(callTransformRes.status).toBe(200);
      const callTransformJson = (await callTransformRes.json()) as {
        text: string;
        call: { summary: string };
      };
      expect(callTransformJson.text).toContain('Alice:');
      expect(callTransformJson.call.summary).toBe(callTransformJson.text);

      // Sync deep-merge preserves nested settings fields
      const sync1 = await fetch(`${baseUrl}/api/sync`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          expectedVersion: 0,
          settings: { general: { theme: 'dark', soundEffects: true } },
        }),
      });
      expect(sync1.status).toBe(200);

      const sync2 = await fetch(`${baseUrl}/api/sync`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          expectedVersion: 1,
          settings: { general: { theme: 'light' } },
        }),
      });
      expect(sync2.status).toBe(200);
      const syncData = (await sync2.json()) as {
        version: number;
        settings: { general: { theme: string; soundEffects: boolean } };
      };
      expect(syncData.version).toBe(2);
      expect(syncData.settings.general).toEqual({ theme: 'light', soundEffects: true });

      // Restart server on same dataDir and verify persistence
      await closeServer(activeServer);
      const restarted = await listenServer({ dataDir: tmpDir, proxyToken: 'secret-token' });
      activeServer = restarted.server;

      const persistedCalls = await fetch(`${restarted.baseUrl}/api/calls`, {
        headers: { 'X-Proxy-Token': 'secret-token', 'X-Sync-Key': 'workspace-a' },
      });
      expect(persistedCalls.status).toBe(200);
      const callsBody = (await persistedCalls.json()) as { calls: Array<{ id: string }> };
      expect(callsBody.calls.some((c) => c.id === createdCall.id)).toBe(true);
    });
  });

  describe('src/main/index.ts & store integration', () => {
    it('registers IPC handlers for every IpcInvokeChannel and runs main process flows', async () => {
      const fetchMock = vi.fn<typeof fetch>(async (url) => {
        const target = String(url);
        if (target.includes('/v1/models')) {
          return new Response(JSON.stringify({ data: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      });

      const controller = new OpenFlowMainController({
        userDataDir: tmpDir,
        fetchFn: fetchMock,
        registerHotkeys: false,
        openHubOnStart: false,
      });

      await controller.start();

      // Verify all invoke channels in IPC_CHANNELS are registered (except audio:chunk which is ipcMain.on)
      const expectedInvokeChannels: IpcInvokeChannel[] = [
        IPC_CHANNELS.APP_GET_STATE,
        IPC_CHANNELS.APP_GET_VERSION,
        IPC_CHANNELS.APP_OPEN_HUB,
        IPC_CHANNELS.APP_CLOSE_HUB,
        IPC_CHANNELS.APP_TOGGLE_OVERLAY,
        IPC_CHANNELS.APP_CHECK_PERMISSIONS,
        IPC_CHANNELS.APP_REQUEST_PERMISSION,
        IPC_CHANNELS.APP_OPEN_PERMISSION_SETTINGS,
        IPC_CHANNELS.DICTATION_START,
        IPC_CHANNELS.DICTATION_STOP,
        IPC_CHANNELS.DICTATION_CANCEL,
        IPC_CHANNELS.DICTATION_TOGGLE,
        IPC_CHANNELS.AUDIO_DEVICES,
        IPC_CHANNELS.TRANSCRIPTS_LIST,
        IPC_CHANNELS.TRANSCRIPTS_GET,
        IPC_CHANNELS.TRANSCRIPTS_UPDATE,
        IPC_CHANNELS.TRANSCRIPTS_DELETE,
        IPC_CHANNELS.TRANSCRIPTS_CLEAR,
        IPC_CHANNELS.TRANSCRIPTS_COPY,
        IPC_CHANNELS.TRANSCRIPTS_EXPORT,
        IPC_CHANNELS.TRANSCRIPTS_STATS,
        IPC_CHANNELS.CALLS_LIST,
        IPC_CHANNELS.CALLS_GET,
        IPC_CHANNELS.CALLS_START,
        IPC_CHANNELS.CALLS_STOP,
        IPC_CHANNELS.CALLS_UPDATE,
        IPC_CHANNELS.CALLS_DELETE,
        IPC_CHANNELS.CALLS_EXPORT,
        IPC_CHANNELS.CALLS_GET_TRANSCRIPT,
        IPC_CHANNELS.CALLS_SUMMARIZE,
        IPC_CHANNELS.STYLE_LIST,
        IPC_CHANNELS.STYLE_GET,
        IPC_CHANNELS.STYLE_UPDATE,
        IPC_CHANNELS.STYLE_SET_ACTIVE,
        IPC_CHANNELS.STYLE_RESOLVE_FOR_APP,
        IPC_CHANNELS.TRANSFORM_LIST_PRESETS,
        IPC_CHANNELS.TRANSFORM_ADD_PRESET,
        IPC_CHANNELS.TRANSFORM_UPDATE_PRESET,
        IPC_CHANNELS.TRANSFORM_DELETE_PRESET,
        IPC_CHANNELS.TRANSFORM_RUN,
        IPC_CHANNELS.KEYWORD_RULES_LIST,
        IPC_CHANNELS.KEYWORD_RULES_ADD,
        IPC_CHANNELS.KEYWORD_RULES_UPDATE,
        IPC_CHANNELS.KEYWORD_RULES_DELETE,
        IPC_CHANNELS.T3_NOTE_SEND,
        IPC_CHANNELS.DICTIONARY_LIST,
        IPC_CHANNELS.DICTIONARY_ADD,
        IPC_CHANNELS.DICTIONARY_UPDATE,
        IPC_CHANNELS.DICTIONARY_DELETE,
        IPC_CHANNELS.SNIPPETS_LIST,
        IPC_CHANNELS.SNIPPETS_ADD,
        IPC_CHANNELS.SNIPPETS_UPDATE,
        IPC_CHANNELS.SNIPPETS_DELETE,
        IPC_CHANNELS.SETTINGS_GET,
        IPC_CHANNELS.SETTINGS_UPDATE,
        IPC_CHANNELS.SETTINGS_RESET,
        IPC_CHANNELS.PROVIDER_TEST,
        IPC_CHANNELS.CONTEXT_ACTIVE_APP,
        IPC_CHANNELS.TEXT_INJECT,
      ];

      for (const channel of expectedInvokeChannels) {
        expect(ipcHandlers.has(channel), `Missing IPC handler for ${channel}`).toBe(true);
      }
      expect(ipcOnHandlers.has(IPC_CHANNELS.AUDIO_CHUNK)).toBe(true);

      const invoke = async <T>(channel: string, ...args: unknown[]): Promise<T> => {
        const handler = ipcHandlers.get(channel)!;
        return (await handler({}, ...args)) as T;
      };

      // Settings round-trip including groq LLM, technical style, calls/styles/transforms/t3
      const updatedSettings = await invoke<ReturnType<typeof mapStoreSettingsToShared>>(
        IPC_CHANNELS.SETTINGS_UPDATE,
        {
          general: { overlayPosition: 'top', showInMenuBar: false },
          formatting: { llmProvider: 'groq', defaultStyle: 'technical', activeStyleCategory: 'work' },
          t3: { enabled: true, endpointUrl: 'https://t3.example.com/notes', defaultProject: 'open-flow' },
        },
      );
      expect(updatedSettings.general.overlayPosition).toBe('top');
      expect(updatedSettings.general.showInMenuBar).toBe(false);
      expect(updatedSettings.formatting.llmProvider).toBe('groq');
      expect(updatedSettings.formatting.defaultStyle).toBe('technical');
      expect(updatedSettings.t3?.defaultProject).toBe('open-flow');

      // Calls IPC flow
      const startedCall = await invoke<{ id: string; title: string }>(IPC_CHANNELS.CALLS_START, {
        title: 'Sprint Review',
      });
      expect(startedCall.title).toBe('Sprint Review');
      const stoppedCall = await invoke<{ id: string; status: string }>(
        IPC_CHANNELS.CALLS_STOP,
        startedCall.id,
      );
      expect(stoppedCall.status).toBe('completed');
      const exportedCall = await invoke<string>(IPC_CHANNELS.CALLS_EXPORT, startedCall.id, 'md');
      expect(exportedCall).toContain('Sprint Review');

      // Style IPC flow
      const styles = await invoke<Array<{ id: string; category: string }>>(IPC_CHANNELS.STYLE_LIST);
      expect(styles.length).toBeGreaterThanOrEqual(5);
      const resolvedStyle = await invoke<{ category: string } | null>(
        IPC_CHANNELS.STYLE_RESOLVE_FOR_APP,
        { appName: 'Mail', bundleId: 'com.apple.mail', processName: 'Mail', windowTitle: 'Inbox', url: null },
      );
      expect(resolvedStyle?.category).toBe('email');

      // Transform & Keyword rules IPC flow
      const transformResult = await invoke<{ outputText: string }>(IPC_CHANNELS.TRANSFORM_RUN, {
        presetId: 'structured-prompt',
        text: 'Build a health check endpoint and verify with curl.',
      });
      expect(transformResult.outputText).toContain('## Goal');

      const rule = await invoke<{ id: string; name: string }>(IPC_CHANNELS.KEYWORD_RULES_ADD, {
        name: 'Send to T3',
        keywords: ['save note'],
        action: 'send-t3-note',
      });
      expect(rule.name).toBe('Send to T3');
      expect(await invoke<boolean>(IPC_CHANNELS.KEYWORD_RULES_DELETE, rule.id)).toBe(true);

      // T3 Note delivery via configured HTTP endpoint
      const t3Result = await invoke<{ ok: boolean; noteId?: string }>(IPC_CHANNELS.T3_NOTE_SEND, {
        id: 't3-note-1',
        title: 'Release Checklist',
        body: 'Verify server and Electron main.',
        createdAt: Date.now(),
      });
      expect(t3Result.ok).toBe(true);

      // Provider test calls upstream endpoint with fetchFn
      const testRes = await invoke<{ ok: boolean }>(IPC_CHANNELS.PROVIDER_TEST, {
        kind: 'stt',
        provider: 'openai',
        apiKey: 'sk-test-123',
      });
      expect(testRes.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalled();

      await controller.dispose();
    });

    it('encodes pcm_f32le and multi-WAV chunks into valid single-header WAV', () => {
      // pcm_f32le -> valid 16-bit PCM WAV
      const floats = new Float32Array([0, 0.5, -0.5, 1.0]);
      const f32Wav = combineAudioChunksToWav([
        {
          data: floats,
          sampleRate: 16000,
          channels: 1,
          format: 'pcm_f32le',
          timestamp: 1,
          durationMs: 10,
          rmsLevel: 0.2,
          sequence: 0,
          isSpeech: true,
          isFinal: true,
        },
      ]);
      expect(f32Wav.toString('ascii', 0, 4)).toBe('RIFF');
      expect(f32Wav.toString('ascii', 8, 12)).toBe('WAVE');
      expect(f32Wav.readUInt16LE(34)).toBe(16); // bitsPerSample
      expect(f32Wav.readUInt32LE(40)).toBe(8); // 4 samples * 2 bytes

      // Multi-WAV concatenation -> single header with combined data size
      const makeWav = (pcmBytes: Buffer) => {
        const hdr = Buffer.alloc(44);
        hdr.write('RIFF', 0);
        hdr.writeUInt32LE(36 + pcmBytes.length, 4);
        hdr.write('WAVE', 8);
        hdr.write('fmt ', 12);
        hdr.writeUInt32LE(16, 16);
        hdr.writeUInt16LE(1, 20);
        hdr.writeUInt16LE(1, 22);
        hdr.writeUInt32LE(16000, 24);
        hdr.writeUInt32LE(32000, 28);
        hdr.writeUInt16LE(2, 32);
        hdr.writeUInt16LE(16, 34);
        hdr.write('data', 36);
        hdr.writeUInt32LE(pcmBytes.length, 40);
        return Buffer.concat([hdr, pcmBytes]);
      };
      const wav1 = makeWav(Buffer.from([1, 0, 2, 0]));
      const wav2 = makeWav(Buffer.from([3, 0, 4, 0]));
      const merged = combineAudioChunksToWav([
        { data: wav1, sampleRate: 16000, channels: 1, format: 'wav', timestamp: 1, durationMs: 10, rmsLevel: 0, sequence: 0, isSpeech: true, isFinal: false },
        { data: wav2, sampleRate: 16000, channels: 1, format: 'wav', timestamp: 2, durationMs: 10, rmsLevel: 0, sequence: 1, isSpeech: true, isFinal: true },
      ]);
      expect(merged.readUInt32LE(40)).toBe(8);
      expect(merged.length).toBe(52);
    });

    it('preserves extended settings fields through buildStoreSettingsPatch and mapStoreSettingsToShared', () => {
      const patch = buildStoreSettingsPatch(DEFAULT_SETTINGS, {
        general: { overlayPosition: 'cursor', showInMenuBar: false },
        hotkeys: { commandMode: 'Alt+C', cancelKey: 'Escape', quickT3Note: 'Alt+T' },
        audio: { sampleRate: 48000, noiseSuppression: false },
        formatting: { llmProvider: 'groq', defaultStyle: 'code', ollamaBaseUrl: 'http://localhost:11434' },
        calls: {
          enabled: true,
          autoDetectCalls: true,
          defaultAudioSource: 'both',
          defaultPlatform: 'zoom',
          autoTranscribe: true,
          autoSummarize: true,
          extractActionItems: true,
          saveAudioFile: false,
          audioFormat: 'wav',
        },
      });
      const merged = { ...DEFAULT_SETTINGS, ...patch };
      const shared = mapStoreSettingsToShared(merged);
      expect(shared.general.overlayPosition).toBe('cursor');
      expect(shared.general.showInMenuBar).toBe(false);
      expect(shared.hotkeys.commandMode).toBe('Alt+C');
      expect(shared.hotkeys.quickT3Note).toBe('Alt+T');
      expect(shared.audio.sampleRate).toBe(48000);
      expect(shared.audio.noiseSuppression).toBe(false);
      expect(shared.formatting.llmProvider).toBe('groq');
      expect(shared.formatting.defaultStyle).toBe('code');
      expect(shared.calls?.defaultPlatform).toBe('zoom');
    });
  });
});
