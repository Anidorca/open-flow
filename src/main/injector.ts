import { execFile } from 'child_process';
import {
  clipboard,
  ClipboardItem,
  systemPreferences,
  type ClipboardBookmark,
} from 'electron';
import { promisify } from 'util';
import type { ActiveAppContext } from '../shared/types';

const execFileAsync = promisify(execFile);

const OSASCRIPT_PATH = '/usr/bin/osascript';
const MACOS_KEYCODE_V = 9; // kVK_ANSI_V
const MAX_BUFFER_BYTES = 10 * 1024 * 1024; // 10 MiB safety cap per pasteboard format

export type PasteMethod = 'auto' | 'cgevent' | 'osascript';
export type ExecutedPasteMethod = 'native-helper' | 'cgevent' | 'osascript';

export type { ClipboardBookmark };

export interface ClipboardSnapshotEntry {
  type: string;
  data: Buffer | ClipboardBookmark;
}

export interface ClipboardSnapshot {
  text: string;
  items: ClipboardSnapshotEntry[][];
  wasEmpty: boolean;
}

export interface InjectOptions {
  /** Paste dispatch strategy on macOS. Defaults to `'auto'` (CGEvent with osascript fallback). */
  method?: PasteMethod;
  /** Delay after writing to clipboard before sending Cmd+V. Defaults to `40` ms. */
  prePasteDelayMs?: number;
  /** Delay after sending Cmd+V before restoring the original clipboard. Defaults to `180` ms. */
  restoreDelayMs?: number;
  /** Whether to restore the previous clipboard after pasting. Defaults to `true`. */
  restoreClipboard?: boolean;
  /** Skip restoring if another app or the user changed the clipboard during paste. Defaults to `true`. */
  skipRestoreIfModified?: boolean;
  /** Check macOS Accessibility trust before attempting paste. Defaults to `true`. */
  checkAccessibility?: boolean;
  /** Prompt the macOS Accessibility permission dialog if untrusted. Defaults to `false`. */
  promptAccessibility?: boolean;
  /** Subprocess timeout for osascript/CGEvent execution. Defaults to `3000` ms. */
  timeoutMs?: number;
  /** Trim leading/trailing whitespace before checking emptiness and injecting. Defaults to `false`. */
  trim?: boolean;
  /** Optional instant native Cmd+V dispatcher (e.g. via resident Swift helper, <2ms). Falls back to osascript if it returns false or throws. */
  customPasteTrigger?: () => Promise<boolean>;
}

export interface InjectResult {
  success: boolean;
  injected: boolean;
  method: ExecutedPasteMethod | null;
  restored: boolean;
  skippedReason?: 'empty-text' | 'accessibility-denied';
  error?: string;
}

export interface ActiveContext {
  appName: string | null;
  bundleId: string | null;
  processName: string | null;
  pid: number | null;
  windowTitle: string | null;
  url: string | null;
  focusedRole: string | null;
  focusedSubrole?: string | null;
  isEditable?: boolean | null;
  valueSettable?: boolean | null;
  hasEditableFocus?: boolean | null;
  selectedText: string | null;
  isSecureInput: boolean;
}

const EDITABLE_AX_ROLES = new Set([
  'AXTextField',
  'AXTextArea',
  'AXSearchField',
  'AXComboBox',
  'AXSecureTextField',
]);

const EDITABLE_AX_SUBROLES = new Set([
  'AXSearchField',
  'AXTextField',
  'AXTextArea',
  'AXSecureTextField',
]);

const NON_EDITABLE_AX_ROLES = new Set([
  'AXButton',
  'AXCheckBox',
  'AXRadioButton',
  'AXPopUpButton',
  'AXMenuButton',
  'AXMenuBar',
  'AXMenuItem',
  'AXToolbar',
  'AXSlider',
  'AXScrollBar',
  'AXDisclosureTriangle',
  'AXDockItem',
  'AXImage',
]);

/**
 * Classifies whether a macOS Accessibility focused element can receive pasted text.
 * Returns `true` for confirmed text inputs, `false` ONLY for unambiguously non-editable
 * leaf UI controls (checked before `valueSettable` so `AXSlider`/`AXScrollBar` are never
 * misclassified as text boxes), and `null` (fail-open) for containers/web/canvas/grid roles
 * (`AXWindow`, `AXScrollArea`, `AXWebArea`, `AXGroup`, `AXCell`, `AXStaticText`, etc.) so
 * pasting is never mistakenly blocked in Electron, terminals, spreadsheets, or rich editors.
 */
