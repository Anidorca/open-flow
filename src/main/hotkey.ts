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
  secondaryAccelerators?: string[];
  cancelAccelerator: string | null;
  isRegistered: boolean;
  isNativeOnly?: boolean;
  isDisposed: boolean;
  activeSince: number | null;
  durationMs: number;
}

export interface HotkeyManagerOptions {
  /** Initial Electron accelerator or native trigger (e.g. 'Alt+Space', 'Ctrl+Alt', 'RightAlt', 'Fn', 'Mouse4'). */
  accelerator?: string;
  /**
   * Optional additional triggers (e.g. MX Mouse side button 'Mouse4' alongside a keyboard shortcut)
   * that share the exact same debounce, push-to-talk, toggle, and timeout state machine.
   */
  secondaryAccelerators?: string[];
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
  /**
   * When true, skip registering accelerators with Electron's `globalShortcut` because
   * the native input helper (`NativeInputHelper`) owns press/release detection.
   * Defaults to false (only native-only triggers skip `globalShortcut`).
   */
  useNativeInput?: boolean;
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
  fn: 'Fn',
  globe: 'Fn',
  function: 'Fn',
};

const MODIFIER_ORDER = ['CommandOrControl', 'Control', 'Alt', 'AltGr', 'Shift', 'Super', 'Fn'];

const CANONICAL_MODIFIER_SET = new Set<string>(['Command', ...MODIFIER_ORDER]);

/**
 * Triggers that require the native macOS input helper (`openflow-input-helper`) because
 * Electron's `globalShortcut` rejects standalone modifiers, mouse buttons, side-specific
 * modifiers, `Fn`, and `CapsLock`.
 */
const NATIVE_TRIGGER_KEY_ALIASES: Record<string, string> = {
  rightalt: 'RightAlt',
  rightopt: 'RightAlt',
  rightoption: 'RightAlt',
  ralt: 'RightAlt',
  ropt: 'RightAlt',
  altright: 'RightAlt',
  leftalt: 'LeftAlt',
  leftopt: 'LeftAlt',
  leftoption: 'LeftAlt',
  lalt: 'LeftAlt',
  lopt: 'LeftAlt',
  altleft: 'LeftAlt',
  rightctrl: 'RightControl',
  rightcontrol: 'RightControl',
  rctrl: 'RightControl',
  controlright: 'RightControl',
  leftctrl: 'LeftControl',
  leftcontrol: 'LeftControl',
  lctrl: 'LeftControl',
  controlleft: 'LeftControl',
  rightcmd: 'RightCommand',
  rightcommand: 'RightCommand',
  rcmd: 'RightCommand',
  metaright: 'RightCommand',
  commandright: 'RightCommand',
  leftcmd: 'LeftCommand',
  leftcommand: 'LeftCommand',
  lcmd: 'LeftCommand',
  metaleft: 'LeftCommand',
  commandleft: 'LeftCommand',
  rightshift: 'RightShift',
  rshift: 'RightShift',
  shiftright: 'RightShift',
  leftshift: 'LeftShift',
  lshift: 'LeftShift',
  shiftleft: 'LeftShift',
  capslock: 'CapsLock',
  mousemiddle: 'MouseMiddle',
  mouse3: 'MouseMiddle',
  middlemouse: 'MouseMiddle',
  middleclick: 'MouseMiddle',
  mouse4: 'Mouse4',
  mouseback: 'Mouse4',
  sideback: 'Mouse4',
  mouse5: 'Mouse5',
  mouseforward: 'Mouse5',
  sideforward: 'Mouse5',
  mouse6: 'Mouse6',
  mousethumb: 'Mouse6',
  thumbbutton: 'Mouse6',
  mouse7: 'Mouse7',
  mouse8: 'Mouse8',
  mouse9: 'Mouse9',
  mouse10: 'Mouse10',
  mouse11: 'Mouse11',
  mouse12: 'Mouse12',
  mouse13: 'Mouse13',
  mouse14: 'Mouse14',
  mouse15: 'Mouse15',
  mouse16: 'Mouse16',
};

const NATIVE_ONLY_CANONICAL_TOKENS = new Set<string>([
  'Fn',
  ...Object.values(NATIVE_TRIGGER_KEY_ALIASES),
]);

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
  capslock: 'CapsLock',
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
 * as well as native MX Keys & MX Mouse triggers ("Fn", "RightOption", "Ctrl+Alt",
 * "CapsLock", "Mouse4", "Mouse5", "MouseMiddle", "Mouse6", "Mouse7") into a canonical
 * trigger string and validates structure.
 */
