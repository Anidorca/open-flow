import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  type BrowserWindowConstructorOptions,
  type Display,
  Menu,
  type MenuItemConstructorOptions,
  nativeImage,
  type NativeImage,
  nativeTheme,
  powerMonitor,
  type Rectangle,
  screen,
  shell,
  type Size,
  Tray,
} from 'electron';
import {
  type AppError,
  type AppState,
  type AudioLevelUpdate,
  type CallRecording,
  type DictationMode,
  type DictationStatus,
  IPC_CHANNELS,
  type IpcEventChannel,
  type IpcEventMap,
  type NotchStyle,
  type OverlayPosition,
  type PartialSettings,
  type PartialTranscriptUpdate,
  type Settings,
  type ThemePreference,
  type TranscriptItem,
} from '../shared/types';

export const DEFAULT_OVERLAY_SIZE: Readonly<Size> = Object.freeze({
  width: 520,
  height: 104,
});

export const BOTTOM_OVERLAY_SIZE: Readonly<Size> = Object.freeze({
  width: 440,
  height: 360,
});

export const DEFAULT_HUB_SIZE: Readonly<Size> = Object.freeze({
  width: 1080,
  height: 720,
});

export const MIN_HUB_SIZE: Readonly<Size> = Object.freeze({
  width: 780,
  height: 520,
});

export const OVERLAY_SCREEN_MARGIN = 18;
const BOTTOM_OVERLAY_DOCK_GAP = 8;
const CURSOR_OFFSET_Y = 24;
const CURSOR_CLAMP_PADDING = 8;
const OVERLAY_DONE_LINGER_MS = 2400;
const OVERLAY_MILESTONE_LINGER_MS = 7000;
const OVERLAY_OUTCOME_LINGER_MS = 9500;

const HUB_LIGHT_BG = '#ffffff';
const HUB_DARK_BG = '#131316';

export type RendererTarget =
  | { kind: 'url'; value: string }
  | { kind: 'file'; value: string };

export interface WindowManagerCallbacks {
  onStartDictation?: () => void;
  onStopDictation?: () => void;
  onCancelDictation?: () => void;
  onToggleDictation?: () => void;
  onToggleOverlay?: (visible: boolean) => void;
  onOverlayPositionChange?: (position: OverlayPosition) => void;
  onOpenHub?: (tab?: string) => void;
  onQuit?: () => void;
}

export interface WindowManagerOptions {
  preloadPath?: string;
  hubHtmlPath?: string;
  overlayHtmlPath?: string;
  devServerUrl?: string;
  trayIconPath?: string;
  overlaySize?: Size;
  hubSize?: Size;
  overlayPosition?: OverlayPosition;
  notchStyle?: NotchStyle;
  overlayAlwaysVisible?: boolean;
  overlayFocusable?: boolean;
  showDockIcon?: boolean;
  showInMenuBar?: boolean;
  hideHubOnClose?: boolean;
  devTools?: boolean;
  initialSettings?: Settings | PartialSettings;
  callbacks?: WindowManagerCallbacks;
}

interface TrayIconColor {
  r: number;
  g: number;
  b: number;
}

const TRAY_BAR_HEIGHTS = [10, 18, 26, 18, 10] as const;
const TRAY_ICON_SIZE = 36; // 18pt @2x Retina
const MODULE_DIR =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

function isMacOS(): boolean {
  return process.platform === 'darwin';
}

function clamp(value: number, min: number, max: number): number {
  if (max <= min) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getHubBackgroundColor(theme: ThemePreference): string {
  if (theme === 'dark') {
    return HUB_DARK_BG;
  }
  if (theme === 'light') {
    return HUB_LIGHT_BG;
  }
  return nativeTheme.shouldUseDarkColors ? HUB_DARK_BG : HUB_LIGHT_BG;
}

function getAppRootPath(): string {
  try {
    if (typeof app?.getAppPath === 'function') {
      return app.getAppPath();
    }
  } catch {
    // Fall back to process.cwd() if app is unavailable (e.g. unit tests).
  }
  return process.cwd();
}

/**
 * Resolves the compiled preload script path across dev and packaged builds.
 */
export function resolvePreloadPath(explicitPath?: string): string | undefined {
  if (explicitPath && existsSync(explicitPath)) {
    return path.resolve(explicitPath);
  }

  const appRoot = getAppRootPath();
  const candidates = [
    path.resolve(MODULE_DIR, '../preload/index.js'),
    path.resolve(MODULE_DIR, '../preload/index.cjs'),
    path.resolve(MODULE_DIR, '../preload/preload.js'),
    path.resolve(appRoot, 'dist/preload/index.js'),
    path.resolve(appRoot, 'dist/preload/index.cjs'),
  ];

  return candidates.find((candidate) => existsSync(candidate));
}

/**
 * Resolves either a Vite dev server URL or a built HTML file path for a renderer window.
 */
export function resolveRendererTarget(
  view: 'hub' | 'overlay',
  options?: { devServerUrl?: string; htmlPath?: string },
): RendererTarget {
  const devServerUrl = options?.devServerUrl ?? process.env.VITE_DEV_SERVER_URL;
  const appRoot = getAppRootPath();

  if (devServerUrl) {
    const base = devServerUrl.replace(/\/+$/, '');
    const nestedSourceExists = existsSync(
      path.resolve(appRoot, 'src/renderer', view, 'index.html'),
    );
    const flatSourceExists =
      existsSync(path.resolve(appRoot, 'src/renderer', `${view}.html`)) ||
      existsSync(path.resolve(appRoot, `${view}.html`));

    if (!nestedSourceExists && flatSourceExists) {
      return { kind: 'url', value: `${base}/${view}.html` };
    }
    return { kind: 'url', value: `${base}/${view}/index.html` };
  }

  const candidates = [
    options?.htmlPath,
    path.resolve(MODULE_DIR, `../renderer/${view}/index.html`),
    path.resolve(MODULE_DIR, `../renderer/${view}.html`),
    path.resolve(appRoot, `dist/renderer/${view}/index.html`),
    path.resolve(appRoot, `dist/renderer/${view}.html`),
  ].filter((candidate): candidate is string => Boolean(candidate));

  const resolved = candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
  return { kind: 'file', value: resolved };
}

/**
 * Computes the safe top inset (in logical pixels) needed to clear the macOS
 * menu bar and Apple Silicon physical camera notch when anchored in top-notch mode.
 */
export function calculateNotchTopInset(
  position: OverlayPosition,
  notchStyle: NotchStyle = 'notch',
  display?: Pick<Display, 'workArea'> & Partial<Pick<Display, 'bounds'>>,
): number {
  if (!isMacOS() || position !== 'top' || notchStyle === 'pill') {
    return 0;
  }

  const targetDisplay =
    display ??
    screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) ??
    screen.getPrimaryDisplay();
  const workArea = targetDisplay.workArea;
  const displayBounds = targetDisplay.bounds ?? workArea;
  return Math.max(0, Math.round((workArea?.y ?? 0) - (displayBounds?.y ?? 0)));
}

