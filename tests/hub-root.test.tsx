// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HubRoot } from '../src/renderer/hub/main';
import { isWebMode } from '../src/renderer/hub/components/StagingFeedbackBanner';
import { installWebShim } from '../src/renderer/shared/webShim';

describe('Fix-1: HubRoot & WebShim Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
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
    installWebShim({ force: true });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps Staging Preview banner active when webShim is installed on window.openflow', () => {
    expect((window.openflow as { isWebShim?: boolean } | undefined)?.isWebShim).toBe(true);
    expect(isWebMode()).toBe(true);

    (window as unknown as Record<string, unknown>).openflow = {
      app: { getState: vi.fn(async () => ({ status: 'idle' })) },
    };
    expect(isWebMode()).toBe(false);
  });

  it('renders HubRoot and navigates across all 8 workspace tabs without errors', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(<HubRoot />);

    // Staging Preview banner is visible in Web mode even with webShim active
    expect(screen.getByRole('region', { name: 'Staging Preview' })).toBeInTheDocument();

    // Home tab loads initially
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    });

    const tabChecks: Array<{ shortcut: string; label: string; expectedText: RegExp }> = [
      { shortcut: '2', label: 'Calls', expectedText: /calls|meeting/i },
      { shortcut: '3', label: 'Transform', expectedText: /transform|prompt/i },
      { shortcut: '4', label: 'Dictionary', expectedText: /dictionary/i },
      { shortcut: '5', label: 'Style', expectedText: /style/i },
      { shortcut: '6', label: 'Snippets', expectedText: /snippets/i },
      { shortcut: '7', label: 'History', expectedText: /history|transcript/i },
      { shortcut: '8', label: 'Settings', expectedText: /settings|speech|provider/i },
      { shortcut: '1', label: 'Home', expectedText: /welcome|dictation|stats/i },
    ];

    for (const check of tabChecks) {
      fireEvent.keyDown(window, { key: check.shortcut, metaKey: true });
      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: check.label })).toBeInTheDocument();
      });
      await waitFor(() => {
        expect(screen.queryByText('Loading view…')).not.toBeInTheDocument();
      });
      expect(screen.getByRole('main', { name: check.label }).textContent).toMatch(check.expectedText);
    }

    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