export function normalizeAccelerator(rawAccelerator: string): string {
  const trimmed = rawAccelerator.trim();
  if (!trimmed) {
    throw new Error('Accelerator cannot be empty.');
  }

  // Support Double<Key> native hands-free triggers (e.g. "DoubleControl", "DoubleFn",
  // "DoubleAlt", "DoubleRightAlt", "DoubleCommand", "DoubleShift", "DoubleSpace",
  // "DoubleMouse4".."DoubleMouse16", "DoubleMouseMiddle").
  if (/^double[\s+_-]*$/i.test(trimmed)) {
    throw new Error(
      `Invalid accelerator "${rawAccelerator}": double-press trigger must target a single key or mouse button.`,
    );
  }
  const doubleMatch = /^double(?:[\s+_-]+)?(.+)$/i.exec(trimmed);
  if (doubleMatch) {
    const innerRaw = doubleMatch[1]!.trim();
    if (!innerRaw || /^double/i.test(innerRaw) || innerRaw.includes('+')) {
      throw new Error(
        `Invalid accelerator "${rawAccelerator}": double-press trigger must target a single key or mouse button.`,
      );
    }
    const innerNormalized = normalizeAccelerator(innerRaw);
    if (innerNormalized.includes('+') || innerNormalized.startsWith('Double')) {
      throw new Error(
        `Invalid accelerator "${rawAccelerator}": double-press trigger must target a single key or mouse button.`,
      );
    }
    return `Double${innerNormalized}`;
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
    // Allow any standalone modifier ('Control', 'Alt', 'Command', 'Shift', 'Fn', etc.)
    // and multi-modifier chords (e.g. 'Ctrl+Alt' / 'Control+Alt') as native triggers.
    if (modifiers.size === 1) {
      const only = Array.from(modifiers)[0]!;
      return only === 'CommandOrControl' ? 'Command' : only;
    }
    if (modifiers.size >= 2) {
      return MODIFIER_ORDER.filter((mod) => modifiers.has(mod)).join('+');
    }
    throw new Error(`Invalid accelerator "${rawAccelerator}": must include a non-modifier key.`);
  }

  if (keys.length > 1) {
    throw new Error(`Invalid accelerator "${rawAccelerator}": multiple non-modifier keys are not supported.`);
  }

  const orderedModifiers = MODIFIER_ORDER.filter((mod) => modifiers.has(mod));
  return [...orderedModifiers, keys[0]].join('+');
}

