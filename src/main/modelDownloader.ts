import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import type { LocalModelEntryStatus, LocalModelsStatus } from '../shared/types';
import { discoverLocalLlmModel, PREFERRED_LOCAL_MODEL_FILENAME } from './localLlm';
import {
  getValidGgufModelSize,
  hasFileMagicHeader,
  isValidWhisperModelFile,
  MIN_GGUF_MODEL_BYTES,
  MIN_WHISPER_MODEL_BYTES,
} from './localRuntime';
import { discoverWarmWhisperModel } from './localWhisper';

export type LocalModelId = 'whisper' | 'llm';

export interface LocalModelSpec {
  id: LocalModelId;
  label: string;
  filename: string;
  url: string;
  expectedBytes: number;
  minBytes: number;
  /** Expected 4-byte ASCII magic header at byte offset 0. */
  magicAscii: string;
}

export const LOCAL_MODEL_SPECS: Record<LocalModelId, LocalModelSpec> = {
  whisper: {
    id: 'whisper',
    label: 'Voice engine',
    filename: 'ggml-base.bin',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
    expectedBytes: 147_951_465,
    minBytes: 140_000_000,
    magicAscii: 'lmgg',
  },
  llm: {
    id: 'llm',
    label: 'Local AI model',
    filename: PREFERRED_LOCAL_MODEL_FILENAME,
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    expectedBytes: 491_400_032,
    minBytes: 450_000_000,
    magicAscii: 'GGUF',
  },
};

const CHUNK_STALL_TIMEOUT_MS = 35_000;
const CONNECT_TIMEOUT_MS = 20_000;
const PROGRESS_EMIT_INTERVAL_MS = 150;
const MAX_FALLBACK_GGUF_BYTES = 2 * 1024 * 1024 * 1024;

export interface LocalModelDownloaderOptions {
  userDataDir?: string;
  configuredWhisperModelPath?: string;
  specs?: Partial<Record<LocalModelId, LocalModelSpec>>;
  fetchFn?: typeof fetch;
  /** Skip the process.env.VITEST guard in dedicated unit tests with mocked fetchFn. */
  allowInTest?: boolean;
  stallTimeoutMs?: number;
  connectTimeoutMs?: number;
  onStatusChange?: (status: LocalModelsStatus) => void;
  onModelReady?: (id: LocalModelId, filePath: string) => void;
}

function getFileSize(filePath: string): number {
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile() ? stat.size : 0;
  } catch {
    return 0;
  }
}

function safeUnlink(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors.
  }
}

function clampPercent(downloaded: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((downloaded / total) * 100)));
}

function isNetworkOfflineError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  const msg = err.message;
  const code = (err as NodeJS.ErrnoException).code ?? '';
  return (
    /enotfound|econnrefused|econnreset|etimedout|enetunreach|ehostunreach|fetch failed|network|stalled/i.test(
      `${msg} ${code}`,
    ) || /abort/i.test(err.name)
  );
}

function formatDownloadError(err: unknown, label: string): string {
  if (err instanceof Error) {
    const code = (err as NodeJS.ErrnoException).code ?? '';
    const msg = err.message.trim();
    if (code === 'ENOSPC' || /enospc|no space left/i.test(msg)) {
      return 'Not enough free disk space (~700 MB needed). Free up space and click Retry.';
    }
    if (code === 'EACCES' || code === 'EROFS' || /eacces|erofs|permission denied/i.test(msg)) {
      return 'Cannot write to your Mac models folder. Check disk permissions and retry.';
    }
    if (/abort/i.test(err.name) || /aborted/i.test(msg)) {
      return `${label} download timed out or was cancelled. Check Wi-Fi and click Retry.`;
    }
    if (isNetworkOfflineError(err)) {
      return `Could not reach server for ${label.toLowerCase()}. Check your internet connection and click Retry.`;
    }
    if (msg) {
      return msg;
    }
  }
  return `${label} download failed. Check your internet connection and click Retry.`;
}

