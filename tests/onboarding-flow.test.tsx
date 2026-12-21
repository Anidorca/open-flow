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
  ONBOARDING_STEPS,
  ONBOARDING_STORAGE_KEY,
  clearOnboardingState,
  loadOnboardingState,
  normalizeOnboardingStep,
  resolveRouteOnboardingIntent,
} from '../src/renderer/hub/onboarding/AkaiOnboardingFlow';
import { OverlayApp } from '../src/renderer/overlay/OverlayApp';
import { SettingsView } from '../src/renderer/hub/views/SettingsView';
import { HomeView } from '../src/renderer/hub/views/HomeView';
import { TransformView } from '../src/renderer/hub/views/TransformView';
import { CallsView } from '../src/renderer/hub/views/CallsView';
import { createWebOpenFlowApi, installWebShim } from '../src/renderer/shared/webShim';
import {
  buildMilestoneSummary,
  detectNewlyUnlockedMilestone,
} from '../src/shared/milestones';
import { IPC_CHANNELS, type LastDictationOutcome, type NativeInputEvent } from '../src/shared/types';

const require = createRequire(import.meta.url);
const { createApp } = require('../server/index.js');

const REMOTE_RELEASE_DMG_URL =
  'https://github.com/Anidorca/open-flow/releases/download/v0.5.2/Open-Flow-0.5.2-arm64.dmg';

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

