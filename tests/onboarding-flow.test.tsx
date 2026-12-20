// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoot } from '../src/renderer/hub/main';
import {
  AkaiOnboardingFlow,
  ONBOARDING_STORAGE_KEY,
  clearOnboardingState,
  loadOnboardingState,
  resolveRouteOnboardingIntent,
} from '../src/renderer/hub/onboarding/AkaiOnboardingFlow';
import { SettingsView } from '../src/renderer/hub/views/SettingsView';
import { HomeView } from '../src/renderer/hub/views/HomeView';
import { createWebOpenFlowApi, installWebShim } from '../src/renderer/shared/webShim';
import { buildMilestoneSummary } from '../src/shared/milestones';
import { IPC_CHANNELS, type NativeInputEvent } from '../src/shared/types';

const require = createRequire(import.meta.url);
const { createApp } = require('../server/index.js');

const REMOTE_RELEASE_DMG_URL =
  'https://github.com/Anidorca/open-flow/releases/download/v0.3.0/Open-Flow-0.3.0-arm64.dmg';

function ensureMatchMedia(): void {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }
}

describe('Wispr 4-Step Onboarding, MX Keys/Mouse & Live Transcription Notch Flow', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    ensureMatchMedia();
    installWebShim({ force: true });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/installer/info')) {
          return new Response(
            JSON.stringify({
              available: true,
              filename: 'Open Flow-0.3.0-arm64.dmg',
              downloadFilename: 'Open-Flow-0.3.0-arm64.dmg',
              version: '0.3.0',
              arch: 'arm64',
              platform: 'darwin',
              sizeBytes: 122183581,
              sizeFormatted: '116.5 MB',
              signed: 'ad-hoc',
              sha256: 'a1b2c3d4e5f600112233445566778899',
              downloadUrl: '/download/mac',
              remoteUrl: REMOTE_RELEASE_DMG_URL,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    clearOnboardingState();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('resolves 4-step web routes cleanly while ignoring Electron file://.../hub/index.html paths', () => {
    expect(
      resolveRouteOnboardingIntent(
        '/Applications/Open Flow.app/Contents/Resources/dist/renderer/hub/index.html',
        '',
      ),
    ).toEqual({
      forceShow: false,
      forceHub: false,
    });
    expect(resolveRouteOnboardingIntent('/permissions', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'permissions',
    });
    expect(resolveRouteOnboardingIntent('/signup', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'permissions',
    });
    expect(resolveRouteOnboardingIntent('/shortcut', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'shortcut',
    });
    expect(resolveRouteOnboardingIntent('/test', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'test',
    });
    expect(resolveRouteOnboardingIntent('/install', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'ready',
    });
    expect(resolveRouteOnboardingIntent('/app', '')).toEqual({
      forceShow: false,
      forceHub: true,
    });
    expect(resolveRouteOnboardingIntent('/', '#install')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'ready',
    });
  });

  it('runs the full 4-step Wispr onboarding with zero corporate fields, MX Keys + MX Mouse detection, Live Notch checking, remoteUrl download, and Hub Home transition', async () => {
    const { unmount } = render(<AppRoot webMode={true} />);

    // First visit launches at Step 1: Permissions
    expect(screen.getByTestId('akai-onboarding-flow')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /allow mic & typing/i })).toBeInTheDocument();

    // ZERO corporate fields anywhere in onboarding
    expect(screen.queryByLabelText(/full name/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/organization|workspace name/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/team size|company size/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/department/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/work email/i)).not.toBeInTheDocument();

    // Wait for initial async hydration (settings + permissions + installer metadata)
    await act(async () => {
      await Promise.resolve();
    });

    // Allow microphone in web mode and continue to Step 2
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^allow$/i }));
    });
    await waitFor(() => {
      expect(screen.getByText(/allowed ✓/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/needed after mac install/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 2: Shortcut (MX Keys + MX Mouse)
    expect(screen.getByRole('heading', { level: 1, name: /pick your shortcut/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^mx keys$/i }));
    expect(screen.getByRole('tab', { name: /^mx keys$/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('radio', { name: /ctrl \+ option/i })).toHaveAttribute('aria-checked', 'true');

    // Live MX Keys (Control+Alt) detection
    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft', ctrlKey: true, altKey: true });
    expect(screen.getByRole('status')).toHaveTextContent(/holding ctrl \+ option/i);
    fireEvent.keyUp(window, { key: 'Alt', code: 'AltLeft', ctrlKey: false, altKey: false });
    expect(screen.getByRole('status')).toHaveTextContent(/detected ✓/i);

    // Switch to MX Mouse tab -> Mouse 4 live detection + Mouse 5 = Send toggle
    fireEvent.click(screen.getByRole('tab', { name: /^mx mouse$/i }));
    fireEvent.mouseDown(window, { button: 3 });
    expect(screen.getByRole('status')).toHaveTextContent(/holding mouse 4 \(back\)/i);
    fireEvent.mouseUp(window, { button: 3 });
    expect(screen.getByRole('status')).toHaveTextContent(/detected ✓ · mouse 4 \(back\)/i);

    const mouse5Switch = screen.getByRole('switch', { name: /mouse 5 \(forward\) = send \/ enter/i });
    expect(mouse5Switch).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(mouse5Switch);
    expect(mouse5Switch).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 3: Test Voice & Live Bottom Pill (defaults to Bottom Bar, Top Notch still available)
    expect(screen.getByRole('heading', { level: 1, name: /try speaking now/i })).toBeInTheDocument();
    const notch = screen.getByTestId('live-transcription-notch');
    expect(notch).toHaveAttribute('data-notch-state', 'ready');
    expect(screen.getByRole('radio', { name: /bottom bar/i })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /top notch/i })).toHaveAttribute('aria-checked', 'false');

    // Toggle Top Notch and back to Bottom Bar to confirm placement selector works
    fireEvent.click(screen.getByRole('radio', { name: /top notch/i }));
    expect(screen.getByRole('radio', { name: /top notch/i })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: /bottom bar/i }));
    expect(screen.getByRole('radio', { name: /bottom bar/i })).toHaveAttribute('aria-checked', 'true');

    // Run Simulate Voice Test and verify Bottom Pill (× | 10-bar white waveform | ✓) -> Checking -> Checked + Outcome Card
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: /simulate voice test/i }));
    expect(notch).toHaveAttribute('data-notch-state', 'listening');
    expect(screen.getByRole('button', { name: /cancel voice test/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/live microphone waveform/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /finish voice test/i })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1450);
    });
    expect(notch).toHaveAttribute('data-notch-state', 'checking');
    expect(notch).toHaveTextContent(/checking & cleaning text/i);

    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(notch).toHaveAttribute('data-notch-state', 'checked');
    expect(screen.getByTestId('onboarding-checked-popup-card')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^copy$/i })).toBeInTheDocument();
    expect(screen.getByText(/checked ✓/i)).toBeInTheDocument();
    expect(screen.getByText("Hey, let's meet Friday at 4.")).toBeInTheDocument();
    expect(
      screen.getByText(/Heard: “Umm hey, let's meet Friday at 3, no actually 4”/i),
    ).toBeInTheDocument();
    vi.useRealTimers();

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 4: Ready & Direct GitHub Release download URL (remoteUrl)
    expect(screen.getByRole('heading', { level: 1, name: /you’re ready to flow/i })).toBeInTheDocument();
    expect(screen.getByText(/152 WPM/i)).toBeInTheDocument();
    expect(screen.getByText(/\+ Mouse 4 \(Back\) · M5 Send/i)).toBeInTheDocument();

    const downloadLink = await screen.findByRole('link', { name: /download mac app \(v0\.3\.0\)/i });
    expect(downloadLink).toHaveAttribute('href', REMOTE_RELEASE_DMG_URL);
    expect(downloadLink).not.toHaveAttribute('download');
    downloadLink.addEventListener('click', (event) => event.preventDefault(), { once: true });
    fireEvent.click(downloadLink);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /open web dashboard/i }));
    });

    // Transitions directly into Hub Home displaying active shortcuts, Bottom Bar badge & Milestone Card
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByTestId('home-keyboard-shortcut')).toHaveTextContent('Ctrl + Option');
      expect(screen.getByTestId('home-mouse-shortcut')).toHaveTextContent('Mouse 4 (Back)');
      expect(screen.getByTestId('home-mouse-send-shortcut')).toHaveTextContent('Mouse 5 (Forward) · Send');
      expect(screen.getByTestId('home-notch-badge')).toHaveTextContent('Bottom Bar');
      expect(screen.getByTestId('home-milestone-card')).toBeInTheDocument();
    });

    // Verify persisted onboarding record and settings
    const saved = loadOnboardingState();
    expect(saved?.completed).toBe(true);
    expect(saved?.hotkeyVerified).toBe(true);
    expect(saved?.mouseVerified).toBe(true);
    expect(saved?.installerDownloaded).toBe(true);
    expect(saved?.testedTranscript).toBe("Hey, let's meet Friday at 4.");

    const settings = await window.openflow.settings.get();
    expect(settings.hotkeys.pushToTalk).toBe('Control+Alt');
    expect(settings.hotkeys.mouseButton).toBe('Mouse4');
    expect(settings.hotkeys.mouseSendButton).toBe('Mouse5');
    expect(settings.hotkeys.keyboardPreset).toBe('mx-keys');
    expect(settings.general.overlayPosition).toBe('bottom');
    expect(settings.general.notchStyle).toBe('pill');
    expect(settings.general.overlayAlwaysVisible).toBe(true);
    expect(settings.onboarding?.completed).toBe(true);

    // Clicking "Setup" in the Hub header re-opens onboarding at Step 1
    fireEvent.click(screen.getByRole('button', { name: /^setup$/i }));
    expect(screen.getByTestId('akai-onboarding-flow')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /allow mic & typing/i })).toBeInTheDocument();

    // Remounting AppRoot after completion opens directly into the Hub workspace
    unmount();
    render(<AppRoot webMode={true} />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    });
  });

  it('streams native CGEvent input in Electron mode, handles corrupted localStorage, and persists SettingsView MX/Notch options', async () => {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '{corrupt-json!!!');
    expect(loadOnboardingState()).toBeNull();

    let nativeListener: ((event: NativeInputEvent) => void) | undefined;
    const setTestModeSpy = vi.fn(async (enabled: boolean) => ({
      active: enabled,
      helperAvailable: true,
    }));
    const updateSpy = vi.fn(async (patch: Record<string, unknown>) => patch);

    (window as unknown as Record<string, unknown>).openflow = {
      app: {
        checkPermissions: vi.fn(async () => ({ microphone: 'granted', accessibility: 'granted' })),
        requestPermission: vi.fn(async () => true),
        openPermissionSettings: vi.fn(async () => true),
      },
      input: {
        setTestMode: setTestModeSpy,
      },
      events: {
        onNativeInput: (cb: (event: NativeInputEvent) => void) => {
          nativeListener = cb;
          return () => {
            nativeListener = undefined;
          };
        },
      },
      settings: {
        get: vi.fn(async () => ({
          general: { overlayPosition: 'bottom', notchStyle: 'pill', overlayAlwaysVisible: true },
          hotkeys: { pushToTalk: 'Control+Alt', mouseButton: '', mouseSendButton: '', keyboardPreset: 'mx-keys' },
        })),
        update: updateSpy,
      },
    };

    const onComplete = vi.fn();
    const { unmount } = render(
      <AkaiOnboardingFlow initialStep="shortcut" webMode={false} onComplete={onComplete} />,
    );

    expect(setTestModeSpy).toHaveBeenCalledWith(true);

    // Native CGEvent Mouse 4 press detected cleanly on MX Mouse tab
    fireEvent.click(screen.getByRole('tab', { name: /^mx mouse$/i }));
    act(() => {
      nativeListener?.({
        kind: 'mouse',
        action: 'down',
        trigger: 'Mouse4',
        held: ['Mouse4'],
        buttonNumber: 3,
        timestamp: Date.now(),
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent(/holding mouse 4 \(back\)/i);
    act(() => {
      nativeListener?.({
        kind: 'mouse',
        action: 'up',
        trigger: 'Mouse4',
        held: [],
        buttonNumber: 3,
        timestamp: Date.now(),
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent(/detected ✓ · mouse 4 \(back\)/i);

    // Jump to Ready step in Electron mode (no Download Mac App link)
    fireEvent.click(screen.getByRole('button', { name: /^done$/i }));
    expect(screen.queryByRole('link', { name: /download mac app/i })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /start using open flow/i }));
    });
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        onboarding: expect.objectContaining({
          completed: true,
          macAppInstalled: true,
          mouseVerified: true,
        }),
      }),
    );

    unmount();
    expect(setTestModeSpy).toHaveBeenCalledWith(false);

    // Verify SettingsView exposes MX Keys / MX Mouse Shortcuts + Transcription Notch controls
    installWebShim({ force: true });
    const onSave = vi.fn();
    render(<SettingsView onSave={onSave} />);

    fireEvent.click(screen.getByRole('radio', { name: /^mouse 4 \(back\)$/i }));
    const mouseSendGroup = screen.getByRole('radiogroup', { name: /mx mouse send button/i });
    const mouse5SendBtn = Array.from(mouseSendGroup.querySelectorAll('button')).find((b) =>
      /mouse 5 \(forward\)/i.test(b.textContent ?? ''),
    );
    expect(mouse5SendBtn).toBeDefined();
    fireEvent.click(mouse5SendBtn!);

    fireEvent.click(screen.getByRole('radio', { name: /bottom bar/i }));
    fireEvent.click(screen.getByRole('radio', { name: /floating pill/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /save settings/i }));
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        mouseButton: 'Mouse4',
        mouseSendButton: 'Mouse5',
        overlayPosition: 'bottom',
        notchStyle: 'pill',
      }),
    );
  });

  it('Step 2 custom recorder cancels cleanly on Escape, records multi-key Control+Alt on release without committing bare Control, and allows toggling/clearing MX Mouse', async () => {
    let nativeListener: ((event: NativeInputEvent) => void) | undefined;
    const updateSpy = vi.fn(async (patch: Record<string, unknown>) => patch);

    (window as unknown as Record<string, unknown>).openflow = {
      app: {
        checkPermissions: vi.fn(async () => ({ microphone: 'granted', accessibility: 'granted' })),
        requestPermission: vi.fn(async () => true),
        openPermissionSettings: vi.fn(async () => true),
      },
      input: {
        setTestMode: vi.fn(async (enabled: boolean) => ({ active: enabled, helperAvailable: true })),
      },
      events: {
        onNativeInput: (cb: (event: NativeInputEvent) => void) => {
          nativeListener = cb;
          return () => {
            nativeListener = undefined;
          };
        },
      },
      settings: {
        get: vi.fn(async () => ({
          general: { overlayPosition: 'bottom', notchStyle: 'pill', overlayAlwaysVisible: true },
          hotkeys: {
            pushToTalk: 'Fn',
            mouseButton: '',
            mouseSendButton: '',
            keyboardPreset: 'macbook',
          },
        })),
        update: updateSpy,
      },
    };

    const onComplete = vi.fn();
    render(<AkaiOnboardingFlow initialStep="shortcut" webMode={false} onComplete={onComplete} />);

    // Wait for initial settings hydration (pushToTalk: 'Fn')
    await waitFor(() => {
      expect(screen.getByLabelText(/active shortcut fn \(globe\)/i)).toBeInTheDocument();
    });

    // 1. Escape via DOM cancels custom recording without saving "Escape"
    fireEvent.click(screen.getByRole('button', { name: /record custom key or mouse button/i }));
    expect(screen.getByRole('button', { name: /press any key or mouse button/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.getByRole('button', { name: /record custom key or mouse button/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/active shortcut fn \(globe\)/i)).toBeInTheDocument();

    // 2. Escape via native CGEvent also cancels without saving "Escape"
    fireEvent.click(screen.getByRole('button', { name: /record custom key or mouse button/i }));
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Escape',
        held: ['Escape'],
        keyCode: 53,
        timestamp: Date.now(),
      });
    });
    expect(screen.getByRole('button', { name: /record custom key or mouse button/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/active shortcut fn \(globe\)/i)).toBeInTheDocument();

    // 3. Multi-key Control+Alt via native CGEvent: first modifier down does NOT commit bare Control!
    fireEvent.click(screen.getByRole('button', { name: /record custom key or mouse button/i }));
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Ctrl',
        held: ['Ctrl'],
        timestamp: Date.now(),
      });
    });
    // Still recording after bare Ctrl down!
    expect(screen.getByRole('button', { name: /press any key or mouse button/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/active shortcut ctrl$/i)).not.toBeInTheDocument();

    // Add Alt while still holding Ctrl -> still recording until release!
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Ctrl+Alt',
        held: ['Ctrl', 'Alt'],
        timestamp: Date.now(),
      });
    });
    expect(screen.getByRole('button', { name: /press any key or mouse button/i })).toBeInTheDocument();

    // Release Alt -> commits Control+Alt!
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'up',
        trigger: 'Alt',
        held: ['Ctrl'],
        timestamp: Date.now(),
      });
    });
    expect(screen.getByRole('button', { name: /record custom key or mouse button/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/active shortcut ctrl \+ option/i)).toBeInTheDocument();

    // 4. RightAlt recorded on modifier release
    fireEvent.click(screen.getByRole('button', { name: /record custom key or mouse button/i }));
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'RightAlt',
        held: ['RightAlt'],
        timestamp: Date.now(),
      });
    });
    expect(screen.getByRole('button', { name: /press any key or mouse button/i })).toBeInTheDocument();
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'up',
        trigger: 'RightAlt',
        held: [],
        timestamp: Date.now(),
      });
    });
    expect(screen.getByLabelText(/active shortcut right option/i)).toBeInTheDocument();

    // 5. MX Mouse Mouse4 can be toggled off and cleared so clicking MX Mouse tab doesn't lock it in
    fireEvent.click(screen.getByRole('tab', { name: /^mx mouse$/i }));
    const mouse4Switch = screen.getByRole('switch', {
      name: /enable mx mouse talk button \(mouse 4\)/i,
    });
    expect(mouse4Switch).toHaveAttribute('aria-checked', 'true');

    // Toggle Mouse4 OFF
    fireEvent.click(mouse4Switch);
    expect(mouse4Switch).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('status')).toHaveTextContent(/mx mouse talk button is off/i);

    // Switching away and returning respects the user's OFF toggle
    fireEvent.click(screen.getByRole('tab', { name: /^mx keys$/i }));
    fireEvent.click(screen.getByRole('tab', { name: /^mx mouse$/i }));
    expect(
      screen.getByRole('switch', { name: /enable mx mouse talk button \(mouse 4\)/i }),
    ).toHaveAttribute('aria-checked', 'false');

    // Re-enable Mouse4 + Mouse5, then Clear resets both cleanly
    fireEvent.click(screen.getByRole('switch', { name: /enable mx mouse talk button \(mouse 4\)/i }));
    fireEvent.click(screen.getByRole('switch', { name: /mouse 5 \(forward\) = send \/ enter/i }));
    expect(
      screen.getByRole('switch', { name: /enable mx mouse talk button \(mouse 4\)/i }),
    ).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', { name: /^clear$/i }));
    expect(
      screen.getByRole('switch', { name: /enable mx mouse talk button \(mouse 4\)/i }),
    ).toHaveAttribute('aria-checked', 'false');
    expect(
      screen.getByRole('switch', { name: /mouse 5 \(forward\) = send \/ enter/i }),
    ).toHaveAttribute('aria-checked', 'false');

    // Complete setup and confirm mouseButton is empty & mouseVerified is false
    fireEvent.click(screen.getByRole('button', { name: /^done$/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /start using open flow/i }));
    });
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        hotkeys: expect.objectContaining({
          pushToTalk: 'RightAlt',
          mouseButton: '',
          mouseSendButton: '',
        }),
      }),
    );
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        onboarding: expect.objectContaining({
          mouseVerified: false,
        }),
      }),
    );
  });

  it('Step 1 Electron does not double-open System Settings and applies desktop safe-area class; Step 3 supports hold (>=260ms), tap toggle, Electron IPC dictation, API key saving, and multi-key native release', async () => {
    const requestPermissionSpy = vi.fn(async () => false);
    const openPermissionSettingsSpy = vi.fn(async () => true);
    const dictationStartSpy = vi.fn(async () => undefined);
    const dictationStopSpy = vi
      .fn<() => Promise<{ rawText?: string; formattedText?: string; wpm?: number } | null>>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        rawText: "Umm hey, let's meet Friday at 3, no actually 4",
        formattedText: "Umm hey, let's meet Friday at 3, no actually 4",
        wpm: 164,
      })
      .mockResolvedValueOnce({
        rawText: 'Uh ship the build now',
        formattedText: 'Ship the build now.',
        wpm: 145,
      });
    const settingsUpdateSpy = vi.fn(async (patch: Record<string, unknown>) => patch);
    let nativeListener: ((event: NativeInputEvent) => void) | undefined;

    // Install a fake webkitSpeechRecognition & fetch spy to PROVE Electron mode never uses either!
    const fakeSpeechCtor = vi.fn();
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = fakeSpeechCtor;
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    (window as unknown as Record<string, unknown>).openflow = {
      app: {
        checkPermissions: vi.fn(async () => ({
          microphone: 'not-determined',
          accessibility: 'not-determined',
        })),
        requestPermission: requestPermissionSpy,
        openPermissionSettings: openPermissionSettingsSpy,
      },
      input: {
        setTestMode: vi.fn(async (enabled: boolean) => ({ active: enabled, helperAvailable: true })),
      },
      dictation: {
        start: dictationStartSpy,
        stop: dictationStopSpy,
        cancel: vi.fn(async () => undefined),
      },
      events: {
        onNativeInput: (cb: (event: NativeInputEvent) => void) => {
          nativeListener = cb;
          return () => {
            nativeListener = undefined;
          };
        },
        onPartialTranscript: vi.fn(() => () => undefined),
        onAudioLevel: vi.fn(() => () => undefined),
        onError: vi.fn(() => () => undefined),
      },
      settings: {
        get: vi.fn(async () => ({
          general: { overlayPosition: 'bottom', notchStyle: 'pill', overlayAlwaysVisible: true },
          hotkeys: {
            pushToTalk: 'Control+Alt',
            mouseButton: '',
            mouseSendButton: '',
            keyboardPreset: 'mx-keys',
          },
          transcription: {
            sttProvider: 'openai',
            sttModel: 'whisper-1',
            language: 'auto',
            openaiApiKey: '',
            groqApiKey: '',
            deepgramApiKey: '',
            localWhisperModelPath: '',
            customEndpointUrl: '',
          },
        })),
        update: settingsUpdateSpy,
      },
    };

    render(<AkaiOnboardingFlow initialStep="permissions" webMode={false} onComplete={vi.fn()} />);

    // Desktop class applied so macOS traffic lights at x:12..80 never overlap .akai-brand
    expect(screen.getByTestId('akai-onboarding-flow')).toHaveClass('is-desktop');

    // Step 1: clicking Accessibility Allow calls requestPermission ONLY (no duplicate openPermissionSettings!)
    const allowButtons = screen.getAllByRole('button', { name: /^allow$/i });
    await act(async () => {
      fireEvent.click(allowButtons[1]!);
    });
    expect(requestPermissionSpy).toHaveBeenCalledWith('accessibility');
    expect(openPermissionSettingsSpy).not.toHaveBeenCalled();

    // Jump to Step 3: Test Voice
    fireEvent.click(screen.getByRole('button', { name: /test voice/i }));
    await act(async () => {
      await Promise.resolve();
    });

    const speakBtn = screen.getByRole('button', { name: /hold or click to speak/i });
    const notch = screen.getByTestId('live-transcription-notch');

    // 1. Hold >= 260ms press-and-hold starts on pointerDown and stops & checks on pointerUp!
    vi.useFakeTimers();
    fireEvent.pointerDown(speakBtn, { pointerId: 1, button: 0, pointerType: 'mouse' });
    expect(notch).toHaveAttribute('data-notch-state', 'listening');
    expect(dictationStartSpy).toHaveBeenCalledTimes(1);
    expect(fakeSpeechCtor).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(320);
    });
    fireEvent.pointerUp(speakBtn, { pointerId: 1, button: 0, pointerType: 'mouse' });
    // Trailing browser click after pointerUp must be ignored
    fireEvent.click(speakBtn);

    expect(dictationStopSpy).toHaveBeenCalledTimes(1);
    expect(notch).toHaveAttribute('data-notch-state', 'checking');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    // Missing API key is NEVER swallowed as "No words were heard" — opens key box with clear message!
    expect(screen.getByRole('alert')).toHaveTextContent(/add an openai or groq api key/i);
    expect(screen.getByLabelText(/openai or groq api key/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    // 2. Paste Groq API key -> auto-saved via settings.update before transcribing!
    // Quick tap (< 260ms) toggles listening ON, second tap toggles OFF!
    fireEvent.change(screen.getByLabelText(/openai or groq api key/i), {
      target: { value: 'gsk_test_onboarding_key_123' },
    });

    await act(async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: /hold or click to speak/i }), {
        pointerId: 2,
        button: 0,
        pointerType: 'mouse',
      });
      await Promise.resolve();
    });
    expect(settingsUpdateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        transcription: expect.objectContaining({
          sttProvider: 'groq',
          groqApiKey: 'gsk_test_onboarding_key_123',
        }),
      }),
    );
    expect(notch).toHaveAttribute('data-notch-state', 'listening');

    // Quick release (80ms < 260ms) keeps listening ON!
    act(() => {
      vi.advanceTimersByTime(80);
    });
    fireEvent.pointerUp(screen.getByRole('button', { name: /stop & check text/i }), {
      pointerId: 2,
      button: 0,
      pointerType: 'mouse',
    });
    fireEvent.click(screen.getByRole('button', { name: /stop & check text/i }));
    expect(notch).toHaveAttribute('data-notch-state', 'listening');
    expect(dictationStopSpy).toHaveBeenCalledTimes(1);

    // Second quick tap stops & checks!
    act(() => {
      vi.advanceTimersByTime(150);
    });
    fireEvent.pointerDown(screen.getByRole('button', { name: /stop & check text/i }), {
      pointerId: 3,
      button: 0,
      pointerType: 'mouse',
    });
    fireEvent.pointerUp(screen.getByRole('button', { name: /stop & check text/i }), {
      pointerId: 3,
      button: 0,
      pointerType: 'mouse',
    });
    expect(dictationStopSpy).toHaveBeenCalledTimes(2);
    expect(notch).toHaveAttribute('data-notch-state', 'checking');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(notch).toHaveAttribute('data-notch-state', 'checked');
    expect(notch).toHaveTextContent(/164 WPM/i);
    expect(screen.getByText("Hey, let's meet Friday at 4.")).toBeInTheDocument();
    expect(screen.getAllByText(/164 WPM/i).length).toBeGreaterThanOrEqual(1);

    // 3. Multi-key native release: holding Control+Alt starts, releasing constituent 'Control' stops & checks!
    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Ctrl+Alt',
        held: ['Ctrl', 'Alt'],
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(notch).toHaveAttribute('data-notch-state', 'listening');

    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'up',
        trigger: 'Ctrl',
        held: ['Alt'],
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(dictationStopSpy).toHaveBeenCalledTimes(3);
    expect(notch).toHaveAttribute('data-notch-state', 'checking');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(notch).toHaveAttribute('data-notch-state', 'checked');
    expect(screen.getByText('Ship the build now.')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.useRealTimers();
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  });

  it('Step 3 Web mode joins SpeechRecognition segments with spaces and handles 401 MISSING_API_KEY clearly', async () => {
    let createdRec: {
      onresult: ((e: unknown) => void) | null;
      onerror: ((e: unknown) => void) | null;
      onend: (() => void) | null;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      abort: ReturnType<typeof vi.fn>;
    } | null = null;

    class MockSpeechRecognition {
      continuous = false;
      interimResults = false;
      lang = '';
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        createdRec = this;
      }
    }

    (window as unknown as Record<string, unknown>).SpeechRecognition = MockSpeechRecognition;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: vi.fn() }],
        })),
      },
    });

    // Mock MediaRecorder so /api/transcribe 401 path is exercised when no Web Speech text was produced
    class MockMediaRecorder {
      state: 'inactive' | 'recording' = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
        this.ondataavailable?.({ data: new Blob(['fake-audio'], { type: 'audio/webm' }) });
      }
      stop() {
        this.state = 'inactive';
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes('/api/transcribe')) {
          return new Response(
            JSON.stringify({
              error: { code: 'MISSING_API_KEY', message: 'Missing API key for transcription provider "groq".' },
            }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    render(<AkaiOnboardingFlow initialStep="test" webMode={true} onComplete={vi.fn()} />);

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /hold or click to speak/i }));
      await Promise.resolve();
    });
    expect(createdRec).not.toBeNull();

    // Emit multiple results WITHOUT trailing spaces -> must join with space, NOT smash together!
    act(() => {
      createdRec?.onresult?.({
        resultIndex: 0,
        results: {
          length: 2,
          0: { isFinal: true, length: 1, 0: { transcript: 'Umm hey' } },
          1: { isFinal: true, length: 1, 0: { transcript: "let's meet Friday" } },
        },
      });
    });
    expect(screen.getByText("Umm hey let's meet Friday")).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /stop & check text/i }));
    await act(async () => {
      vi.advanceTimersByTime(700);
      await Promise.resolve();
    });
    expect(screen.getByText("Hey let's meet Friday.")).toBeInTheDocument();

    // Second run: SpeechRecognition produces no text -> /api/transcribe returns 401 MISSING_API_KEY -> helpful alert + key input shown!
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /hold or click to speak/i }));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /stop & check text/i }));
      await Promise.resolve();
      await Promise.resolve();
      vi.advanceTimersByTime(700);
      await Promise.resolve();
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/requires an openai or groq api key/i);
    expect(screen.getByLabelText(/openai or groq api key/i)).toBeInTheDocument();

    vi.useRealTimers();
    delete (window as unknown as Record<string, unknown>).SpeechRecognition;
  });
});