async function readChunkWithTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs: number,
  abortSignal: AbortSignal,
): Promise<ReadableStreamReadResult<Uint8Array>> {
  if (abortSignal.aborted) {
    throw new Error('Download aborted.');
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  const onAbort = (): void => {
    void reader.cancel().catch(() => {});
  };
  abortSignal.addEventListener('abort', onAbort, { once: true });

  try {
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        void reader.cancel().catch(() => {});
        reject(new Error('Download stalled — no data received. Check Wi-Fi and click Retry.'));
      }, timeoutMs);
      timer.unref?.();
    });

    return await Promise.race([reader.read(), timeoutPromise]);
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
    abortSignal.removeEventListener('abort', onAbort);
  }
}

function writeBufferToStream(
  stream: fs.WriteStream,
  chunk: Uint8Array,
  getStreamError: () => Error | null,
): Promise<void> {
  const existingErr = getStreamError();
  if (existingErr) {
    return Promise.reject(existingErr);
  }
  return new Promise((resolve, reject) => {
    const onError = (err: Error): void => {
      cleanup();
      reject(err);
    };
    const onDrain = (): void => {
      cleanup();
      resolve();
    };
    const cleanup = (): void => {
      stream.off('error', onError);
      stream.off('drain', onDrain);
    };

    stream.once('error', onError);
    const canContinue = stream.write(chunk);
    if (canContinue) {
      cleanup();
      resolve();
    } else {
      stream.once('drain', onDrain);
    }
  });
}

function closeWriteStream(
  stream: fs.WriteStream,
  getStreamError: () => Error | null,
): Promise<void> {
  const existingErr = getStreamError();
  if (existingErr) {
    return Promise.reject(existingErr);
  }
  return new Promise((resolve, reject) => {
    if (stream.closed) {
      resolve();
      return;
    }
    const onError = (err: Error): void => {
      stream.off('finish', onFinish);
      reject(err);
    };
    const onFinish = (): void => {
      stream.off('error', onError);
      resolve();
    };
    stream.once('error', onError);
    stream.once('finish', onFinish);
    stream.end();
  });
}

function destroyStreamAndWait(stream: fs.WriteStream): Promise<void> {
  return new Promise((resolve) => {
    if (stream.closed || stream.destroyed) {
      resolve();
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, 400);
    timer.unref?.();
    stream.once('close', done);
    try {
      stream.destroy();
    } catch {
      done();
    }
  });
}

/**
 * Automatically downloads and verifies Open Flow's local on-device voice & AI models
 * (`ggml-base.bin` for Whisper and `qwen2.5-0.5b-instruct-q4_k_m.gguf` for local polish)
 * into `<userData>/models/` on fresh Macs where they aren't installed yet.
 *
 * - Downloads `whisper` FIRST (148 MB) and fires `onModelReady('whisper', path)` immediately so
 *   dictation begins working within seconds.
 * - Downloads `llm` SECOND (491 MB) in the background while `<1ms` local-rules polish is active.
 * - Uses atomic `.part` files + persistent WriteStream error guarding + size & magic-byte
 *   verification so partial/corrupt files are never treated as ready and disk-full errors
 *   never crash Electron.
 */
export class LocalModelDownloader {
  private readonly userDataDir?: string;
  private configuredWhisperModelPath?: string;
  private readonly specs: Record<LocalModelId, LocalModelSpec>;
  private readonly fetchFn: typeof fetch;
  private readonly allowInTest: boolean;
  private readonly stallTimeoutMs: number;
  private readonly connectTimeoutMs: number;
  private readonly onStatusChange?: (status: LocalModelsStatus) => void;
  private readonly onModelReady?: (id: LocalModelId, filePath: string) => void;

  private readonly entries: Record<LocalModelId, LocalModelEntryStatus>;
  private activeRun: Promise<LocalModelsStatus> | null = null;
  private activeAbortController: AbortController | null = null;
  private activePartPaths = new Set<string>();
  private lastDownloadNetworkFailed = false;
  private disposed = false;

