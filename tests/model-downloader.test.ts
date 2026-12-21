import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  discoverLocalRuntimeBinary,
  getValidGgufModelSize,
  isValidWhisperModelFile,
} from '../src/main/localRuntime';
import { LocalModelDownloader, type LocalModelSpec } from '../src/main/modelDownloader';
import type { LocalModelsStatus } from '../src/shared/types';

const require = createRequire(import.meta.url);
const { createApp } = require('../server/index.js') as {
  createApp: (overrides?: Record<string, unknown>) => {
    app: { listen: (port: number, host: string, cb: () => void) => import('node:http').Server };
  };
};

function makeChunkedResponse(
  chunks: Uint8Array[],
  options?: { status?: number; contentLength?: number | null; contentEncoding?: string },
): Response {
  const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
  const headers = new Headers();
  if (options?.contentLength !== null) {
    headers.set('content-length', String(options?.contentLength ?? total));
  }
  if (options?.contentEncoding) {
    headers.set('content-encoding', options.contentEncoding);
  }
  return new Response(stream, {
    status: options?.status ?? 200,
    headers,
  });
}

function makeFakeModelBytes(magicAscii: string, totalBytes: number): Uint8Array {
  const buf = Buffer.alloc(totalBytes, 0x41);
  Buffer.from(magicAscii, 'ascii').copy(buf, 0);
  return new Uint8Array(buf);
}

