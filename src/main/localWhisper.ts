import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';

export const LOCAL_WHISPER_HOST = '127.0.0.1';
export const LOCAL_WHISPER_PORT = 18492;
export const LOCAL_WHISPER_BASE_URL = `http://${LOCAL_WHISPER_HOST}:${LOCAL_WHISPER_PORT}`;
export const LOCAL_WHISPER_INFERENCE_URL = `${LOCAL_WHISPER_BASE_URL}/inference`;

export const LOCAL_WHISPER_SERVER_BINARY_CANDIDATES = [
  '/opt/homebrew/bin/whisper-server',
  '/usr/local/bin/whisper-server',
  'whisper-server',
] as const;

const STARTUP_HEALTH_TIMEOUT_MS = 10_000;
const STARTUP_POLL_INTERVAL_MS = 100;
const KILL_ESCALATION_MS = 500;
const RESTART_COOLDOWN_MS = 15_000;
const PRE_SPAWN_STOP_WAIT_MS = 250;

export interface LocalWhisperServerOptions {
  userDataDir?: string;
  host?: string;
  /** Optional fixed loopback port. When omitted, an ephemeral free loopback port is picked per launch. */
  port?: number;
  binaryPath?: string;
  modelPath?: string;
  threads?: number;
  fetchFn?: typeof fetch;
  spawnFn?: typeof spawn;
  /** Skip the process.env.VITEST guard in dedicated unit tests that mock spawnFn/fetchFn. */
  allowInTest?: boolean;
  onReady?: (inferenceUrl: string) => void;
  onExit?: () => void;
}

export interface LocalWhisperServerStatus {
  available: boolean;
  running: boolean;
  ready: boolean;
  binaryPath: string | null;
  modelPath: string | null;
  inferenceUrl: string | null;
}

function isExecutableFile(candidatePath: string): boolean {
  try {
    const stat = fs.statSync(candidatePath);
    if (!stat.isFile()) {
      return false;
    }
    fs.accessSync(candidatePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function isValidWhisperModelFile(candidatePath: string): boolean {
  try {
    const stat = fs.statSync(candidatePath);
    return stat.isFile() && stat.size > 1_000_000;
  } catch {
    return false;
  }
}

function isLoopbackHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  return normalized === '127.0.0.1' || normalized === 'localhost' || normalized === '::1';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

function allocateFreeLoopbackPort(host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', reject);
    srv.listen(0, host, () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => {
        if (port > 0) {
          resolve(port);
        } else {
          reject(new Error('Failed to allocate loopback port for whisper-server.'));
        }
      });
    });
  });
}

export function discoverLocalWhisperServerBinary(
  candidates: readonly string[] = LOCAL_WHISPER_SERVER_BINARY_CANDIDATES,
): string | null {
  for (const rawCandidate of candidates) {
    const candidate = rawCandidate.trim();
    if (!candidate) {
      continue;
    }
    if (candidate.includes('/') || candidate.includes(path.sep)) {
      if (isExecutableFile(candidate)) {
        return candidate;
      }
      continue;
    }
    const pathEntries = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
    for (const dir of pathEntries) {
      const resolved = path.join(dir, candidate);
      if (isExecutableFile(resolved)) {
        return resolved;
      }
    }
  }
  return null;
}

export function discoverWarmWhisperModel(explicitPath?: string, userDataDir?: string): string | null {
  if (explicitPath?.trim() && isValidWhisperModelFile(explicitPath.trim())) {
    return explicitPath.trim();
  }

  const dirs: string[] = [];
  if (userDataDir?.trim()) {
    dirs.push(path.join(userDataDir.trim(), 'models'));
  }
  try {
    if (typeof app?.getPath === 'function') {
      const electronUserData = app.getPath('userData');
      if (electronUserData?.trim()) {
        dirs.push(path.join(electronUserData.trim(), 'models'));
      }
    }
  } catch {
    // Ignore when Electron app.getPath('userData') is not available.
  }

  dirs.push(path.join(os.homedir(), 'Library', 'Application Support', 'open-flow', 'models'));
  dirs.push(path.join(os.homedir(), 'Library', 'Application Support', 'Open Flow', 'models'));
  dirs.push(path.join(os.homedir(), '.cache', 'whisper'));

  const preferredNames = [
    'ggml-base.bin',
    'ggml-base.en.bin',
    'ggml-small.bin',
    'ggml-small.en.bin',
    'ggml-tiny.bin',
    'ggml-tiny.en.bin',
  ];

  for (const dir of Array.from(new Set(dirs))) {
    for (const name of preferredNames) {
      const candidate = path.join(dir, name);
      if (isValidWhisperModelFile(candidate)) {
        return candidate;
      }
    }
  }

  return null;
}