export function classifyEditableFocus(input: {
  focusedRole?: string | null;
  focusedSubrole?: string | null;
  isEditable?: boolean | null;
  valueSettable?: boolean | null;
}): boolean | null {
  if (input.isEditable === true) {
    return true;
  }
  const role = typeof input.focusedRole === 'string' ? input.focusedRole.trim() : '';
  const subrole = typeof input.focusedSubrole === 'string' ? input.focusedSubrole.trim() : '';
  if (role && EDITABLE_AX_ROLES.has(role)) {
    return true;
  }
  if (subrole && EDITABLE_AX_SUBROLES.has(subrole)) {
    return true;
  }
  if (role && NON_EDITABLE_AX_ROLES.has(role)) {
    return false;
  }
  if (input.valueSettable === true) {
    return true;
  }
  return null;
}

export interface ContextReadOptions {
  /** Whether to query AXFocusedUIElement attributes (role/subrole/settable). Defaults to `true`. */
  includeFocusDetails?: boolean;
  /** Whether to read AXSelectedText from the focused non-secure element. Defaults to `true`. */
  includeSelectedText?: boolean;
  /** Maximum characters of selectedText to return. Defaults to `2000`. */
  maxSelectedTextLength?: number;
  /** Subprocess timeout in milliseconds. Defaults to `1500` ms. */
  timeoutMs?: number;
}

const DEFAULT_PRE_PASTE_DELAY_MS = 15;
const DEFAULT_RESTORE_DELAY_MS = 180;
const DEFAULT_PASTE_TIMEOUT_MS = 3000;
const DEFAULT_CONTEXT_TIMEOUT_MS = 1500;
const DEFAULT_MAX_SELECTED_TEXT_LENGTH = 2000;

let injectionLock: Promise<void> = Promise.resolve();