describe('LocalModelDownloader & bundled local runtime discovery', () => {
  const tempDirs: string[] = [];

  function makeTempDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function makeTestSpecs(): Record<'whisper' | 'llm', LocalModelSpec> {
    return {
      whisper: {
        id: 'whisper',
        label: 'Voice engine',
        filename: 'ggml-base.bin',
        url: 'https://example.test/ggml-base.bin',
        expectedBytes: 64,
        minBytes: 32,
        magicAscii: 'lmgg',
      },
      llm: {
        id: 'llm',
        label: 'Local AI model',
        filename: 'qwen2.5-0.5b-instruct-q4_k_m.gguf',
        url: 'https://example.test/qwen.gguf',
        expectedBytes: 96,
        minBytes: 48,
        magicAscii: 'GGUF',
      },
    };
  }

  it('downloads whisper first, emits ready immediately, then downloads llm atomically', async () => {
    const userDataDir = makeTempDir('of-models-happy-');
    const specs = makeTestSpecs();
    const whisperBytes = makeFakeModelBytes('lmgg', 64);
    const llmBytes = makeFakeModelBytes('GGUF', 96);

    const readyOrder: string[] = [];
    const statuses: LocalModelsStatus[] = [];
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === specs.whisper.url) {
        return makeChunkedResponse([whisperBytes.slice(0, 32), whisperBytes.slice(32)]);
      }
      if (url === specs.llm.url) {
        return makeChunkedResponse([llmBytes.slice(0, 48), llmBytes.slice(48)]);
      }
      return new Response('not found', { status: 404 });
    }) as unknown as typeof fetch;

    const downloader = new LocalModelDownloader({
      userDataDir,
      specs,
      fetchFn,
      allowInTest: true,
      onStatusChange: (st) => statuses.push(st),
      onModelReady: (id, filePath) => {
        readyOrder.push(`${id}:${path.basename(filePath)}`);
      },
    });

    const finalStatus = await downloader.ensureAll();
    expect(finalStatus.ready).toBe(true);
    expect(finalStatus.allReady).toBe(true);
    expect(finalStatus.downloading).toBe(false);
    expect(finalStatus.whisper.state).toBe('ready');
    expect(finalStatus.whisper.percent).toBe(100);
    expect(finalStatus.llm.state).toBe('ready');
    expect(finalStatus.llm.percent).toBe(100);
    expect(readyOrder).toEqual([
      'whisper:ggml-base.bin',
      'llm:qwen2.5-0.5b-instruct-q4_k_m.gguf',
    ]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(statuses.length).toBeGreaterThanOrEqual(4);

    // Ensure no leftover .part files exist
    const files = fs.readdirSync(path.join(userDataDir, 'models')).sort();
    expect(files).toEqual(['ggml-base.bin', 'qwen2.5-0.5b-instruct-q4_k_m.gguf']);
  });

  it('skips downloads completely when valid models already exist on disk', async () => {
    const userDataDir = makeTempDir('of-models-skip-');
    const specs = makeTestSpecs();
    const modelsDir = path.join(userDataDir, 'models');
    fs.mkdirSync(modelsDir, { recursive: true });
    fs.writeFileSync(path.join(modelsDir, specs.whisper.filename), makeFakeModelBytes('lmgg', 64));
    fs.writeFileSync(path.join(modelsDir, specs.llm.filename), makeFakeModelBytes('GGUF', 96));

    const fetchFn = vi.fn() as unknown as typeof fetch;
    const downloader = new LocalModelDownloader({
      userDataDir,
      specs,
      fetchFn,
      allowInTest: true,
    });

    const status = await downloader.ensureAll();
    expect(status.ready).toBe(true);
    expect(status.allReady).toBe(true);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('removes pre-existing corrupt/truncated target files and re-downloads valid models', async () => {
    const userDataDir = makeTempDir('of-models-heal-');
    const specs = makeTestSpecs();
    const modelsDir = path.join(userDataDir, 'models');
    fs.mkdirSync(modelsDir, { recursive: true });
    // Corrupt 10-byte HTML files sitting in target paths
    fs.writeFileSync(path.join(modelsDir, specs.whisper.filename), '<html>bad');
    fs.writeFileSync(path.join(modelsDir, specs.llm.filename), '<html>bad');

    const whisperBytes = makeFakeModelBytes('lmgg', 64);
    const llmBytes = makeFakeModelBytes('GGUF', 96);
    const fetchFn = vi.fn(async (input: RequestInfo | URL) =>
      String(input) === specs.whisper.url
        ? makeChunkedResponse([whisperBytes])
        : makeChunkedResponse([llmBytes]),
    ) as unknown as typeof fetch;

    const downloader = new LocalModelDownloader({
      userDataDir,
      specs,
      fetchFn,
      allowInTest: true,
    });

    expect(downloader.getStatus().ready).toBe(false);
    const status = await downloader.ensureAll();
    expect(status.allReady).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('rejects HTML/corrupt payloads with bad magic bytes and cleans up .part files', async () => {
    const userDataDir = makeTempDir('of-models-corrupt-');
    const specs = makeTestSpecs();
    const fakeHtml = new TextEncoder().encode(
      '<!doctype html><html><body>proxy error page with padding bytes</body></html>',
    );
    const llmBytes = makeFakeModelBytes('GGUF', 96);

    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === specs.whisper.url) {
        return makeChunkedResponse([fakeHtml]);
      }
      return makeChunkedResponse([llmBytes]);
    }) as unknown as typeof fetch;

    const downloader = new LocalModelDownloader({
      userDataDir,
      specs,
      fetchFn,
      allowInTest: true,
    });

    const status = await downloader.ensureAll();
    expect(status.whisper.state).toBe('error');
    expect(status.whisper.error).toMatch(/verification/i);
    expect(status.ready).toBe(false);
    expect(fs.existsSync(path.join(userDataDir, 'models', specs.whisper.filename))).toBe(false);
    expect(fs.existsSync(path.join(userDataDir, 'models', `${specs.whisper.filename}.part`))).toBe(
      false,
    );
  });

  it('handles proxy Content-Encoding compression without false Content-Length mismatch', async () => {
    const userDataDir = makeTempDir('of-models-gzip-');
    const specs = makeTestSpecs();
    const whisperBytes = makeFakeModelBytes('lmgg', 64);
    const llmBytes = makeFakeModelBytes('GGUF', 96);

    const fetchFn = vi.fn(async (input: RequestInfo | URL) =>
      String(input) === specs.whisper.url
        ? makeChunkedResponse([whisperBytes], { contentLength: 20, contentEncoding: 'gzip' })
        : makeChunkedResponse([llmBytes], { contentLength: 30, contentEncoding: 'br' }),
    ) as unknown as typeof fetch;

    const downloader = new LocalModelDownloader({
      userDataDir,
      specs,
      fetchFn,
      allowInTest: true,
    });

    const status = await downloader.ensureAll();
    expect(status.allReady).toBe(true);
  });

  it('short-circuits LLM fetch when Whisper fails due to offline network error', async () => {
    const userDataDir = makeTempDir('of-models-offline-');
    const specs = makeTestSpecs();
    const fetchFn = vi.fn(async () => {
      throw new Error('fetch failed: ENOTFOUND huggingface.co');
    }) as unknown as typeof fetch;

    const downloader = new LocalModelDownloader({
      userDataDir,
      specs,
      fetchFn,
      allowInTest: true,
    });

    const status = await downloader.ensureAll();
    expect(status.whisper.state).toBe('error');
    expect(status.llm.state).toBe('pending');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('rejects truncated downloads where byte count mismatches Content-Length and supports retry', async () => {
    const userDataDir = makeTempDir('of-models-retry-');
    const specs = makeTestSpecs();
    const whisperBytes = makeFakeModelBytes('lmgg', 64);
    const llmBytes = makeFakeModelBytes('GGUF', 96);
    let whisperAttempt = 0;

    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === specs.whisper.url) {
        whisperAttempt += 1;
        if (whisperAttempt === 1) {
          return makeChunkedResponse([whisperBytes.slice(0, 40)], { contentLength: 64 });
        }
        return makeChunkedResponse([whisperBytes]);
      }
      return makeChunkedResponse([llmBytes]);
    }) as unknown as typeof fetch;

    const downloader = new LocalModelDownloader({
      userDataDir,
      specs,
      fetchFn,
      allowInTest: true,
    });

    const first = await downloader.ensureAll();
    expect(first.whisper.state).toBe('error');
    expect(first.whisper.error).toMatch(/incomplete/i);
    expect(first.llm.state).toBe('ready');

    const second = await downloader.ensureAll();
    expect(second.whisper.state).toBe('ready');
    expect(second.allReady).toBe(true);
    expect(whisperAttempt).toBe(2);
  });

  it('deduplicates concurrent ensureAll calls', async () => {
    const userDataDir = makeTempDir('of-models-dedup-');
    const specs = makeTestSpecs();
    const whisperBytes = makeFakeModelBytes('lmgg', 64);
    const llmBytes = makeFakeModelBytes('GGUF', 96);

    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      await new Promise((r) => setTimeout(r, 15));
      const url = String(input);
      return url === specs.whisper.url
        ? makeChunkedResponse([whisperBytes])
        : makeChunkedResponse([llmBytes]);
    }) as unknown as typeof fetch;

    const downloader = new LocalModelDownloader({
      userDataDir,
      specs,
      fetchFn,
      allowInTest: true,
    });

    const [a, b, c] = await Promise.all([
      downloader.ensureAll(),
      downloader.ensureAll(),
      downloader.ensureAll(),
    ]);
    expect(a.allReady).toBe(true);
    expect(b.allReady).toBe(true);
    expect(c.allReady).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('validates magic headers and minimum sizes in shared localRuntime helpers', () => {
    const dir = makeTempDir('of-magic-');
    const badWhisper = path.join(dir, 'bad-whisper.bin');
    const goodWhisper = path.join(dir, 'good-whisper.bin');
    const badGguf = path.join(dir, 'bad.gguf');
    const goodGguf = path.join(dir, 'good.gguf');

    fs.writeFileSync(badWhisper, Buffer.alloc(1024, 0x20));
    fs.writeFileSync(goodWhisper, makeFakeModelBytes('lmgg', 1024));
    fs.writeFileSync(badGguf, Buffer.alloc(1024, 0x20));
    fs.writeFileSync(goodGguf, makeFakeModelBytes('GGUF', 1024));

    expect(isValidWhisperModelFile(badWhisper, 512)).toBe(false);
    expect(isValidWhisperModelFile(goodWhisper, 512)).toBe(true);
    expect(isValidWhisperModelFile(goodWhisper, 2048)).toBe(false);
    expect(getValidGgufModelSize(badGguf, 10_000, 512)).toBeNull();
    expect(getValidGgufModelSize(goodGguf, 10_000, 512)).toBe(1024);
  });

  it('prefers bundled local-runtime binaries before fallback Homebrew/system paths', () => {
    const fakeResources = makeTempDir('of-resources-');
    const fakeHomebrew = makeTempDir('of-brew-');
    const bundledBinDir = path.join(fakeResources, 'local-runtime', 'bin');
    fs.mkdirSync(bundledBinDir, { recursive: true });

    const bundledWhisper = path.join(bundledBinDir, 'whisper-server');
    const fallbackWhisper = path.join(fakeHomebrew, 'whisper-server');
    fs.writeFileSync(bundledWhisper, '#!/bin/sh\nexit 0\n');
    fs.writeFileSync(fallbackWhisper, '#!/bin/sh\nexit 0\n');
    fs.chmodSync(bundledWhisper, 0o755);
    fs.chmodSync(fallbackWhisper, 0o755);

    const foundBundled = discoverLocalRuntimeBinary('whisper-server', [fallbackWhisper], {
      includeBundled: true,
      resourcesPath: fakeResources,
      appPath: fakeResources,
    });
    expect(foundBundled).toBe(bundledWhisper);

    // When bundled binary is removed, cleanly falls back to Homebrew/system candidate
    fs.unlinkSync(bundledWhisper);
    const foundFallback = discoverLocalRuntimeBinary('whisper-server', [fallbackWhisper], {
      includeBundled: true,
      resourcesPath: fakeResources,
      appPath: fakeResources,
    });
    expect(foundFallback).toBe(fallbackWhisper);
  });

  it('serves a clean public shareable download page at /download and /share (and 503 when unavailable)', async () => {
    const emptyReleaseDir = makeTempDir('of-empty-release-');
    const { app } = createApp({
      releaseDir: emptyReleaseDir,
      macDmgFallbackUrl:
        'https://github.com/Anidorca/open-flow/releases/download/v0.5.3/Open-Flow-0.5.3-arm64.dmg',
      macDmgFallbackSizeBytes: 135_000_000,
    });
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      for (const route of ['/download', '/share']) {
        const res = await fetch(`http://127.0.0.1:${port}${route}`);
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('text/html');
        const html = await res.text();
        expect(html).toContain('Download Open Flow for Mac');
        expect(html).toContain(
          'https://github.com/Anidorca/open-flow/releases/download/v0.5.3/Open-Flow-0.5.3-arm64.dmg',
        );
        expect(html).toContain('Open Anyway');
        expect(html).not.toContain('xattr');
        expect(html).not.toContain('spctl');
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // When no local DMG and no fallback URL exist, /download honestly returns HTTP 503
    const { app: unavailableApp } = createApp({
      releaseDir: emptyReleaseDir,
      macDmgFallbackUrl: '',
    });
    const unavailableServer = await new Promise<import('node:http').Server>((resolve) => {
      const srv = unavailableApp.listen(0, '127.0.0.1', () => resolve(srv));
    });
    try {
      const addr = unavailableServer.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}/download`);
      expect(res.status).toBe(503);
      const html = await res.text();
      expect(html).toContain('updating');
      expect(html).not.toContain('/download/mac?raw=1');
    } finally {
      await new Promise<void>((resolve) => unavailableServer.close(() => resolve()));
    }
  });

  it('auto-promotes stale MAC_DMG_DOWNLOAD_URL env var to canonical v0.5.3 release', async () => {
    const emptyReleaseDir = makeTempDir('of-stale-env-');
    const prevUrl = process.env.MAC_DMG_DOWNLOAD_URL;
    const prevSize = process.env.MAC_DMG_SIZE_BYTES;
    const prevSha = process.env.MAC_DMG_SHA256;
    process.env.MAC_DMG_DOWNLOAD_URL =
      'https://github.com/Anidorca/open-flow/releases/download/v0.5.2/Open-Flow-0.5.2-arm64.dmg';
    process.env.MAC_DMG_SIZE_BYTES = '122854984';
    process.env.MAC_DMG_SHA256 = 'oldsha';

    const { app } = createApp({ releaseDir: emptyReleaseDir });
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const infoRes = await fetch(`http://127.0.0.1:${port}/api/installer/info`);
      const info = (await infoRes.json()) as Record<string, unknown>;
      expect(info.version).toBe('0.5.3');
      expect(info.remoteUrl).toBe(
        'https://github.com/Anidorca/open-flow/releases/download/v0.5.3/Open-Flow-0.5.3-arm64.dmg',
      );
      expect(info.sizeBytes).toBe(134805439);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (prevUrl === undefined) delete process.env.MAC_DMG_DOWNLOAD_URL;
      else process.env.MAC_DMG_DOWNLOAD_URL = prevUrl;
      if (prevSize === undefined) delete process.env.MAC_DMG_SIZE_BYTES;
      else process.env.MAC_DMG_SIZE_BYTES = prevSize;
      if (prevSha === undefined) delete process.env.MAC_DMG_SHA256;
      else process.env.MAC_DMG_SHA256 = prevSha;
    }
  });
});