function normalizeKeyToken(token: string, lower: string): string {
  const nativeAliased = NATIVE_TRIGGER_KEY_ALIASES[lower];
  if (nativeAliased) {
    return nativeAliased;
  }

  const aliased = KEY_ALIASES[lower];
  if (aliased) {
    return aliased;
  }

  const mouseMatch = /^mouse([4-9]|[1-9]\d+)$/i.exec(token);
  if (mouseMatch) {
    return `Mouse${mouseMatch[1]}`;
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
 * Returns `true` when the trigger cannot be registered via Electron's `globalShortcut`
 * (e.g. `Fn`, `RightAlt`, `RightOption`, `Ctrl+Alt`, `Control+Alt`, `CapsLock`,
 * `Mouse4`, `Mouse5`, `MouseMiddle`, `Mouse6`, `Mouse7`) and must be handled by
 * the native macOS input helper instead.
 */
export function isNativeOnlyTrigger(accelerator: string): boolean {
  if (typeof accelerator !== 'string' || !accelerator.trim()) {
    return false;
  }

  let normalized: string;
  try {
    normalized = normalizeAccelerator(accelerator);
  } catch {
    return false;
  }

  if (normalized.startsWith('Double')) {
    return true;
  }

  const tokens = normalized.endsWith('++')
    ? [...normalized.slice(0, -2).split('+'), '+']
    : normalized.split('+');

  if (tokens.length === 0) {
    return false;
  }

  if (
    tokens.some(
      (token) => NATIVE_ONLY_CANONICAL_TOKENS.has(token) || /^Mouse([4-9]|[1-9]\d+)$/.test(token),
    )
  ) {
    return true;
  }

  if (tokens.every((token) => CANONICAL_MODIFIER_SET.has(token))) {
    return true;
  }

  return false;
}

/**
 * Returns the base key/button name for a `Double<Key>` trigger (e.g. `'DoubleControl'` -> `'Control'`),
 * or `null` if the trigger is not a double-press trigger.
 */
export function getDoubleTriggerBase(accelerator: string): string | null {
  if (typeof accelerator !== 'string' || !accelerator.trim()) {
    return null;
  }
  try {
    const normalized = normalizeAccelerator(accelerator);
    if (normalized.startsWith('Double') && normalized.length > 6) {
      return normalized.slice(6);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Returns `true` when the trigger is a single mouse button (`MouseMiddle`, `Mouse4`..`Mouse16`).
 */
export function isMouseTrigger(accelerator: string): boolean {
  if (typeof accelerator !== 'string' || !accelerator.trim()) {
    return false;
  }
  try {
    const normalized = normalizeAccelerator(accelerator);
    return normalized === 'MouseMiddle' || /^Mouse([4-9]|[1-9]\d+)$/.test(normalized);
  } catch {
    return false;
  }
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
  private secondaryAccelerators: string[];
  private cancelAccelerator: string | null;
  private mode: HotkeyMode;
  private state: HotkeyState = 'idle';
  private registeredAccelerator: string | null = null;
  private registeredSecondaryAccelerators: string[] = [];
  private useNativeInput: boolean;
  private nativeRegistered = false;
  private registeredCancelAccelerator: string | null = null;
  private keyReleaseMonitor: KeyReleaseMonitor | null;
  private releaseWatchCleanup: (() => void) | null = null;

  private activeSince: number | null = null;
  private activeTriggerAccelerator: string | null = null;
  private activeNativeTrigger: string | null = null;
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
    this.useNativeInput = Boolean(options.useNativeInput);

    this.callbacks = {
      onStart: options.onStart,
      onStop: options.onStop,
      onCancel: options.onCancel,
      onStateChange: options.onStateChange,
      onError: options.onError,
    };

    this.secondaryAccelerators = this.normalizeSecondaryList(options.secondaryAccelerators);
  }

  /**
   * Registers the configured (or provided) global shortcut with Electron.
   * Native-only triggers (e.g. `Fn`, `RightAlt`, `Ctrl+Alt`, `CapsLock`, `Mouse4`)
   * are marked registered without calling Electron's `globalShortcut`.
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

    const skipAdapter = this.shouldSkipAdapterFor(normalized);

    if (
      this.registeredAccelerator === normalized &&
      ((skipAdapter && this.nativeRegistered) ||
        (!skipAdapter && !this.nativeRegistered && this.safeIsRegistered(normalized)))
    ) {
      this.accelerator = normalized;
      this.syncSecondaryAdapterRegistrations();
      return { ok: true, accelerator: normalized };
    }

    if (
      this.registeredAccelerator &&
      (this.registeredAccelerator !== normalized || this.nativeRegistered !== skipAdapter)
    ) {
      this.unregisterInternal('shortcut-changed');
    }

    if (!skipAdapter) {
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
    }

    this.accelerator = normalized;
    this.registeredAccelerator = normalized;
    this.nativeRegistered = skipAdapter;
    this.syncSecondaryAdapterRegistrations();
    this.emit('registered', { accelerator: normalized });
    return { ok: true, accelerator: normalized };
  }

  /**
   * Unregisters any global shortcuts managed by this instance and cancels any active session.
   */
  public unregister(): void {
    if (
      this.disposed &&
      !this.registeredAccelerator &&
      !this.registeredCancelAccelerator &&
      this.registeredSecondaryAccelerators.length === 0
    ) {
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

    if (normalized === this.accelerator && (!this.registeredAccelerator || this.isRegistered())) {
      return { ok: true, accelerator: normalized };
    }

    const previousAccelerator = this.accelerator;
    const wasRegistered = this.registeredAccelerator !== null;

    if (!wasRegistered) {
      if (this.state === 'active') {
        this.cancel('shortcut-changed');
      }
      this.accelerator = normalized;
      this.secondaryAccelerators = this.secondaryAccelerators.filter((item) => item !== normalized);
      return { ok: true, accelerator: normalized };
    }

    this.unregisterInternal('shortcut-changed');
    const result = this.register(normalized);
    if (!result.ok) {
      // Roll back to previous shortcut so the user is not left without a hotkey.
      this.accelerator = previousAccelerator;
      this.register(previousAccelerator);
    } else {
      this.secondaryAccelerators = this.secondaryAccelerators.filter((item) => item !== normalized);
    }
    return result;
  }

  /**
   * Updates optional secondary triggers (e.g. MX Mouse side button `Mouse4` alongside a keyboard hotkey).
   */
  public setSecondaryAccelerators(accelerators: readonly string[]): string[] {
    if (this.disposed) {
      return [];
    }
    this.secondaryAccelerators = this.normalizeSecondaryList(accelerators);
    if (this.registeredAccelerator !== null) {
      this.syncSecondaryAdapterRegistrations();
    }
    return [...this.secondaryAccelerators];
  }

  public getSecondaryAccelerators(): string[] {
    return [...this.secondaryAccelerators];
  }

  public getAllAccelerators(): string[] {
    return [this.accelerator, ...this.secondaryAccelerators];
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
   * Handles a native trigger press (`down`) from `NativeInputHelper` (MX Keys modifiers,
   * MX Mouse side buttons, or standard keyboard shortcuts).
   * Returns `true` if the trigger matched this manager and drove a state transition or upgrade.
   */
  public handleNativeTriggerDown(trigger: string): boolean {
    if (this.disposed || typeof trigger !== 'string' || !trigger.trim()) {
      return false;
    }

    let normalized: string;
    try {
      normalized = normalizeAccelerator(trigger);
    } catch {
      return false;
    }

    if (
      this.state === 'active' &&
      this.cancelAccelerator !== null &&
      normalized === this.cancelAccelerator
    ) {
      return this.transitionToIdle('cancel', 'escape', this.now());
    }

    if (!this.matchesManagedTrigger(normalized)) {
      return false;
    }

    const timestamp = this.now();

    if (this.mode === 'toggle') {
      if (this.isDebounced(timestamp)) {
        return false;
      }

      if (this.state === 'idle') {
        this.transitionToActive(timestamp, normalized, true);
        return true;
      }

      this.lastTriggerAt = timestamp;
      return this.transitionToIdle('stop', 'toggle', timestamp);
    }

    // Push-to-talk mode
    if (this.state === 'idle') {
      if (this.isDebounced(timestamp)) {
        return false;
      }
      this.transitionToActive(timestamp, normalized, true);
      return true;
    }

    // Already active in push-to-talk mode: if started by Electron's globalShortcut just moments ago,
    // upgrade this session to native key-up tracking and cancel any repeat-watchdog timer.
    if (this.activeNativeTrigger === null) {
      this.activeNativeTrigger = normalized;
      if (this.pttRepeatTimer !== null) {
        clearTimeout(this.pttRepeatTimer);
        this.pttRepeatTimer = null;
      }
      return true;
    }

    return false;
  }

  /**
   * Handles a native trigger release (`up`) from `NativeInputHelper`.
   * Stops (or cancels if shorter than `minHoldDurationMs`) an active push-to-talk session.
   * No-op in toggle mode or when idle.
   */
  public handleNativeTriggerUp(trigger: string): boolean {
    if (
      this.disposed ||
      this.state !== 'active' ||
      this.mode !== 'push-to-talk' ||
      typeof trigger !== 'string' ||
      !trigger.trim()
    ) {
      return false;
    }

    let normalized: string;
    try {
      normalized = normalizeAccelerator(trigger);
    } catch {
      return false;
    }

    if (!this.matchesManagedTrigger(normalized)) {
      return false;
    }

    // If a specific native trigger owns the active session, ignore unrelated trigger releases.
    if (this.activeNativeTrigger !== null && this.activeNativeTrigger !== normalized) {
      return false;
    }

    return this.release();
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
   * Toggles whether this manager delegates standard accelerators to `NativeInputHelper`
   * instead of Electron's `globalShortcut`, updating adapter registrations cleanly
   * without cancelling an active dictation session.
   */
  public setUseNativeInput(enabled: boolean): HotkeyRegistrationResult {
    if (this.disposed) {
      return this.failRegistration(this.accelerator, 'HotkeyManager has been disposed.');
    }

    const nextEnabled = Boolean(enabled);
    this.useNativeInput = nextEnabled;

    if (this.registeredAccelerator === null) {
      return { ok: true, accelerator: this.accelerator };
    }

    const activeAccel = this.registeredAccelerator;
    const shouldSkip = this.shouldSkipAdapterFor(activeAccel);

    if (shouldSkip && !this.nativeRegistered) {
      this.nativeRegistered = true;
      try {
        this.adapter.unregister(activeAccel);
      } catch (err) {
        this.reportError(err instanceof Error ? err : new Error(String(err)));
      }
    } else if (!shouldSkip && (this.nativeRegistered || !this.safeIsRegistered(activeAccel))) {
      try {
        const registered = this.adapter.register(activeAccel, this.handleShortcutTriggered);
        if (!registered) {
          return this.failRegistration(
            activeAccel,
            `Failed to register global shortcut "${activeAccel}". It may be in use by another application.`,
          );
        }
        this.nativeRegistered = false;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return this.failRegistration(activeAccel, message);
      }
    }

    this.syncSecondaryAdapterRegistrations();
    return { ok: true, accelerator: activeAccel };
  }

  /**
   * Cancels an active session (works in both push-to-talk and toggle modes).
   */
  public cancel(reason: HotkeyCancelReason = 'cancel'): boolean {
    if (this.state !== 'active') {
      // Defensive cleanup so temporary cancel shortcuts (e.g. Escape) never stay registered.
      this.clearTimers();
      this.cleanupReleaseWatch();
      this.unregisterCancelShortcut();
      return false;
    }

    return this.transitionToIdle('cancel', reason, this.now());
  }

  /**
   * Silently resets this manager back to `idle`, clearing all timers and unregistering
   * the temporary cancel shortcut (`Escape`) without invoking `onStop`/`onCancel` callbacks.
   * Safe to call from main-process stop/cancel/error handlers to prevent state desync.
   */
  public resetToIdle(): boolean {
    this.clearTimers();
    this.cleanupReleaseWatch();
    this.unregisterCancelShortcut();

    if (this.state !== 'active') {
      return false;
    }

    const previousState = this.state;
    const timestamp = this.now();
    const effectiveAccelerator = this.activeTriggerAccelerator ?? this.accelerator;

    this.state = 'idle';
    this.activeSince = null;
    this.activeTriggerAccelerator = null;
    this.activeNativeTrigger = null;
    this.lastTriggerAt = timestamp;

    const stateEvent: HotkeyStateChangeEvent = {
      state: 'idle',
      previousState,
      mode: this.mode,
      accelerator: effectiveAccelerator,
      timestamp,
      reason: 'manual',
    };
    this.callbacks.onStateChange?.(stateEvent);
    this.emit('state-change', stateEvent);
    return true;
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
    if (this.registeredAccelerator === null) {
      return false;
    }
    if (this.nativeRegistered) {
      return true;
    }
    return this.safeIsRegistered(this.registeredAccelerator);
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
      secondaryAccelerators: [...this.secondaryAccelerators],
      cancelAccelerator: this.cancelAccelerator,
      isRegistered: this.isRegistered(),
      isNativeOnly: isNativeOnlyTrigger(this.accelerator),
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
    this.handleShortcutTriggeredFor(this.accelerator);
  };

  private handleShortcutTriggeredFor(triggerAccelerator: string): void {
    if (this.disposed) {
      return;
    }

    const timestamp = this.now();

    if (this.mode === 'toggle') {
      if (this.isDebounced(timestamp)) {
        return;
      }

      if (this.state === 'idle') {
        this.transitionToActive(timestamp, triggerAccelerator, false);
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
      this.transitionToActive(timestamp, triggerAccelerator, false);
      return;
    }

    // If driven by native key-up tracking, ignore globalShortcut repeats so we never arm repeat timeout.
    if (this.activeNativeTrigger !== null) {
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
  }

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

  private transitionToActive(
    timestamp: number,
    triggerAccelerator: string = this.accelerator,
    isNativeSource = false,
  ): void {
    const previousState = this.state;
    this.state = 'active';
    this.activeSince = timestamp;
    this.activeTriggerAccelerator = triggerAccelerator;
    this.activeNativeTrigger = isNativeSource ? triggerAccelerator : null;
    this.lastTriggerAt = timestamp;

    this.armMaxDurationTimer();
    if (this.mode === 'push-to-talk' && !isNativeSource) {
      if (this.pttRepeatTimeoutMs !== null) {
        this.armRepeatTimer();
      }
      this.attachReleaseWatch();
    }
    this.registerCancelShortcut();

    const effectiveAccelerator = this.activeTriggerAccelerator ?? this.accelerator;

    const startEvent: HotkeyStartEvent = {
      mode: this.mode,
      accelerator: effectiveAccelerator,
      timestamp,
    };
    const stateEvent: HotkeyStateChangeEvent = {
      state: 'active',
      previousState,
      mode: this.mode,
      accelerator: effectiveAccelerator,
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
    const effectiveAccelerator = this.activeTriggerAccelerator ?? this.accelerator;

    this.state = 'idle';
    this.activeSince = null;
    this.activeTriggerAccelerator = null;
    this.activeNativeTrigger = null;
    this.lastTriggerAt = timestamp;

    this.clearTimers();
    this.cleanupReleaseWatch();
    this.unregisterCancelShortcut();

    const stateEvent: HotkeyStateChangeEvent = {
      state: 'idle',
      previousState,
      mode: this.mode,
      accelerator: effectiveAccelerator,
      timestamp,
      reason,
    };

    if (outcome === 'stop') {
      const stopEvent: HotkeyStopEvent = {
        mode: this.mode,
        accelerator: effectiveAccelerator,
        timestamp,
        durationMs,
        reason: reason as HotkeyStopReason,
      };
      this.callbacks.onStop?.(stopEvent);
      this.emit('stop', stopEvent);
    } else {
      const cancelEvent: HotkeyCancelEvent = {
        mode: this.mode,
        accelerator: effectiveAccelerator,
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
    if (
      !this.cancelAccelerator ||
      this.cancelAccelerator === this.accelerator ||
      this.secondaryAccelerators.includes(this.cancelAccelerator) ||
      isNativeOnlyTrigger(this.cancelAccelerator)
    ) {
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

    this.unregisterSecondaryAdapterRegistrations();

    if (!this.registeredAccelerator) {
      return;
    }

    const previous = this.registeredAccelerator;
    const wasNative = this.nativeRegistered;
    this.registeredAccelerator = null;
    this.nativeRegistered = false;

    if (!wasNative) {
      try {
        this.adapter.unregister(previous);
      } catch (err) {
        this.reportError(err instanceof Error ? err : new Error(String(err)));
      }
    }
    this.emit('unregistered', { accelerator: previous });
  }

  private normalizeSecondaryList(rawList: readonly string[] | undefined): string[] {
    if (!Array.isArray(rawList)) {
      return [];
    }
    const seen = new Set<string>([this.accelerator]);
    const normalizedList: string[] = [];
    for (const raw of rawList) {
      if (typeof raw !== 'string' || !raw.trim()) {
        continue;
      }
      try {
        const normalized = normalizeAccelerator(raw);
        if (!seen.has(normalized)) {
          seen.add(normalized);
          normalizedList.push(normalized);
        }
      } catch (err) {
        this.reportError(err instanceof Error ? err : new Error(String(err)));
      }
    }
    return normalizedList;
  }

  private matchesManagedTrigger(normalizedTrigger: string): boolean {
    return (
      normalizedTrigger === this.accelerator ||
      this.secondaryAccelerators.includes(normalizedTrigger)
    );
  }

  private shouldSkipAdapterFor(accelerator: string): boolean {
    return this.useNativeInput || isNativeOnlyTrigger(accelerator);
  }

  private syncSecondaryAdapterRegistrations(): void {
    const desired = this.secondaryAccelerators.filter(
      (accel) => accel !== this.accelerator && !this.shouldSkipAdapterFor(accel),
    );
    const desiredSet = new Set<string>(desired);

    for (const existing of [...this.registeredSecondaryAccelerators]) {
      if (!desiredSet.has(existing)) {
        try {
          this.adapter.unregister(existing);
        } catch (err) {
          this.reportError(err instanceof Error ? err : new Error(String(err)));
        }
        this.registeredSecondaryAccelerators = this.registeredSecondaryAccelerators.filter(
          (item) => item !== existing,
        );
      }
    }

    for (const accel of desired) {
      if (this.registeredSecondaryAccelerators.includes(accel) && this.safeIsRegistered(accel)) {
        continue;
      }
      try {
        const ok = this.adapter.register(accel, () => {
          this.handleShortcutTriggeredFor(accel);
        });
        if (ok && !this.registeredSecondaryAccelerators.includes(accel)) {
          this.registeredSecondaryAccelerators.push(accel);
        }
      } catch (err) {
        this.reportError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  }

  private unregisterSecondaryAdapterRegistrations(): void {
    if (this.registeredSecondaryAccelerators.length === 0) {
      return;
    }
    const toRemove = [...this.registeredSecondaryAccelerators];
    this.registeredSecondaryAccelerators = [];
    for (const accel of toRemove) {
      try {
        this.adapter.unregister(accel);
      } catch (err) {
        this.reportError(err instanceof Error ? err : new Error(String(err)));
      }
    }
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