/**
 * Computes screen-clamped window bounds for the Transcription Notch / floating overlay pill.
 * - When `position === 'top'` and `notchStyle === 'pill'`, places cleanly below the menu bar
 *   and physical camera notch at `y = workArea.y + 8`.
 * - When `position === 'top'` and `notchStyle !== 'pill'` (`'notch'` mode), anchors flush at
 *   `y = display.bounds.y` on macOS with height extending below `menuBarHeight` so the black
 *   notch bridge seamlessly meets the hardware camera bezel while the waveform & status sit
 *   100% visible below the cutout.
 */
export function calculateOverlayBounds(
  position: OverlayPosition,
  size: Size = DEFAULT_OVERLAY_SIZE,
  display?: Pick<Display, 'workArea'> & Partial<Pick<Display, 'bounds'>>,
  cursorPoint?: { x: number; y: number },
  margin = OVERLAY_SCREEN_MARGIN,
  notchStyle: NotchStyle = 'notch',
): Rectangle {
  const width = Number.isFinite(size.width)
    ? Math.max(1, Math.round(size.width))
    : DEFAULT_OVERLAY_SIZE.width;
  const height = Number.isFinite(size.height)
    ? Math.max(1, Math.round(size.height))
    : DEFAULT_OVERLAY_SIZE.height;

  const resolvedCursor =
    cursorPoint ??
    (position === 'cursor' || !display ? screen.getCursorScreenPoint() : { x: 0, y: 0 });
  const targetDisplay =
    display ?? screen.getDisplayNearestPoint(resolvedCursor) ?? screen.getPrimaryDisplay();
  const workArea = targetDisplay.workArea;
  const displayBounds = targetDisplay.bounds ?? workArea;
  const menuBarHeight = Math.max(0, Math.round((workArea?.y ?? 0) - (displayBounds?.y ?? 0)));

  const minX = workArea.x + CURSOR_CLAMP_PADDING;
  const maxX = workArea.x + workArea.width - width - CURSOR_CLAMP_PADDING;
  const minY = workArea.y + CURSOR_CLAMP_PADDING;
  const maxY = workArea.y + workArea.height - height - CURSOR_CLAMP_PADDING;

  if (position === 'top') {
    const rawX = displayBounds.x + Math.round((displayBounds.width - width) / 2);
    const x = clamp(rawX, displayBounds.x, displayBounds.x + displayBounds.width - width);
    if (notchStyle === 'pill') {
      const pillY = workArea.y + 8;
      return {
        x,
        y: clamp(pillY, workArea.y, Math.max(workArea.y, workArea.y + workArea.height - height)),
        width,
        height,
      };
    }

    const notchHeight = isMacOS() ? Math.max(height, menuBarHeight + 66) : height;
    const y = isMacOS() ? displayBounds.y : workArea.y;
    return {
      x,
      y,
      width,
      height: notchHeight,
    };
  }

  if (position === 'cursor') {
    const rawX = Math.round(resolvedCursor.x - width / 2);
    const belowY = Math.round(resolvedCursor.y + CURSOR_OFFSET_Y);
    const fitsBelow = belowY <= maxY;
    const rawY = fitsBelow
      ? belowY
      : Math.round(resolvedCursor.y - height - CURSOR_OFFSET_Y);

    return {
      x: clamp(rawX, minX, maxX),
      y: clamp(rawY, minY, maxY),
      width,
      height,
    };
  }

  // 'bottom' center right above the macOS Dock / workArea bottom edge.
  // Expand the transparent canvas so floating transcript/milestone popup cards
  // above the bottom pill never clip.
  const bottomWidth = Math.max(width, BOTTOM_OVERLAY_SIZE.width);
  const bottomHeight = Math.max(height, BOTTOM_OVERLAY_SIZE.height);
  const bottomGap =
    Number.isFinite(margin) && margin !== OVERLAY_SCREEN_MARGIN
      ? Math.max(0, Math.round(margin))
      : BOTTOM_OVERLAY_DOCK_GAP;
  const bottomMinX = workArea.x + CURSOR_CLAMP_PADDING;
  const bottomMaxX = workArea.x + workArea.width - bottomWidth - CURSOR_CLAMP_PADDING;
  const bottomMinY = workArea.y + CURSOR_CLAMP_PADDING;
  const bottomMaxY = workArea.y + workArea.height - bottomHeight - bottomGap;
  const x = Math.round(workArea.x + (workArea.width - bottomWidth) / 2);
  const y = Math.round(workArea.y + workArea.height - bottomHeight - bottomGap);
  return {
    x: clamp(x, bottomMinX, bottomMaxX),
    y: clamp(y, bottomMinY, bottomMaxY),
    width: bottomWidth,
    height: bottomHeight,
  };
}

/**
 * Computes distance from a point to a rounded capsule segment for anti-aliased bitmap rendering.
 */
function capsuleSignedDistance(
  px: number,
  py: number,
  cx: number,
  yTop: number,
  yBottom: number,
  radius: number,
): number {
  const clampedY = Math.max(yTop, Math.min(yBottom, py));
  const dx = px - cx;
  const dy = py - clampedY;
  return Math.hypot(dx, dy) - radius;
}

function getTrayColorForStatus(status: DictationStatus): TrayIconColor {
  switch (status) {
    case 'listening':
      return { r: 56, g: 189, b: 248 }; // Sky blue
    case 'processing':
    case 'injecting':
      return { r: 129, g: 140, b: 248 }; // Indigo
    case 'error':
      return { r: 248, g: 113, b: 113 }; // Coral red
    case 'idle':
    default:
      return { r: 0, g: 0, b: 0 }; // Template black for macOS light/dark adaptation
  }
}

/**
 * Creates a Retina (@2x) macOS menu bar Tray icon, using a custom file if present
 * or a crisp programmatic anti-aliased waveform bitmap fallback.
 */
