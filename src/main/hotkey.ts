import { EventEmitter } from 'events';
import { globalShortcut } from 'electron';

export type HotkeyMode = 'push-to-talk' | 'toggle';

export type HotkeyState = 'idle' | 'active';

export type HotkeyStopReason =
  | 'release'
  | 'toggle'
  | 'second-press'
  | 'timeout'
  | 'repeat-timeout'
  | 'manual';

export type HotkeyCancelReason =
  | 'cancel'
  | 'escape'
  | 'too-short'
  | 'dispose'
  | 'shortcut-changed'
  | 'mode-changed';

export type HotkeyTransitionReason = HotkeyStopReason | HotkeyCancelReason;

export interface GlobalShortcutAdapter {
  register(accelerator: string, callback: () => void): boolean;
  unregister(accelerator: string): void;
  isRegistered(accelerator: string): boolean;
}

export interface KeyReleaseMonitor {
  /**
   * Begin watching for physical release of the active shortcut.
   * May return a cleanup callback invoked when the session ends.
   */
  watchRelease(accelerator: string, onRelease: () => void): (() => void) | void;
}

export interface HotkeyStartEvent {
  mode: HotkeyMode;
  accelerator: string;
  timestamp: number;
}

export interface HotkeyStopEvent {
  mode: HotkeyMode;
  accelerator: string;
  timestamp: number;
  durationMs: number;
  reason: HotkeyStopReason;
}

export interface HotkeyCancelEvent {
  mode: HotkeyMode;
  accelerator: string;
  timestamp: number;
  durationMs: number;
  reason: HotkeyCancelReason;
}

export interface HotkeyStateChangeEvent {
  state: HotkeyState;
  previousState: HotkeyState;
  mode: HotkeyMode;
  accelerator: string;
  timestamp: number;
  reason?: HotkeyTransitionReason;
}

export interface HotkeyRegistrationEvent {
  accelerator: string;
}

export interface HotkeyRegistrationResult {
  ok: boolean;
  accelerator: string;
  error?: string;
}

export interface HotkeyStatus {
  state: HotkeyState;
  mode: HotkeyMode;
  accelerator: string;
  cancelAccelerator: string | null;
  isRegistered: boolean;
  isDisposed: boolean;
  activeSince: number | null;
  durationMs: number;
}

export interface HotkeyManagerOptions {
  /** Initial Electron accelerator (e.g. 'Alt+Space' or 'CommandOrControl+Shift+Space'). */
  accelerator?: string;
  /** Interaction mode: 'push-to-talk' or 'toggle'. Defaults to 'push-to-talk'. */
  mode?: HotkeyMode;
  /**
   * Optional temporary accelerator registered only while active to cancel
   * the session (e.g. 'Escape'). Defaults to null (disabled).
   */
  cancelAccelerator?: string | null;
  /** Minimum interval in ms between consecutive state transitions. Defaults to 150ms. */
  debounceMs?: number;
  /**
   * Minimum hold time in ms for push-to-talk before a release counts as a valid stop.
   * Releases shorter than this emit 'cancel' with reason 'too-short'. Defaults to 0.
   */
  minHoldDurationMs?: number;
  /**
   * Maximum active session duration in ms before auto-stopping with reason 'timeout'.
   * Set to null or 0 to disable. Defaults to 300_000 (5 minutes).
   */
  maxDurationMs?: number | null;
  /**
   * Optional watchdog timeout in ms for platforms where globalShortcut auto-repeats
   * while held. When set, repeated keydown triggers refresh the timer and releasing
   * stops the session once repeats cease. Defaults to null (disabled).
   */
  pttRepeatTimeoutMs?: number | null;
  /**
   * In push-to-talk mode without pttRepeatTimeoutMs, whether a second shortcut press
   * while already active stops the session. Useful as a fallback when no native key-up
   * monitor is attached, though unsafe if the OS sends key-repeat events on globalShortcut.
   * Defaults to false.
   */
  pttSecondPressStops?: boolean;
  /** Custom Electron globalShortcut-compatible adapter (primarily for testing). */
  shortcutAdapter?: GlobalShortcutAdapter;
  /** Optional native key-release monitor for push-to-talk key-up detection. */
  keyReleaseMonitor?: KeyReleaseMonitor | null;
  /** Optional clock override for deterministic timing in tests. */
  now?: () => number;
  onStart?: (event: HotkeyStartEvent) => void;
  onStop?: (event: HotkeyStopEvent) => void;
  onCancel?: (event: HotkeyCancelEvent) => void;
  onStateChange?: (event: HotkeyStateChangeEvent) => void;
  onError?: (error: Error) => void;
}