/**
 * Keeps a warm resident `whisper-server` process bound strictly to an ephemeral loopback port
 * on 127.0.0.1 so Apple Silicon Metal GPU stays loaded in memory and local transcription completes
 * in ~90-150ms instead of cold-spawning `whisper-cli` and reloading the 148 MB model every time.
 */
export class LocalWhisperServer {
  private readonly host: string;
  private readonly fixedPort: number | null;
  private readonly userDataDir?: string;
  private readonly explicitBinaryPath?: string;
  private readonly explicitModelPath?: string;
  private readonly threads: number;
  private readonly fetchFn: typeof fetch;
  private readonly spawnFn: typeof spawn;
  private readonly allowInTest: boolean;
  private readonly onReady?: (inferenceUrl: string) => void;
  private readonly onExit?: () => void;

  private activeInferenceUrl: string | null = null;
  private child: ChildProcess | null = null;
  private ready = false;
  private disposed = false;
  private startPromise: Promise<boolean> | null = null;
  private lastFailedStartAt = 0;
  private activeBinaryPath: string | null = null;
  private activeModelPath: string | null = null;
  private desiredModelPath: string | null = null;
  private exitHandlerAttached = false;
  private forceKillTimers = new Set<ReturnType<typeof setTimeout>>();

  private readonly handleProcessExit = (): void => {
    this.killChildImmediately();
  };

  constructor(options: LocalWhisperServerOptions = {}) {
    const requestedHost = options.host?.trim() || LOCAL_WHISPER_HOST;
    this.host = isLoopbackHost(requestedHost) ? requestedHost : LOCAL_WHISPER_HOST;
    this.fixedPort =
      typeof options.port === 'number' &&
      Number.isInteger(options.port) &&
      options.port > 0 &&
      options.port <= 65535
        ? options.port
        : null;
    this.userDataDir = options.userDataDir;
    this.explicitBinaryPath = options.binaryPath?.trim() || undefined;
    this.explicitModelPath = options.modelPath?.trim() || undefined;
    this.threads =
      typeof options.threads === 'number' && Number.isInteger(options.threads) && options.threads > 0
        ? Math.min(12, options.threads)
        : 6;
    this.fetchFn = options.fetchFn ?? fetch;
    this.spawnFn = options.spawnFn ?? spawn;
    this.allowInTest = Boolean(options.allowInTest);
    this.onReady = options.onReady;
    this.onExit = options.onExit;
  }

  public getBinaryPath(): string | null {
    if (this.explicitBinaryPath) {
      return this.allowInTest || isExecutableFile(this.explicitBinaryPath)
        ? this.explicitBinaryPath
        : null;
    }
    return discoverLocalWhisperServerBinary();
  }

  public getModelPath(preferredModelPath?: string): string | null {
    const candidate = preferredModelPath?.trim() || this.explicitModelPath;
    if (this.allowInTest && candidate) {
      return candidate;
    }
    return discoverWarmWhisperModel(candidate, this.userDataDir);
  }

  public isAvailable(preferredModelPath?: string): boolean {
    return this.getBinaryPath() !== null && this.getModelPath(preferredModelPath) !== null;
  }

  public isRunning(): boolean {
    return this.child !== null && !this.child.killed && this.child.exitCode === null;
  }