export function createTrayIconImage(
  status: DictationStatus = 'idle',
  customPath?: string,
): NativeImage {
  if (status === 'idle') {
    const appRoot = getAppRootPath();
    const candidates = [
      customPath,
      path.resolve(MODULE_DIR, '../assets/trayTemplate.png'),
      path.resolve(appRoot, 'assets/trayTemplate.png'),
      path.resolve(appRoot, 'build/trayTemplate.png'),
      path.resolve(appRoot, 'resources/trayTemplate.png'),
    ].filter((candidate): candidate is string => Boolean(candidate));

    for (const candidate of candidates) {
      if (!existsSync(candidate)) {
        continue;
      }
      const loaded = nativeImage.createFromPath(candidate);
      if (!loaded.isEmpty()) {
        if (isMacOS() && candidate.toLowerCase().includes('template')) {
          loaded.setTemplateImage(true);
        }
        return loaded;
      }
    }
  }

  const size = TRAY_ICON_SIZE;
  const buffer = Buffer.alloc(size * size * 4, 0);
  const color = getTrayColorForStatus(status);

  const barRadius = 1.65;
  const spacing = 5.6;
  const centerX = (size - 1) / 2;
  const centerY = (size - 1) / 2;
  const startX = centerX - ((TRAY_BAR_HEIGHTS.length - 1) * spacing) / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let minDist = Infinity;

      for (let i = 0; i < TRAY_BAR_HEIGHTS.length; i += 1) {
        const barCenterX = startX + i * spacing;
        const halfSpan = Math.max(0, TRAY_BAR_HEIGHTS[i] / 2 - barRadius);
        const dist = capsuleSignedDistance(
          x,
          y,
          barCenterX,
          centerY - halfSpan,
          centerY + halfSpan,
          barRadius,
        );
        if (dist < minDist) {
          minDist = dist;
        }
      }

      // 1px smooth anti-aliased edge
      const alpha = clamp(0.5 - minDist, 0, 1);
      if (alpha <= 0) {
        continue;
      }

      // Electron nativeImage.createFromBitmap expects premultiplied BGRA on little-endian platforms.
      const offset = (y * size + x) * 4;
      buffer[offset] = Math.round(color.b * alpha);
      buffer[offset + 1] = Math.round(color.g * alpha);
      buffer[offset + 2] = Math.round(color.r * alpha);
      buffer[offset + 3] = Math.round(255 * alpha);
    }
  }

  const image = nativeImage.createFromBitmap(buffer, {
    width: size,
    height: size,
    scaleFactor: 2,
  });

  if (isMacOS() && status === 'idle') {
    image.setTemplateImage(true);
  }

  return image;
}

function formatStatusLabel(status: DictationStatus, error: AppError | null): string {
  switch (status) {
    case 'listening':
      return 'Listening…';
    case 'processing':
      return 'Checking text…';
    case 'injecting':
      return 'Inserting text…';
    case 'error':
      return error?.message ? `Error: ${error.message}` : 'Error';
    case 'idle':
    default:
      return 'Ready';
  }
}

function isFullSettings(input: Settings | PartialSettings): input is Settings {
  return Boolean(
    input.general &&
      typeof input.general.showDockIcon === 'boolean' &&
      typeof input.general.showInMenuBar === 'boolean' &&
      typeof input.general.overlayPosition === 'string' &&
      typeof input.general.overlayAlwaysVisible === 'boolean' &&
      typeof input.general.theme === 'string',
  );
}

/**
 * Manages the Open Flow Hub window, frameless always-on-top Overlay pill,
 * macOS Tray menu, Dock icon visibility, and main-to-renderer IPC broadcasts.
 */
export class WindowManager {
  private readonly options: WindowManagerOptions;
  private readonly callbacks: WindowManagerCallbacks;
  private readonly overlaySize: Size;
  private readonly hubSize: Size;
  private readonly hideHubOnClose: boolean;
  private readonly devTools: boolean;

  private hubWindow: BrowserWindow | null = null;
  private overlayWindow: BrowserWindow | null = null;
  private tray: Tray | null = null;

  private hubDomReady = false;
  private hubReadyToShow = false;
  private overlayDomReady = false;
  private overlayReady = false;
  private pendingHubShowMode: 'none' | 'focus' | 'inactive' = 'none';
  private overlayManuallyPositioned = false;
  private programmaticOverlayMove = false;
  private isQuitting = false;
  private initialized = false;
  private disposed = false;

  private overlayPosition: OverlayPosition;
  private notchStyle: NotchStyle;
  private lastNotchTopInset = 0;
  private overlayAlwaysVisible: boolean;
  private showDockIcon: boolean;
  private showInMenuBar: boolean;
  private theme: ThemePreference;
  private toggleShortcutLabel: string;
  private pushToTalkShortcutLabel: string;

  private lastAppState: AppState | null = null;
  private lastSettings: Settings | null = null;
  private lastTrayStatus: DictationStatus = 'idle';
  private lastTrayErrorMessage: string | null = null;
  private overlayHideTimer: ReturnType<typeof setTimeout> | null = null;
  private overlayInteractive = false;
  private pendingOverlayHideAfterHover = false;
  private reanchorScheduled = false;

  constructor(options: WindowManagerOptions = {}) {
    this.options = options;
    this.callbacks = options.callbacks ?? {};
    this.overlaySize = options.overlaySize ?? { ...DEFAULT_OVERLAY_SIZE };
    this.hubSize = options.hubSize ?? { ...DEFAULT_HUB_SIZE };
    this.hideHubOnClose = options.hideHubOnClose ?? isMacOS();
    this.devTools = options.devTools ?? process.env.NODE_ENV === 'development';

    const initGeneral = options.initialSettings?.general;
    const initHotkeys = options.initialSettings?.hotkeys;

    this.overlayPosition =
      options.overlayPosition ?? initGeneral?.overlayPosition ?? 'bottom';
    this.notchStyle =
      options.notchStyle ?? initGeneral?.notchStyle ?? 'notch';
    this.overlayAlwaysVisible =
      options.overlayAlwaysVisible ?? initGeneral?.overlayAlwaysVisible ?? true;
    this.showDockIcon = options.showDockIcon ?? initGeneral?.showDockIcon ?? true;
    this.showInMenuBar = options.showInMenuBar ?? initGeneral?.showInMenuBar ?? true;
    this.theme = initGeneral?.theme ?? 'system';
    this.toggleShortcutLabel = initHotkeys?.toggleDictation ?? '';
    this.pushToTalkShortcutLabel = initHotkeys?.pushToTalk ?? '';

    if (options.initialSettings && isFullSettings(options.initialSettings)) {
      this.lastSettings = options.initialSettings;
    }
  }

  /**
   * Initializes theme, Dock visibility, display/app listeners, Tray, and Overlay window.
   */
  public init(settings?: Settings): void {
    this.assertNotDisposed();

    if (settings) {
      this.applySettings(settings);
    } else {
      nativeTheme.themeSource = this.theme;
      this.syncDockVisibility();
    }

    if (!this.initialized) {
      this.initialized = true;
      app.on('before-quit', this.handleBeforeQuit);
      screen.on('display-metrics-changed', this.handleDisplayChange);
      screen.on('display-added', this.handleDisplayChange);
      screen.on('display-removed', this.handleDisplayChange);
      nativeTheme.on('updated', this.handleNativeThemeUpdated);
      if (typeof powerMonitor?.on === 'function') {
        powerMonitor.on('resume', this.handleDisplayChange);
        powerMonitor.on('unlock-screen', this.handleDisplayChange);
      }
    }

    if (this.showInMenuBar) {
      this.createTray();
    }

    this.createOverlayWindow();
    if (this.overlayAlwaysVisible) {
      this.showOverlay({ reposition: true });
    }
  }

  public setQuitting(quitting: boolean): void {
    this.isQuitting = quitting;
  }

  public getHubWindow(): BrowserWindow | null {
    return this.hubWindow && !this.hubWindow.isDestroyed() ? this.hubWindow : null;
  }

