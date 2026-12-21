import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app } from 'electron';
import type { NativeInputEvent } from '../shared/types';

export type { NativeInputEvent };

export type NativeTriggerRole = 'dictate' | 'send';

export interface NativeTriggerEvent {
  trigger: string;
  action: 'down' | 'up' | 'cancel';
  role: NativeTriggerRole;
  timestamp: number;
}

export interface NativeInputHelperStatus {
  ready: boolean;
  reason?: string;
  canSuppress?: boolean;
  mode?: string;
  running: boolean;
}

export interface NativeInputHelperConfig {
  triggers: string[];
  sendTriggers: string[];
  testMode: boolean;
}

export interface NativeInputHelperOptions {
  /** Optional explicit path to the compiled helper binary (primarily for testing). */
  binaryPath?: string;
  /** Optional initial trigger configuration applied upon start(). */
  initialConfig?: Partial<NativeInputHelperConfig>;
  /** Override platform check (defaults to process.platform). */
  platform?: NodeJS.Platform;
  /** Optional spawn override for testing. */
  spawnFn?: typeof spawn;
  /** Milliseconds to wait after SIGTERM before escalating to SIGKILL on stop(). Defaults to 400ms. */
  killTimeoutMs?: number;
}

export interface NativeInputHelperEvents {
  'trigger-down': [event: NativeTriggerEvent];
  'trigger-up': [event: NativeTriggerEvent];
  'trigger-cancel': [event: NativeTriggerEvent];
  'send-trigger': [event: NativeTriggerEvent];
  input: [event: NativeInputEvent];
  status: [status: NativeInputHelperStatus];
  error: [error: Error];
}

const HELPER_BINARY_NAME = 'openflow-input-helper';
const MAX_STDOUT_BUFFER_BYTES = 1024 * 1024; // 1 MiB safety cap
const DEFAULT_KILL_TIMEOUT_MS = 400;

const CURRENT_DIR =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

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

function getCandidateBinaryPaths(explicitPath?: string): string[] {
  const candidates: string[] = [];

  if (explicitPath && explicitPath.trim().length > 0) {
    candidates.push(path.resolve(explicitPath.trim()));
  }

  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (typeof resourcesPath === 'string' && resourcesPath.length > 0) {
    candidates.push(path.join(resourcesPath, 'bin', HELPER_BINARY_NAME));
  }

  try {
    if (typeof app?.getAppPath === 'function') {
      const appPath = app.getAppPath();
      if (typeof appPath === 'string' && appPath.length > 0) {
        candidates.push(path.join(appPath, 'native', 'bin', HELPER_BINARY_NAME));
      }
    }
  } catch {
    // Ignore when running outside an initialized Electron app context.
  }

  candidates.push(path.resolve(CURRENT_DIR, '../../native/bin', HELPER_BINARY_NAME));
  candidates.push(path.resolve(process.cwd(), 'native', 'bin', HELPER_BINARY_NAME));

  return Array.from(new Set(candidates));
}

/**
 * Locates the compiled `openflow-input-helper` binary across packaged resources,
 * Electron app path, and local development paths.
 */
export function resolveNativeInputHelperPath(explicitPath?: string): string | null {
  for (const candidate of getCandidateBinaryPaths(explicitPath)) {
    if (isExecutableFile(candidate)) {
      return candidate;
    }
  }
  return null;
}