describe('v0.5.0 Calm 10-Step Onboarding, MX Keys/Mouse, Local AI & Live Transcription Flow', () => {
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
              filename: 'Open Flow-0.5.2-arm64.dmg',
              downloadFilename: 'Open-Flow-0.5.2-arm64.dmg',
              version: '0.5.2',
              arch: 'arm64',
              platform: 'darwin',
              sizeBytes: 122241024,
              sizeFormatted: '116.6 MB',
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

  it('defines the 10 ordered calm onboarding steps and resolves all v0.5.0 & legacy routes while ignoring Electron file://.../hub/index.html paths', () => {
    expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual([
      'permissions',
      'keyboard-hold',
      'keyboard-tap',
      'mouse-setup',
      'bar-position',
      'test-keyboard',
      'test-mouse',
      'local-ai',
      'style',
      'ready',
    ]);

    expect(normalizeOnboardingStep('shortcut')).toBe('keyboard-hold');
    expect(normalizeOnboardingStep('test')).toBe('test-keyboard');
    expect(normalizeOnboardingStep('install')).toBe('ready');
    expect(normalizeOnboardingStep('account')).toBe('permissions');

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
      step: 'keyboard-hold',
    });
    expect(resolveRouteOnboardingIntent('/keyboard-hold', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'keyboard-hold',
    });
    expect(resolveRouteOnboardingIntent('/keyboard-tap', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'keyboard-tap',
    });
    expect(resolveRouteOnboardingIntent('/mouse-setup', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'mouse-setup',
    });
    expect(resolveRouteOnboardingIntent('/bar-position', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'bar-position',
    });
    expect(resolveRouteOnboardingIntent('/test', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'test-keyboard',
    });
    expect(resolveRouteOnboardingIntent('/test-keyboard', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'test-keyboard',
    });
    expect(resolveRouteOnboardingIntent('/test-mouse', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'test-mouse',
    });
    expect(resolveRouteOnboardingIntent('/local-ai', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'local-ai',
    });
    expect(resolveRouteOnboardingIntent('/style', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'style',
    });
    expect(resolveRouteOnboardingIntent('/install', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'ready',
    });
    expect(resolveRouteOnboardingIntent('/ready', '')).toEqual({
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

  it('runs the full 10-step calm onboarding walkthrough (permissions -> keyboard-hold -> keyboard-tap -> mouse-setup -> bar-position -> test-keyboard -> test-mouse -> local-ai -> style -> ready) and transitions to Hub Home', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        enumerateDevices: vi.fn(async () => [
          {
            deviceId: 'default',
            kind: 'audioinput',
            label: 'MacBook Pro Microphone',
            groupId: 'g-default',
          },
          {
            deviceId: 'mic-shure-mv7',
            kind: 'audioinput',
            label: 'Shure MV7 USB',
            groupId: 'g-shure',
          },
          {
            deviceId: 'mic-airpods',
            kind: 'audioinput',
            label: 'AirPods Pro',
            groupId: 'g-airpods',
          },
          {
            deviceId: 'spk-out',
            kind: 'audiooutput',
            label: 'MacBook Speakers',
            groupId: 'g-out',
          },
        ]),
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: vi.fn() }],
        })),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    const localAiTestSpy = vi.spyOn(window.openflow.localAi, 'test');

    const { unmount } = render(<AppRoot webMode={true} />);

    // =========================================================================
    // STEP 1: Permissions + Mic Picker (audio.inputDeviceId + audio.inputDeviceLabel)
    // =========================================================================
    expect(screen.getByTestId('akai-onboarding-flow')).toBeInTheDocument();
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 1 of 10');
    expect(screen.getByRole('heading', { level: 1, name: /allow mic & typing/i })).toBeInTheDocument();

    // ZERO corporate fields anywhere in onboarding
    expect(screen.queryByLabelText(/full name/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/organization|workspace name/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/team size|company size/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/department/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/work email/i)).not.toBeInTheDocument();

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^allow$/i }));
    });
    await waitFor(() => {
      expect(screen.getByText(/allowed ✓/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/needed after mac install/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Shure MV7 USB' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'AirPods Pro' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('option', { name: 'MacBook Speakers' })).not.toBeInTheDocument();

    const micSelect = screen.getByLabelText(/choose microphone/i) as HTMLSelectElement;
    fireEvent.change(micSelect, { target: { value: 'mic-shure-mv7' } });
    expect(micSelect.value).toBe('mic-shure-mv7');
    expect(screen.getByText(/saved ✓/i)).toBeInTheDocument();

    const afterMicSettings = await window.openflow.settings.get();
    expect(afterMicSettings.audio.inputDeviceId).toBe('mic-shure-mv7');
    expect(afterMicSettings.audio.inputDeviceLabel).toBe('Shure MV7 USB');

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // =========================================================================
    // STEP 2: Hold Key Capture (Control)
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 2 of 10');
    expect(screen.getByRole('heading', { level: 1, name: /pick your hold key/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Control', code: 'ControlLeft', ctrlKey: true });
    expect(screen.getByRole('status')).toHaveTextContent(/holding control… let go to save/i);
    fireEvent.keyUp(window, { key: 'Control', code: 'ControlLeft', ctrlKey: false });
    expect(screen.getByTestId('hold-key-captured-badge')).toHaveTextContent(/got it ✓ · control/i);
    expect(screen.getByLabelText(/active shortcut control/i)).toBeInTheDocument();

    const afterHoldSettings = await window.openflow.settings.get();
    expect(afterHoldSettings.hotkeys.pushToTalk).toBe('Control');

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // =========================================================================
    // STEP 3: Double-Press Hands-Free (DoubleControl)
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 3 of 10');
    expect(
      screen.getByRole('heading', { level: 1, name: /pick your hands-free shortcut/i }),
    ).toBeInTheDocument();
    const doubleOption = screen.getByTestId('handsfree-option-double');
    expect(doubleOption).toHaveAttribute('aria-checked', 'true');
    expect(doubleOption).toHaveTextContent(/double-press control/i);

    fireEvent.click(doubleOption);
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    const afterTapSettings = await window.openflow.settings.get();
    expect(afterTapSettings.hotkeys.toggleDictation).toBe('DoubleControl');

    // =========================================================================
    // STEP 4: Mouse Side Button (Auto-Armed Bright Green "Mouse Connected ✓")
    //         Tests Logi Options+ Cmd+[ AND Mouse5/Mouse4 buttons
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 4 of 10');
    expect(
      screen.getByRole('heading', { level: 1, name: /press a button on the side of your mouse/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /listening right now… click a side button on your mouse/i,
    );

    // Logi Options+ remapped side button (Cmd+[) immediately turns card bright green
    fireEvent.keyDown(window, { key: '[', code: 'BracketLeft', metaKey: true });
    expect(screen.getByTestId('mouse-capture-stage')).toHaveClass('is-mouse-connected');
    expect(screen.getByTestId('mouse-connected-badge')).toHaveTextContent(
      'Mouse Connected ✓ (Mouse 4 (Back))',
    );
    expect(screen.getByText(/detected via logi options\+ \(⌘\[\)/i)).toBeInTheDocument();
    fireEvent.keyUp(window, { key: '[', code: 'BracketLeft', metaKey: false });

    // Switching to Mouse 5 (Forward) and back to Mouse 4 (Back) works directly without re-arming
    fireEvent.mouseDown(window, { button: 4 });
    expect(screen.getByTestId('mouse-connected-badge')).toHaveTextContent(
      'Mouse Connected ✓ (Mouse 5 (Forward))',
    );
    fireEvent.mouseUp(window, { button: 4 });

    fireEvent.mouseDown(window, { button: 3 });
    expect(screen.getByTestId('mouse-connected-badge')).toHaveTextContent(
      'Mouse Connected ✓ (Mouse 4 (Back))',
    );
    fireEvent.mouseUp(window, { button: 3 });

    const afterMouseSettings = await window.openflow.settings.get();
    expect(afterMouseSettings.hotkeys.mouseButton).toBe('Mouse4');

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // =========================================================================
    // STEP 5: Voice Bar Position (Bottom Bar vs Top Notch)
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 5 of 10');
    expect(
      screen.getByRole('heading', { level: 1, name: /where should your voice bar live/i }),
    ).toBeInTheDocument();

    const bottomBarBtn = screen.getByTestId('bar-pos-bottom');
    const topNotchBtn = screen.getByTestId('bar-pos-top');
    expect(bottomBarBtn).toHaveAttribute('aria-checked', 'true');
    expect(topNotchBtn).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(topNotchBtn);
    expect(topNotchBtn).toHaveAttribute('aria-checked', 'true');
    expect(bottomBarBtn).toHaveAttribute('aria-checked', 'false');
    expect((await window.openflow.settings.get()).general.overlayPosition).toBe('top');
    expect((await window.openflow.settings.get()).general.notchStyle).toBe('notch');

    fireEvent.click(bottomBarBtn);
    expect(bottomBarBtn).toHaveAttribute('aria-checked', 'true');
    expect(topNotchBtn).toHaveAttribute('aria-checked', 'false');
    expect((await window.openflow.settings.get()).general.overlayPosition).toBe('bottom');
    expect((await window.openflow.settings.get()).general.notchStyle).toBe('pill');

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // =========================================================================
    // STEP 6: Try Keyboard Shortcuts (Quick Hold + Hands-Free Live Test)
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 6 of 10');
    expect(
      screen.getByRole('heading', { level: 1, name: /try your keyboard shortcuts/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/mic: shure mv7 usb/i)).toBeInTheDocument();

    const notch = screen.getByTestId('live-transcription-notch');
    expect(notch).toHaveAttribute('data-notch-state', 'ready');

    vi.useFakeTimers();
    // 1) Quick Hold simulation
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
    expect(screen.getByTestId('task-quick-hold')).toHaveTextContent('Quick Hold ✓');

    // 2) Hands-Free simulation (automatically targets hands-free once Quick Hold passes)
    fireEvent.click(screen.getByRole('button', { name: /simulate voice test/i }));
    expect(notch).toHaveAttribute('data-notch-state', 'listening');
    act(() => {
      vi.advanceTimersByTime(2250);
    });
    expect(screen.getByTestId('task-hands-free')).toHaveTextContent('Hands-Free ✓');
    vi.useRealTimers();

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // =========================================================================
    // STEP 7: Try Mouse Button
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 7 of 10');
    expect(
      screen.getByRole('heading', { level: 1, name: /now try your mouse button/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('mouse-test-box')).toBeInTheDocument();
    expect(screen.getByText(/ready · press mouse 4 \(back\) on your mouse/i)).toBeInTheDocument();

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: /simulate mouse test/i }));
    expect(screen.getByTestId('live-transcription-notch')).toHaveAttribute(
      'data-notch-state',
      'listening',
    );
    act(() => {
      vi.advanceTimersByTime(2250);
    });
    expect(screen.getByTestId('mouse-works-badge')).toHaveTextContent('Mouse Works ✓');
    vi.useRealTimers();

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // =========================================================================
    // STEP 8: Local AI Keywords, Local Translation & "Test Local AI" Button
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 8 of 10');
    expect(
      screen.getByRole('heading', { level: 1, name: /local ai & short keywords/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('local-ai-privacy-pill')).toHaveTextContent(
      /100% local on your mac · fast & private · no api key needed/i,
    );

    const kwInput = screen.getByLabelText(/short keywords/i);
    fireEvent.change(kwInput, { target: { value: 'Orca, Kazaar' } });
    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));
    expect(screen.getByText('Orca')).toBeInTheDocument();
    expect(screen.getByText('Kazaar')).toBeInTheDocument();

    const translateSelect = screen.getByLabelText(
      /translate my voice locally to/i,
    ) as HTMLSelectElement;
    fireEvent.change(translateSelect, { target: { value: 'de' } });
    expect(translateSelect.value).toBe('de');

    const afterLocalAiSettings = await window.openflow.settings.get();
    expect(afterLocalAiSettings.formatting.localAiKeywords).toEqual(['Orca', 'Kazaar']);
    expect(afterLocalAiSettings.formatting.localAiTranslateTo).toBe('de');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /test local ai/i }));
    });
    expect(localAiTestSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        keywords: ['Orca', 'Kazaar'],
        translateTo: 'de',
        style: 'work',
      }),
    );
    const localAiCard = await screen.findByTestId('local-ai-test-result');
    expect(localAiCard).toHaveTextContent(/local/i);
    expect(localAiCard).toHaveTextContent(/before:/i);
    expect(localAiCard).toHaveTextContent(/after:/i);
    expect(localAiCard).toHaveTextContent(/Orca/);

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // =========================================================================
    // STEP 9: Writing Style (activeStyleCategory + defaultStyle)
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 9 of 10');
    expect(
      screen.getByRole('heading', { level: 1, name: /how should your text sound/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('style-card-work')).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByTestId('style-card-email'));
    expect(screen.getByTestId('style-card-email')).toHaveAttribute('aria-checked', 'true');

    const afterStyleSettings = await window.openflow.settings.get();
    expect(afterStyleSettings.formatting.activeStyleCategory).toBe('email');
    expect(afterStyleSettings.formatting.defaultStyle).toBe('email');
    expect(afterStyleSettings.styles?.activeCategory).toBe('email');

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // =========================================================================
    // STEP 10: Ready & Completion (persisting whisper-local + local LLM)
    // =========================================================================
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 10 of 10');
    expect(screen.getByRole('heading', { level: 1, name: /you’re ready to flow/i })).toBeInTheDocument();

    const summary = screen.getByLabelText(/setup summary/i);
    expect(summary).toHaveTextContent('Shure MV7 USB');
    expect(summary).toHaveTextContent('Control');
    expect(summary).toHaveTextContent('Double Control');
    expect(summary).toHaveTextContent('Mouse 4 (Back)');
    expect(summary).toHaveTextContent('Bottom Bar');
    expect(summary).toHaveTextContent('100% Local · 2 kw · German');
    expect(summary).toHaveTextContent('Polite Email');

    const downloadLink = await screen.findByRole('link', { name: /download mac app \(v0\.5\.2\)/i });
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
      expect(screen.getByTestId('home-keyboard-shortcut')).toHaveTextContent('Control');
      expect(screen.getByTestId('home-mouse-shortcut')).toHaveTextContent('Mouse 4 (Back)');
      expect(screen.getByTestId('home-notch-badge')).toHaveTextContent('Bottom Bar');
      expect(screen.getByTestId('home-milestone-card')).toBeInTheDocument();
    });

    // Verify persisted onboarding record and ALL v0.5.0 settings
    const saved = loadOnboardingState();
    expect(saved?.completed).toBe(true);
    expect(saved?.hotkeyVerified).toBe(true);
    expect(saved?.mouseVerified).toBe(true);
    expect(saved?.installerDownloaded).toBe(true);
    expect(saved?.testedTranscript).toBe("Hey, let's meet Friday at 4.");

    const settings = await window.openflow.settings.get();
    expect(settings.audio.inputDeviceId).toBe('mic-shure-mv7');
    expect(settings.audio.inputDeviceLabel).toBe('Shure MV7 USB');
    expect(settings.hotkeys.pushToTalk).toBe('Control');
    expect(settings.hotkeys.toggleDictation).toBe('DoubleControl');
    expect(settings.hotkeys.mouseButton).toBe('Mouse4');
    expect(settings.hotkeys.mouseSendButton).toBe('');
    expect(settings.general.overlayPosition).toBe('bottom');
    expect(settings.general.notchStyle).toBe('pill');
    expect(settings.general.overlayAlwaysVisible).toBe(true);
    expect(settings.transcription.sttProvider).toBe('whisper-local');
    expect(settings.formatting.llmProvider).toBe('local');
    expect(settings.formatting.localAiKeywords).toEqual(['Orca', 'Kazaar']);
    expect(settings.formatting.localAiTranslateTo).toBe('de');
    expect(settings.formatting.activeStyleCategory).toBe('email');
    expect(settings.formatting.defaultStyle).toBe('email');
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

  it('streams native CGEvent input in Electron across Steps 2-4 (Hold Key, Custom Hands-Free, native Mouse4/Mouse5 + Logi Options+ Cmd+[/]), handles corrupted localStorage, and persists SettingsView MX/Notch options', async () => {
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
          hotkeys: {
            pushToTalk: 'Fn',
            toggleDictation: 'DoubleFn',
            mouseButton: '',
            mouseSendButton: '',
            keyboardPreset: 'macbook',
          },
        })),
        update: updateSpy,
      },
    };

    const onComplete = vi.fn();
    const { unmount } = render(
      <AkaiOnboardingFlow initialStep="keyboard-hold" webMode={false} onComplete={onComplete} />,
    );

    expect(setTestModeSpy).toHaveBeenCalledWith(true);

    // Hydrates existing Fn shortcut
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/current hold key: fn \(globe\)/i);
    });

    // 1. Escape via DOM and native CGEvent never overwrites shortcut with "Escape"
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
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
    expect(screen.getByRole('status')).toHaveTextContent(/current hold key: fn \(globe\)/i);

    // 2. Bare Control captured via DOM release
    fireEvent.keyDown(window, { key: 'Control', code: 'ControlLeft', ctrlKey: true });
    expect(screen.getByRole('status')).toHaveTextContent(/holding control… let go to save/i);
    fireEvent.keyUp(window, { key: 'Control', code: 'ControlLeft', ctrlKey: false });
    expect(screen.getByTestId('hold-key-captured-badge')).toHaveTextContent(/got it ✓ · control/i);
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        hotkeys: expect.objectContaining({
          pushToTalk: 'Control',
          toggleDictation: 'DoubleControl',
          keyboardPreset: 'custom',
        }),
      }),
    );

    // 3. Multi-key Control+Alt via native CGEvent
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Ctrl',
        held: ['Ctrl'],
        timestamp: Date.now(),
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent(/holding control… let go to save/i);
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Ctrl+Alt',
        held: ['Ctrl', 'Alt'],
        timestamp: Date.now(),
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent(/holding ctrl \+ option… let go to save/i);
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'up',
        trigger: 'Alt',
        held: ['Ctrl'],
        timestamp: Date.now(),
      });
    });
    expect(screen.getByLabelText(/active shortcut ctrl \+ option/i)).toBeInTheDocument();

    // 4. RightAlt recorded on modifier release
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'RightAlt',
        held: ['RightAlt'],
        timestamp: Date.now(),
      });
    });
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

    // 5. Step 3: Hands-Free custom key capture & Escape cancel
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 3 of 10');
    expect(screen.getByTestId('handsfree-option-double')).toHaveTextContent(
      /double-press right option/i,
    );

    fireEvent.click(screen.getByTestId('handsfree-option-custom'));
    expect(screen.getByRole('status')).toHaveTextContent(/listening… press any key or combo now/i);
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.getByRole('status')).toHaveTextContent(/click here to pick your own custom key/i);

    fireEvent.click(screen.getByTestId('handsfree-option-custom'));
    fireEvent.keyDown(window, { key: 'CapsLock', code: 'CapsLock' });
    expect(screen.getByRole('status')).toHaveTextContent(/got it ✓ · tap caps lock/i);
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        hotkeys: expect.objectContaining({
          toggleDictation: 'CapsLock',
        }),
      }),
    );

    // 6. Step 4: Auto-armed native Mouse4, Mouse5, Logi Options+ Cmd+[ and Cmd+], and Clear
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 4 of 10');

    // Native CGEvent Mouse4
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
    expect(screen.getByTestId('mouse-capture-stage')).toHaveClass('is-mouse-connected');
    expect(screen.getByTestId('mouse-connected-badge')).toHaveTextContent(
      'Mouse Connected ✓ (Mouse 4 (Back))',
    );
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

    // Native CGEvent Mouse5
    act(() => {
      nativeListener?.({
        kind: 'mouse',
        action: 'down',
        trigger: 'Mouse5',
        held: ['Mouse5'],
        buttonNumber: 4,
        timestamp: Date.now(),
      });
    });
    expect(screen.getByTestId('mouse-connected-badge')).toHaveTextContent(
      'Mouse Connected ✓ (Mouse 5 (Forward))',
    );
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        hotkeys: expect.objectContaining({
          mouseButton: 'Mouse5',
          mouseSendButton: '',
        }),
      }),
    );

    // Native CGEvent Logi Options+ Cmd+[ -> Mouse4 with Logi hint
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Command+[',
        held: ['Command'],
        keyCode: 33,
        timestamp: Date.now(),
      });
    });
    expect(screen.getByTestId('mouse-connected-badge')).toHaveTextContent(
      'Mouse Connected ✓ (Mouse 4 (Back))',
    );
    expect(screen.getByText(/detected via logi options\+ \(⌘\[\)/i)).toBeInTheDocument();

    // Native CGEvent Logi Options+ Cmd+] -> Mouse5 with Logi hint
    act(() => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Command+]',
        held: ['Command'],
        keyCode: 30,
        timestamp: Date.now(),
      });
    });
    expect(screen.getByTestId('mouse-connected-badge')).toHaveTextContent(
      'Mouse Connected ✓ (Mouse 5 (Forward))',
    );
    expect(screen.getByText(/detected via logi options\+ \(⌘\]\)/i)).toBeInTheDocument();

    // Clear resets cleanly and persists empty mouseButton + mouseVerified: false
    fireEvent.click(screen.getByRole('button', { name: /^clear$/i }));
    expect(screen.queryByTestId('mouse-connected-badge')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^clear$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /skip mouse/i })).toBeInTheDocument();
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        hotkeys: expect.objectContaining({
          mouseButton: '',
          mouseSendButton: '',
        }),
      }),
    );

    // Step 7 displays friendly empty-mouse card when mouse was skipped/cleared
    fireEvent.click(screen.getByRole('listitem', { name: /step 7 of 10: try mouse/i }));
    expect(screen.getByTestId('no-mouse-set-card')).toHaveTextContent(
      /no mouse button set — skip or go back to add one/i,
    );

    // Jump to Step 10 Ready in Electron mode (no Download Mac App link)
    fireEvent.click(screen.getByRole('listitem', { name: /step 10 of 10: done/i }));
    expect(screen.queryByRole('link', { name: /download mac app/i })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /start using open flow/i }));
    });
    expect(updateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hotkeys: expect.objectContaining({
          pushToTalk: 'RightAlt',
          toggleDictation: 'CapsLock',
          mouseButton: '',
          mouseSendButton: '',
        }),
        transcription: expect.objectContaining({
          sttProvider: 'whisper-local',
        }),
        formatting: expect.objectContaining({
          llmProvider: 'local',
        }),
      }),
    );
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        onboarding: expect.objectContaining({
          completed: true,
          macAppInstalled: true,
          mouseVerified: false,
        }),
      }),
    );

    unmount();
    expect(setTestModeSpy).toHaveBeenCalledWith(false);

    // Verify SettingsView exposes Mouse Talk capture + Mouse Send + Floating Pill controls
    installWebShim({ force: true });
    const onSave = vi.fn();
    render(<SettingsView onSave={onSave} />);

    fireEvent.click(screen.getByRole('button', { name: /click any mouse button/i }));
    fireEvent.mouseDown(window, { button: 3 });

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

  it('Onboarding Step 1 Microphone Picker lists devices and persists both audio.inputDeviceId and audio.inputDeviceLabel across Steps 6 and 10', async () => {
    const updateSpy = vi.fn(async (patch: Record<string, unknown>) => patch);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        enumerateDevices: vi.fn(async () => [
          {
            deviceId: 'default',
            kind: 'audioinput',
            label: 'MacBook Pro Microphone',
            groupId: 'g-default',
          },
          {
            deviceId: 'mic-shure-mv7',
            kind: 'audioinput',
            label: 'Shure MV7 USB',
            groupId: 'g-shure',
          },
          {
            deviceId: 'mic-airpods',
            kind: 'audioinput',
            label: 'AirPods Pro',
            groupId: 'g-airpods',
          },
          {
            deviceId: 'spk-out',
            kind: 'audiooutput',
            label: 'MacBook Speakers',
            groupId: 'g-out',
          },
        ]),
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: vi.fn() }],
        })),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    (window as unknown as Record<string, unknown>).openflow = {
      app: {
        checkPermissions: vi.fn(async () => ({
          microphone: 'not-determined',
          accessibility: 'granted',
        })),
        requestPermission: vi.fn(async () => true),
        openPermissionSettings: vi.fn(async () => true),
      },
      settings: {
        get: vi.fn(async () => ({
          audio: { inputDeviceId: 'default', inputDeviceLabel: '' },
          general: { overlayPosition: 'bottom', notchStyle: 'pill', overlayAlwaysVisible: true },
          hotkeys: {
            pushToTalk: 'Control',
            toggleDictation: 'DoubleControl',
            mouseButton: '',
            mouseSendButton: '',
            keyboardPreset: 'custom',
          },
        })),
        update: updateSpy,
      },
    };

    const onComplete = vi.fn();
    render(<AkaiOnboardingFlow initialStep="permissions" webMode={false} onComplete={onComplete} />);

    const micPicker = screen.getByTestId('onboarding-mic-picker');
    expect(micPicker).toBeInTheDocument();
    const micSelect = screen.getByLabelText(/choose microphone/i) as HTMLSelectElement;
    expect(screen.getByRole('meter', { name: /microphone input level/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Shure MV7 USB' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'AirPods Pro' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('option', { name: 'MacBook Speakers' })).not.toBeInTheDocument();

    // Selecting a microphone immediately persists audio.inputDeviceId + audio.inputDeviceLabel
    fireEvent.change(micSelect, { target: { value: 'mic-shure-mv7' } });
    expect(micSelect.value).toBe('mic-shure-mv7');
    expect(screen.getByText(/saved ✓/i)).toBeInTheDocument();
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        audio: expect.objectContaining({
          inputDeviceId: 'mic-shure-mv7',
          inputDeviceLabel: 'Shure MV7 USB',
        }),
      }),
    );

    // Step 6 (Try Keys) displays the exact chosen microphone
    fireEvent.click(screen.getByRole('listitem', { name: /step 6 of 10: try keys/i }));
    expect(screen.getByText(/mic: shure mv7 usb/i)).toBeInTheDocument();

    // Step 10 summary shows the chosen microphone and final completion persists both fields
    fireEvent.click(screen.getByRole('listitem', { name: /step 10 of 10: done/i }));
    expect(screen.getByText('Shure MV7 USB')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /start using open flow/i }));
    });
    expect(updateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        audio: expect.objectContaining({
          inputDeviceId: 'mic-shure-mv7',
          inputDeviceLabel: 'Shure MV7 USB',
        }),
        transcription: expect.objectContaining({ sttProvider: 'whisper-local' }),
        formatting: expect.objectContaining({ llmProvider: 'local' }),
      }),
    );
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('Step 1 Electron avoids double-opening System Settings & applies desktop safe-area; Step 6 verifies hold (>=280ms), double-press Hands-Free & IPC dictation; Step 7 verifies native Mouse4 and Logi Cmd+[ dictation', async () => {
    const requestPermissionSpy = vi.fn(async () => false);
    const openPermissionSettingsSpy = vi.fn(async () => true);
    const dictationStartSpy = vi.fn(async () => undefined);
    const dictationCancelSpy = vi.fn(async () => undefined);
    const dictationStopSpy = vi
      .fn<() => Promise<{ rawText?: string; formattedText?: string; wpm?: number } | null>>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        rawText: "Umm hey, let's meet Friday at 3, no actually 4",
        formattedText: "Umm hey, let's meet Friday at 3, no actually 4",
        wpm: 164,
      })
      .mockResolvedValueOnce({
        rawText: 'Uh ship the hands-free build now',
        formattedText: 'Ship the hands-free build now.',
        wpm: 156,
      })
      .mockResolvedValueOnce({
        rawText: 'Mouse dictation works great',
        formattedText: 'Mouse dictation works great.',
        wpm: 149,
      })
      .mockResolvedValueOnce({
        rawText: 'Logi side button confirmed',
        formattedText: 'Logi side button confirmed.',
        wpm: 151,
      });
    let nativeListener: ((event: NativeInputEvent) => void) | undefined;

    // Install fake webkitSpeechRecognition & fetch spy to PROVE Electron mode never uses either!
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
        cancel: dictationCancelSpy,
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
            pushToTalk: 'Control',
            toggleDictation: 'DoubleControl',
            mouseButton: 'Mouse4',
            mouseSendButton: '',
            keyboardPreset: 'custom',
          },
          transcription: {
            sttProvider: 'whisper-local',
            sttModel: '',
            language: 'auto',
            openaiApiKey: '',
            groqApiKey: '',
            deepgramApiKey: '',
            localWhisperModelPath: '',
            customEndpointUrl: '',
          },
        })),
        update: vi.fn(async (patch: Record<string, unknown>) => patch),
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

    // Jump to Step 6: Try Keyboard Shortcuts
    fireEvent.click(screen.getByRole('listitem', { name: /step 6 of 10: try keys/i }));
    await act(async () => {
      await Promise.resolve();
    });

    const speakBtn = screen.getByRole('button', { name: /hold or click to speak/i });
    const notch = screen.getByTestId('live-transcription-notch');

    // 1. Hold >= 280ms press-and-hold starts on pointerDown and stops & checks on pointerUp!
    vi.useFakeTimers();
    fireEvent.pointerDown(speakBtn, { pointerId: 1, button: 0, pointerType: 'mouse' });
    expect(notch).toHaveAttribute('data-notch-state', 'listening');
    expect(dictationStartSpy).toHaveBeenCalledWith({ mode: 'hold' });
    expect(fakeSpeechCtor).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(320);
    });
    fireEvent.pointerUp(speakBtn, { pointerId: 1, button: 0, pointerType: 'mouse' });
    fireEvent.click(speakBtn);

    expect(dictationStopSpy).toHaveBeenCalledTimes(1);
    expect(notch).toHaveAttribute('data-notch-state', 'checking');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/no words heard yet/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    // 2. Quick tap (< 280ms) keeps listening ON; second tap stops & verifies Quick Hold!
    await act(async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: /hold or click to speak/i }), {
        pointerId: 2,
        button: 0,
        pointerType: 'mouse',
      });
      await Promise.resolve();
    });
    expect(notch).toHaveAttribute('data-notch-state', 'listening');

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
    expect(screen.getByTestId('task-quick-hold')).toHaveTextContent('Quick Hold ✓');

    // 3. Double-press Control via native CGEvent locks Hands-Free ON, releasing keeps listening, next tap finishes!
    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Control',
        held: ['Control'],
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(80);
    });
    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'up',
        trigger: 'Control',
        held: [],
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    // First quick tap arms double-press window and returns notch to ready
    expect(notch).toHaveAttribute('data-notch-state', 'ready');

    act(() => {
      vi.advanceTimersByTime(120);
    });
    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Control',
        held: ['Control'],
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(notch).toHaveAttribute('data-notch-state', 'listening');
    expect(dictationStartSpy).toHaveBeenLastCalledWith({ mode: 'toggle' });
    expect(screen.getByTestId('task-hands-free')).toHaveTextContent('Locked ON');

    // Releasing second tap keeps Hands-Free locked ON
    act(() => {
      vi.advanceTimersByTime(80);
    });
    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'up',
        trigger: 'Control',
        held: [],
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(notch).toHaveAttribute('data-notch-state', 'listening');

    // Third press stops & checks Hands-Free
    act(() => {
      vi.advanceTimersByTime(200);
    });
    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Control',
        held: ['Control'],
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(dictationStopSpy).toHaveBeenCalledTimes(3);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(screen.getByText('Ship the hands-free build now.')).toBeInTheDocument();
    expect(screen.getByTestId('task-hands-free')).toHaveTextContent('Hands-Free ✓');

    // 4. Step 7 (Try Mouse): native Mouse4 press-and-hold + Logi Options+ Cmd+[ toggle dictation
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 7 of 10');

    await act(async () => {
      nativeListener?.({
        kind: 'mouse',
        action: 'down',
        trigger: 'Mouse4',
        held: ['Mouse4'],
        buttonNumber: 3,
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(screen.getByTestId('live-transcription-notch')).toHaveAttribute(
      'data-notch-state',
      'listening',
    );
    act(() => {
      vi.advanceTimersByTime(340);
    });
    await act(async () => {
      nativeListener?.({
        kind: 'mouse',
        action: 'up',
        trigger: 'Mouse4',
        held: [],
        buttonNumber: 3,
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(dictationStopSpy).toHaveBeenCalledTimes(4);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(screen.getByTestId('mouse-works-badge')).toHaveTextContent('Mouse Works ✓');
    expect(screen.getByText('Mouse dictation works great.')).toBeInTheDocument();

    // Logi Options+ Cmd+[ toggles mouse dictation ON then OFF on second press
    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Command+[',
        held: ['Command'],
        keyCode: 33,
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(screen.getByTestId('live-transcription-notch')).toHaveAttribute(
      'data-notch-state',
      'listening',
    );
    act(() => {
      vi.advanceTimersByTime(220);
    });
    await act(async () => {
      nativeListener?.({
        kind: 'key',
        action: 'down',
        trigger: 'Command+[',
        held: ['Command'],
        keyCode: 33,
        timestamp: Date.now(),
      });
      await Promise.resolve();
    });
    expect(dictationStopSpy).toHaveBeenCalledTimes(5);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(screen.getByText('Logi side button confirmed.')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    vi.useRealTimers();
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  });

  it('Step 6 Web mode joins SpeechRecognition segments with spaces and displays 401 MISSING_API_KEY errors clearly', async () => {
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
              error: {
                code: 'MISSING_API_KEY',
                message: 'Missing API key for transcription provider "groq".',
              },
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

    // Passing legacy initialStep="test" normalizes cleanly to Step 6 ('test-keyboard')
    render(<AkaiOnboardingFlow initialStep="test" webMode={true} onComplete={vi.fn()} />);
    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 6 of 10');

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

    // Second run: SpeechRecognition produces no text -> /api/transcribe returns 401 -> helpful alert shown!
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
    expect(screen.getByRole('alert')).toHaveTextContent(
      /missing api key for transcription provider "groq".*simulate voice test/i,
    );

    vi.useRealTimers();
    delete (window as unknown as Record<string, unknown>).SpeechRecognition;
  });

  it('Step 8 Local AI deduplicates & removes keywords, persists translation, and calls Electron localAi.test IPC', async () => {
    const updateSpy = vi.fn(async (patch: Record<string, unknown>) => patch);
    const localAiTestMock = vi.fn(async () => ({
      ok: true,
      output: 'Bonjour, envoyons la mise à jour Orca avant vendredi à 16 h.',
      engine: 'local-llama' as const,
      model: 'qwen2.5-1.5b-q4',
      latencyMs: 42,
    }));

    (window as unknown as Record<string, unknown>).openflow = {
      app: {
        checkPermissions: vi.fn(async () => ({ microphone: 'granted', accessibility: 'granted' })),
      },
      localAi: {
        test: localAiTestMock,
      },
      settings: {
        get: vi.fn(async () => ({
          formatting: {
            llmProvider: 'local',
            localAiKeywords: [],
            localAiTranslateTo: 'none',
            activeStyleCategory: 'work',
            defaultStyle: 'natural',
          },
        })),
        update: updateSpy,
      },
    };

    render(<AkaiOnboardingFlow initialStep="local-ai" webMode={false} onComplete={vi.fn()} />);

    expect(screen.getByTestId('onboarding-step-counter')).toHaveTextContent('Step 8 of 10');

    // Add comma-separated keywords with case-insensitive duplicate ("orca")
    const kwInput = screen.getByLabelText(/short keywords/i);
    fireEvent.change(kwInput, { target: { value: 'Orca, Kazaar, orca' } });
    fireEvent.keyDown(kwInput, { key: 'Enter' });

    expect(screen.getByText('Orca')).toBeInTheDocument();
    expect(screen.getByText('Kazaar')).toBeInTheDocument();
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        formatting: expect.objectContaining({
          llmProvider: 'local',
          localAiKeywords: ['Orca', 'Kazaar'],
        }),
      }),
    );

    // Remove Kazaar chip
    fireEvent.click(screen.getByRole('button', { name: /remove kazaar/i }));
    expect(screen.queryByText('Kazaar')).not.toBeInTheDocument();
    expect(updateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        formatting: expect.objectContaining({
          localAiKeywords: ['Orca'],
        }),
      }),
    );

    // Choose French local translation
    fireEvent.change(screen.getByLabelText(/translate my voice locally to/i), {
      target: { value: 'fr' },
    });
    expect(updateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        formatting: expect.objectContaining({
          localAiKeywords: ['Orca'],
          localAiTranslateTo: 'fr',
        }),
      }),
    );

    // Trigger 1-click Local AI Test
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /test local ai/i }));
    });
    expect(localAiTestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('orca'),
        keywords: ['Orca'],
        translateTo: 'fr',
        style: 'work',
      }),
    );

    const resultBox = await screen.findByTestId('local-ai-test-result');
    expect(resultBox).toHaveTextContent('42ms · Local');
    expect(resultBox).toHaveTextContent('qwen2.5-1.5b-q4');
    expect(resultBox).toHaveTextContent(
      'Bonjour, envoyons la mise à jour Orca avant vendredi à 16 h.',
    );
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

    const fakeDmgDir = path.join(tmpDir, 'release', '0.5.2');
    const fakeDistDir = path.join(tmpDir, 'dist-web');
    fs.mkdirSync(fakeDmgDir, { recursive: true });
    fs.mkdirSync(fakeDistDir, { recursive: true });
    fs.writeFileSync(path.join(fakeDistDir, 'index.html'), '<!doctype html><title>Open Flow</title>');
    const fakeDmgPath = path.join(fakeDmgDir, 'Open Flow-0.5.2-arm64.dmg');
    const dmgBytes = Buffer.from('FAKE-DMG-PAYLOAD-OPEN-FLOW-0.5.2');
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

      // 1. Health reports onboarding + macInstaller capabilities + version 0.5.2
      const healthRes = await fetch(`${base}/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as {
        version: string;
        capabilities: Record<string, boolean>;
      };
      expect(health.version).toBe('0.5.2');
      expect(health.capabilities.onboarding).toBe(true);
      expect(health.capabilities.macInstaller).toBe(true);

      // 2. Installer metadata endpoint returns real size + SHA-256 without leaking filePath
      const infoRes = await fetch(`${base}/api/installer/info`);
      expect(infoRes.status).toBe(200);
      const info = (await infoRes.json()) as Record<string, unknown>;
      expect(info.available).toBe(true);
      expect(info.version).toBe('0.5.2');
      expect(info.sizeBytes).toBe(dmgBytes.length);
      expect(typeof info.sha256).toBe('string');
      expect((info.sha256 as string).length).toBe(64);
      expect(info.filePath).toBeUndefined();

      // 3. DMG download streams exact bytes with attachment header
      const dlRes = await fetch(`${base}/download/mac`);
      expect(dlRes.status).toBe(200);
      expect(dlRes.headers.get('content-disposition')).toContain('Open-Flow-0.5.2-arm64.dmg');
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
      macDmgFallbackSizeBytes: 122241024,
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
      expect(info.version).toBe('0.5.2');
      expect(info.sizeBytes).toBe(122241024);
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

  it('preserves onboarding fields (lastStep, mouseVerified, testWpm, testedTranscript) and returns 0.5.0 defaults across server/index.js when no DMG exists', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openflow-v050-srv-'));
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

      // 1. Health reports SERVICE_VERSION 0.5.2
      const healthRes = await fetch(`${base}/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as { version: string };
      expect(health.version).toBe('0.5.2');

      // 2. /api/installer/info returns 0.5.2 defaults when no DMG exists
      const infoRes = await fetch(`${base}/api/installer/info`);
      expect(infoRes.status).toBe(200);
      const info = (await infoRes.json()) as Record<string, unknown>;
      expect(info.available).toBe(false);
      expect(info.version).toBe('0.5.2');
      expect(info.filename).toBe('Open-Flow-0.5.2-arm64.dmg');

      // 3. POST /api/onboarding preserves step IDs + mouseVerified + testWpm + testedTranscript
      for (const stepId of [
        'permissions',
        'shortcut',
        'test',
        'ready',
        'account',
        'profile',
        'engine',
        'install',
      ]) {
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

describe('Fun Milestones, OverlayApp Milestone Banner, Home Showcase & WebShim v0.5.0', () => {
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

  it('detectNewlyUnlockedMilestone detects first-words, postcard, comic-book, speed-burst, and no-op cases accurately', () => {
    // No word growth -> null
    expect(
      detectNewlyUnlockedMilestone({
        previousTotalWords: 50,
        newTotalWords: 50,
        sessionWpm: 160,
        streakDays: 2,
        sessionCount: 5,
      }),
    ).toBeNull();
    expect(
      detectNewlyUnlockedMilestone({
        previousTotalWords: 100,
        newTotalWords: 90,
        sessionWpm: 140,
        streakDays: 1,
        sessionCount: 1,
      }),
    ).toBeNull();

    // 1. first-words (0 -> >0)
    const firstWords = detectNewlyUnlockedMilestone({
      previousTotalWords: 0,
      newTotalWords: 14,
      sessionWpm: 145,
      streakDays: 1,
      sessionCount: 1,
    });
    expect(firstWords).toEqual({
      id: 'first-words',
      emoji: '🎉',
      title: 'First Voice Note!',
      headline: 'Your voice just typed for you!',
      funFact: 'That was 145 WPM — way faster than typing.',
    });

    const firstWordsZeroWpm = detectNewlyUnlockedMilestone({
      previousTotalWords: 0,
      newTotalWords: 5,
      sessionWpm: 0,
      streakDays: 1,
      sessionCount: 1,
    });
    expect(firstWordsZeroWpm?.id).toBe('first-words');
    expect(firstWordsZeroWpm?.funFact).toContain('Postcard & Comic Book');

    // 2. postcard (crossing 50 words)
    const postcard = detectNewlyUnlockedMilestone({
      previousTotalWords: 42,
      newTotalWords: 55,
      sessionWpm: 140,
      streakDays: 1,
      sessionCount: 3,
    });
    expect(postcard).toEqual(
      expect.objectContaining({
        id: 'postcard',
        emoji: '✉️',
        title: 'Postcard Unlocked!',
        headline: 'You already talked as much as a postcard!',
      }),
    );
    expect(postcard?.funFact).toContain('55 words spoken');

    // 3. comic-book (crossing 500 words — also checks highest crossed tier wins on big jump)
    const comicBook = detectNewlyUnlockedMilestone({
      previousTotalWords: 480,
      newTotalWords: 515,
      sessionWpm: 152,
      streakDays: 3,
      sessionCount: 12,
    });
    expect(comicBook).toEqual(
      expect.objectContaining({
        id: 'comic-book',
        emoji: '💬',
        title: 'Comic Book Unlocked!',
        headline: 'You already talked as much as a comic book!',
      }),
    );
    expect(comicBook?.funFact).toContain('515 words spoken');

    const jumpedToComic = detectNewlyUnlockedMilestone({
      previousTotalWords: 40,
      newTotalWords: 520,
      sessionWpm: 140,
      streakDays: 2,
      sessionCount: 2,
    });
    expect(jumpedToComic?.id).toBe('comic-book');

    // 4. Does NOT nag on every 5th session speed burst or every 250 words
    expect(
      detectNewlyUnlockedMilestone({
        previousTotalWords: 110,
        newTotalWords: 130,
        sessionWpm: 162,
        streakDays: 2,
        sessionCount: 5,
      }),
    ).toBeNull();
    expect(
      detectNewlyUnlockedMilestone({
        previousTotalWords: 240,
        newTotalWords: 260,
        sessionWpm: 130,
        streakDays: 2,
        sessionCount: 3,
      }),
    ).toBeNull();

    // 5. Calm 1,000-word check-in between major book milestones
    const checkIn1000 = detectNewlyUnlockedMilestone({
      previousTotalWords: 985,
      newTotalWords: 1012,
      sessionWpm: 130,
      streakDays: 2,
      sessionCount: 18,
    });
    expect(checkIn1000?.id).toBe('words-1000');
    expect(checkIn1000?.title).toBe('1,000 Words!');
  });

  it('OverlayApp stays silent on normal pasted dictations, shows standalone Milestone Banner when unlocked, and shows Copy Card ONLY when not injected', async () => {
    const unlockedComic = detectNewlyUnlockedMilestone({
      previousTotalWords: 485,
      newTotalWords: 515,
      sessionWpm: 152,
      streakDays: 4,
      sessionCount: 12,
    });
    expect(unlockedComic?.id).toBe('comic-book');

    const outcomeWithMilestone: LastDictationOutcome = {
      text: 'Ship Open Flow 0.5.1 with calm silent pasting and rare milestone banners.',
      injected: true,
      wpm: 152,
      wordCount: 10,
      totalWords: 515,
      averageWpm: 148,
      streakDays: 4,
      milestoneUnlocked: unlockedComic,
      timestamp: 1734720000000,
    };

    // 1. Controlled Bottom Pill with injected: true + milestoneUnlocked -> renders ONLY standalone milestone banner (NO Copy card!)
    const { container, rerender, unmount } = render(
      <OverlayApp
        position="bottom"
        state={{
          status: 'done',
          transcript: outcomeWithMilestone.text,
          lastOutcome: outcomeWithMilestone,
        }}
      />,
    );

    const rootEl = container.querySelector('.of-overlay-root');
    expect(rootEl).toHaveAttribute('data-bar-position', 'bottom');
    expect(rootEl).toHaveAttribute('data-has-milestone', 'true');

    const banner = screen.getByRole('region', {
      name: /milestone unlocked: comic book unlocked!/i,
    });
    expect(banner).toHaveClass('of-milestone-banner');
    expect(banner).toHaveTextContent('💬');
    expect(banner).toHaveTextContent('Comic Book Unlocked!');
    expect(banner).toHaveTextContent('Milestone');
    expect(banner).toHaveTextContent('You already talked as much as a comic book!');
    expect(banner).toHaveTextContent('515 words spoken');
    expect(screen.getByRole('button', { name: /dismiss milestone/i })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /latest transcription/i })).not.toBeInTheDocument();

    // 2. Normal paste (injected: true, milestoneUnlocked: null) -> ZERO popups below (neither banner nor Copy card!)
    rerender(
      <OverlayApp
        position="bottom"
        state={{
          status: 'done',
          transcript: outcomeWithMilestone.text,
          lastOutcome: {
            ...outcomeWithMilestone,
            injected: true,
            milestoneUnlocked: null,
            timestamp: outcomeWithMilestone.timestamp + 1000,
          },
        }}
      />,
    );
    expect(rootEl).not.toHaveAttribute('data-has-milestone', 'true');
    expect(screen.queryByRole('region', { name: /milestone unlocked:/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /latest transcription/i })).not.toBeInTheDocument();

    // 3. Void dictation (injected: false, no textbox focused) -> Copy Card appears so text is never lost!
    rerender(
      <OverlayApp
        position="bottom"
        state={{
          status: 'idle',
          transcript: outcomeWithMilestone.text,
          lastOutcome: {
            ...outcomeWithMilestone,
            injected: false,
            reason: 'Select a textbox first, then dictate',
            milestoneUnlocked: null,
            timestamp: outcomeWithMilestone.timestamp + 2000,
          },
        }}
      />,
    );
    const copyCard = screen.getByRole('region', { name: /latest transcription/i });
    expect(copyCard).toHaveTextContent('Select a textbox first, then dictate');
    expect(copyCard).toHaveTextContent(outcomeWithMilestone.text);
    expect(screen.getByRole('button', { name: /copy transcript/i })).toBeInTheDocument();
    unmount();

    // 4. Uncontrolled mode: normal injected dictation stays 100% silent; milestone unlocks standalone banner & dismisses cleanly
    let stateChangedListener: ((payload: unknown) => void) | undefined;
    let transcriptCreatedListener: ((payload: unknown) => void) | undefined;
    let settingsChangedListener: ((payload: unknown) => void) | undefined;
    (window as unknown as Record<string, unknown>).openflow = {
      app: {
        getState: vi.fn(async () => ({ status: 'idle' })),
      },
      settings: {
        get: vi.fn(async () => ({
          general: {
            overlayPosition: 'bottom',
            notchStyle: 'pill',
            overlayAlwaysVisible: true,
            showMilestonePopups: true,
          },
        })),
      },
      events: {
        onStateChanged: (cb: (payload: unknown) => void) => {
          stateChangedListener = cb;
          return () => {
            stateChangedListener = undefined;
          };
        },
        onAudioLevel: vi.fn(() => () => undefined),
        onPartialTranscript: vi.fn(() => () => undefined),
        onTranscriptCreated: (cb: (payload: unknown) => void) => {
          transcriptCreatedListener = cb;
          return () => {
            transcriptCreatedListener = undefined;
          };
        },
        onSettingsChanged: (cb: (payload: unknown) => void) => {
          settingsChangedListener = cb;
          return () => {
            settingsChangedListener = undefined;
          };
        },
        onError: vi.fn(() => () => undefined),
      },
    };

    const firstWordsMilestone = detectNewlyUnlockedMilestone({
      previousTotalWords: 0,
      newTotalWords: 9,
      sessionWpm: 165,
      streakDays: 1,
      sessionCount: 1,
    });

    render(<OverlayApp initialState={{ status: 'idle' }} position="bottom" />);

    // 4a. Normal pasted dictation (no milestone) emits transcript-created + state-changed -> ZERO popup below!
    act(() => {
      transcriptCreatedListener?.({
        id: 't-normal-1',
        formattedText: 'Just a regular sentence pasted cleanly.',
        injected: true,
      });
      stateChangedListener?.({
        status: 'idle',
        lastOutcome: {
          text: 'Just a regular sentence pasted cleanly.',
          injected: true,
          wpm: 140,
          wordCount: 6,
          totalWords: 120,
          averageWpm: 140,
          streakDays: 2,
          milestoneUnlocked: null,
          timestamp: Date.now(),
        },
      });
    });
    expect(screen.queryByRole('region', { name: /latest transcription/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /milestone unlocked:/i })).not.toBeInTheDocument();

    // 4b. Milestone unlocked on pasted dictation -> ONLY compact milestone banner slides up & dismisses via its own button
    act(() => {
      stateChangedListener?.({
        status: 'idle',
        lastOutcome: {
          text: 'Hello from my very first Open Flow voice note.',
          injected: true,
          wpm: 165,
          wordCount: 9,
          totalWords: 9,
          averageWpm: 165,
          streakDays: 1,
          milestoneUnlocked: firstWordsMilestone,
          timestamp: Date.now() + 1000,
        },
      });
    });

    const liveBanner = screen.getByRole('region', {
      name: /milestone unlocked: first voice note!/i,
    });
    expect(liveBanner).toHaveTextContent('🎉');
    expect(liveBanner).toHaveTextContent('Your voice just typed for you!');
    expect(liveBanner).toHaveTextContent('165 WPM');
    expect(screen.queryByRole('region', { name: /latest transcription/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /dismiss milestone/i }));
    expect(screen.queryByRole('region', { name: /milestone unlocked:/i })).not.toBeInTheDocument();

    // 4c. Turning showMilestonePopups OFF clears live banner & re-enabling does NOT resurrect stale banner
    act(() => {
      stateChangedListener?.({
        status: 'idle',
        lastOutcome: {
          text: 'Second milestone banner to test toggle clear.',
          injected: true,
          wpm: 155,
          wordCount: 7,
          totalWords: 500,
          averageWpm: 150,
          streakDays: 3,
          milestoneUnlocked: unlockedComic,
          timestamp: Date.now() + 2000,
        },
      });
    });
    expect(screen.getByRole('region', { name: /milestone unlocked: comic book unlocked!/i })).toBeInTheDocument();

    act(() => {
      settingsChangedListener?.({ general: { showMilestonePopups: false } });
    });
    expect(screen.queryByRole('region', { name: /milestone unlocked:/i })).not.toBeInTheDocument();

    act(() => {
      settingsChangedListener?.({ general: { showMilestonePopups: true } });
    });
    expect(screen.queryByRole('region', { name: /milestone unlocked:/i })).not.toBeInTheDocument();

    // 4d. Stale void lastTranscript during status: 'injecting' does NOT flash a ghost Copy Card,
    // and hovering the wide pill during transcribing releases click-through on done/idle
    const setInteractiveSpy = vi.fn();
    (
      (window as unknown as Record<string, unknown>).openflow as Record<string, unknown>
    ).overlay = { setInteractive: setInteractiveSpy };

    act(() => {
      stateChangedListener?.({ status: 'transcribing' });
    });
    const pillEl = screen.getByRole('status');
    fireEvent.mouseEnter(pillEl);
    expect(setInteractiveSpy).toHaveBeenCalledWith(true);

    act(() => {
      stateChangedListener?.({
        status: 'injecting',
        lastOutcome: null,
        lastTranscript: { formattedText: 'STALE VOID TEXT', injected: false },
      });
    });
    expect(screen.queryByRole('region', { name: /latest transcription/i })).not.toBeInTheDocument();
    expect(setInteractiveSpy).toHaveBeenLastCalledWith(false);

    delete (window as unknown as Record<string, unknown>).openflow;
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

  it('configures webShim v0.5.0 defaults, supports localAi.test, and populates appState.lastOutcome + milestoneUnlocked after web dictation', async () => {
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
      expect(version).toBe('0.5.2');

      const settings = await shim.settings.get();
      expect(settings.general.overlayPosition).toBe('bottom');
      expect(settings.general.notchStyle).toBe('pill');
      expect(settings.general.overlayAlwaysVisible).toBe(true);
      expect(settings.hotkeys.pushToTalk).toBe('Control');
      expect(settings.hotkeys.toggleDictation).toBe('DoubleControl');
      expect(settings.hotkeys.mouseButton).toBe('');
      expect(settings.hotkeys.mouseSendButton).toBe('');
      expect(settings.transcription.sttProvider).toBe('whisper-local');
      expect(settings.formatting.llmProvider).toBe('local');
      expect(settings.formatting.localAiKeywords).toEqual([]);
      expect(settings.formatting.localAiTranslateTo).toBe('none');

      // Exercise localAi.test through webShim
      const aiRes = await shim.localAi.test({
        text: 'um send the orca update to kazaar',
        keywords: ['Orca', 'Kazaar'],
        style: 'natural',
      });
      expect(aiRes.ok).toBe(true);
      expect(aiRes.engine).toBe('local-rules');
      expect(aiRes.output).toBe('Send the Orca update to Kazaar.');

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
      expect(state.lastOutcome?.milestoneUnlocked).toEqual(
        expect.objectContaining({
          id: 'first-words',
          emoji: '🎉',
          title: 'First Voice Note!',
        }),
      );
    } finally {
      shim.dispose();
    }
  });
});

describe('v0.5.0 TransformView & CallsView Regressions', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    ensureMatchMedia();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('TransformView renders visual keyword cards and live Before -> After prompt transformation with "Changed by keyword" badge', async () => {
    render(<TransformView />);

    expect(screen.getByTestId('transform-view')).toBeInTheDocument();

    // All 4 built-in visual keyword cards render with Try buttons
    expect(screen.getByRole('button', { name: /try “email”/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try “coding prompt”/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try “bullet points”/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try “t3 note”/i })).toBeInTheDocument();

    // Default sample matches "coding prompt" live with highlighted <mark> and "Changed by keyword" badge
    const saidBox = screen.getByTestId('transform-what-you-said');
    const mark = saidBox.querySelector('mark');
    expect(mark).not.toBeNull();
    expect(mark?.textContent).toBe('coding prompt');

    const changedBadge = screen.getByTestId('transform-changed-badge');
    expect(changedBadge).toHaveTextContent(/changed by keyword: “coding prompt”/i);

    const finalPrompt = screen.getByTestId('transform-final-prompt');
    expect(finalPrompt).toHaveTextContent('## Goal');
    expect(finalPrompt).toHaveTextContent('## Step-by-Step Requirements');
    expect(finalPrompt).toHaveTextContent('## Done When');

    // Clicking "Try “email”" transforms live Before -> After into a polite email
    fireEvent.click(screen.getByRole('button', { name: /try “email”/i }));
    expect(screen.getByTestId('transform-changed-badge')).toHaveTextContent(
      /changed by keyword: “email”/i,
    );
    expect(screen.getByTestId('transform-what-you-said').querySelector('mark')?.textContent).toBe(
      'email',
    );
    expect(screen.getByTestId('transform-final-prompt')).toHaveTextContent(/Hi Sarah,/);
    expect(screen.getByTestId('transform-final-prompt')).toHaveTextContent(/Best,/);

    // Clicking "Try “bullet points”" transforms live into a checklist
    fireEvent.click(screen.getByRole('button', { name: /try “bullet points”/i }));
    expect(screen.getByTestId('transform-changed-badge')).toHaveTextContent(
      /changed by keyword: “bullet points”/i,
    );
    expect(screen.getByTestId('transform-final-prompt')).toHaveTextContent(/- \[ \]/);

    // Typing plain speech without a keyword removes the "Changed by keyword" badge
    const speechInput = screen.getByLabelText(/what you say/i);
    fireEvent.change(speechInput, { target: { value: 'just send the update tomorrow' } });
    expect(screen.queryByTestId('transform-changed-badge')).not.toBeInTheDocument();
    expect(screen.getByText(/cleaned voice/i)).toBeInTheDocument();

    // Adding a custom keyword creates a new card and triggers live transformation
    fireEvent.change(screen.getByLabelText(/when i say:/i), {
      target: { value: 'meeting summary' },
    });
    fireEvent.change(screen.getByLabelText(/change prompt like this:/i), {
      target: { value: 'List key decisions and next steps' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /\+ add/i }));
    });
    expect(screen.getByRole('button', { name: /try “meeting summary”/i })).toBeInTheDocument();

    fireEvent.change(speechInput, {
      target: { value: 'meeting summary ship v0.5.0 and share mac installer' },
    });
    expect(screen.getByTestId('transform-changed-badge')).toHaveTextContent(
      /changed by keyword: “meeting summary”/i,
    );
    expect(screen.getByTestId('transform-final-prompt')).toHaveTextContent(
      /List key decisions and next steps/,
    );
  });

  it('CallsView toggles "Auto-record calls over my microphone", persists settings, and updates live status', async () => {
    let callUpdatedListener: ((call: unknown) => void) | undefined;
    const settingsUpdateSpy = vi.fn(async (patch: Record<string, unknown>) => patch);
    const stopCallSpy = vi.fn(async (id?: string) => ({
      id: id ?? 'call-zoom-1',
      title: 'Zoom Call',
      status: 'completed',
      startedAt: Date.now() - 5000,
      durationMs: 5000,
      transcript: {
        segments: [
          {
            id: 'seg-1',
            speakerLabel: 'You',
            startMs: 0,
            endMs: 3000,
            text: 'Let us ship Open Flow 0.5.0 today.',
          },
        ],
      },
    }));

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        enumerateDevices: vi.fn(async () => [
          {
            deviceId: 'mic-shure-mv7',
            kind: 'audioinput',
            label: 'Shure MV7',
            groupId: 'g-shure',
          },
        ]),
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: vi.fn() }],
        })),
      },
    });

    (window as unknown as Record<string, unknown>).openflow = {
      settings: {
        get: vi.fn(async () => ({
          audio: { inputDeviceId: 'mic-shure-mv7' },
          calls: { autoDetectCalls: true },
        })),
        update: settingsUpdateSpy,
      },
      calls: {
        list: vi.fn(async () => []),
        start: vi.fn(),
        stop: stopCallSpy,
        delete: vi.fn(async () => true),
      },
      events: {
        onSettingsChanged: vi.fn(() => () => undefined),
        onCallUpdated: (cb: (call: unknown) => void) => {
          callUpdatedListener = cb;
          return () => {
            callUpdatedListener = undefined;
          };
        },
      },
    };

    render(<CallsView />);

    expect(screen.getByTestId('calls-view')).toBeInTheDocument();

    const autoRecordSwitch = screen.getByRole('switch', {
      name: /auto-record calls over my microphone/i,
    });
    expect(autoRecordSwitch).toHaveAttribute('aria-checked', 'true');

    // Initial live status listens for conferencing apps
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        /listening for zoom, meet, teams, slack, facetime/i,
      );
    });

    // Toggle OFF -> pauses auto-record, displays chosen mic name, persists calls.autoDetectCalls: false
    fireEvent.click(autoRecordSwitch);
    expect(autoRecordSwitch).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('status')).toHaveTextContent(/auto-record paused · mic: shure mv7/i);
    expect(settingsUpdateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        calls: expect.objectContaining({
          autoDetectCalls: false,
        }),
      }),
    );

    // Toggle back ON -> resumes listening and persists calls.autoDetectCalls: true
    fireEvent.click(autoRecordSwitch);
    expect(autoRecordSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(
      /listening for zoom, meet, teams, slack, facetime/i,
    );
    expect(settingsUpdateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        calls: expect.objectContaining({
          autoDetectCalls: true,
        }),
      }),
    );

    // Incoming auto-detected live call switches status pill to live recording over the chosen mic
    await act(async () => {
      callUpdatedListener?.({
        id: 'call-zoom-1',
        title: 'Zoom Call',
        status: 'recording',
        startedAt: Date.now(),
        durationMs: 0,
        transcript: { segments: [] },
      });
      await Promise.resolve();
    });

    expect(screen.getByRole('status')).toHaveTextContent(/● recording call on shure mv7/i);
    expect(screen.getByRole('button', { name: /stop & save notes/i })).toBeInTheDocument();

    // Stop & Save Notes ends live recording and shows saved transcript
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /stop & save notes/i }));
    });
    expect(stopCallSpy).toHaveBeenCalledWith('call-zoom-1');
    expect(screen.getByRole('status')).toHaveTextContent(
      /listening for zoom, meet, teams, slack, facetime/i,
    );
    expect(screen.getByText('Let us ship Open Flow 0.5.0 today.')).toBeInTheDocument();
  });
});