export interface HotkeyManagerEvents {
  start: [event: HotkeyStartEvent];
  stop: [event: HotkeyStopEvent];
  cancel: [event: HotkeyCancelEvent];
  'state-change': [event: HotkeyStateChangeEvent];
  registered: [event: HotkeyRegistrationEvent];
  unregistered: [event: HotkeyRegistrationEvent];
  error: [error: Error];
}

export const DEFAULT_SHORTCUT_DARWIN = 'Alt+Space';
export const DEFAULT_SHORTCUT_FALLBACK = 'CommandOrControl+Shift+Space';
export const DEFAULT_DEBOUNCE_MS = 150;
export const DEFAULT_MAX_DURATION_MS = 5 * 60 * 1000;

const MODIFIER_ALIASES: Record<string, string> = {
  cmd: 'CommandOrControl',
  command: 'CommandOrControl',
  '⌘': 'CommandOrControl',
  cmdorctrl: 'CommandOrControl',
  commandorcontrol: 'CommandOrControl',
  ctrl: 'Control',
  control: 'Control',
  '⌃': 'Control',
  alt: 'Alt',
  opt: 'Alt',
  option: 'Alt',
  '⌥': 'Alt',
  altgr: 'AltGr',
  shift: 'Shift',
  '⇧': 'Shift',
  super: 'Super',
  meta: 'Super',
  win: 'Super',
  windows: 'Super',
};

const MODIFIER_ORDER = ['CommandOrControl', 'Control', 'Alt', 'AltGr', 'Shift', 'Super'];

const KEY_ALIASES: Record<string, string> = {
  ' ': 'Space',
  space: 'Space',
  spacebar: 'Space',
  esc: 'Escape',
  escape: 'Escape',
  enter: 'Return',
  return: 'Return',
  tab: 'Tab',
  backspace: 'Backspace',
  del: 'Delete',
  delete: 'Delete',
  ins: 'Insert',
  insert: 'Insert',
  up: 'Up',
  arrowup: 'Up',
  down: 'Down',
  arrowdown: 'Down',
  left: 'Left',
  arrowleft: 'Left',
  right: 'Right',
  arrowright: 'Right',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pgup: 'PageUp',
  pagedown: 'PageDown',
  pgdn: 'PageDown',
  plus: 'Plus',
  '+': 'Plus',
  minus: 'Minus',
  '-': 'Minus',
  capslock: 'Capslock',
  numlock: 'Numlock',
  scrolllock: 'Scrolllock',
  printscreen: 'PrintScreen',
  mediaplaypause: 'MediaPlayPause',
  medianexttrack: 'MediaNextTrack',
  mediaprevioustrack: 'MediaPreviousTrack',
  mediastop: 'MediaStop',
  volumeup: 'VolumeUp',
  volumedown: 'VolumeDown',
  volumemute: 'VolumeMute',
};

/**
 * Returns the recommended default global shortcut for the given platform.
 * Uses Option+Space ('Alt+Space') on macOS and Ctrl+Shift+Space elsewhere.
 */
export function getDefaultAccelerator(platform: NodeJS.Platform = process.platform): string {
  return platform === 'darwin' ? DEFAULT_SHORTCUT_DARWIN : DEFAULT_SHORTCUT_FALLBACK;
}

/**
 * Normalizes human-friendly accelerator aliases (e.g. "Option+Space", "Cmd+Shift+Space")
 * into a canonical Electron accelerator string and validates structure.
 */