function sanitizeTriggerList(list: readonly string[] | undefined): string[] {
  if (!Array.isArray(list)) {
    return [];
  }
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') {
      continue;
    }
    const trimmed = item.trim();
    if (trimmed.length > 0 && !seen.has(trimmed)) {
      seen.add(trimmed);
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Manages the native macOS Swift CGEventTap input helper (`openflow-input-helper`)
 * for MX Keys modifiers (`Fn`, `RightAlt`, `Ctrl+Alt`, `CapsLock`) and MX Mouse
 * buttons (`Mouse4`, `Mouse5`, `MouseMiddle`, `Mouse6`, `Mouse7`).
 */
export class NativeInputHelper extends EventEmitter {
  public override on<K extends keyof NativeInputHelperEvents>(
    event: K,
    listener: (...args: NativeInputHelperEvents[K]) => void,
  ): this;
  public override on(event: string | symbol, listener: (...args: unknown[]) => void): this;
  public override on(event: string | symbol, listener: (...args: unknown[]) => void): this {
    return super.on(event, listener);
  }

  public override once<K extends keyof NativeInputHelperEvents>(
    event: K,
    listener: (...args: NativeInputHelperEvents[K]) => void,
  ): this;
  public override once(event: string | symbol, listener: (...args: unknown[]) => void): this;
  public override once(event: string | symbol, listener: (...args: unknown[]) => void): this {
    return super.once(event, listener);
  }

  public override off<K extends keyof NativeInputHelperEvents>(
    event: K,
    listener: (...args: NativeInputHelperEvents[K]) => void,
  ): this;
  public override off(event: string | symbol, listener: (...args: unknown[]) => void): this;
  public override off(event: string | symbol, listener: (...args: unknown[]) => void): this {
    return super.off(event, listener);
  }

  public override emit<K extends keyof NativeInputHelperEvents>(
    event: K,
    ...args: NativeInputHelperEvents[K]
  ): boolean;
  public override emit(event: string | symbol, ...args: unknown[]): boolean;
  public override emit(event: string | symbol, ...args: unknown[]): boolean {
    return super.emit(event, ...args);
  }

  private readonly explicitBinaryPath?: string;
  private readonly platform: NodeJS.Platform;
  private readonly spawnFn: typeof spawn;
  private readonly killTimeoutMs: number;

  private config: NativeInputHelperConfig;
  private child: ChildProcess | null = null;
  private stdoutBuffer = '';
  private ready = false;
  private canSuppress = false;
  private disposed = false;
  private exitHandlerAttached = false;
  private stopHook: (() => void) | null = null;
  private forceKillTimers = new Set<ReturnType<typeof setTimeout>>();
  private pasteSeq = 0;
  private pendingPastes = new Map<
    string,
    { resolve: (ok: boolean) => void; timer: ReturnType<typeof setTimeout> }
  >();
  private contextSeq = 0;
  private pendingContexts = new Map<
    string,
    { resolve: (ctx: Record<string, unknown> | null) => void; timer: ReturnType<typeof setTimeout> }
  >();

  private readonly handleProcessExit = (): void => {
    this.killChildImmediately();
  };

  constructor(options: NativeInputHelperOptions = {}) {
    super();
    this.explicitBinaryPath = options.binaryPath;
    this.platform = options.platform ?? process.platform;
    this.spawnFn = options.spawnFn ?? spawn;
    this.killTimeoutMs = Math.max(50, options.killTimeoutMs ?? DEFAULT_KILL_TIMEOUT_MS);

    this.config = {
      triggers: sanitizeTriggerList(options.initialConfig?.triggers),
      sendTriggers: sanitizeTriggerList(options.initialConfig?.sendTriggers),
      testMode: Boolean(options.initialConfig?.testMode),
    };
  }

  /**
   * Returns the resolved path to the executable helper binary, or `null` if missing.
   */
  public getBinaryPath(): string | null {
    if (this.platform !== 'darwin' && !this.explicitBinaryPath) {
      return null;
    }
    return resolveNativeInputHelperPath(this.explicitBinaryPath);
  }

  /**
   * Returns `true` when the native helper binary exists and can be launched on this platform.
   */
  public isAvailable(): boolean {
    return this.getBinaryPath() !== null;
  }

  public isRunning(): boolean {
    return this.child !== null && !this.child.killed && this.child.exitCode === null;
  }

  public isReady(): boolean {
    return this.ready && this.isRunning();
  }

  public canPostEvents(): boolean {
    return this.isReady() && this.canSuppress;
  }

  public isTestMode(): boolean {
    return this.config.testMode;
  }

  public getConfig(): NativeInputHelperConfig {
    return {
      triggers: [...this.config.triggers],
      sendTriggers: [...this.config.sendTriggers],
      testMode: this.config.testMode,
    };
  }

  /**
   * Spawns the native input helper subprocess and begins streaming NDJSON events.
   * Returns `true` if running or launched successfully, `false` otherwise.
   */
  public start(): boolean {
    if (this.disposed) {
      return false;
    }

    if (this.isRunning()) {
      return true;
    }

    const binaryPath = this.getBinaryPath();
    if (!binaryPath) {
      this.ready = false;
      this.emit('status', {
        ready: false,
        reason: this.platform !== 'darwin' ? 'unsupported_platform' : 'binary_unavailable',
        running: false,
      });
      return false;
    }

    this.stdoutBuffer = '';
    this.ready = false;
    this.canSuppress = false;

    let child: ChildProcess;
    try {
      child = this.spawnFn(binaryPath, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      this.reportError(error);
      this.emit('status', {
        ready: false,
        reason: 'spawn_failed',
        running: false,
      });
      return false;
    }

    this.child = child;
    this.attachProcessExitHandler();

    let stoppedByCaller = false;
    const isTrackedChild = (): boolean => this.child === child && !stoppedByCaller;

    if (child.stdin) {
      child.stdin.on('error', () => {
        // Suppress EPIPE if the helper exits (e.g. missing Accessibility permission) during a write.
      });
    }

    if (child.stdout) {
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string | Buffer) => {
        if (!isTrackedChild()) {
          return;
        }
        this.handleStdoutChunk(typeof chunk === 'string' ? chunk : chunk.toString('utf8'));
      });
      child.stdout.on('end', () => {
        if (isTrackedChild()) {
          this.flushStdoutBuffer();
        }
      });
    }

    if (child.stderr) {
      child.stderr.on('data', () => {
        // Drain stderr so the pipe buffer never blocks the helper process.
      });
    }

    child.on('error', (err) => {
      if (this.child === child) {
        this.child = null;
        this.ready = false;
        this.canSuppress = false;
        this.detachProcessExitHandler();
      }
      this.rejectAllPendingPastes();
      this.reportError(err);
      this.emit('status', {
        ready: false,
        reason: 'process_error',
        running: false,
      });
    });

    const finalizeExit = (code: number | null, signal: NodeJS.Signals | null): void => {
      if (this.child !== child) {
        return;
      }
      this.flushStdoutBuffer();
      this.child = null;
      const wasReady = this.ready;
      this.ready = false;
      this.canSuppress = false;
      this.detachProcessExitHandler();

      if (!this.disposed && wasReady) {
        this.emit('status', {
          ready: false,
          reason: signal ? `exited_signal_${signal}` : `exited_code_${code ?? 'unknown'}`,
          running: false,
        });
      }
      this.rejectAllPendingPastes();
    };

    child.on('close', (code, signal) => {
      finalizeExit(code, signal);
    });

    child.on('exit', (code, signal) => {
      // Fallback for mocked ChildProcess implementations that emit 'exit' without 'close'.
      if (!child.stdout || child.stdout.readableEnded) {
        finalizeExit(code, signal);
      }
    });

    // Mark stoppedByCaller when stop() clears this.child so late chunks are ignored.
    const origChild = child;
    this.stopHook = () => {
      if (this.child === origChild) {
        stoppedByCaller = true;
      }
    };

    // Push initial/current config immediately after spawning.
    this.sendCommand({
      cmd: 'config',
      triggers: this.config.triggers,
      sendTriggers: this.config.sendTriggers,
      testMode: this.config.testMode,
    });

    return true;
  }

  /**
   * Stops the native input helper cleanly and guarantees no orphan process remains.
   */
  public stop(): void {
    this.stopHook?.();
    this.stopHook = null;
    const child = this.child;
    this.child = null;
    this.ready = false;
    this.canSuppress = false;
    this.stdoutBuffer = '';
    this.detachProcessExitHandler();
    this.rejectAllPendingPastes();

    if (!child) {
      return;
    }

    this.terminateChild(child);
  }

  /**
   * Triggers an instant native macOS Cmd+V keystroke via the resident Swift helper (<2ms),
   * only when the helper holds full active Accessibility/PostEvent trust (`canSuppress === true`).
   */
  public triggerPaste(timeoutMs = 500): Promise<boolean> {
    if (this.disposed || !this.canPostEvents() || !this.child?.stdin?.writable) {
      return Promise.resolve(false);
    }

    const reqId = `p-${++this.pasteSeq}`;
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingPastes.delete(reqId);
        resolve(false);
      }, Math.max(50, timeoutMs));
      timer.unref?.();

      this.pendingPastes.set(reqId, { resolve, timer });
      const sent = this.sendCommand({ cmd: 'paste', id: reqId });
      if (!sent) {
        clearTimeout(timer);
        this.pendingPastes.delete(reqId);
        resolve(false);
      }
    });
  }

  /**
   * Queries the current frontmost macOS app & AXFocusedUIElement role/settable status
   * directly inside the resident Swift helper (<2ms, avoiding cold osascript spawns).
   */
  public getActiveContext(timeoutMs = 300): Promise<Record<string, unknown> | null> {
    if (this.disposed || !this.isReady() || !this.child?.stdin?.writable) {
      return Promise.resolve(null);
    }

    const reqId = `c-${++this.contextSeq}`;
    return new Promise<Record<string, unknown> | null>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingContexts.delete(reqId);
        resolve(null);
      }, Math.max(50, timeoutMs));
      timer.unref?.();

      this.pendingContexts.set(reqId, { resolve, timer });
      const sent = this.sendCommand({ cmd: 'active-context', id: reqId });
      if (!sent) {
        clearTimeout(timer);
        this.pendingContexts.delete(reqId);
        resolve(null);
      }
    });
  }

  private rejectAllPendingPastes(): void {
    for (const [, pending] of this.pendingPastes) {
      clearTimeout(pending.timer);
      pending.resolve(false);
    }
    this.pendingPastes.clear();
    for (const [, pending] of this.pendingContexts) {
      clearTimeout(pending.timer);
      pending.resolve(null);
    }
    this.pendingContexts.clear();
  }

  /**
   * Updates trigger/sendTrigger bindings and/or testMode, pushing the updated config
   * to the running native helper immediately.
   */
  public configure(next: Partial<NativeInputHelperConfig>): void {
    if (this.disposed) {
      return;
    }

    this.config = {
      triggers:
        next.triggers !== undefined ? sanitizeTriggerList(next.triggers) : this.config.triggers,
      sendTriggers:
        next.sendTriggers !== undefined
          ? sanitizeTriggerList(next.sendTriggers)
          : this.config.sendTriggers,
      testMode: next.testMode !== undefined ? Boolean(next.testMode) : this.config.testMode,
    };

    if (this.isRunning()) {
      this.sendCommand({
        cmd: 'config',
        triggers: this.config.triggers,
        sendTriggers: this.config.sendTriggers,
        testMode: this.config.testMode,
      });
    }
  }

  /**
   * Enables or disables raw input streaming (`testMode`) without triggering dictation
   * or suppressing system mouse actions.
   */
  public setTestMode(enabled: boolean): void {
    this.configure({ testMode: Boolean(enabled) });
  }

  /**
   * Stops the helper, detaches process hooks, and removes listeners.
   * Any pending `.unref()` SIGKILL watchdog timers scheduled by `stop()` are intentionally
   * allowed to complete so a hung child process is still terminated cleanly.
   */
  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.stop();
    this.removeAllListeners();
  }

  private sendCommand(payload: Record<string, unknown>): boolean {
    const child = this.child;
    if (!child || !child.stdin || child.killed || !child.stdin.writable) {
      return false;
    }
    try {
      child.stdin.write(`${JSON.stringify(payload)}\n`);
      return true;
    } catch {
      return false;
    }
  }

  private handleStdoutChunk(chunk: string): void {
    if (!chunk) {
      return;
    }

    this.stdoutBuffer += chunk;
    if (this.stdoutBuffer.length > MAX_STDOUT_BUFFER_BYTES) {
      // Drop corrupted/unterminated oversize stream cleanly rather than growing unbounded.
      const lastNewline = this.stdoutBuffer.lastIndexOf('\n');
      this.stdoutBuffer = lastNewline >= 0 ? this.stdoutBuffer.slice(lastNewline + 1) : '';
      return;
    }

    let newlineIndex = this.stdoutBuffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const line = this.stdoutBuffer.slice(0, newlineIndex);
      this.stdoutBuffer = this.stdoutBuffer.slice(newlineIndex + 1);
      this.processLine(line);
      newlineIndex = this.stdoutBuffer.indexOf('\n');
    }
  }

  private flushStdoutBuffer(): void {
    if (this.stdoutBuffer.trim().length > 0) {
      const remaining = this.stdoutBuffer;
      this.stdoutBuffer = '';
      this.processLine(remaining);
    } else {
      this.stdoutBuffer = '';
    }
  }

  private processLine(rawLine: string): void {
    if (this.disposed) {
      return;
    }

    const line = rawLine.trim();
    if (!line) {
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      // Ignore malformed / non-JSON lines safely.
      return;
    }

    if (!isRecord(parsed) || typeof parsed.type !== 'string') {
      return;
    }

    const timestamp =
      typeof parsed.timestamp === 'number' && Number.isFinite(parsed.timestamp)
        ? parsed.timestamp
        : Date.now();

    switch (parsed.type) {
      case 'status': {
        const ready = Boolean(parsed.ready);
        this.ready = ready;
        this.canSuppress = ready && parsed.canSuppress === true;
        const status: NativeInputHelperStatus = {
          ready,
          running: ready ? this.isRunning() : false,
          ...(typeof parsed.reason === 'string' ? { reason: parsed.reason } : {}),
          ...(typeof parsed.canSuppress === 'boolean'
            ? { canSuppress: parsed.canSuppress }
            : {}),
          ...(typeof parsed.mode === 'string' ? { mode: parsed.mode } : {}),
        };
        this.emit('status', status);
        return;
      }

      case 'trigger': {
        const action = parsed.action;
        const trigger = parsed.trigger;
        if (
          (action !== 'down' && action !== 'up' && action !== 'cancel') ||
          typeof trigger !== 'string' ||
          !trigger
        ) {
          return;
        }
        const role: NativeTriggerRole = parsed.role === 'send' ? 'send' : 'dictate';
        const event: NativeTriggerEvent = {
          trigger,
          action,
          role,
          timestamp,
        };

        if (role === 'send') {
          if (action === 'down') {
            this.emit('send-trigger', event);
          }
          return;
        }

        if (action === 'down') {
          this.emit('trigger-down', event);
        } else if (action === 'cancel') {
          this.emit('trigger-cancel', event);
        } else {
          this.emit('trigger-up', event);
        }
        return;
      }

      case 'input': {
        const kind = parsed.kind;
        const action = parsed.action;
        const trigger = parsed.trigger;
        if (
          (kind !== 'key' && kind !== 'mouse') ||
          (action !== 'down' && action !== 'up') ||
          typeof trigger !== 'string' ||
          !trigger
        ) {
          return;
        }

        const held = Array.isArray(parsed.held)
          ? parsed.held.filter((item): item is string => typeof item === 'string')
          : [];

        const inputEvent: NativeInputEvent = {
          kind,
          action,
          trigger,
          held,
          ...(typeof parsed.buttonNumber === 'number' && Number.isFinite(parsed.buttonNumber)
            ? { buttonNumber: parsed.buttonNumber }
            : {}),
          ...(typeof parsed.keyCode === 'number' && Number.isFinite(parsed.keyCode)
            ? { keyCode: parsed.keyCode }
            : {}),
          timestamp,
        };

        this.emit('input', inputEvent);
        return;
      }

      case 'paste-result': {
        const reqId = typeof parsed.id === 'string' ? parsed.id : '';
        const pending = reqId ? this.pendingPastes.get(reqId) : undefined;
        if (pending) {
          clearTimeout(pending.timer);
          this.pendingPastes.delete(reqId);
          pending.resolve(parsed.ok === true);
        }
        return;
      }

      case 'active-context-result': {
        const reqId = typeof parsed.id === 'string' ? parsed.id : '';
        const pending = reqId ? this.pendingContexts.get(reqId) : undefined;
        if (pending) {
          clearTimeout(pending.timer);
          this.pendingContexts.delete(reqId);
          const ctx = parsed.ok === true && isRecord(parsed.context) ? parsed.context : null;
          pending.resolve(ctx);
        }
        return;
      }

      default:
        return;
    }
  }

  private terminateChild(child: ChildProcess): void {
    try {
      if (child.stdin && !child.stdin.destroyed && child.stdin.writable) {
        child.stdin.write(`${JSON.stringify({ cmd: 'quit' })}\n`);
        child.stdin.end();
      }
    } catch {
      // Ignore stdin shutdown errors.
    }

    if (child.exitCode !== null || child.killed) {
      return;
    }

    try {
      child.kill('SIGTERM');
    } catch {
      // Process may already have exited.
    }

    const forceTimer = setTimeout(() => {
      this.forceKillTimers.delete(forceTimer);
      if (child.exitCode === null) {
        try {
          child.kill('SIGKILL');
        } catch {
          // Process already exited.
        }
      }
    }, this.killTimeoutMs);

    if (typeof forceTimer.unref === 'function') {
      forceTimer.unref();
    }
    this.forceKillTimers.add(forceTimer);

    child.once('exit', () => {
      clearTimeout(forceTimer);
      this.forceKillTimers.delete(forceTimer);
    });
  }

  private killChildImmediately(): void {
    const child = this.child;
    this.child = null;
    this.ready = false;
    if (!child || child.exitCode !== null) {
      return;
    }
    try {
      child.stdin?.end();
    } catch {
      // Ignore during synchronous process exit.
    }
    try {
      child.kill('SIGKILL');
    } catch {
      // Process already exited.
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

  private reportError(error: Error): void {
    if (this.listenerCount('error') > 0) {
      this.emit('error', error);
    }
  }
}

export default NativeInputHelper;