  public isReady(): boolean {
    return !this.disposed && this.ready && this.isRunning() && this.activeInferenceUrl !== null;
  }

  public getInferenceUrl(): string | null {
    return this.isReady() ? this.activeInferenceUrl : null;
  }

  public getStatus(): LocalWhisperServerStatus {
    const binaryPath = this.activeBinaryPath ?? this.getBinaryPath();
    const modelPath = this.activeModelPath ?? this.getModelPath();
    return {
      available: binaryPath !== null && modelPath !== null,
      running: this.isRunning(),
      ready: this.isReady(),
      binaryPath,
      modelPath,
      inferenceUrl: this.getInferenceUrl(),
    };
  }

  public async start(preferredModelPath?: string): Promise<boolean> {
    if (this.disposed || (process.env.VITEST && !this.allowInTest)) {
      return false;
    }

    const desiredModel = this.getModelPath(preferredModelPath);
    if (!desiredModel) {
      return false;
    }
    this.desiredModelPath = desiredModel;

    // Already warm on the exact same model.
    if (this.isReady() && this.activeModelPath === desiredModel) {
      return true;
    }

    // If a start is currently in flight, wait for it, then re-evaluate if a different model was requested.
    if (this.startPromise) {
      const ok = await this.startPromise;
      if (this.disposed) {
        return false;
      }
      if (this.desiredModelPath && this.activeModelPath !== this.desiredModelPath) {
        this.lastFailedStartAt = 0;
        return this.start(this.desiredModelPath);
      }
      return ok;
    }

    // Switching models cleanly bypasses failure cooldown.
    if (this.isRunning() && this.activeModelPath && this.activeModelPath !== desiredModel) {
      this.stop();
      this.lastFailedStartAt = 0;
    }

    if (Date.now() - this.lastFailedStartAt < RESTART_COOLDOWN_MS) {
      return false;
    }

    this.startPromise = this.startInternal(desiredModel).finally(() => {
      this.startPromise = null;
    });
    const started = await this.startPromise;
    if (!this.disposed && this.desiredModelPath && this.activeModelPath !== this.desiredModelPath) {
      this.lastFailedStartAt = 0;
      return this.start(this.desiredModelPath);
    }
    return started;
  }