  constructor(options: LocalModelDownloaderOptions = {}) {
    this.userDataDir = options.userDataDir?.trim() || undefined;
    this.configuredWhisperModelPath = options.configuredWhisperModelPath?.trim() || undefined;
    this.specs = {
      whisper: options.specs?.whisper ?? LOCAL_MODEL_SPECS.whisper,
      llm: options.specs?.llm ?? LOCAL_MODEL_SPECS.llm,
    };
    this.fetchFn = options.fetchFn ?? fetch;
    this.allowInTest = Boolean(options.allowInTest);
    this.stallTimeoutMs = options.stallTimeoutMs ?? CHUNK_STALL_TIMEOUT_MS;
    this.connectTimeoutMs = options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS;
    this.onStatusChange = options.onStatusChange;
    this.onModelReady = options.onModelReady;

    this.entries = {
      whisper: this.createInitialEntry('whisper'),
      llm: this.createInitialEntry('llm'),
    };
    this.refreshExistingFromDisk();
  }

  public setConfiguredWhisperModelPath(modelPath?: string): void {
    this.configuredWhisperModelPath = modelPath?.trim() || undefined;
    this.refreshExistingFromDisk();
  }

  private createInitialEntry(id: LocalModelId): LocalModelEntryStatus {
    const spec = this.specs[id];
    return {
      id,
      filename: spec.filename,
      state: 'pending',
      downloadedBytes: 0,
      totalBytes: spec.expectedBytes,
      percent: 0,
      path: null,
      error: null,
    };
  }

  public getModelsDir(): string {
    if (this.userDataDir) {
      return path.join(this.userDataDir, 'models');
    }
    try {
      if (typeof app?.getPath === 'function') {
        const electronUserData = app.getPath('userData');
        if (electronUserData?.trim()) {
          return path.join(electronUserData.trim(), 'models');
        }
      }
    } catch {
      // Ignore outside Electron runtime.
    }
    return path.join(os.homedir(), 'Library', 'Application Support', 'open-flow', 'models');
  }

  private findExistingModel(id: LocalModelId): string | null {
    const spec = this.specs[id];
    const targetPath = path.join(this.getModelsDir(), spec.filename);
    const targetExists = fs.existsSync(targetPath);

    if (targetExists) {
      if (getFileSize(targetPath) >= spec.minBytes && hasFileMagicHeader(targetPath, spec.magicAscii)) {
        return targetPath;
      }
      // Target file on disk is truncated or corrupt — remove it so fallback discovery never returns it.
      safeUnlink(targetPath);
    }

    if (this.allowInTest && this.userDataDir) {
      return null;
    }

    // Check alternate valid models across standard Open Flow directories, re-verifying size + magic bytes.
    if (id === 'whisper') {
      const candidate = discoverWarmWhisperModel(this.configuredWhisperModelPath, this.userDataDir);
      if (candidate && candidate !== targetPath && isValidWhisperModelFile(candidate, MIN_WHISPER_MODEL_BYTES)) {
        return candidate;
      }
      return null;
    }

    const candidate = discoverLocalLlmModel(this.userDataDir);
    if (
      candidate &&
      candidate !== targetPath &&
      getValidGgufModelSize(candidate, MAX_FALLBACK_GGUF_BYTES, MIN_GGUF_MODEL_BYTES) !== null
    ) {
      return candidate;
    }
    return null;
  }

  public refreshExistingFromDisk(): LocalModelsStatus {
    for (const id of ['whisper', 'llm'] as const) {
      if (this.entries[id].state === 'downloading') {
        continue;
      }
      const existing = this.findExistingModel(id);
      if (existing) {
        const size = getFileSize(existing);
        this.entries[id] = {
          id,
          filename: path.basename(existing),
          state: 'ready',
          downloadedBytes: size,
          totalBytes: size,
          percent: 100,
          path: existing,
          error: null,
        };
      } else if (this.entries[id].state === 'ready') {
        // File was deleted externally; mark pending again.
        this.entries[id] = this.createInitialEntry(id);
      }
    }
    return this.getStatus();
  }