  public getOverlayWindow(): BrowserWindow | null {
    return this.overlayWindow && !this.overlayWindow.isDestroyed()
      ? this.overlayWindow
      : null;
  }

  public getTray(): Tray | null {
    return this.tray && !this.tray.isDestroyed() ? this.tray : null;
  }

  public isHubVisible(): boolean {
    const win = this.getHubWindow();
    return Boolean(win && win.isVisible());
  }

  public isOverlayVisible(): boolean {
    const win = this.getOverlayWindow();
    return Boolean(win && win.isVisible());
  }

  /**
   * Creates (or returns) the Hub BrowserWindow with macOS hidden title bar & traffic light inset.
   */
  public createHubWindow(): BrowserWindow {
    this.assertNotDisposed();

    const existing = this.getHubWindow();
    if (existing) {
      return existing;
    }

    this.hubDomReady = false;
    this.hubReadyToShow = false;
    const preloadPath = resolvePreloadPath(this.options.preloadPath);
    if (!preloadPath) {
      console.warn('[windows] Preload script not found; Hub IPC bridge may be unavailable.');
    }

    const windowOptions: BrowserWindowConstructorOptions = {
      title: 'Open Flow',
      width: this.hubSize.width,
      height: this.hubSize.height,
      minWidth: MIN_HUB_SIZE.width,
      minHeight: MIN_HUB_SIZE.height,
      show: false,
      center: true,
      backgroundColor: getHubBackgroundColor(this.theme),
      webPreferences: {
        ...(preloadPath ? { preload: preloadPath } : {}),
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        devTools: this.devTools,
      },
    };

    if (isMacOS()) {
      windowOptions.titleBarStyle = 'hidden';
      // Centered vertically inside hub.css's 38px drag strip and fitting inside 68px collapsed sidebar.
      windowOptions.trafficLightPosition = { x: 12, y: 12 };
    } else {
      windowOptions.autoHideMenuBar = true;
    }

    const win = new BrowserWindow(windowOptions);
    this.hubWindow = win;

    this.configureWindowNavigationGuards(win);

    win.once('ready-to-show', () => {
      if (win.isDestroyed()) {
        return;
      }
      this.hubReadyToShow = true;
      const mode = this.pendingHubShowMode;
      this.pendingHubShowMode = 'none';

      if (mode === 'focus') {
        win.show();
        win.focus();
        if (isMacOS()) {
          app.focus({ steal: true });
        }
      } else if (mode === 'inactive') {
        win.showInactive();
      }
    });

    win.webContents.on('did-finish-load', () => {
      if (win.isDestroyed()) {
        return;
      }
      this.hubDomReady = true;
      this.flushCachedPayloads(win);
    });

    win.on('show', () => {
      this.syncDockVisibility();
      this.updateTrayMenu();
    });

    win.on('hide', () => {
      this.syncDockVisibility();
      this.updateTrayMenu();
    });

    win.on('close', (event) => {
      if (!this.isQuitting && this.hideHubOnClose && !win.isDestroyed()) {
        event.preventDefault();
        win.hide();
      }
    });

    win.on('closed', () => {
      if (this.hubWindow === win) {
        this.hubWindow = null;
        this.hubDomReady = false;
        this.hubReadyToShow = false;
      }
      this.syncDockVisibility();
      this.updateTrayMenu();
    });

    this.loadRenderer(win, 'hub');
    return win;
  }

  /**
   * Opens and focuses the Hub window, creating it if necessary.
   */
  public openHub(options: { focus?: boolean; tab?: string } = {}): BrowserWindow {
    this.assertNotDisposed();

    const shouldFocus = options.focus ?? true;
    const win = this.createHubWindow();

    if (win.isMinimized()) {
      win.restore();
    }

    if (this.hubReadyToShow) {
      if (shouldFocus) {
        win.show();
        win.focus();
        if (isMacOS()) {
          app.focus({ steal: true });
        }
      } else {
        win.showInactive();
      }
    } else {
      this.pendingHubShowMode = shouldFocus ? 'focus' : 'inactive';
    }

    this.callbacks.onOpenHub?.(options.tab);
    return win;
  }

  /**
   * Hides (on macOS) or closes the Hub window.
   */
  public closeHub(): void {
    const win = this.getHubWindow();
    if (!win) {
      return;
    }

    this.pendingHubShowMode = 'none';
    if (this.hideHubOnClose && !this.isQuitting) {
      win.hide();
    } else {
      win.close();
    }
  }

  /**
   * Creates (or returns) the frameless, transparent, always-on-top Overlay pill window.
   */
  public createOverlayWindow(): BrowserWindow {
    this.assertNotDisposed();

    const existing = this.getOverlayWindow();
    if (existing) {
      return existing;
    }

    this.overlayDomReady = false;
    this.overlayReady = false;
    const preloadPath = resolvePreloadPath(this.options.preloadPath);
    if (!preloadPath) {
      console.warn('[windows] Preload script not found; Overlay IPC bridge may be unavailable.');
    }

    const { bounds, notchTopInset } = this.computeOverlayPlacement();
    this.lastNotchTopInset = notchTopInset;

    const windowOptions: BrowserWindowConstructorOptions = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      closable: false,
      movable: !this.isAnchoredOverlayPosition(),
      focusable: this.options.overlayFocusable ?? false,
      ...(isMacOS() ? { hiddenInMissionControl: true } : {}),
      webPreferences: {
        ...(preloadPath ? { preload: preloadPath } : {}),
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        backgroundThrottling: false,
        devTools: this.devTools,
      },
    };

    const win = new BrowserWindow(windowOptions);
    this.overlayWindow = win;

    this.applyOverlayWindowLevel(win);
    if (typeof win.setIgnoreMouseEvents === 'function') {
      win.setIgnoreMouseEvents(true, { forward: true });
    }
    this.configureWindowNavigationGuards(win);

    win.on('moved', () => {
      // Anchored Bottom Bar and Top Notch must stay snapped to the display edge;
      // macOS sleep/wake or display switches emit 'moved' without user dragging.
      if (!this.programmaticOverlayMove) {
        if (this.isAnchoredOverlayPosition()) {
          if (!this.reanchorScheduled) {
            this.reanchorScheduled = true;
            setImmediate(() => {
              this.reanchorScheduled = false;
              if (!this.disposed && this.isAnchoredOverlayPosition()) {
                this.repositionOverlay(true);
              }
            });
          }
        } else {
          this.overlayManuallyPositioned = true;
        }
      }
    });

    win.webContents.on('dom-ready', () => {
      if (win.isDestroyed()) {
        return;
      }
      this.overlayDomReady = true;
      this.syncOverlayNotchInset(win, this.lastNotchTopInset);
    });

    win.webContents.on('did-finish-load', () => {
      if (win.isDestroyed()) {
        return;
      }
      this.overlayDomReady = true;
      this.overlayReady = true;
      this.syncOverlayNotchInset(win, this.lastNotchTopInset);
      this.flushCachedPayloads(win);
    });

    win.on('show', () => {
      this.updateTrayMenu();
    });

