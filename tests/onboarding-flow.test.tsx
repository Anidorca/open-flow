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
import { installWebShim } from '../src/renderer/shared/webShim';

const require = createRequire(import.meta.url);
const { createApp } = require('../server/index.js');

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

describe('Akai Signup, Onboarding & Installation Flow', () => {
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
              filename: 'Open Flow-0.1.0-arm64.dmg',
              downloadFilename: 'Open-Flow-0.1.0-arm64.dmg',
              version: '0.1.0',
              arch: 'arm64',
              platform: 'darwin',
              sizeBytes: 122183581,
              sizeFormatted: '116.5 MB',
              signed: 'ad-hoc',
              sha256: 'a1b2c3d4e5f600112233445566778899',
              downloadUrl: '/download/mac',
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
    cleanup();
    clearOnboardingState();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('resolves web routes cleanly while ignoring Electron file://.../hub/index.html paths', () => {
    expect(resolveRouteOnboardingIntent('/Applications/Open Flow.app/Contents/Resources/dist/renderer/hub/index.html', '')).toEqual({
      forceShow: false,
      forceHub: false,
    });
    expect(resolveRouteOnboardingIntent('/signup', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'account',
    });
    expect(resolveRouteOnboardingIntent('/install', '')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'install',
    });
    expect(resolveRouteOnboardingIntent('/app', '')).toEqual({
      forceShow: false,
      forceHub: true,
    });
    expect(resolveRouteOnboardingIntent('/', '#install')).toEqual({
      forceShow: true,
      forceHub: false,
      step: 'install',
    });
  });

  it('validates signup form, completes all 5 Akai stages, persists settings & dictionary, and launches Hub', async () => {
    const { unmount } = render(<AppRoot webMode={true} />);

    // First visit automatically launches Akai Onboarding at Step 1 (Account)
    expect(screen.getByTestId('akai-onboarding-flow')).toBeInTheDocument();
    expect(screen.getByText(/STEP 01 \/ 05/i)).toBeInTheDocument();

    // Empty submission must show validation alert and stay on Step 1
    fireEvent.click(screen.getByRole('button', { name: /create account & continue/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/enter your name/i);

    // Invalid email must fail validation
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Anid Aliji' } });
    fireEvent.change(screen.getByLabelText(/work email/i), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: /create account & continue/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid.*email/i);

    // Valid signup advances to Step 2 (Profile & Style)
    fireEvent.change(screen.getByLabelText(/workspace name/i), { target: { value: 'Orca Labs' } });
    fireEvent.change(screen.getByLabelText(/work email/i), { target: { value: 'anid@orcainternational.ch' } });
    fireEvent.change(screen.getByLabelText(/company size/i), { target: { value: '21-200' } });
    fireEvent.click(screen.getByRole('button', { name: /create account & continue/i }));

    expect(screen.getByText(/STEP 02 \/ 05/i)).toBeInTheDocument();
    // Pick AI Prompts style and seed custom vocabulary
    fireEvent.click(screen.getByRole('radio', { name: /ai prompts/i }));
    fireEvent.change(screen.getByLabelText(/custom dictionary seed words/i), {
      target: { value: 'AkaiOS, OrcaFlow, HyperDictate' },
    });
    fireEvent.click(screen.getByRole('button', { name: /continue to ai models/i }));

    // Step 3: AI Models (BYOM)
    expect(screen.getByText(/STEP 03 \/ 05/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /local whisper/i }));
    fireEvent.click(screen.getByRole('radio', { name: /built-in local heuristic/i }));
    fireEvent.click(screen.getByRole('button', { name: /run check/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/zero api key required/i);
    fireEvent.click(screen.getByRole('button', { name: /continue to permissions/i }));

    // Step 4: Permissions, Mic & Hotkey
    expect(screen.getByText(/STEP 04 \/ 05/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /record custom/i }));
    fireEvent.keyDown(window, { key: ' ', code: 'Space', ctrlKey: true });
    expect(screen.getByRole('radio', { name: /ctrl \+ space/i })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', { name: /continue to installation/i }));

    // Step 5: Mac App Installation & Finalize
    expect(screen.getByText(/STEP 05 \/ 05/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText(/116\.5 MB/i).length).toBeGreaterThan(0);
    });
    const downloadLink = screen.getByRole('link', { name: /download mac app/i });
    expect(downloadLink).toHaveAttribute('href', '/download/mac');
    fireEvent.click(downloadLink);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /complete setup & launch open flow/i }));
    });

    // Transitions directly into Hub workspace with user's name and saved settings
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    });

    const saved = loadOnboardingState();
    expect(saved?.completed).toBe(true);
    expect(saved?.account?.fullName).toBe('Anid Aliji');
    expect(saved?.account?.email).toBe('anid@orcainternational.ch');
    expect(saved?.installerDownloaded).toBe(true);

    const settings = await window.openflow.settings.get();
    expect(settings.hotkeys.pushToTalk).toBe('Control+Space');
    expect(settings.formatting.activeStyleCategory).toBe('ai');
    expect(settings.onboarding?.completed).toBe(true);

    const dictEntries = await window.openflow.dictionary.list();
    expect(dictEntries.map((d) => d.phrase)).toEqual(
      expect.arrayContaining(['AkaiOS', 'OrcaFlow', 'HyperDictate']),
    );

    // Clicking "Setup & Mac Install" in the Hub header re-opens onboarding at Step 5
    fireEvent.click(screen.getByRole('button', { name: /setup & mac install/i }));
    expect(screen.getByTestId('akai-onboarding-flow')).toBeInTheDocument();
    expect(screen.getByText(/STEP 05 \/ 05/i)).toBeInTheDocument();

    // Remounting AppRoot after completion opens directly into the Hub workspace
    unmount();
    render(<AppRoot webMode={true} />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    });
  });

  it('handles Electron native install state, login mode, corrupted localStorage, and huge vocabulary stress safely', async () => {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '{corrupt-json!!!');
    expect(loadOnboardingState()).toBeNull();

    const onComplete = vi.fn();
    render(
      <AkaiOnboardingFlow
        initialStep="account"
        webMode={false}
        onComplete={onComplete}
      />,
    );

    // Switch to Log in mode (does not require Full Name)
    fireEvent.click(screen.getByRole('tab', { name: /^log in$/i }));
    fireEvent.change(screen.getByLabelText(/work email/i), { target: { value: 'ops@orca.ch' } });
    fireEvent.click(screen.getByRole('button', { name: /continue to setup/i }));

    // Stress test huge vocabulary string (100 distinct long terms + duplicates) with zero React key warnings
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const hugeVocab = [
      ...Array.from({ length: 100 }, (_, i) => `Term${i}_${'X'.repeat(120)}`),
      'DuplicateTerm',
      'duplicateterm',
    ].join(', ');
    fireEvent.change(screen.getByLabelText(/custom dictionary seed words/i), {
      target: { value: hugeVocab },
    });
    expect(screen.getAllByText(/24 terms/i).length).toBeGreaterThan(0);
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    // Jump directly to Install step in Electron mode
    fireEvent.click(screen.getByRole('button', { name: /05.*install & verify/i }));
    expect(screen.getByText(/RUNNING INSTALLED MAC APP/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /download mac app/i })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /complete setup & launch open flow/i }));
    });
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        onboarding: expect.objectContaining({
          completed: true,
          macAppInstalled: true,
        }),
      }),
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

    const fakeDmgDir = path.join(tmpDir, 'release', '0.1.0');
    const fakeDistDir = path.join(tmpDir, 'dist-web');
    fs.mkdirSync(fakeDmgDir, { recursive: true });
    fs.mkdirSync(fakeDistDir, { recursive: true });
    fs.writeFileSync(path.join(fakeDistDir, 'index.html'), '<!doctype html><title>Open Flow</title>');
    const fakeDmgPath = path.join(fakeDmgDir, 'Open Flow-0.1.0-arm64.dmg');
    const dmgBytes = Buffer.from('FAKE-DMG-PAYLOAD-OPEN-FLOW-0.1.0');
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
      expect(dlRes.headers.get('content-disposition')).toContain('Open-Flow-0.1.0-arm64.dmg');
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
          lastStep: 'install',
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
    const remoteUrl =
      'https://github.com/Anidorca/open-flow/releases/download/v0.1.0/Open-Flow-0.1.0-arm64.dmg';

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
});