export function normalizeAccelerator(rawAccelerator: string): string {
  const trimmed = rawAccelerator.trim();
  if (!trimmed) {
    throw new Error('Accelerator cannot be empty.');
  }

  // Preserve '+' only when used as a literal trailing key token (e.g. "CommandOrControl++").
  const rawTokens = trimmed.endsWith('++')
    ? [...trimmed.slice(0, -2).split('+'), '+']
    : trimmed.split('+');

  if (rawTokens.some((token) => token.trim().length === 0)) {
    throw new Error(`Invalid accelerator "${rawAccelerator}": empty key token.`);
  }

  const modifiers = new Set<string>();
  const keys: string[] = [];

  for (const rawToken of rawTokens) {
    const token = rawToken.trim();
    const lower = token.toLowerCase();

    const mappedModifier = MODIFIER_ALIASES[lower];
    if (mappedModifier) {
      if (modifiers.has(mappedModifier)) {
        throw new Error(`Invalid accelerator "${rawAccelerator}": duplicate modifier "${mappedModifier}".`);
      }
      modifiers.add(mappedModifier);
      continue;
    }

    keys.push(normalizeKeyToken(token, lower));
  }

  if (keys.length === 0) {
    throw new Error(`Invalid accelerator "${rawAccelerator}": must include a non-modifier key.`);
  }

  if (keys.length > 1) {
    throw new Error(`Invalid accelerator "${rawAccelerator}": multiple non-modifier keys are not supported.`);
  }

  const orderedModifiers = MODIFIER_ORDER.filter((mod) => modifiers.has(mod));
  return [...orderedModifiers, keys[0]].join('+');
}

function normalizeKeyToken(token: string, lower: string): string {
  const aliased = KEY_ALIASES[lower];
  if (aliased) {
    return aliased;
  }

  if (/^[a-z]$/i.test(token)) {
    return token.toUpperCase();
  }

  if (/^f([1-9]|1\d|2[0-4])$/i.test(token)) {
    return token.toUpperCase();
  }

  if (/^[0-9]$/.test(token)) {
    return token;
  }

  return token;
}

/**
 * Validates whether an accelerator string can be normalized into a valid Electron accelerator.
 */
export function isValidAccelerator(accelerator: string): boolean {
  try {
    normalizeAccelerator(accelerator);
    return true;
  } catch {
    return false;
  }
}

/**
 * Manages global dictation hotkeys in Electron's main process using `globalShortcut`,
 * supporting both push-to-talk and toggle interaction modes.
 */
export class HotkeyManager extends EventEmitter {
  public override on<K extends keyof HotkeyManagerEvents>(
    event: K,
    listener: (...args: HotkeyManagerEvents[K]) => void,
  ): this;
  public override on(event: string | symbol, listener: (...args: unknown[]) => void): this;
  public override on(event: string | symbol, listener: (...args: unknown[]) => void): this {
    return super.on(event, listener);
  }

  public override once<K extends keyof HotkeyManagerEvents>(
    event: K,
    listener: (...args: HotkeyManagerEvents[K]) => void,
  ): this;
  public override once(event: string | symbol, listener: (...args: unknown[]) => void): this;
  public override once(event: string | symbol, listener: (...args: unknown[]) => void): this {
    return super.once(event, listener);
  }

  public override off<K extends keyof HotkeyManagerEvents>(
    event: K,
    listener: (...args: HotkeyManagerEvents[K]) => void,
  ): this;
  public override off(event: string | symbol, listener: (...args: unknown[]) => void): this;
  public override off(event: string | symbol, listener: (...args: unknown[]) => void): this {
    return super.off(event, listener);
  }

  public override emit<K extends keyof HotkeyManagerEvents>(
    event: K,
    ...args: HotkeyManagerEvents[K]
  ): boolean;
  public override emit(event: string | symbol, ...args: unknown[]): boolean;
  public override emit(event: string | symbol, ...args: unknown[]): boolean {
    return super.emit(event, ...args);
  }
  private readonly adapter: GlobalShortcutAdapter;
  private readonly now: () => number;
  private readonly debounceMs: number;
  private readonly minHoldDurationMs: number;
  private readonly maxDurationMs: number | null;
  private readonly pttRepeatTimeoutMs: number | null;
  private readonly pttSecondPressStops: boolean;

  private readonly callbacks: {
    onStart?: (event: HotkeyStartEvent) => void;
    onStop?: (event: HotkeyStopEvent) => void;
    onCancel?: (event: HotkeyCancelEvent) => void;
    onStateChange?: (event: HotkeyStateChangeEvent) => void;
    onError?: (error: Error) => void;
  };