function sleep(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeNonNegativeInt(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}

function formatError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function withInjectionLock<T>(fn: () => Promise<T>): Promise<T> {
  const result = injectionLock.then(fn, fn);
  injectionLock = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/**
 * Checks whether the current process has macOS Accessibility trust required to post key events.
 */
export function hasAccessibilityPermission(prompt = false): boolean {
  if (process.platform !== 'darwin') {
    return true;
  }
  if (typeof systemPreferences?.isTrustedAccessibilityClient !== 'function') {
    return false;
  }
  return systemPreferences.isTrustedAccessibilityClient(prompt);
}

function isClipboardBookmark(value: unknown): value is ClipboardBookmark {
  return (
    typeof value === 'object' &&
    value !== null &&
    'url' in value &&
    typeof (value as { url?: unknown }).url === 'string'
  );
}

/**
 * Captures the current system clipboard contents across standard formats and custom raw pasteboard types.
 */
export async function saveClipboard(): Promise<ClipboardSnapshot> {
  const text = await clipboard.readText().catch(() => '');
  const rawItems = await clipboard.read().catch(() => [] as ClipboardItem[]);
  const items: ClipboardSnapshotEntry[][] = [];

  for (const item of rawItems) {
    const entries: ClipboardSnapshotEntry[] = [];
    for (const type of item.types) {
      try {
        const value = await item.getType(type);
        if (type === 'electron application/bookmark' && isClipboardBookmark(value)) {
          entries.push({
            type,
            data: {
              title: typeof value.title === 'string' ? value.title : '',
              url: value.url,
            },
          });
        } else if (value instanceof Blob) {
          if (value.size > 0 && value.size <= MAX_BUFFER_BYTES) {
            const arrayBuf = await value.arrayBuffer();
            entries.push({ type, data: Buffer.from(arrayBuf) });
          }
        }
      } catch {
        // Some promised/virtual pasteboard UTIs cannot be read directly; skip safely.
      }
    }
    if (entries.length > 0) {
      items.push(entries);
    }
  }

  const wasEmpty = text.length === 0 && items.length === 0;

  return {
    text,
    items,
    wasEmpty,
  };
}

/**
 * Restores a previously captured {@link ClipboardSnapshot} back onto the system clipboard.
 */
export async function restoreClipboard(snapshot: ClipboardSnapshot): Promise<void> {
  if (snapshot.wasEmpty) {
    clipboard.clear();
    return;
  }

  if (snapshot.items.length > 0) {
    const clipboardItems: ClipboardItem[] = [];
    for (const entryList of snapshot.items) {
      const record: Record<string, string | ClipboardBookmark | Blob> = {};
      for (const entry of entryList) {
        if (Buffer.isBuffer(entry.data)) {
          record[entry.type] = new Blob([new Uint8Array(entry.data)], { type: entry.type });
        } else {
          record[entry.type] = entry.data;
        }
      }
      if (Object.keys(record).length > 0) {
        clipboardItems.push(new ClipboardItem(record));
      }
    }

    if (clipboardItems.length > 0) {
      await clipboard.write(clipboardItems);
      return;
    }
  }

  if (snapshot.text) {
    await clipboard.writeText(snapshot.text);
    return;
  }

  clipboard.clear();
}

/**
 * Dispatches a synthetic Cmd+V keystroke via CoreGraphics CGEvent (JXA ObjC bridge).
 * Uses kCGEventSourceStatePrivate so lingering modifier keys from a hotkey do not corrupt Cmd+V.
 */
async function triggerCmdVWithCGEvent(timeoutMs: number): Promise<void> {
  const jxaScript = [
    'ObjC.import("CoreGraphics");',
    'const source = $.CGEventSourceCreate($.kCGEventSourceStatePrivate);',
    `const keyDown = $.CGEventCreateKeyboardEvent(source, ${MACOS_KEYCODE_V}, true);`,
    `const keyUp = $.CGEventCreateKeyboardEvent(source, ${MACOS_KEYCODE_V}, false);`,
    'if (!keyDown || !keyUp) { throw new Error("Failed to allocate CGEvent for Cmd+V"); }',
    '$.CGEventSetFlags(keyDown, $.kCGEventFlagMaskCommand);',
    '$.CGEventSetFlags(keyUp, $.kCGEventFlagMaskCommand);',
    '$.CGEventPost($.kCGHIDEventTap, keyDown);',
    '$.CGEventPost($.kCGHIDEventTap, keyUp);',
  ].join(' ');

  await execFileAsync(OSASCRIPT_PATH, ['-l', 'JavaScript', '-e', jxaScript], {
    timeout: timeoutMs,
  });
}

/**
 * Dispatches a synthetic Cmd+V keystroke via AppleScript System Events.
 */
async function triggerCmdVWithOsascript(timeoutMs: number): Promise<void> {
  const appleScript = 'tell application "System Events" to keystroke "v" using {command down}';
  await execFileAsync(OSASCRIPT_PATH, ['-e', appleScript], {
    timeout: timeoutMs,
  });
}

/**
 * Triggers Cmd+V on macOS using CGEvent, AppleScript osascript, or automatic fallback.
 */
export async function triggerPaste(
  method: PasteMethod = 'auto',
  timeoutMs = DEFAULT_PASTE_TIMEOUT_MS,
): Promise<ExecutedPasteMethod> {
  if (process.platform !== 'darwin') {
    throw new Error(`Cmd+V paste via osascript/CGEvent is only supported on macOS (received ${process.platform}).`);
  }

  const boundedTimeout = Math.max(250, sanitizeNonNegativeInt(timeoutMs, DEFAULT_PASTE_TIMEOUT_MS));

  if (method === 'cgevent') {
    await triggerCmdVWithCGEvent(boundedTimeout);
    return 'cgevent';
  }

  if (method === 'osascript') {
    await triggerCmdVWithOsascript(boundedTimeout);
    return 'osascript';
  }

  try {
    await triggerCmdVWithCGEvent(boundedTimeout);
    return 'cgevent';
  } catch (cgError) {
    try {
      await triggerCmdVWithOsascript(boundedTimeout);
      return 'osascript';
    } catch (osaError) {
      throw new Error(
        `Both CGEvent and osascript Cmd+V failed. CGEvent: ${formatError(cgError)}; osascript: ${formatError(osaError)}`,
      );
    }
  }
}

/**
 * Injects transcribed text into the currently focused macOS application by saving the clipboard,
 * writing the transcribed text, triggering Cmd+V, and restoring the previous clipboard.
 */
export async function injectText(text: string, options: InjectOptions = {}): Promise<InjectResult> {
  if (typeof text !== 'string') {
    return {
      success: false,
      injected: false,
      method: null,
      restored: false,
      error: 'Text to inject must be a string.',
    };
  }

  const textToInject = options.trim ? text.trim() : text;
  if (textToInject.length === 0) {
    return {
      success: true,
      injected: false,
      method: null,
      restored: false,
      skippedReason: 'empty-text',
    };
  }

  const checkAccessibility = options.checkAccessibility ?? true;
  if (checkAccessibility && !hasAccessibilityPermission(Boolean(options.promptAccessibility))) {
    return {
      success: false,
      injected: false,
      method: null,
      restored: false,
      skippedReason: 'accessibility-denied',
      error: 'macOS Accessibility permission is required to paste transcribed text.',
    };
  }

  const method: PasteMethod = options.method ?? 'auto';
  const prePasteDelayMs = sanitizeNonNegativeInt(options.prePasteDelayMs, DEFAULT_PRE_PASTE_DELAY_MS);
  const restoreDelayMs = sanitizeNonNegativeInt(options.restoreDelayMs, DEFAULT_RESTORE_DELAY_MS);
  const shouldRestore = options.restoreClipboard ?? true;
  const skipRestoreIfModified = options.skipRestoreIfModified ?? true;
  const timeoutMs = sanitizeNonNegativeInt(options.timeoutMs, DEFAULT_PASTE_TIMEOUT_MS);

  return withInjectionLock(async (): Promise<InjectResult> => {
    let snapshot: ClipboardSnapshot | null = null;
    if (shouldRestore) {
      try {
        snapshot = await saveClipboard();
      } catch {
        snapshot = null;
      }
    }
    let usedMethod: ExecutedPasteMethod | null = null;
    let pasteError: string | undefined;
    let restored = false;

    try {
      await clipboard.writeText(textToInject);
      await sleep(prePasteDelayMs);
      let pastedViaHelper = false;
      if (typeof options.customPasteTrigger === 'function') {
        try {
          pastedViaHelper = await options.customPasteTrigger();
          if (pastedViaHelper) {
            usedMethod = 'native-helper';
          }
        } catch {
          pastedViaHelper = false;
        }
      }
      if (!pastedViaHelper) {
        usedMethod = await triggerPaste(method, timeoutMs);
      }

      const effectiveRestoreDelayMs =
        usedMethod === 'native-helper'
          ? Math.max(restoreDelayMs, 320)
          : restoreDelayMs;
      if (shouldRestore && effectiveRestoreDelayMs > 0) {
        await sleep(effectiveRestoreDelayMs);
      }
    } catch (error) {
      pasteError = formatError(error);
    } finally {
      if (snapshot && shouldRestore) {
        try {
          const clipboardUnchanged =
            !skipRestoreIfModified || (await clipboard.readText()) === textToInject;
          if (clipboardUnchanged) {
            await restoreClipboard(snapshot);
            restored = true;
          }
        } catch {
          restored = false;
        }
      }
    }

    if (pasteError !== undefined) {
      return {
        success: false,
        injected: false,
        method: usedMethod,
        restored,
        error: pasteError,
      };
    }

    return {
      success: true,
      injected: true,
      method: usedMethod,
      restored,
    };
  });
}

/**
 * Reads metadata and optional focused selection context from the active macOS application.
 * Never reads text from secure password fields (`AXSecureTextField`).
 */
export async function readActiveContext(options: ContextReadOptions = {}): Promise<ActiveContext | null> {
  if (process.platform !== 'darwin') {
    return null;
  }

  const includeFocusDetails = options.includeFocusDetails ?? true;
  const includeSelectedText = includeFocusDetails && (options.includeSelectedText ?? true);
  const maxSelectedTextLength = sanitizeNonNegativeInt(
    options.maxSelectedTextLength,
    DEFAULT_MAX_SELECTED_TEXT_LENGTH,
  );
  const timeoutMs = Math.max(250, sanitizeNonNegativeInt(options.timeoutMs, DEFAULT_CONTEXT_TIMEOUT_MS));
  const canQueryAccessibility = hasAccessibilityPermission(false);

  const jxaScript = [
    'ObjC.import("AppKit");',
    'const app = $.NSWorkspace.sharedWorkspace.frontmostApplication;',
    'const execName = app && app.executableURL && app.executableURL.lastPathComponent ? ObjC.unwrap(app.executableURL.lastPathComponent) : null;',
    'const result = {',
    '  appName: app && app.localizedName ? ObjC.unwrap(app.localizedName) : null,',
    '  bundleId: app && app.bundleIdentifier ? ObjC.unwrap(app.bundleIdentifier) : null,',
    '  processName: execName,',
    '  pid: app ? Number(app.processIdentifier) : null,',
    '  windowTitle: null,',
    '  url: null,',
    '  focusedRole: null,',
    '  focusedSubrole: null,',
    '  isEditable: null,',
    '  valueSettable: null,',
    '  selectedText: null,',
    '  isSecureInput: false',
    '};',
    canQueryAccessibility
      ? [
          'try {',
          '  if (result.pid) {',
          '    const se = Application("System Events");',
          '    const proc = se.processes.whose({ unixId: result.pid })[0];',
          '    if (proc) {',
          '      try { const win = proc.windows[0]; if (win) { result.windowTitle = win.name() || null; } } catch (e) {}',
          includeFocusDetails
            ? [
                '      try {',
                '        const focused = proc.attributes.byName("AXFocusedUIElement").value();',
                '        if (focused) {',
                '          try { result.focusedRole = focused.attributes.byName("AXRole").value() || null; } catch (e) {}',
                '          try { result.focusedSubrole = focused.attributes.byName("AXSubrole").value() || null; } catch (e) {}',
                '          try { const settable = focused.attributes.byName("AXValue").settable(); if (typeof settable === "boolean") { result.valueSettable = settable; } } catch (e) {}',
                '          if (result.focusedRole === "AXSecureTextField") {',
                '            result.isSecureInput = true;',
                `          } else if (${String(includeSelectedText)} && ${maxSelectedTextLength} > 0) {`,
                '            try {',
                '              const sel = focused.attributes.byName("AXSelectedText").value();',
                '              if (typeof sel === "string" && sel.length > 0) {',
                `                result.selectedText = sel.slice(0, ${maxSelectedTextLength});`,
                '              }',
                '            } catch (e) {}',
                '          }',
                '        }',
                '      } catch (e) {}',
              ].join(' ')
            : '',
          '    }',
          '  }',
          '} catch (e) {}',
        ].join(' ')
      : '',
    'JSON.stringify(result);',
  ].join(' ');

  try {
    const { stdout } = await execFileAsync(OSASCRIPT_PATH, ['-l', 'JavaScript', '-e', jxaScript], {
      timeout: timeoutMs,
    });
    const trimmed = stdout.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = JSON.parse(trimmed) as ActiveContext;
    parsed.hasEditableFocus = classifyEditableFocus({
      focusedRole: parsed.focusedRole,
      focusedSubrole: parsed.focusedSubrole,
      isEditable: parsed.isEditable,
      valueSettable: parsed.valueSettable,
    });
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Reads foreground application context shaped for Open Flow's shared {@link ActiveAppContext} contract.
 */
export async function getActiveAppContext(
  options: ContextReadOptions = {},
): Promise<ActiveAppContext | null> {
  const ctx = await readActiveContext({
    ...options,
    includeFocusDetails: false,
    includeSelectedText: false,
  });
  if (!ctx || !ctx.appName) {
    return null;
  }

  return {
    appName: ctx.appName,
    bundleId: ctx.bundleId,
    processName: ctx.processName,
    windowTitle: ctx.windowTitle,
    url: ctx.url,
  };
}

/**
 * Stateful convenience wrapper around {@link injectText} and {@link readActiveContext}
 * with shared default options.
 */
export class TextInjector {
  private readonly defaults: InjectOptions;

  constructor(defaultOptions: InjectOptions = {}) {
    this.defaults = { ...defaultOptions };
  }

  hasPermission(prompt = false): boolean {
    return hasAccessibilityPermission(prompt);
  }

  inject(text: string, options: InjectOptions = {}): Promise<InjectResult> {
    return injectText(text, { ...this.defaults, ...options });
  }

  readContext(options: ContextReadOptions = {}): Promise<ActiveContext | null> {
    return readActiveContext(options);
  }

  getActiveAppContext(options: ContextReadOptions = {}): Promise<ActiveAppContext | null> {
    return getActiveAppContext(options);
  }
}

export const textInjector = new TextInjector();