  public getStatus(): LocalModelsStatus {
    const whisper: LocalModelEntryStatus = { ...this.entries.whisper };
    const llm: LocalModelEntryStatus = { ...this.entries.llm };
    return {
      ready: whisper.state === 'ready',
      allReady: whisper.state === 'ready' && llm.state === 'ready',
      downloading: whisper.state === 'downloading' || llm.state === 'downloading',
      whisper,
      llm,
    };
  }

  private emitStatus(): void {
    if (this.disposed) {
      return;
    }
    try {
      this.onStatusChange?.(this.getStatus());
    } catch {
      // Ignore subscriber errors.
    }
  }

  public async ensureAll(): Promise<LocalModelsStatus> {
    if (this.disposed || (process.env.VITEST && !this.allowInTest)) {
      return this.getStatus();
    }

    if (this.activeRun) {
      return this.activeRun;
    }

    this.refreshExistingFromDisk();
    if (this.entries.whisper.state === 'ready' && this.entries.llm.state === 'ready') {
      return this.getStatus();
    }

    this.activeRun = this.runSequentialDownloads().finally(() => {
      this.activeRun = null;
    });
    return this.activeRun;
  }

  private async runSequentialDownloads(): Promise<LocalModelsStatus> {
    this.lastDownloadNetworkFailed = false;

    // 1. Always download Whisper FIRST so voice-to-text works within seconds.
    if (!this.disposed && this.entries.whisper.state !== 'ready') {
      const whisperOk = await this.downloadModel('whisper');
      // If we're offline / network unreachable, skip wasting an immediate failing fetch on the 491 MB LLM.
      if (!whisperOk && this.lastDownloadNetworkFailed) {
        return this.getStatus();
      }
    }

    // 2. Download local Qwen2.5 LLM SECOND in the background for translation & smart rewrites.
    if (!this.disposed && this.entries.llm.state !== 'ready') {
      await this.downloadModel('llm');
    }

    return this.getStatus();
  }

  private async downloadModel(id: LocalModelId): Promise<boolean> {
    if (this.disposed) {
      return false;
    }

    const existing = this.findExistingModel(id);
    if (existing) {
      const size = getFileSize(existing);
      this.entries[id] = {
        id,
        filename: path.basename(existing),
        state: 'ready',
        downloadedBytes: size,
        totalBytes: size,
        percent: 100,
        path: existing,
        error: null,
      };
      this.emitStatus();
      return true;
    }

    const spec = this.specs[id];
    const modelsDir = this.getModelsDir();
    const finalPath = path.join(modelsDir, spec.filename);
    const partPath = `${finalPath}.part`;

    try {
      fs.mkdirSync(modelsDir, { recursive: true });
    } catch (err) {
      this.entries[id] = {
        ...this.entries[id],
        state: 'error',
        error: formatDownloadError(err, spec.label),
      };
      this.emitStatus();
      return false;
    }

    // Remove any leftover stale .part file from a previous interrupted run.
    safeUnlink(partPath);
    this.activePartPaths.add(partPath);

    const abortController = new AbortController();
    this.activeAbortController = abortController;

    this.entries[id] = {
      id,
      filename: spec.filename,
      state: 'downloading',
      downloadedBytes: 0,
      totalBytes: spec.expectedBytes,
      percent: 0,
      path: null,
      error: null,
    };
    this.emitStatus();

    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let writeStream: fs.WriteStream | null = null;
    let streamError: Error | null = null;
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

    try {
      connectTimer = setTimeout(() => {
        abortController.abort();
      }, this.connectTimeoutMs);
      connectTimer.unref?.();

      const response = await this.fetchFn(spec.url, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'Accept-Encoding': 'identity',
        },
        signal: abortController.signal,
      });