  private accelerator: string;
  private cancelAccelerator: string | null;
  private mode: HotkeyMode;
  private state: HotkeyState = 'idle';
  private registeredAccelerator: string | null = null;
  private registeredCancelAccelerator: string | null = null;
  private keyReleaseMonitor: KeyReleaseMonitor | null;
  private releaseWatchCleanup: (() => void) | null = null;

  private activeSince: number | null = null;
  private lastTriggerAt = -Infinity;
  private maxDurationTimer: ReturnType<typeof setTimeout> | null = null;
  private pttRepeatTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(options: HotkeyManagerOptions = {}) {
    super();

    this.adapter = options.shortcutAdapter ?? globalShortcut;
    this.now = options.now ?? Date.now;
    this.mode = options.mode ?? 'push-to-talk';
    this.accelerator = normalizeAccelerator(options.accelerator ?? getDefaultAccelerator());
    this.cancelAccelerator =
      options.cancelAccelerator === undefined || options.cancelAccelerator === null
        ? null
        : normalizeAccelerator(options.cancelAccelerator);

    this.debounceMs = Math.max(0, options.debounceMs ?? DEFAULT_DEBOUNCE_MS);
    this.minHoldDurationMs = Math.max(0, options.minHoldDurationMs ?? 0);
    this.maxDurationMs =
      options.maxDurationMs === undefined
        ? DEFAULT_MAX_DURATION_MS
        : options.maxDurationMs && options.maxDurationMs > 0
          ? options.maxDurationMs
          : null;
    this.pttRepeatTimeoutMs =
      options.pttRepeatTimeoutMs && options.pttRepeatTimeoutMs > 0
        ? options.pttRepeatTimeoutMs
        : null;
    this.pttSecondPressStops = options.pttSecondPressStops ?? false;
    this.keyReleaseMonitor = options.keyReleaseMonitor ?? null;

    this.callbacks = {
      onStart: options.onStart,
      onStop: options.onStop,
      onCancel: options.onCancel,
      onStateChange: options.onStateChange,
      onError: options.onError,
    };
  }

