// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HubApp } from '../src/renderer/hub/HubApp';
import {
  STAGING_BANNER_DISMISSED_KEY,
  STAGING_FEEDBACK_STORAGE_KEY,
  isWebMode,
  loadSavedFeedback,
} from '../src/renderer/hub/components/StagingFeedbackBanner';

function clearElectronBridges(): void {
  const w = window as unknown as Record<string, unknown>;
  delete w.openflow;
  delete w.openFlow;
  delete w.electronAPI;
  delete w.electron;
  delete w.api;
}

describe('Build-20: Staging Preview Banner & Quick Feedback Drawer', () => {
  beforeEach(() => {
    clearElectronBridges();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    clearElectronBridges();
    vi.restoreAllMocks();
  });

  it('shows Staging Preview banner in Web mode and hides it in Electron mode', () => {
    expect(isWebMode()).toBe(true);

    const { unmount } = render(<HubApp />);
    expect(screen.getByRole('region', { name: 'Staging Preview' })).toBeInTheDocument();
    expect(screen.getByText('Staging Preview')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send feedback/i })).toBeInTheDocument();
    unmount();

    // Simulate Electron preload bridge
    (window as unknown as Record<string, unknown>).openflow = {
      app: { getState: vi.fn(async () => ({ status: 'idle' })) },
    };
    expect(isWebMode()).toBe(false);

    render(<HubApp />);
    expect(screen.queryByRole('region', { name: 'Staging Preview' })).not.toBeInTheDocument();
  });

  it('supports explicit webMode prop override', () => {
    (window as unknown as Record<string, unknown>).openflow = {};
    const { rerender } = render(<HubApp webMode={true} />);
    expect(screen.getByRole('region', { name: 'Staging Preview' })).toBeInTheDocument();

    clearElectronBridges();
    rerender(<HubApp webMode={false} />);
    expect(screen.queryByRole('region', { name: 'Staging Preview' })).not.toBeInTheDocument();
  });

  it('validates non-empty message, saves feedback to localStorage with context, and persists across remounts', async () => {
    const onFeedbackSubmit = vi.fn(async () => undefined);

    const { unmount } = render(
      <HubApp
        initialTab="snippets"
        initialTheme="dark"
        appVersion="0.1.0"
        onFeedbackSubmit={onFeedbackSubmit}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /send feedback/i }));
    expect(screen.getByRole('dialog', { name: 'Staging Feedback' })).toBeInTheDocument();

    // Whitespace-only input must fail validation without saving
    const textarea = screen.getByLabelText('Your feedback');
    fireEvent.change(textarea, { target: { value: '   \n\t  ' } });
    fireEvent.click(screen.getByRole('button', { name: /save feedback/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/enter a short note/i);
    expect(onFeedbackSubmit).not.toHaveBeenCalled();
    expect(loadSavedFeedback()).toHaveLength(0);

    // Select category + sentiment + message + contact and save
    fireEvent.click(screen.getByRole('radio', { name: 'Bug' }));
    fireEvent.click(screen.getByRole('button', { name: 'Great' }));
    fireEvent.change(textarea, { target: { value: 'Voice snippet preview looks crisp!' } });
    fireEvent.change(screen.getByLabelText('Name or email (optional)'), {
      target: { value: 'tester@example.com' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /save feedback/i }));
    });

    expect(onFeedbackSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'bug',
        sentiment: 'positive',
        message: 'Voice snippet preview looks crisp!',
        contact: 'tester@example.com',
        tab: 'snippets',
        theme: 'dark',
        appVersion: '0.1.0',
      }),
    );

    expect(screen.getByRole('status')).toHaveTextContent(/feedback saved locally/i);
    expect(screen.getByText('Saved Feedback (1)')).toBeInTheDocument();
    expect(screen.getByText('Voice snippet preview looks crisp!')).toBeInTheDocument();
    expect(screen.getByText('From: tester@example.com')).toBeInTheDocument();

    const stored = loadSavedFeedback();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.message).toBe('Voice snippet preview looks crisp!');

    // Remount HubApp and verify saved feedback reloads from localStorage
    unmount();
    render(<HubApp />);
    expect(screen.getByLabelText('1 saved')).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('button', { name: /send feedback/i }));
    expect(screen.getByText('Saved Feedback (1)')).toBeInTheDocument();
    expect(screen.getByText('Voice snippet preview looks crisp!')).toBeInTheDocument();
  });

  it('deletes individual entries, clears all entries, and closes drawer on Escape or backdrop click', async () => {
    render(<HubApp />);

    fireEvent.click(screen.getByRole('button', { name: /send feedback/i }));
    const textarea = screen.getByLabelText('Your feedback');

    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'First note' } });
      fireEvent.click(screen.getByRole('button', { name: /save feedback/i }));
    });
    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'Second note' } });
      fireEvent.click(screen.getByRole('button', { name: /save feedback/i }));
    });

    expect(loadSavedFeedback()).toHaveLength(2);
    expect(screen.getByText('Saved Feedback (2)')).toBeInTheDocument();

    // Delete first displayed entry ("Second note")
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete feedback entry' });
    fireEvent.click(deleteButtons[0]!);
    expect(loadSavedFeedback()).toHaveLength(1);
    expect(screen.queryByText('Second note')).not.toBeInTheDocument();
    expect(screen.getByText('First note')).toBeInTheDocument();

    // Clear all remaining feedback
    fireEvent.click(screen.getByRole('button', { name: /clear all/i }));
    expect(loadSavedFeedback()).toHaveLength(0);
    expect(screen.queryByText('First note')).not.toBeInTheDocument();

    // Escape closes the drawer
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Staging Feedback' })).not.toBeInTheDocument();

    // Reopen and close via backdrop click
    fireEvent.click(screen.getByRole('button', { name: /send feedback/i }));
    const dialog = screen.getByRole('dialog', { name: 'Staging Feedback' });
    fireEvent.click(dialog.parentElement!);
    expect(screen.queryByRole('dialog', { name: 'Staging Feedback' })).not.toBeInTheDocument();
  });

  it('handles corrupted localStorage safely and preserves draft when onFeedbackSubmit rejects', async () => {
    window.localStorage.setItem(STAGING_FEEDBACK_STORAGE_KEY, '{not-valid-json');
    expect(loadSavedFeedback()).toEqual([]);

    window.localStorage.setItem(
      STAGING_FEEDBACK_STORAGE_KEY,
      JSON.stringify([{ id: '', message: 'bad' }, null, 42]),
    );
    expect(loadSavedFeedback()).toEqual([]);

    const failingSubmit = vi.fn(async () => {
      throw new Error('Network unavailable');
    });

    render(<HubApp onFeedbackSubmit={failingSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: /send feedback/i }));

    const textarea = screen.getByLabelText('Your feedback');
    fireEvent.change(textarea, { target: { value: 'Draft must survive error' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /save feedback/i }));
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Network unavailable');
    });
    expect(textarea).toHaveValue('Draft must survive error');
    expect(loadSavedFeedback()).toEqual([]);
  });

  it('dismisses the Staging Preview banner and remembers dismissal in sessionStorage', () => {
    const { unmount } = render(<HubApp />);
    expect(screen.getByRole('region', { name: 'Staging Preview' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss staging banner' }));
    expect(screen.queryByRole('region', { name: 'Staging Preview' })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(STAGING_BANNER_DISMISSED_KEY)).toBe('true');

    unmount();
    render(<HubApp />);
    expect(screen.queryByRole('region', { name: 'Staging Preview' })).not.toBeInTheDocument();
  });
});