describe('Server Onboarding & Mac Installer Endpoints', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('serves /api/installer/info, /download/mac, SPA routes (/signup, /install), and persisted /api/onboarding even inside a dotfile directory', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'openflow-onboarding-srv-'));
    tempDirs.push(tmpRoot);
    const tmpDir = path.join(tmpRoot, '.t3-dotdir-test');

    const fakeDmgDir = path.join(tmpDir, 'release', '0.3.0');
    const fakeDistDir = path.join(tmpDir, 'dist-web');
    fs.mkdirSync(fakeDmgDir, { recursive: true });
    fs.mkdirSync(fakeDistDir, { recursive: true });
    fs.writeFileSync(path.join(fakeDistDir, 'index.html'), '<!doctype html><title>Open Flow</title>');
    const fakeDmgPath = path.join(fakeDmgDir, 'Open Flow-0.3.0-arm64.dmg');
    const dmgBytes = Buffer.from('FAKE-DMG-PAYLOAD-OPEN-FLOW-0.3.0');
    fs.writeFileSync(fakeDmgPath, dmgBytes);

    const { app } = createApp({
      dataDir: path.join(tmpDir, 'data'),
      releaseDir: path.join(tmpDir, 'release'),
      distWebDir: fakeDistDir,
    });

    const server = await new Promise<import('node:http').Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}`;

      // 1. Health reports onboarding + macInstaller capabilities
      const healthRes = await fetch(`${base}/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as { capabilities: Record<string, boolean> };
      expect(health.capabilities.onboarding).toBe(true);
      expect(health.capabilities.macInstaller).toBe(true);

      // 2. Installer metadata endpoint returns real size + SHA-256 without leaking filePath
      const infoRes = await fetch(`${base}/api/installer/info`);
      expect(infoRes.status).toBe(200);
      const info = (await infoRes.json()) as Record<string, unknown>;
      expect(info.available).toBe(true);
      expect(info.sizeBytes).toBe(dmgBytes.length);
      expect(typeof info.sha256).toBe('string');
      expect((info.sha256 as string).length).toBe(64);
      expect(info.filePath).toBeUndefined();

      // 3. DMG download streams exact bytes with attachment header
      const dlRes = await fetch(`${base}/download/mac`);
      expect(dlRes.status).toBe(200);
      expect(dlRes.headers.get('content-disposition')).toContain('Open-Flow-0.3.0-arm64.dmg');
      const dlBuf = Buffer.from(await dlRes.arrayBuffer());
      expect(dlBuf.equals(dmgBytes)).toBe(true);

      // 3b. SPA routes (/signup, /install) serve index.html cleanly even under a dotfile dir
      const signupRes = await fetch(`${base}/signup`);
      expect(signupRes.status).toBe(200);
      expect(await signupRes.text()).toContain('Open Flow');
      const installRes = await fetch(`${base}/install`);
      expect(installRes.status).toBe(200);

      // 4. Onboarding endpoint rejects malformed email and array payloads
      const badBodyRes = await fetch(`${base}/api/onboarding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(['not', 'an', 'object']),
      });
      expect(badBodyRes.status).toBe(400);

      const badEmailRes = await fetch(`${base}/api/onboarding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          completed: true,
          account: { fullName: 'Anid', email: 'bad-email' },
        }),
      });
      expect(badEmailRes.status).toBe(400);

      // 5. Valid POST persists and GET reads back
      const saveRes = await fetch(`${base}/api/onboarding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          completed: true,
          lastStep: 'ready',
          account: {
            fullName: 'Anid Aliji',
            email: 'anid@orcainternational.ch',
            workspaceName: 'Orca International',
            teamSize: '21-200',
            role: 'Founder / Executive',
            useCases: ['Dictation', 'Calls'],
          },
          macAppInstalled: true,
        }),
      });
      expect(saveRes.status).toBe(200);
      const savedJson = (await saveRes.json()) as {
        setupId: string;
        completed: boolean;
        account: { fullName: string; email: string };
      };
      expect(savedJson.setupId).toMatch(/^of_/);
      expect(savedJson.completed).toBe(true);
      expect(savedJson.account.fullName).toBe('Anid Aliji');

      const getRes = await fetch(`${base}/api/onboarding`);
      expect(getRes.status).toBe(200);
      const fetched = (await getRes.json()) as { setupId: string; completed: boolean };
      expect(fetched.setupId).toBe(savedJson.setupId);
      expect(fetched.completed).toBe(true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('returns clean 404 on /download/mac when no DMG exists', async () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openflow-no-dmg-'));
    tempDirs.push(emptyDir);

    const { app } = createApp({ releaseDir: emptyDir });
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/download/mac`);
      expect(res.status).toBe(404);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe('INSTALLER_NOT_FOUND');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('redirects /download/mac to remote GitHub Release URL when no local DMG exists and fallback URL is configured', async () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openflow-remote-dmg-'));
    tempDirs.push(emptyDir);
    const remoteUrl = REMOTE_RELEASE_DMG_URL;

    const { app } = createApp({
      releaseDir: emptyDir,
      macDmgFallbackUrl: remoteUrl,
      macDmgFallbackSizeBytes: 122174919,
      macDmgFallbackSha256: 'c4806044647c855e3975754e1873260c1aa67224226fd617587d094784ca4cf0',
    });
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const infoRes = await fetch(`http://127.0.0.1:${port}/api/installer/info`);
      expect(infoRes.status).toBe(200);
      const info = (await infoRes.json()) as Record<string, unknown>;
      expect(info.available).toBe(true);
      expect(info.sizeBytes).toBe(122174919);
      expect(info.remoteUrl).toBe(remoteUrl);

      const dlRes = await fetch(`http://127.0.0.1:${port}/download/mac`, { redirect: 'manual' });
      expect(dlRes.status).toBe(302);
      expect(dlRes.headers.get('location')).toBe(remoteUrl);

      const htmlRes = await fetch(`http://127.0.0.1:${port}/download/mac`, {
        headers: { Accept: 'text/html,application/xhtml+xml' },
        redirect: 'manual',
      });
      expect(htmlRes.status).toBe(200);
      expect(htmlRes.headers.get('content-type')).toContain('text/html');
      const htmlBody = await htmlRes.text();
      expect(htmlBody).toContain(remoteUrl);
      expect(htmlBody).toContain('sessionStorage');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('preserves v0.3.0 onboarding fields (lastStep, mouseVerified, testWpm, testedTranscript) and returns 0.3.0 defaults when no DMG exists', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openflow-v030-srv-'));
    tempDirs.push(tmpDir);
    const emptyReleaseDir = path.join(tmpDir, 'empty-release');
    fs.mkdirSync(emptyReleaseDir, { recursive: true });

    const { app } = createApp({
      dataDir: path.join(tmpDir, 'data'),
      releaseDir: emptyReleaseDir,
    });
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}`;

      // 1. Health reports SERVICE_VERSION 0.3.0
      const healthRes = await fetch(`${base}/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as { version: string };
      expect(health.version).toBe('0.3.0');

      // 2. /api/installer/info returns 0.3.0 defaults when no DMG exists
      const infoRes = await fetch(`${base}/api/installer/info`);
      expect(infoRes.status).toBe(200);
      const info = (await infoRes.json()) as Record<string, unknown>;
      expect(info.available).toBe(false);
      expect(info.version).toBe('0.3.0');
      expect(info.filename).toBe('Open-Flow-0.3.0-arm64.dmg');

      // 3. POST /api/onboarding preserves step IDs + mouseVerified + testWpm + testedTranscript
      for (const stepId of ['permissions', 'shortcut', 'test', 'ready', 'account', 'profile', 'engine', 'install']) {
        const stepRes = await fetch(`${base}/api/onboarding`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lastStep: stepId }),
        });
        expect(stepRes.status).toBe(200);
        const stepJson = (await stepRes.json()) as { lastStep: string };
        expect(stepJson.lastStep).toBe(stepId);
      }

      const saveRes = await fetch(`${base}/api/onboarding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          completed: true,
          lastStep: 'ready',
          hotkeyVerified: true,
          mouseVerified: true,
          testWpm: 152,
          testedTranscript: "Hey, let's meet Friday at 4.",
        }),
      });
      expect(saveRes.status).toBe(200);
      const saved = (await saveRes.json()) as Record<string, unknown>;
      expect(saved.lastStep).toBe('ready');
      expect(saved.mouseVerified).toBe(true);
      expect(saved.testWpm).toBe(152);
      expect(saved.testedTranscript).toBe("Hey, let's meet Friday at 4.");

      const getRes = await fetch(`${base}/api/onboarding`);
      expect(getRes.status).toBe(200);
      const fetched = (await getRes.json()) as Record<string, unknown>;
      expect(fetched.lastStep).toBe('ready');
      expect(fetched.mouseVerified).toBe(true);
      expect(fetched.testWpm).toBe(152);
      expect(fetched.testedTranscript).toBe("Hey, let's meet Friday at 4.");

      // 4. Concurrent POST /api/onboarding writes succeed without temp-file ENOENT races
      const concurrentSaves = await Promise.all(
        Array.from({ length: 8 }, (_, idx) =>
          fetch(`${base}/api/onboarding`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lastStep: 'ready',
              testWpm: 150 + idx,
            }),
          }),
        ),
      );
      for (const res of concurrentSaves) {
        expect(res.status).toBe(200);
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Fun Milestones, Home Showcase & WebShim v0.3.0', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('computes accurate milestone tiers, playful headlines, speed multiplier, and espresso savings', () => {
    // 0 words -> Sticky Note starter prompt
    const zero = buildMilestoneSummary({ totalWords: 0, averageWpm: 0, streakDays: 0 });
    expect(zero.current.id).toBe('sticky-note');
    expect(zero.current.title).toBe('Sticky Note');
    expect(zero.next?.title).toBe('Postcard');
    expect(zero.wordsToNext).toBe(50);
    expect(zero.progressPct).toBe(0);
    expect(zero.headline).toContain('comic book milestone');
    expect(zero.speedLine).toContain('~3× faster than typing');

    // 25 words -> Sticky Note halfway to Postcard
    const sticky = buildMilestoneSummary({ totalWords: 25, averageWpm: 135, streakDays: 1 });
    expect(sticky.current.title).toBe('Sticky Note');
    expect(sticky.progressPct).toBe(50);
    expect(sticky.wordsToNext).toBe(25);
    expect(sticky.headline).toContain('25 words spoken');

    // 50 words -> Postcard
    const postcard = buildMilestoneSummary({ totalWords: 50, averageWpm: 140, streakDays: 1 });
    expect(postcard.current.title).toBe('Postcard');
    expect(postcard.headline).toBe('You already talked as much as a postcard!');
    expect(postcard.next?.title).toBe('Pop Song');
    expect(postcard.wordsToNext).toBe(150);

    // 200 words -> Pop Song
    const popSong = buildMilestoneSummary({ totalWords: 200, averageWpm: 145, streakDays: 2 });
    expect(popSong.current.title).toBe('Pop Song');
    expect(popSong.headline).toBe('You already talked as much as a pop song!');
    expect(popSong.next?.title).toBe('Comic Book');

    // 500+ words -> Comic Book + speed multiplier (148 / 45 = 3.3x) + espressos
    const comic = buildMilestoneSummary({ totalWords: 1080, averageWpm: 148, streakDays: 5 });
    expect(comic.current.title).toBe('Comic Book');
    expect(comic.current.emoji).toBe('💬');
    expect(comic.headline).toBe('You already talked as much as a comic book!');
    expect(comic.speedMultiplier).toBe(3.3);
    expect(comic.speedLine).toBe('You talk at 148 WPM — 3.3× faster than typing');
    expect(comic.next?.title).toBe('Short Story');
    expect(comic.wordsToNext).toBe(420);
    expect(comic.progressPct).toBe(58);
    // 1080 / 45 = 24 min typing, 1080 / 148 = 7.3 min speaking -> ~17 min saved -> round(17/4) = 4 espressos
    expect(comic.timeSavedMinutes).toBe(17);
    expect(comic.espressosSaved).toBe(4);
    expect(comic.funFact).toBe('Saved ~17 min so far — enough time to brew 4 espressos.');

    // 1500+ words -> Short Story
    const shortStory = buildMilestoneSummary({ totalWords: 1500, averageWpm: 150 });
    expect(shortStory.current.title).toBe('Short Story');
    expect(shortStory.headline).toBe('You already talked as much as a short story!');
    expect(shortStory.next?.title).toBe('Harry Potter Chapter');

    // 4000+ words -> Harry Potter Chapter
    const hp = buildMilestoneSummary({ totalWords: 4200, averageWpm: 160 });
    expect(hp.current.title).toBe('Harry Potter Chapter');
    expect(hp.headline).toBe('You already talked as much as a Harry Potter chapter!');

    // 47000+ words -> The Great Gatsby
    const gatsby = buildMilestoneSummary({ totalWords: 47000, averageWpm: 155 });
    expect(gatsby.current.title).toBe('The Great Gatsby');
    expect(gatsby.headline).toBe('You already talked as much as The Great Gatsby!');
    expect(gatsby.next?.title).toBe('Full Novel');

    // 95000+ words -> Full Novel (max tier)
    const novel = buildMilestoneSummary({ totalWords: 95000, averageWpm: 150 });
    expect(novel.current.title).toBe('Full Novel');
    expect(novel.next).toBeNull();
    expect(novel.progressPct).toBe(100);
    expect(novel.wordsToNext).toBe(0);

    // Defensive handling for negative / NaN inputs
    const invalid = buildMilestoneSummary({ totalWords: -50, averageWpm: Number.NaN, streakDays: -3 });
    expect(invalid.totalWords).toBe(0);
    expect(invalid.averageWpm).toBe(0);
    expect(invalid.streakDays).toBe(0);
    expect(invalid.current.title).toBe('Sticky Note');
  });

  it('renders the HomeView Milestone & Fun Stats Card with Comic Book progress, speed, espressos, and Bottom Bar badge', () => {
    render(
      <HomeView
        shortcutLabel="Ctrl + Option"
        stats={{
          wordsDictated: 1080,
          averageWpm: 148,
          dailyStreakDays: 5,
          dictationCount: 24,
        }}
      />,
    );

    const card = screen.getByTestId('home-milestone-card');
    expect(card).toHaveTextContent('You already talked as much as a comic book!');
    expect(card).toHaveTextContent('You talk at 148 WPM — 3.3× faster than typing');
    expect(card).toHaveTextContent('Next: Short Story · 420 words to go');
    expect(screen.getByTestId('home-milestone-fun-fact')).toHaveTextContent(
      'Saved ~17 min so far — enough time to brew 4 espressos.',
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '58');
    expect(screen.getByTestId('home-notch-badge')).toHaveTextContent('Bottom Bar');
  });

  it('configures webShim v0.3.0 Bottom Pill defaults and populates appState.lastOutcome after web dictation', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/transcribe')) {
        return new Response(
          JSON.stringify({
            text: 'Ship the sleek bottom pill right above the Dock today',
            provider: 'groq',
            model: 'whisper-large-v3-turbo',
            language: 'en',
            duration: 3.6,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/cleanup')) {
        return new Response(
          JSON.stringify({
            text: 'Ship the sleek bottom pill right above the Dock today.',
            provider: 'groq',
            model: 'llama-3.3-70b-versatile',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const shim = createWebOpenFlowApi({
      apiBaseUrl: 'http://127.0.0.1:3001',
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    try {
      const version = await shim.invoke(IPC_CHANNELS.APP_GET_VERSION);
      expect(version).toBe('0.3.0');

      const settings = await shim.settings.get();
      expect(settings.general.overlayPosition).toBe('bottom');
      expect(settings.general.notchStyle).toBe('pill');
      expect(settings.general.overlayAlwaysVisible).toBe(true);

      await shim.dictation.start({ mode: 'toggle' });
      const pcm = new Int16Array(1600);
      shim.audio.sendChunk({
        data: pcm,
        sampleRate: 16000,
        channels: 1,
        format: 'pcm_s16le',
        sequence: 0,
        timestamp: Date.now(),
        durationMs: 100,
        rmsLevel: 0.4,
        isSpeech: true,
        isFinal: true,
      });

      const transcript = await shim.dictation.stop();
      expect(transcript).not.toBeNull();
      expect(transcript?.formattedText).toBe('Ship the sleek bottom pill right above the Dock today.');

      const state = await shim.app.getState();
      expect(state.lastOutcome).toBeDefined();
      expect(state.lastOutcome?.text).toBe('Ship the sleek bottom pill right above the Dock today.');
      expect(state.lastOutcome?.wordCount).toBe(10);
      expect(state.lastOutcome?.totalWords).toBe(10);
      expect(state.lastOutcome?.wpm).toBeGreaterThan(0);
      expect(state.lastOutcome?.averageWpm).toBeGreaterThan(0);
      expect(state.lastOutcome?.streakDays).toBeGreaterThanOrEqual(1);
    } finally {
      shim.dispose();
    }
  });
});