  private async startInternal(modelPath: string): Promise<boolean> {
    if (this.disposed) {
      return false;
    }

    const binaryPath = this.getBinaryPath();
    if (!binaryPath || !modelPath) {
      this.ready = false;
      this.lastFailedStartAt = Date.now();
      return false;
    }

    if (this.child) {
      const priorChild = this.child;
      this.stop();
      await this.waitForChildExit(priorChild, PRE_SPAWN_STOP_WAIT_MS);
      if (this.disposed) {
        return false;
      }
    }

    let port: number;
    try {
      port = this.fixedPort ?? (await allocateFreeLoopbackPort(this.host));
    } catch {
      this.ready = false;
      this.lastFailedStartAt = Date.now();
      return false;
    }

    if (this.disposed) {
      return false;
    }

    const baseUrl = `http://${this.host}:${port}`;
    const inferenceUrl = `${baseUrl}/inference`;
    this.activeBinaryPath = binaryPath;
    this.activeModelPath = modelPath;
    this.activeInferenceUrl = inferenceUrl;

    const isEnglishOnlyModel = /\.en\.bin$/i.test(modelPath);
    const args = [
      '-m',
      modelPath,
      '--host',
      this.host,
      '--port',
      String(port),
      '-t',
      String(this.threads),
      '-bo',
      '1',
      '-bs',
      '1',
      '-l',
      isEnglishOnlyModel ? 'en' : 'auto',
      '-nt',
      '-sns',
      '-fa',
    ];

    let child: ChildProcess;
    try {
      child = this.spawnFn(binaryPath, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch {
      this.ready = false;
      this.activeInferenceUrl = null;
      this.lastFailedStartAt = Date.now();
      return false;
    }

    this.child = child;
    this.ready = false;
    this.attachProcessExitHandler();

    child.stdout?.on('data', () => {});
    child.stderr?.on('data', () => {});

    let exited = false;
    const markExited = (): void => {
      exited = true;
      if (this.child === child) {
        const wasReady = this.ready;
        this.child = null;
        this.ready = false;
        this.activeInferenceUrl = null;
        this.detachProcessExitHandler();
        if (wasReady && !this.disposed) {
          try {
            this.onExit?.();
          } catch {
            // Ignore callback errors.
          }
        }
      }
    };

    child.once('error', markExited);
    child.once('exit', markExited);
    child.once('close', markExited);

    const deadline = Date.now() + STARTUP_HEALTH_TIMEOUT_MS;
    while (!this.disposed && !exited && Date.now() < deadline) {
      if (await this.checkHealth(baseUrl, 350)) {
        if (!this.disposed && !exited && this.child === child) {
          this.ready = true;
          this.activeInferenceUrl = inferenceUrl;
          try {
            this.onReady?.(inferenceUrl);
          } catch {
            // Ignore callback errors.
          }
          return true;
        }
        this.stop();
        return false;
      }
      await sleep(STARTUP_POLL_INTERVAL_MS);
    }

    this.ready = false;
    this.activeInferenceUrl = null;
    this.lastFailedStartAt = Date.now();
    this.stop();
    return false;
  }

  private async checkHealth(baseUrl: string, timeoutMs: number): Promise<boolean> {
    if (this.disposed || (process.env.VITEST && !this.allowInTest)) {
      return false;
    }
    try {
      const res = await this.fetchFn(`${baseUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        return false;
      }
      const bodyText = typeof res.text === 'function' ? (await res.text()).trim() : '';
      if (!bodyText) {
        return false;
      }
      try {
        const parsed = JSON.parse(bodyText) as { status?: unknown };
        return typeof parsed?.status === 'string' && parsed.status.trim().toLowerCase() === 'ok';
      } catch {
        return bodyText.toLowerCase() === 'ok';
      }
    } catch {
      return false;
    }
  }

  public stop(): void {
    const child = this.child;
    this.child = null;
    this.ready = false;
    this.activeInferenceUrl = null;
    this.detachProcessExitHandler();
    if (!child) {
      return;
    }
    this.terminateChild(child);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    // Keep forceKillTimers armed (they are unref'd) so slow-exiting whisper-server always gets SIGKILL.
    this.stop();
  }

  private terminateChild(child: ChildProcess): void {
    if (child.exitCode !== null || child.killed) {
      return;
    }
    try {
      child.kill('SIGTERM');
    } catch {
      // Already exited.
    }
    const timer = setTimeout(() => {
      this.forceKillTimers.delete(timer);
      if (child.exitCode === null) {
        try {
          child.kill('SIGKILL');
        } catch {
          // Already exited.
        }
      }
    }, KILL_ESCALATION_MS);
    timer.unref?.();
    this.forceKillTimers.add(timer);
    child.once('exit', () => {
      clearTimeout(timer);
      this.forceKillTimers.delete(timer);
    });
  }

  private waitForChildExit(child: ChildProcess, timeoutMs: number): Promise<void> {
    if (child.exitCode !== null) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const done = (): void => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        child.off('exit', done);
        child.off('close', done);
        resolve();
      }, timeoutMs);
      timer.unref?.();
      child.once('exit', done);
      child.once('close', done);
    });
  }

  private killChildImmediately(): void {
    const child = this.child;
    this.child = null;
    this.ready = false;
    this.activeInferenceUrl = null;
    if (!child || child.exitCode !== null) {
      return;
    }
    try {
      child.kill('SIGKILL');
    } catch {
      // Ignore cleanup errors during process exit.
    }
  }

  private attachProcessExitHandler(): void {
    if (this.exitHandlerAttached) {
      return;
    }
    this.exitHandlerAttached = true;
    process.once('exit', this.handleProcessExit);
  }

  private detachProcessExitHandler(): void {
    if (!this.exitHandlerAttached) {
      return;
    }
    this.exitHandlerAttached = false;
    process.off('exit', this.handleProcessExit);
  }
}