  /**
   * Registers the configured (or provided) global shortcut with Electron.
   */
  public register(accelerator?: string): HotkeyRegistrationResult {
    if (this.disposed) {
      return this.failRegistration(accelerator ?? this.accelerator, 'HotkeyManager has been disposed.');
    }

    let normalized: string;
    try {
      normalized = normalizeAccelerator(accelerator ?? this.accelerator);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return this.failRegistration(accelerator ?? this.accelerator, message);
    }

    if (
      this.registeredAccelerator === normalized &&
      this.safeIsRegistered(normalized)
    ) {
      this.accelerator = normalized;
      return { ok: true, accelerator: normalized };
    }

    if (this.registeredAccelerator && this.registeredAccelerator !== normalized) {
      this.unregisterInternal('shortcut-changed');
    }

    try {
      const registered = this.adapter.register(normalized, this.handleShortcutTriggered);
      if (!registered) {
        return this.failRegistration(
          normalized,
          `Failed to register global shortcut "${normalized}". It may be in use by another application.`,
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return this.failRegistration(normalized, message);
    }

    this.accelerator = normalized;
    this.registeredAccelerator = normalized;
    this.emit('registered', { accelerator: normalized });
    return { ok: true, accelerator: normalized };
  }

  /**
   * Unregisters any global shortcuts managed by this instance and cancels any active session.
   */
  public unregister(): void {
    if (this.disposed && !this.registeredAccelerator && !this.registeredCancelAccelerator) {
      return;
    }
    this.unregisterInternal('shortcut-changed');
  }

  /**
   * Updates the primary shortcut. If already registered, atomically switches to the new
   * shortcut and rolls back to the previous shortcut if registration fails.
   */
  public setAccelerator(accelerator: string): HotkeyRegistrationResult {
    if (this.disposed) {
      return this.failRegistration(accelerator, 'HotkeyManager has been disposed.');
    }

    let normalized: string;
    try {
      normalized = normalizeAccelerator(accelerator);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return this.failRegistration(accelerator, message);
    }

    if (normalized === this.accelerator && (!this.registeredAccelerator || this.safeIsRegistered(normalized))) {
      return { ok: true, accelerator: normalized };
    }

    const previousAccelerator = this.accelerator;
    const wasRegistered = this.registeredAccelerator !== null;

    if (!wasRegistered) {
      if (this.state === 'active') {
        this.cancel('shortcut-changed');
      }
      this.accelerator = normalized;
      return { ok: true, accelerator: normalized };
    }

    this.unregisterInternal('shortcut-changed');
    const result = this.register(normalized);
    if (!result.ok) {
      // Roll back to previous shortcut so the user is not left without a hotkey.
      this.accelerator = previousAccelerator;
      this.register(previousAccelerator);
    }
    return result;
  }

  /**
   * Changes the hotkey mode ('push-to-talk' or 'toggle').
   * Cancels any active session to keep state transitions unambiguous.
   */
  public setMode(mode: HotkeyMode): void {
    if (this.disposed || this.mode === mode) {
      return;
    }

    if (this.state === 'active') {
      this.cancel('mode-changed');
    }

    this.mode = mode;
  }

  /**
   * Attaches or replaces a native key-release monitor for push-to-talk key-up detection.
   */
  public setKeyReleaseMonitor(monitor: KeyReleaseMonitor | null): void {
    if (this.disposed) {
      return;
    }

    this.cleanupReleaseWatch();
    this.keyReleaseMonitor = monitor;

    if (this.state === 'active' && this.mode === 'push-to-talk' && monitor) {
      this.attachReleaseWatch();
    }
  }

  /**
   * Programmatically triggers the shortcut press handler (useful for tests or UI triggers).
   */
  public trigger(): void {
    this.handleShortcutTriggered();
  }

  /**
   * Signals physical key release for push-to-talk mode.
   * No-op in toggle mode or when idle.
   */
  public release(): boolean {
    if (this.disposed || this.state !== 'active' || this.mode !== 'push-to-talk') {
      return false;
    }

    const timestamp = this.now();
    const durationMs = this.computeDuration(timestamp);

    if (this.minHoldDurationMs > 0 && durationMs < this.minHoldDurationMs) {
      return this.transitionToIdle('cancel', 'too-short', timestamp);
    }

    return this.transitionToIdle('stop', 'release', timestamp);
  }

  /**
   * Alias for `release()`, intended for native key-up monitor callbacks or IPC handlers.
   */
  public notifyKeyUp(): boolean {
    return this.release();
  }

  /**
   * Manually stops an active session (works in both push-to-talk and toggle modes).
   */
  public stop(reason: HotkeyStopReason = 'manual'): boolean {
    if (this.disposed || this.state !== 'active') {
      return false;
    }

    return this.transitionToIdle('stop', reason, this.now());
  }

  /**
   * Cancels an active session (works in both push-to-talk and toggle modes).
   */
  public cancel(reason: HotkeyCancelReason = 'cancel'): boolean {
    if (this.state !== 'active') {
      return false;
    }

    return this.transitionToIdle('cancel', reason, this.now());
  }

  public getMode(): HotkeyMode {
    return this.mode;
  }

  public getAccelerator(): string {
    return this.accelerator;
  }

  public getState(): HotkeyState {
    return this.state;
  }

  public isActive(): boolean {
    return this.state === 'active';
  }

  public isRegistered(): boolean {
    return (
      this.registeredAccelerator !== null &&
      this.safeIsRegistered(this.registeredAccelerator)
    );
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public getStatus(): HotkeyStatus {
    const now = this.now();
    return {
      state: this.state,
      mode: this.mode,
      accelerator: this.accelerator,
      cancelAccelerator: this.cancelAccelerator,
      isRegistered: this.isRegistered(),
      isDisposed: this.disposed,
      activeSince: this.activeSince,
      durationMs: this.state === 'active' ? this.computeDuration(now) : 0,
    };
  }

  /**
   * Stops any active session, unregisters all shortcuts, clears timers, and removes listeners.
   */
  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.unregisterInternal('dispose');
    this.removeAllListeners();
  }

  private readonly handleShortcutTriggered = (): void => {
    if (this.disposed) {
      return;
    }

    const timestamp = this.now();

    if (this.mode === 'toggle') {
      if (this.isDebounced(timestamp)) {
        return;
      }

      if (this.state === 'idle') {
        this.transitionToActive(timestamp);
      } else {
        this.lastTriggerAt = timestamp;
        this.transitionToIdle('stop', 'toggle', timestamp);
      }
      return;
    }

    // Push-to-talk mode
    if (this.state === 'idle') {
      if (this.isDebounced(timestamp)) {
        return;
      }
      this.transitionToActive(timestamp);
      return;
    }

    // Already active in push-to-talk mode:
    // Refresh repeat watchdog if configured (handles OS key-repeat while held).
    if (this.pttRepeatTimeoutMs !== null) {
      this.armRepeatTimer();
      return;
    }

    // Optional fallback for environments without key-up detection or key-repeat.
    if (this.pttSecondPressStops && !this.isDebounced(timestamp)) {
      this.lastTriggerAt = timestamp;
      this.transitionToIdle('stop', 'second-press', timestamp);
    }
  };

  private readonly handleCancelShortcutTriggered = (): void => {
    if (this.disposed || this.state !== 'active') {
      return;
    }
    this.transitionToIdle('cancel', 'escape', this.now());
  };

  private isDebounced(timestamp: number): boolean {
    if (this.debounceMs <= 0) {
      return false;
    }
    return timestamp - this.lastTriggerAt < this.debounceMs;
  }

  private transitionToActive(timestamp: number): void {
    const previousState = this.state;
    this.state = 'active';
    this.activeSince = timestamp;
    this.lastTriggerAt = timestamp;

    this.armMaxDurationTimer();
    if (this.mode === 'push-to-talk') {
      if (this.pttRepeatTimeoutMs !== null) {
        this.armRepeatTimer();
      }
      this.attachReleaseWatch();
    }
    this.registerCancelShortcut();

    const startEvent: HotkeyStartEvent = {
      mode: this.mode,
      accelerator: this.accelerator,
      timestamp,
    };
    const stateEvent: HotkeyStateChangeEvent = {
      state: 'active',
      previousState,
      mode: this.mode,
      accelerator: this.accelerator,
      timestamp,
    };

    this.callbacks.onStart?.(startEvent);
    this.emit('start', startEvent);
    this.callbacks.onStateChange?.(stateEvent);
    this.emit('state-change', stateEvent);
  }

  private transitionToIdle(
    outcome: 'stop',
    reason: HotkeyStopReason,
    timestamp: number,
  ): boolean;
  private transitionToIdle(
    outcome: 'cancel',
    reason: HotkeyCancelReason,
    timestamp: number,
  ): boolean;
  private transitionToIdle(
    outcome: 'stop' | 'cancel',
    reason: HotkeyTransitionReason,
    timestamp: number,
  ): boolean {
    if (this.state !== 'active') {
      return false;
    }

    const previousState = this.state;
    const durationMs = this.computeDuration(timestamp);

    this.state = 'idle';
    this.activeSince = null;

    this.clearTimers();
    this.cleanupReleaseWatch();
    this.unregisterCancelShortcut();

    const stateEvent: HotkeyStateChangeEvent = {
      state: 'idle',
      previousState,
      mode: this.mode,
      accelerator: this.accelerator,
      timestamp,
      reason,
    };

    if (outcome === 'stop') {
      const stopEvent: HotkeyStopEvent = {
        mode: this.mode,
        accelerator: this.accelerator,
        timestamp,
        durationMs,
        reason: reason as HotkeyStopReason,
      };
      this.callbacks.onStop?.(stopEvent);
      this.emit('stop', stopEvent);
    } else {
      const cancelEvent: HotkeyCancelEvent = {
        mode: this.mode,
        accelerator: this.accelerator,
        timestamp,
        durationMs,
        reason: reason as HotkeyCancelReason,
      };
      this.callbacks.onCancel?.(cancelEvent);
      this.emit('cancel', cancelEvent);
    }

    this.callbacks.onStateChange?.(stateEvent);
    this.emit('state-change', stateEvent);
    return true;
  }

  private computeDuration(timestamp: number): number {
    if (this.activeSince === null) {
      return 0;
    }
    return Math.max(0, timestamp - this.activeSince);
  }

  private armMaxDurationTimer(): void {
    if (this.maxDurationTimer !== null) {
      clearTimeout(this.maxDurationTimer);
      this.maxDurationTimer = null;
    }

    if (this.maxDurationMs === null) {
      return;
    }

    this.maxDurationTimer = setTimeout(() => {
      this.maxDurationTimer = null;
      if (!this.disposed && this.state === 'active') {
        this.transitionToIdle('stop', 'timeout', this.now());
      }
    }, this.maxDurationMs);
  }

  private armRepeatTimer(): void {
    if (this.pttRepeatTimer !== null) {
      clearTimeout(this.pttRepeatTimer);
      this.pttRepeatTimer = null;
    }

    if (this.pttRepeatTimeoutMs === null) {
      return;
    }

    this.pttRepeatTimer = setTimeout(() => {
      this.pttRepeatTimer = null;
      if (!this.disposed && this.state === 'active' && this.mode === 'push-to-talk') {
        const timestamp = this.now();
        const durationMs = this.computeDuration(timestamp);
        if (this.minHoldDurationMs > 0 && durationMs < this.minHoldDurationMs) {
          this.transitionToIdle('cancel', 'too-short', timestamp);
        } else {
          this.transitionToIdle('stop', 'repeat-timeout', timestamp);
        }
      }
    }, this.pttRepeatTimeoutMs);
  }

  private clearTimers(): void {
    if (this.maxDurationTimer !== null) {
      clearTimeout(this.maxDurationTimer);
      this.maxDurationTimer = null;
    }
    if (this.pttRepeatTimer !== null) {
      clearTimeout(this.pttRepeatTimer);
      this.pttRepeatTimer = null;
    }
  }

  private attachReleaseWatch(): void {
    this.cleanupReleaseWatch();
    if (!this.keyReleaseMonitor) {
      return;
    }

    try {
      const cleanup = this.keyReleaseMonitor.watchRelease(this.accelerator, () => {
        this.release();
      });
      if (typeof cleanup === 'function') {
        this.releaseWatchCleanup = cleanup;
      }
    } catch (err) {
      this.reportError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private cleanupReleaseWatch(): void {
    if (!this.releaseWatchCleanup) {
      return;
    }
    const cleanup = this.releaseWatchCleanup;
    this.releaseWatchCleanup = null;
    try {
      cleanup();
    } catch (err) {
      this.reportError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private registerCancelShortcut(): void {
    if (!this.cancelAccelerator || this.cancelAccelerator === this.accelerator) {
      return;
    }
    if (this.registeredCancelAccelerator) {
      return;
    }

    try {
      const ok = this.adapter.register(
        this.cancelAccelerator,
        this.handleCancelShortcutTriggered,
      );
      if (ok) {
        this.registeredCancelAccelerator = this.cancelAccelerator;
      }
    } catch (err) {
      this.reportError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private unregisterCancelShortcut(): void {
    if (!this.registeredCancelAccelerator) {
      return;
    }
    const cancelAccel = this.registeredCancelAccelerator;
    this.registeredCancelAccelerator = null;
    try {
      this.adapter.unregister(cancelAccel);
    } catch (err) {
      this.reportError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private unregisterInternal(cancelReason: HotkeyCancelReason): void {
    if (this.state === 'active') {
      this.transitionToIdle('cancel', cancelReason, this.now());
    } else {
      this.clearTimers();
      this.cleanupReleaseWatch();
      this.unregisterCancelShortcut();
    }

    if (!this.registeredAccelerator) {
      return;
    }

    const previous = this.registeredAccelerator;
    this.registeredAccelerator = null;
    try {
      this.adapter.unregister(previous);
    } catch (err) {
      this.reportError(err instanceof Error ? err : new Error(String(err)));
    }
    this.emit('unregistered', { accelerator: previous });
  }

  private safeIsRegistered(accelerator: string): boolean {
    try {
      return this.adapter.isRegistered(accelerator);
    } catch {
      return false;
    }
  }

  private failRegistration(accelerator: string, message: string): HotkeyRegistrationResult {
    this.reportError(new Error(message));
    return { ok: false, accelerator, error: message };
  }

  private reportError(error: Error): void {
    this.callbacks.onError?.(error);
    // Avoid Node's uncaught EventEmitter 'error' throw when no listener is attached.
    if (this.listenerCount('error') > 0) {
      this.emit('error', error);
    }
  }
}

export default HotkeyManager;