    win.on('hide', () => {
      this.updateTrayMenu();
    });

    win.on('close', (event) => {
      if (!this.isQuitting && !win.isDestroyed()) {
        event.preventDefault();
        win.hide();
      }
    });

    win.on('closed', () => {
      if (this.overlayWindow === win) {
        this.overlayWindow = null;
        this.overlayDomReady = false;
        this.overlayReady = false;
      }
      this.updateTrayMenu();
    });

    this.loadRenderer(win, 'overlay');
    return win;
  }

  /**
   * Shows the floating Overlay pill without stealing focus from the user's active application.
   */
  public showOverlay(options: { reposition?: boolean } = {}): BrowserWindow {
    this.assertNotDisposed();
    this.clearOverlayHideTimer();

    const wasVisible = this.isOverlayVisible();
    const win = this.createOverlayWindow();

    const shouldReposition =
      options.reposition ??
      (this.isAnchoredOverlayPosition() ||
        (!wasVisible && (!this.overlayManuallyPositioned || this.overlayPosition === 'cursor')));

    if (shouldReposition) {
      this.applyOverlayBounds(win);
    }

    this.applyOverlayWindowLevel(win);
    win.showInactive();
    // On macOS cross-DPI monitor switches, verify bounds again after showInactive so AppKit
    // doesn't leave the window mis-scaled in the middle of the new display.
    if (shouldReposition && isMacOS() && this.isAnchoredOverlayPosition()) {
      this.applyOverlayBounds(win);
    }
    return win;
  }

  /**
   * Hides the Overlay pill window.
   */
  public hideOverlay(): void {
    this.clearOverlayHideTimer();
    const win = this.getOverlayWindow();
    if (!win) {
      return;
    }
    // Always restore pass-through before hiding so interactive hover state can never stick.
    this.setOverlayIgnoreMouseEvents(true, true);
    if (!win.isVisible()) {
      return;
    }
    win.hide();
  }

  /**
   * Explicitly shows, hides, or toggles the Overlay pill and returns the new visibility state.
   */
  public toggleOverlay(visible?: boolean): boolean {
    this.assertNotDisposed();

    const targetVisible = typeof visible === 'boolean' ? visible : !this.isOverlayVisible();
    if (targetVisible) {
      this.showOverlay();
    } else {
      this.hideOverlay();
    }
    return this.isOverlayVisible();
  }

  /**
   * Controls whether mouse events pass through the transparent overlay window.
   */
  public setOverlayIgnoreMouseEvents(ignore: boolean, forward = true): void {
    this.overlayInteractive = !ignore;
    const win = this.getOverlayWindow();
    if (!win) {
      return;
    }
    if (ignore) {
      win.setIgnoreMouseEvents(true, { forward });
      if (
        this.pendingOverlayHideAfterHover &&
        !this.disposed &&
        !this.overlayAlwaysVisible &&
        (this.lastAppState?.status ?? 'idle') === 'idle'
      ) {
        this.pendingOverlayHideAfterHover = false;
        this.clearOverlayHideTimer();
        this.overlayHideTimer = setTimeout(() => {
          this.overlayHideTimer = null;
          if (
            !this.disposed &&
            !this.overlayAlwaysVisible &&
            !this.overlayInteractive &&
            (this.lastAppState?.status ?? 'idle') === 'idle'
          ) {
            this.hideOverlay();
          }
        }, 250);
        this.overlayHideTimer.unref?.();
      }
    } else {
      win.setIgnoreMouseEvents(false);
    }
  }

  /**
   * Updates the overlay screen placement mode ('top' | 'bottom' | 'cursor') and repositions.
   */
  public setOverlayPosition(position: OverlayPosition): void {
    this.overlayPosition = position;
    this.overlayManuallyPositioned = false;
    this.repositionOverlay(true);
    if (this.lastSettings) {
      this.lastSettings = {
        ...this.lastSettings,
        general: {
          ...this.lastSettings.general,
          overlayPosition: position,
        },
      };
      this.sendToOverlay(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, this.lastSettings);
    }
    this.updateTrayMenu();
    this.callbacks.onOverlayPositionChange?.(position);
  }

  /**
   * Repositions the overlay window to its configured screen anchor (or clamps within bounds).
   */
  public repositionOverlay(forceResetManual = false): void {
    const win = this.getOverlayWindow();
    if (!win) {
      return;
    }
    if (forceResetManual) {
      this.overlayManuallyPositioned = false;
    }
    if (this.overlayManuallyPositioned && this.overlayPosition !== 'cursor') {
      this.clampWindowToDisplay(win);
      return;
    }
    this.applyOverlayBounds(win);
  }

  /**
   * Toggles whether the overlay pill remains visible while dictation is idle.
   */
  public setOverlayAlwaysVisible(alwaysVisible: boolean): void {
    this.overlayAlwaysVisible = alwaysVisible;
    const status = this.lastAppState?.status ?? 'idle';

    if (alwaysVisible) {
      this.showOverlay();
    } else if (status === 'idle') {
      this.hideOverlay();
    }
  }

  /**
   * Creates (or returns) the macOS menu bar Tray item and attaches the context menu.
   */
  public createTray(): Tray | null {
    this.assertNotDisposed();

    const existing = this.getTray();
    if (existing) {
      return existing;
    }

    const status = this.lastAppState?.status ?? 'idle';
    const icon = createTrayIconImage(status, this.options.trayIconPath);
    const tray = new Tray(icon);
    this.tray = tray;

    this.refreshTrayPresentation(tray);
    return tray;
  }

  /**
   * Destroys the menu bar Tray icon if present.
   */
  public destroyTray(): void {
    if (!this.tray) {
      return;
    }
    if (!this.tray.isDestroyed()) {
      this.tray.destroy();
    }
    this.tray = null;
  }

  /**
   * Rebuilds the Tray context menu, icon, and tooltip from the latest window/dictation state.
   */
  public updateTrayMenu(): void {
    const tray = this.getTray();
    if (!tray) {
      return;
    }
    this.refreshTrayPresentation(tray);
  }

  /**
   * Synchronizes window manager state, Tray presentation, Overlay visibility,
   * and broadcasts `event:state-changed` to Hub and Overlay renderers.
   */
  public updateAppState(state: AppState): void {
    if (this.disposed) {
      return;
    }

    const previousStatus = this.lastAppState?.status ?? 'idle';
    const previousTranscriptId = this.lastAppState?.lastTranscript?.id ?? null;
    const previousOutcomeTimestamp = this.lastAppState?.lastOutcome?.timestamp ?? null;
    this.lastAppState = state;
    const statusChanged = state.status !== this.lastTrayStatus;
    const errorMessage = state.error?.message ?? null;
    const errorChanged = errorMessage !== this.lastTrayErrorMessage;

    if (state.status !== 'idle') {
      this.pendingOverlayHideAfterHover = false;
      this.clearOverlayHideTimer();
      const enteringListening = previousStatus !== 'listening' && state.status === 'listening';
      const reposition =
        (enteringListening &&
          (this.isAnchoredOverlayPosition() ||
            this.overlayPosition === 'cursor' ||
            !this.overlayManuallyPositioned)) ||
        (!this.isOverlayVisible() &&
          (this.isAnchoredOverlayPosition() ||
            !this.overlayManuallyPositioned ||
            this.overlayPosition === 'cursor'));
      this.showOverlay({ reposition });
    } else if (!this.overlayAlwaysVisible) {
      const hasFreshOutcome =
        Boolean(state.lastOutcome?.timestamp) &&
        state.lastOutcome?.timestamp !== previousOutcomeTimestamp;
      const bottomHasCopyCard =
        this.overlayPosition === 'bottom' && hasFreshOutcome && state.lastOutcome?.injected === false;
      const bottomHasMilestone =
        this.overlayPosition === 'bottom' &&
        hasFreshOutcome &&
        Boolean(state.lastOutcome?.milestoneUnlocked) &&
        this.lastSettings?.general?.showMilestonePopups !== false;
      const topCompletedFreshTranscript =
        this.overlayPosition !== 'bottom' &&
        (previousStatus === 'injecting' ||
          hasFreshOutcome ||
          (previousStatus === 'processing' &&
            Boolean(state.lastTranscript?.id) &&
            state.lastTranscript?.id !== previousTranscriptId));

      const shouldLinger =
        bottomHasCopyCard || bottomHasMilestone || topCompletedFreshTranscript;

      if (shouldLinger && this.isOverlayVisible()) {
        const lingerMs = bottomHasCopyCard
          ? OVERLAY_OUTCOME_LINGER_MS
          : bottomHasMilestone
            ? OVERLAY_MILESTONE_LINGER_MS
            : OVERLAY_DONE_LINGER_MS;
        this.pendingOverlayHideAfterHover = false;
        this.clearOverlayHideTimer();
        this.overlayHideTimer = setTimeout(() => {
          this.overlayHideTimer = null;
          if (
            !this.disposed &&
            !this.overlayAlwaysVisible &&
            (this.lastAppState?.status ?? 'idle') === 'idle'
          ) {
            if (this.overlayInteractive) {
              this.pendingOverlayHideAfterHover = true;
            } else {
              this.hideOverlay();
            }
          }
        }, lingerMs);
        this.overlayHideTimer.unref?.();
      } else {
        this.pendingOverlayHideAfterHover = false;
        this.hideOverlay();
      }
    }

    if (statusChanged || errorChanged) {
      this.lastTrayStatus = state.status;
      this.lastTrayErrorMessage = errorMessage;
      this.updateTrayMenu();
    }

    this.broadcast(IPC_CHANNELS.EVENT_STATE_CHANGED, state);
  }

  /**
   * Applies persisted/updated Settings (theme, Dock, Tray, overlay placement)
   * and broadcasts `event:settings-changed` when a complete Settings object is given.
   */
  public applySettings(settings: Settings | PartialSettings): void {
    if (this.disposed) {
      return;
    }

    const general = settings.general;
    const hotkeys = settings.hotkeys;

    if (general?.theme) {
      this.theme = general.theme;
      nativeTheme.themeSource = general.theme;
      this.syncHubBackgroundColor();
    }

    if (typeof general?.showDockIcon === 'boolean') {
      this.showDockIcon = general.showDockIcon;
      this.syncDockVisibility();
    }

    if (typeof general?.showInMenuBar === 'boolean') {
      this.showInMenuBar = general.showInMenuBar;
      if (general.showInMenuBar) {
        this.createTray();
      } else {
        this.destroyTray();
      }
    }

    let overlayLayoutChanged = false;
    if (general?.overlayPosition) {
      if (general.overlayPosition !== this.overlayPosition) {
        this.overlayPosition = general.overlayPosition;
        overlayLayoutChanged = true;
      }
    }

    if (general?.notchStyle === 'notch' || general?.notchStyle === 'pill') {
      if (general.notchStyle !== this.notchStyle) {
        this.notchStyle = general.notchStyle;
        overlayLayoutChanged = true;
      }
    }

    if (overlayLayoutChanged) {
      this.overlayManuallyPositioned = false;
      this.repositionOverlay(true);
    }

    if (typeof general?.overlayAlwaysVisible === 'boolean') {
      this.setOverlayAlwaysVisible(general.overlayAlwaysVisible);
    }

    let hotkeyLabelsChanged = false;
    if (typeof hotkeys?.toggleDictation === 'string' && hotkeys.toggleDictation !== this.toggleShortcutLabel) {
      this.toggleShortcutLabel = hotkeys.toggleDictation;
      hotkeyLabelsChanged = true;
    }
    if (typeof hotkeys?.pushToTalk === 'string' && hotkeys.pushToTalk !== this.pushToTalkShortcutLabel) {
      this.pushToTalkShortcutLabel = hotkeys.pushToTalk;
      hotkeyLabelsChanged = true;
    }
    if (hotkeyLabelsChanged) {
      this.updateTrayMenu();
    }

    if (isFullSettings(settings)) {
      this.lastSettings = settings;
      this.broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, settings);
    }
  }

  public sendAudioLevel(update: AudioLevelUpdate): void {
    this.sendToOverlay(IPC_CHANNELS.EVENT_AUDIO_LEVEL, update);
    if (this.isHubVisible()) {
      this.sendToHub(IPC_CHANNELS.EVENT_AUDIO_LEVEL, update);
    }
  }

  public sendPartialTranscript(update: PartialTranscriptUpdate): void {
    this.broadcast(IPC_CHANNELS.EVENT_PARTIAL_TRANSCRIPT, update);
  }

  public sendTranscriptCreated(item: TranscriptItem): void {
    this.broadcast(IPC_CHANNELS.EVENT_TRANSCRIPT_CREATED, item);
  }

  public sendError(error: AppError): void {
    this.broadcast(IPC_CHANNELS.EVENT_ERROR, error);
  }

  public sendRecordingStart(mode: DictationMode, timestamp = Date.now()): void {
    this.broadcast(IPC_CHANNELS.EVENT_RECORDING_START, { mode, timestamp });
  }

  public sendRecordingStop(
    reason: 'completed' | 'cancelled' | 'timeout',
    timestamp = Date.now(),
  ): void {
    this.broadcast(IPC_CHANNELS.EVENT_RECORDING_STOP, { reason, timestamp });
  }

  public sendCallUpdated(call: CallRecording): void {
    this.broadcast(IPC_CHANNELS.EVENT_CALL_UPDATED, call);
  }

  public sendToHub<C extends IpcEventChannel>(
    channel: C,
    payload: IpcEventMap[C],
  ): void {
    const win = this.getHubWindow();
    if (win && this.hubDomReady && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }

  public sendToOverlay<C extends IpcEventChannel>(
    channel: C,
    payload: IpcEventMap[C],
  ): void {
    const win = this.getOverlayWindow();
    if (win && this.overlayReady && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }

  public broadcast<C extends IpcEventChannel>(
    channel: C,
    payload: IpcEventMap[C],
  ): void {
    this.sendToOverlay(channel, payload);
    this.sendToHub(channel, payload);
  }

  /**
   * Tears down listeners, Tray, Overlay, and Hub windows.
   */
  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.isQuitting = true;
    this.clearOverlayHideTimer();

    if (this.initialized) {
      app.off('before-quit', this.handleBeforeQuit);
      screen.off('display-metrics-changed', this.handleDisplayChange);
      screen.off('display-added', this.handleDisplayChange);
      screen.off('display-removed', this.handleDisplayChange);
      nativeTheme.off('updated', this.handleNativeThemeUpdated);
      if (typeof powerMonitor?.off === 'function') {
        powerMonitor.off('resume', this.handleDisplayChange);
        powerMonitor.off('unlock-screen', this.handleDisplayChange);
      }
      this.initialized = false;
    }

    this.destroyTray();

    const overlay = this.getOverlayWindow();
    if (overlay) {
      overlay.destroy();
    }
    this.overlayWindow = null;
    this.overlayDomReady = false;
    this.overlayReady = false;

    const hub = this.getHubWindow();
    if (hub) {
      hub.destroy();
    }
    this.hubWindow = null;
    this.hubDomReady = false;
    this.hubReadyToShow = false;
  }

  private clearOverlayHideTimer(): void {
    if (this.overlayHideTimer !== null) {
      clearTimeout(this.overlayHideTimer);
      this.overlayHideTimer = null;
    }
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error('WindowManager has been disposed.');
    }
  }

  private readonly handleBeforeQuit = (): void => {
    this.isQuitting = true;
  };

  private isAnchoredOverlayPosition(): boolean {
    return (
      this.overlayPosition === 'bottom' ||
      (this.overlayPosition === 'top' && this.notchStyle !== 'pill')
    );
  }

  private readonly handleDisplayChange = (): void => {
    if (this.disposed) {
      return;
    }
    // Always re-anchor cleanly on display connect/disconnect/resize/Dock change so
    // the overlay never drifts into the middle of an external ultrawide monitor.
    this.repositionOverlay(true);
  };

  private readonly handleNativeThemeUpdated = (): void => {
    if (this.disposed) {
      return;
    }
    if (this.theme === 'system') {
      this.syncHubBackgroundColor();
    }
  };

  private syncHubBackgroundColor(): void {
    const win = this.getHubWindow();
    if (win) {
      win.setBackgroundColor(getHubBackgroundColor(this.theme));
    }
  }

  private syncDockVisibility(): void {
    if (!isMacOS() || !app.dock) {
      return;
    }

    if (this.showDockIcon || this.isHubVisible()) {
      void app.dock.show().catch(() => undefined);
    } else {
      app.dock.hide();
    }
  }

  private applyOverlayWindowLevel(win: BrowserWindow): void {
    if (win.isDestroyed()) {
      return;
    }

    if (isMacOS()) {
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true,
        skipTransformProcessType: true,
      });
    } else {
      win.setAlwaysOnTop(true, 'screen-saver');
    }

    win.setFullScreenable(false);
    if (typeof win.setMenuBarVisibility === 'function') {
      win.setMenuBarVisibility(false);
    }
  }

  private computeOverlayPlacement(): {
    display: Display;
    bounds: Rectangle;
    notchTopInset: number;
  } {
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor) ?? screen.getPrimaryDisplay();
    const bounds = calculateOverlayBounds(
      this.overlayPosition,
      this.overlaySize,
      display,
      cursor,
      this.overlayPosition === 'bottom' ? BOTTOM_OVERLAY_DOCK_GAP : OVERLAY_SCREEN_MARGIN,
      this.notchStyle,
    );
    const notchTopInset = calculateNotchTopInset(this.overlayPosition, this.notchStyle, display);
    return { display, bounds, notchTopInset };
  }

  private syncOverlayNotchInset(win: BrowserWindow, notchTopInset?: number): void {
    if (win.isDestroyed() || win.webContents.isDestroyed()) {
      return;
    }
    const inset =
      typeof notchTopInset === 'number' && Number.isFinite(notchTopInset)
        ? Math.max(0, Math.round(notchTopInset))
        : calculateNotchTopInset(this.overlayPosition, this.notchStyle);
    this.lastNotchTopInset = inset;

    if (typeof win.webContents.executeJavaScript !== 'function') {
      return;
    }
    try {
      const result = win.webContents.executeJavaScript(
        `document.documentElement.style.setProperty('--notch-top-inset', '${inset}px')`,
      );
      if (result && typeof result.catch === 'function') {
        void result.catch(() => undefined);
      }
    } catch {
      // Ignore script injection errors in partial test mocks or during teardown.
    }
  }

  private applyOverlayBounds(win: BrowserWindow): void {
    if (win.isDestroyed()) {
      return;
    }

    const { bounds, notchTopInset } = this.computeOverlayPlacement();
    this.lastNotchTopInset = notchTopInset;
    const currentBounds = typeof win.getBounds === 'function' ? win.getBounds() : null;
    const sizeChanged =
      !currentBounds ||
      currentBounds.width !== bounds.width ||
      currentBounds.height !== bounds.height;
    const toggleResizable =
      isMacOS() && sizeChanged && typeof win.setResizable === 'function';

    this.programmaticOverlayMove = true;
    try {
      if (typeof win.setMovable === 'function') {
        win.setMovable(!this.isAnchoredOverlayPosition());
      }
      if (toggleResizable) {
        win.setResizable(true);
      }
      win.setBounds(bounds, false);
      // macOS cross-DPI displays (e.g. Retina @2x <-> external @1x) sometimes apply a stale
      // backing scale on the first setBounds; verify & re-apply once if drifted.
      if (isMacOS() && typeof win.getBounds === 'function') {
        const applied = win.getBounds();
        if (
          Math.abs(applied.x - bounds.x) > 2 ||
          Math.abs(applied.y - bounds.y) > 2 ||
          applied.width !== bounds.width ||
          applied.height !== bounds.height
        ) {
          win.setBounds(bounds, false);
        }
      }
    } finally {
      if (toggleResizable && !win.isDestroyed()) {
        win.setResizable(false);
      }
      this.programmaticOverlayMove = false;
    }
    if (this.overlayDomReady || this.overlayReady) {
      this.syncOverlayNotchInset(win, notchTopInset);
    }
  }

  private clampWindowToDisplay(win: BrowserWindow): void {
    if (win.isDestroyed()) {
      return;
    }

    const current = win.getBounds();
    const display = screen.getDisplayMatching(current) ?? screen.getPrimaryDisplay();
    const workArea = display.workArea;
    const displayBounds =
      ('bounds' in display && display.bounds) ? display.bounds : workArea;
    const notchTopInset = calculateNotchTopInset(this.overlayPosition, this.notchStyle, display);
    this.lastNotchTopInset = notchTopInset;
    if (this.overlayDomReady || this.overlayReady) {
      this.syncOverlayNotchInset(win, notchTopInset);
    }

    if (this.overlayPosition === 'top' && this.notchStyle !== 'pill' && isMacOS()) {
      const nextX = clamp(
        current.x,
        displayBounds.x,
        displayBounds.x + displayBounds.width - current.width,
      );
      const nextY = clamp(
        current.y,
        displayBounds.y,
        displayBounds.y + displayBounds.height - current.height,
      );

      if (nextX !== current.x || nextY !== current.y) {
        this.programmaticOverlayMove = true;
        try {
          win.setPosition(nextX, nextY, false);
        } finally {
          this.programmaticOverlayMove = false;
        }
      }
      return;
    }

    const minX = workArea.x + CURSOR_CLAMP_PADDING;
    const maxX = workArea.x + workArea.width - current.width - CURSOR_CLAMP_PADDING;
    const minY = workArea.y + CURSOR_CLAMP_PADDING;
    const maxY = workArea.y + workArea.height - current.height - CURSOR_CLAMP_PADDING;

    const nextX = clamp(current.x, minX, maxX);
    const nextY = clamp(current.y, minY, maxY);

    if (nextX !== current.x || nextY !== current.y) {
      this.programmaticOverlayMove = true;
      try {
        win.setPosition(nextX, nextY, false);
      } finally {
        this.programmaticOverlayMove = false;
      }
    }
  }

  private configureWindowNavigationGuards(win: BrowserWindow): void {
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (isSafeExternalUrl(url)) {
        void shell.openExternal(url).catch(() => undefined);
      }
      return { action: 'deny' };
    });

    win.webContents.on('will-navigate', (event, targetUrl) => {
      const currentUrl = win.webContents.getURL();
      if (!currentUrl || targetUrl.split('#')[0] === currentUrl.split('#')[0]) {
        return;
      }

      // Allow HMR reloads on the configured dev server origin.
      const devServerUrl = this.options.devServerUrl ?? process.env.VITE_DEV_SERVER_URL;
      if (devServerUrl) {
        try {
          const devOrigin = new URL(devServerUrl).origin;
          if (new URL(targetUrl).origin === devOrigin) {
            return;
          }
        } catch {
          // Ignore malformed dev URL and fall through to block external navigation.
        }
      }

      event.preventDefault();
      if (isSafeExternalUrl(targetUrl)) {
        void shell.openExternal(targetUrl).catch(() => undefined);
      }
    });
  }

  private loadRenderer(win: BrowserWindow, view: 'hub' | 'overlay'): void {
    const target = resolveRendererTarget(view, {
      devServerUrl: this.options.devServerUrl,
      htmlPath: view === 'hub' ? this.options.hubHtmlPath : this.options.overlayHtmlPath,
    });

    const loadPromise =
      target.kind === 'url'
        ? win.loadURL(target.value)
        : win.loadFile(target.value);

    void loadPromise.catch((error) => {
      console.error(`[windows] Failed to load ${view} renderer (${target.value}):`, error);
    });
  }

  private flushCachedPayloads(win: BrowserWindow): void {
    if (win.isDestroyed() || win.webContents.isDestroyed()) {
      return;
    }
    if (this.lastSettings) {
      win.webContents.send(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, this.lastSettings);
    }
    if (this.lastAppState) {
      win.webContents.send(IPC_CHANNELS.EVENT_STATE_CHANGED, this.lastAppState);
    }
  }

  private refreshTrayPresentation(tray: Tray): void {
    if (tray.isDestroyed()) {
      return;
    }

    const status = this.lastAppState?.status ?? 'idle';
    const error = this.lastAppState?.error ?? null;
    const statusLabel = formatStatusLabel(status, error);

    tray.setImage(createTrayIconImage(status, this.options.trayIconPath));
    tray.setToolTip(`Open Flow — ${statusLabel}`);
    tray.setContextMenu(this.buildTrayMenu(status, statusLabel));
  }

  private buildTrayMenu(status: DictationStatus, statusLabel: string): Menu {
    const isRecording = status === 'listening';
    const isBusy = status === 'listening' || status === 'processing' || status === 'injecting';
    const overlayVisible = this.isOverlayVisible();
    const hotkeyHint = this.toggleShortcutLabel || this.pushToTalkShortcutLabel;

    const template: MenuItemConstructorOptions[] = [
      {
        label: `Open Flow — ${statusLabel}`,
        enabled: false,
      },
      { type: 'separator' },
      {
        label: isRecording ? 'Stop Dictation' : 'Start Dictation',
        ...(hotkeyHint ? { sublabel: hotkeyHint } : {}),
        enabled: status === 'idle' || status === 'listening' || status === 'error',
        click: () => {
          if (isRecording) {
            if (this.callbacks.onStopDictation) {
              this.callbacks.onStopDictation();
            } else {
              this.callbacks.onToggleDictation?.();
            }
          } else if (this.callbacks.onStartDictation) {
            this.callbacks.onStartDictation();
          } else {
            this.callbacks.onToggleDictation?.();
          }
        },
      },
      ...(isBusy
        ? [
            {
              label: 'Cancel Dictation',
              click: () => {
                this.callbacks.onCancelDictation?.();
              },
            } satisfies MenuItemConstructorOptions,
          ]
        : []),
      { type: 'separator' },
      {
        label: 'Open Hub',
        click: () => {
          this.openHub();
        },
      },
      {
        label: 'Show Floating Pill',
        type: 'checkbox',
        checked: overlayVisible,
        click: () => {
          if (this.callbacks.onToggleOverlay) {
            this.callbacks.onToggleOverlay(!overlayVisible);
          } else {
            this.toggleOverlay(!overlayVisible);
          }
        },
      },
      {
        label: 'Overlay Position',
        submenu: [
          {
            label: 'Top Center (Notch)',
            type: 'radio',
            checked: this.overlayPosition === 'top',
            click: () => {
              this.notchStyle = 'notch';
              this.setOverlayPosition('top');
            },
          },
          {
            label: 'Bottom Center',
            type: 'radio',
            checked: this.overlayPosition === 'bottom',
            click: () => this.setOverlayPosition('bottom'),
          },
          {
            label: 'Near Cursor',
            type: 'radio',
            checked: this.overlayPosition === 'cursor',
            click: () => this.setOverlayPosition('cursor'),
          },
        ],
      },
      {
        label: 'Settings…',
        accelerator: isMacOS() ? 'Command+,' : 'Control+,',
        click: () => {
          this.openHub({ tab: 'settings' });
        },
      },
      { type: 'separator' },
      {
        label: 'Quit Open Flow',
        accelerator: isMacOS() ? 'Command+Q' : 'Control+Q',
        click: () => {
          this.isQuitting = true;
          if (this.callbacks.onQuit) {
            this.callbacks.onQuit();
          } else {
            app.quit();
          }
        },
      },
    ];

    return Menu.buildFromTemplate(template);
  }
}

export function createWindowManager(options?: WindowManagerOptions): WindowManager {
  return new WindowManager(options);
}