      if (connectTimer !== null) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }

      if (!response.ok) {
        throw new Error(`${spec.label} download failed (HTTP ${response.status}). Click Retry to try again.`);
      }
      if (!response.body) {
        throw new Error(`Model server returned an empty response for ${spec.label.toLowerCase()}.`);
      }

      const contentEncoding = (response.headers?.get('content-encoding') ?? '').trim().toLowerCase();
      const isCompressedTransfer = Boolean(contentEncoding && contentEncoding !== 'identity');
      const contentLengthHeader = response.headers?.get('content-length');
      const parsedContentLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;
      const totalBytes =
        !isCompressedTransfer && Number.isFinite(parsedContentLength) && parsedContentLength > 0
          ? parsedContentLength
          : spec.expectedBytes;

      this.entries[id].totalBytes = totalBytes;

      writeStream = fs.createWriteStream(partPath, { flags: 'w' });
      // Persistent error listener prevents unhandled EventEmitter 'error' crashes on ENOSPC / I/O faults.
      writeStream.on('error', (err: Error) => {
        if (!streamError) {
          streamError = err;
        }
        try {
          abortController.abort();
        } catch {
          // Ignore abort errors.
        }
      });

      reader = response.body.getReader();

      let downloadedBytes = 0;
      let lastEmittedAt = Date.now();
      let lastEmittedPercent = 0;

      while (true) {
        if (streamError) {
          throw streamError;
        }
        if (this.disposed || abortController.signal.aborted) {
          throw new Error('Download aborted.');
        }

        const { done, value } = await readChunkWithTimeout(
          reader,
          this.stallTimeoutMs,
          abortController.signal,
        );
        if (streamError) {
          throw streamError;
        }
        if (done) {
          break;
        }
        if (value && value.byteLength > 0) {
          await writeBufferToStream(writeStream, value, () => streamError);
          downloadedBytes += value.byteLength;

          const now = Date.now();
          const percent = clampPercent(downloadedBytes, totalBytes);
          this.entries[id].downloadedBytes = downloadedBytes;
          this.entries[id].percent = percent;

          if (
            percent !== lastEmittedPercent &&
            (now - lastEmittedAt >= PROGRESS_EMIT_INTERVAL_MS || percent === 100)
          ) {
            lastEmittedAt = now;
            lastEmittedPercent = percent;
            this.emitStatus();
          }
        }
      }

      await closeWriteStream(writeStream, () => streamError);
      writeStream = null;
      reader = null;

      if (this.disposed) {
        safeUnlink(partPath);
        return false;
      }

      // Verify downloaded file integrity before atomic rename.
      const finalSize = getFileSize(partPath);
      if (!isCompressedTransfer && parsedContentLength > 0 && finalSize !== parsedContentLength) {
        throw new Error(`${spec.label} download was incomplete. Click Retry to download again.`);
      }
      if (finalSize < spec.minBytes) {
        throw new Error(`${spec.label} file is smaller than expected. Click Retry to download again.`);
      }
      if (!hasFileMagicHeader(partPath, spec.magicAscii)) {
        throw new Error(`Downloaded ${spec.label.toLowerCase()} failed verification. Click Retry to try again.`);
      }

      await fs.promises.rename(partPath, finalPath);
      this.activePartPaths.delete(partPath);

      this.entries[id] = {
        id,
        filename: spec.filename,
        state: 'ready',
        downloadedBytes: finalSize,
        totalBytes: finalSize,
        percent: 100,
        path: finalPath,
        error: null,
      };
      this.emitStatus();

      try {
        this.onModelReady?.(id, finalPath);
      } catch {
        // Ignore callback errors.
      }
      return true;
    } catch (err) {
      const effectiveError = streamError ?? err;
      if (isNetworkOfflineError(effectiveError)) {
        this.lastDownloadNetworkFailed = true;
      }
      if (connectTimer !== null) {
        clearTimeout(connectTimer);
      }
      if (reader) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel errors.
        }
      }
      if (writeStream) {
        await destroyStreamAndWait(writeStream);
        writeStream = null;
      }
      safeUnlink(partPath);
      this.activePartPaths.delete(partPath);

      if (!this.disposed) {
        this.entries[id] = {
          ...this.entries[id],
          state: 'error',
          error: formatDownloadError(effectiveError, spec.label),
        };
        this.emitStatus();
      }
      return false;
    } finally {
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {
        // Ignore abort errors.
      }
      this.activeAbortController = null;
    }
    for (const partPath of this.activePartPaths) {
      safeUnlink(partPath);
    }
    this.activePartPaths.clear();
  }
}
