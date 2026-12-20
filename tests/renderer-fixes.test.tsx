// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AudioRecorder,
  AudioRecorderError,
  computeWaveformFromAnalyser,
  computeWaveformFromTimeDomain,
  resamplePcm,
} from '../src/renderer/shared/audioRecorder';
import { OverlayApp } from '../src/renderer/overlay/OverlayApp';
import { HubApp } from '../src/renderer/hub/HubApp';
import { HomeView } from '../src/renderer/hub/views/HomeView';
import { SettingsView } from '../src/renderer/hub/views/SettingsView';
import { HistoryView, computeCleanupDiff } from '../src/renderer/hub/views/HistoryView';
import { DictionaryView } from '../src/renderer/hub/views/DictionaryView';
import { SnippetsView } from '../src/renderer/hub/views/SnippetsView';
import type { DictionaryEntry, SnippetEntry } from '../src/shared/types';

function clearWindowOpenFlow(): void {
  const w = window as unknown as Record<string, unknown>;
  delete w.openflow;
  delete w.openFlow;
  delete w.electronAPI;
  delete w.electron;
  delete w.api;
}

describe('Fix-2 Renderer, Audio & UI Bug Fixes', () => {
  beforeEach(() => {
    clearWindowOpenFlow();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    clearWindowOpenFlow();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('audioRecorder.ts fixes', () => {
    it('rejects non-finite and non-positive sample rates in resamplePcm', () => {
      const buf = new Float32Array([0.1, 0.2, 0.3]);
      expect(() => resamplePcm(buf, Number.NaN, 16000)).toThrow(AudioRecorderError);
      expect(() => resamplePcm(buf, 48000, Number.POSITIVE_INFINITY)).toThrow(AudioRecorderError);
      expect(() => resamplePcm(buf, 0, 16000)).toThrow(AudioRecorderError);
      expect(() => resamplePcm(buf, 16000, -1)).toThrow(AudioRecorderError);
    });

    it('sanitizes NaN and Infinity samples in waveform calculators', () => {
      const timeDomain = new Float32Array([0.5, Number.NaN, -0.5, Number.POSITIVE_INFINITY]);
      const tdResult = computeWaveformFromTimeDomain(timeDomain, 4);
      expect(Number.isFinite(tdResult.rms)).toBe(true);
      expect(tdResult.rms).toBeGreaterThan(0);
      expect(tdResult.peak).toBe(0.5);
      expect(tdResult.bars.every((b) => Number.isFinite(b))).toBe(true);

      const mockAnalyser = {
        fftSize: 4,
        frequencyBinCount: 2,
        context: { sampleRate: 48000 },
        getFloatTimeDomainData: (arr: Float32Array) => {
          arr.set([0.25, Number.NaN, -0.25, Number.NEGATIVE_INFINITY]);
        },
        getByteFrequencyData: (arr: Uint8Array) => {
          arr.set([128, 64]);
        },
      } as unknown as AnalyserNode;

      const anResult = computeWaveformFromAnalyser(mockAnalyser, 2);
      expect(Number.isFinite(anResult.rms)).toBe(true);
      expect(anResult.rms).toBeGreaterThan(0);
      expect(anResult.peak).toBe(0.25);
    });

    it('honors mono channelCount=1 and resamples WAV back to 16kHz when AudioContext runs at 48kHz', async () => {
      const trackStop = vi.fn();
      const mockTrack = {
        kind: 'audio',
        stop: trackStop,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        getSettings: () => ({ channelCount: 2, sampleRate: 48000 }),
      } as unknown as MediaStreamTrack;
      const mockStream = {
        getAudioTracks: () => [mockTrack],
        getTracks: () => [mockTrack],
      } as unknown as MediaStream;

      const fakeProcessor = {
        onaudioprocess: null as ((ev: AudioProcessingEvent) => void) | null,
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      const fakeContext = {
        state: 'running',
        sampleRate: 48000,
        destination: {},
        createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
        createAnalyser: () => ({
          fftSize: 256,
          frequencyBinCount: 128,
          smoothingTimeConstant: 0.75,
          context: { sampleRate: 48000 },
          connect: vi.fn(),
          disconnect: vi.fn(),
          getFloatTimeDomainData: (arr: Float32Array) => arr.fill(0.1),
          getByteFrequencyData: (arr: Uint8Array) => arr.fill(10),
        }),
        createGain: () => ({ gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() }),
        createScriptProcessor: () => fakeProcessor,
        close: vi.fn(async () => undefined),
      };

      vi.stubGlobal(
        'AudioContext',
        vi.fn(function MockAudioContext() {
          return fakeContext;
        }),
      );

      const recorder = new AudioRecorder({
        format: 'wav',
        channelCount: 1,
        stream: mockStream,
        levelPollIntervalMs: 0,
      });

      await recorder.start();

      // Simulate one buffer of 480 samples (10ms at 48kHz)
      fakeProcessor.onaudioprocess?.({
        inputBuffer: {
          numberOfChannels: 2,
          getChannelData: () => new Float32Array(480).fill(0.2),
        },
      } as unknown as AudioProcessingEvent);

      const result = await recorder.stop();
      expect(result.channelCount).toBe(1);
      expect(result.sampleRate).toBe(16000);
      expect(result.mimeType).toBe('audio/wav');
      // 480 samples @ 48kHz -> 160 samples @ 16kHz * 2 bytes + 44 header = 364 bytes
      expect(result.byteLength).toBe(44 + 160 * 2);
    });

    it('returns to idle with ABORTED when cancel() is called while getUserMedia is pending and later rejects', async () => {
      let rejectGum!: (err: Error) => void;
      const gumPromise = new Promise<MediaStream>((_resolve, reject) => {
        rejectGum = reject;
      });
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: vi.fn(() => gumPromise),
        },
      });
      vi.stubGlobal('AudioContext', vi.fn());

      const recorder = new AudioRecorder({ format: 'wav' });
      const startPromise = recorder.start();
      expect(recorder.getState()).toBe('starting');

      await recorder.cancel();
      rejectGum(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));

      await expect(startPromise).rejects.toMatchObject({ code: 'ABORTED' });
      expect(recorder.getState()).toBe('idle');
    });
  });

  describe('OverlayApp.tsx fixes', () => {
    it('subscribes to window.openflow.events, ignores stale lastTranscript while listening, and enables Cancel/Retry/Dismiss in uncontrolled mode', async () => {
      const listeners = new Map<string, (payload: unknown) => void>();
      const cancelSpy = vi.fn(async () => undefined);
      const startSpy = vi.fn(async () => undefined);

      (window as unknown as Record<string, unknown>).openflow = {
        app: {
          getState: vi.fn(async () => ({
            status: 'listening',
            audioLevel: 0.4,
            partialTranscript: '',
            lastTranscript: { formattedText: 'STALE PREVIOUS TEXT' },
          })),
        },
        dictation: {
          cancel: cancelSpy,
          start: startSpy,
        },
        events: {
          onStateChanged: (cb: (p: unknown) => void) => {
            listeners.set('state', cb);
            return () => listeners.delete('state');
          },
          onAudioLevel: (cb: (p: unknown) => void) => {
            listeners.set('level', cb);
            return () => listeners.delete('level');
          },
          onPartialTranscript: (cb: (p: unknown) => void) => {
            listeners.set('partial', cb);
            return () => listeners.delete('partial');
          },
          onTranscriptCreated: (cb: (p: unknown) => void) => {
            listeners.set('created', cb);
            return () => listeners.delete('created');
          },
          onError: (cb: (p: unknown) => void) => {
            listeners.set('error', cb);
            return () => listeners.delete('error');
          },
        },
      };

      render(<OverlayApp initialState={{ status: 'idle' }} />);

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveAttribute('data-state', 'listening');
      });

      // Stale lastTranscript must NOT appear during listening
      expect(screen.queryByText('STALE PREVIOUS TEXT')).not.toBeInTheDocument();

      // Cancel button renders and invokes window.openflow.dictation.cancel
      const cancelBtn = screen.getByRole('button', { name: /cancel dictation/i });
      fireEvent.click(cancelBtn);
      expect(cancelSpy).toHaveBeenCalledTimes(1);

      // Error state renders Retry & Dismiss buttons and Escape dismisses to idle
      act(() => {
        listeners.get('error')?.({ message: 'Mic disconnected' });
      });
      expect(screen.getByText('Mic disconnected')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /retry transcription/i }));
      expect(startSpy).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.getByRole('status', { hidden: true })).toHaveAttribute('data-state', 'idle');

      // Injecting into a focused textbox stays quiet on bottom pill (no popup card below)
      act(() => {
        listeners.get('state')?.({
          status: 'injecting',
          lastTranscript: { formattedText: 'Fresh dictated sentence.', injected: true },
        });
      });
      expect(screen.queryByRole('region', { name: /latest transcription/i })).not.toBeInTheDocument();

      // Void dictation (injected: false) DOES surface the floating Copy Card with the fresh transcript
      act(() => {
        listeners.get('state')?.({
          status: 'idle',
          lastOutcome: {
            text: 'Fresh dictated sentence.',
            injected: false,
            reason: 'Select a textbox first, then dictate',
            wpm: 140,
            wordCount: 3,
            totalWords: 3,
            averageWpm: 140,
            streakDays: 1,
            milestoneUnlocked: null,
            timestamp: Date.now(),
          },
        });
      });
      expect(screen.getByText('Fresh dictated sentence.')).toBeInTheDocument();
    });

    it('keeps live timer ticking when startedAt is provided instead of freezing durationMs', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-18T12:00:02.000Z'));
      const startedAt = Date.now() - 2000;

      render(<OverlayApp initialState={{ status: 'listening', startedAt }} />);
      expect(screen.getByLabelText('Recording duration')).toHaveTextContent('0:02');

      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByLabelText('Recording duration')).toHaveTextContent('0:05');
    });
  });

  describe('HubApp.tsx fixes', () => {
    it('integrates with window.openflow.app.getState, settings.get/update, and events.onStateChanged', async () => {
      let onStateChangedCb: ((state: { status?: string }) => void) | undefined;
      const updateSpy = vi.fn(async () => ({}));

      (window as unknown as Record<string, unknown>).openflow = {
        app: {
          getState: vi.fn(async () => ({ status: 'processing' })),
          getVersion: vi.fn(async () => '0.9.9'),
        },
        settings: {
          get: vi.fn(async () => ({
            general: { theme: 'dark' },
            hotkeys: { pushToTalk: 'Alt+Space' },
          })),
          update: updateSpy,
        },
        events: {
          onStateChanged: (cb: (state: { status?: string }) => void) => {
            onStateChangedCb = cb;
            return () => {
              onStateChangedCb = undefined;
            };
          },
          onSettingsChanged: () => () => undefined,
        },
      };

      render(<HubApp />);

      await waitFor(() => {
        expect(screen.getAllByText('Transcribing…').length).toBeGreaterThan(0);
      });
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(screen.getAllByText('Alt+Space').length).toBeGreaterThan(0);

      // Cycle theme from dark -> system
      fireEvent.click(screen.getByRole('button', { name: /theme: dark/i }));
      expect(updateSpy).toHaveBeenCalledWith({ general: { theme: 'system' } });

      // Live state change from main
      act(() => {
        onStateChangedCb?.({ status: 'listening' });
      });
      expect(screen.getAllByText('Listening…').length).toBeGreaterThan(0);

      // Cmd+Space must NOT switch tabs; Cmd+2 switches to Calls and Cmd+7 switches to History
      fireEvent.keyDown(window, { key: ' ', metaKey: true });
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Home');

      fireEvent.keyDown(window, { key: '2', metaKey: true });
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Calls');

      fireEvent.keyDown(window, { key: '7', metaKey: true });
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('History');
    });
  });

  describe('HomeView.tsx fixes', () => {
    it('appends final transcript even if Stop test blurs the textarea before event:transcript-created arrives', async () => {
      let onTranscriptCreatedCb: ((item: unknown) => void) | undefined;

      (window as unknown as Record<string, unknown>).openflow = {
        dictation: {
          start: vi.fn(async () => undefined),
          stop: vi.fn(async () => null),
        },
        events: {
          onStateChanged: () => () => undefined,
          onPartialTranscript: () => () => undefined,
          onTranscriptCreated: (cb: (item: unknown) => void) => {
            onTranscriptCreatedCb = cb;
            return () => {
              onTranscriptCreatedCb = undefined;
            };
          },
          onSettingsChanged: () => () => undefined,
        },
      };

      render(<HomeView />);

      fireEvent.click(screen.getByRole('button', { name: /start test/i }));
      const textarea = screen.getByLabelText('Test dictation input');

      // Clicking Stop test blurs textarea before Whisper finishes
      fireEvent.blur(textarea);
      fireEvent.click(screen.getByRole('button', { name: /stop test/i }));

      act(() => {
        onTranscriptCreatedCb?.({ id: 't-1', formattedText: 'Captured after stop' });
      });

      expect(textarea).toHaveValue('Captured after stop');
    });

    it('resets elapsed test timer on subsequent dictation sessions', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));

      const { rerender } = render(<HomeView isDictating={true} />);
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.getByText(/Listening • 0:05/)).toBeInTheDocument();

      // Stop dictation, wait 60 seconds, then start again
      rerender(<HomeView isDictating={false} />);
      act(() => {
        vi.advanceTimersByTime(60_000);
      });
      rerender(<HomeView isDictating={true} />);
      expect(screen.getByText(/Listening • 0:00/)).toBeInTheDocument();
    });
  });

  describe('SettingsView.tsx fixes', () => {
    it('loads nested Settings via window.openflow.settings.get, preserves custom tone, and records Control+Space distinctly from CommandOrControl', async () => {
      (window as unknown as Record<string, unknown>).openflow = {
        settings: {
          get: vi.fn(async () => ({
            transcription: { sttProvider: 'openai', openaiApiKey: 'sk-123' },
            hotkeys: { pushToTalk: 'Alt+Space', toggleDictation: '' },
            formatting: { defaultStyle: 'natural', customPrompt: 'Use British spelling.' },
          })),
          update: vi.fn(async () => ({})),
        },
      };

      render(<SettingsView />);

      await waitFor(() => {
        expect(screen.getByLabelText('OpenAI API Key')).toHaveValue('sk-123');
      });
      expect(screen.getByLabelText('Custom Style Instructions')).toHaveValue('Use British spelling.');

      // Record Control+Space -> must record "Control+Space", NOT "CommandOrControl+Space"
      fireEvent.click(screen.getByRole('button', { name: /record custom shortcut/i }));
      fireEvent.keyDown(window, { key: ' ', code: 'Space', ctrlKey: true });

      const ctrlSpacePreset = screen.getByRole('radio', { name: /ctrl \+ space/i });
      expect(ctrlSpacePreset).toHaveAttribute('aria-checked', 'true');
      expect(screen.getAllByText('Ctrl + Space')).toHaveLength(2);

      // Record Meta+Space -> must record "CommandOrControl+Space"
      fireEvent.click(screen.getByRole('button', { name: /record custom shortcut/i }));
      fireEvent.keyDown(window, { key: ' ', code: 'Space', metaKey: true });
      expect(screen.getByText('⌘/Ctrl + Space')).toBeInTheDocument();
    });

    it('ignores stale handleTestKey responses when a newer verification supersedes an earlier one', async () => {
      let resolveFirst!: (val: { ok: boolean; message: string }) => void;
      let resolveSecond!: (val: { ok: boolean; message: string }) => void;
      const onTest = vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveFirst = resolve;
            }),
        )
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveSecond = resolve;
            }),
        );

      render(
        <SettingsView
          settings={{ provider: 'openai', openaiApiKey: 'sk-old' }}
          onTestConnection={onTest}
        />,
      );

      const verifyButtons = screen.getAllByRole('button', { name: 'Verify' });
      // OpenAI is the second provider card
      fireEvent.click(verifyButtons[1]!);

      // User changes key and clicks Verify again while first request is still in-flight
      fireEvent.change(screen.getByLabelText('OpenAI API Key'), { target: { value: 'sk-new' } });
      fireEvent.click(screen.getAllByRole('button', { name: 'Verify' })[1]!);

      await act(async () => {
        resolveSecond({ ok: true, message: 'New key verified' });
      });
      expect(screen.getByText('New key verified')).toBeInTheDocument();

      // Late arrival of the first (stale) request must NOT overwrite the newer result
      await act(async () => {
        resolveFirst({ ok: false, message: 'Old key failed' });
      });
      expect(screen.getByText('New key verified')).toBeInTheDocument();
      expect(screen.queryByText('Old key failed')).not.toBeInTheDocument();
    });
  });

  describe('HistoryView.tsx fixes', () => {
    it('avoids unauthorized transcripts:get-audio IPC and exports filtered items when filters are active', async () => {
      const invokeSpy = vi.fn(async (channel: string) => {
        if (channel === 'transcripts:list') {
          return [
            { id: '1', rawText: 'um alpha', formattedText: 'Alpha.', appName: 'Notes', createdAt: 2000 },
            { id: '2', rawText: 'beta', formattedText: 'Beta.', appName: 'Slack', createdAt: 1000 },
          ];
        }
        throw new Error(`Unexpected channel: ${channel}`);
      });

      (window as unknown as Record<string, unknown>).openflow = {
        invoke: invokeSpy,
        transcripts: { list: vi.fn() },
      };

      const onExport = vi.fn();
      render(<HistoryView onExport={onExport} />);

      await waitFor(() => {
        expect(screen.getByText('Alpha.')).toBeInTheDocument();
      });

      // Must never invoke unauthorized 'transcripts:get-audio'
      expect(invokeSpy).not.toHaveBeenCalledWith('transcripts:get-audio', expect.anything());

      // Filter to Slack only and verify computeCleanupDiff works
      fireEvent.change(screen.getByLabelText('Filter by application'), { target: { value: 'Slack' } });
      fireEvent.click(screen.getByRole('button', { name: /export/i }));
      expect(onExport).toHaveBeenCalledWith('txt', [
        expect.objectContaining({ id: '2', formattedText: 'Beta.' }),
      ]);

      const diff = computeCleanupDiff('um hello world', 'Hello world.');
      expect(diff.hasChanges).toBe(true);
      expect(diff.removedCount).toBeGreaterThan(0);
    });
  });

  describe('DictionaryView.tsx & SnippetsView.tsx fixes', () => {
    it('enforces bidirectional case-sensitivity duplicate checks in DictionaryView', async () => {
      const initialEntries: DictionaryEntry[] = [
        {
          id: 'd-1',
          phrase: 'sdk',
          replacement: null,
          aliases: [],
          caseSensitive: false,
          enabled: true,
          category: 'acronym',
          usageCount: 0,
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'd-2',
          phrase: 'Go',
          replacement: null,
          aliases: [],
          caseSensitive: true,
          enabled: true,
          category: 'technical',
          usageCount: 0,
          createdAt: 2,
          updatedAt: 2,
        },
      ];

      const onAdd = vi.fn();
      render(<DictionaryView initialEntries={initialEntries} onAdd={onAdd} />);

      // Try adding case-sensitive "SDK" when case-insensitive "sdk" exists -> must block!
      fireEvent.click(screen.getByTestId('dictionary-add-new-button'));
      fireEvent.change(screen.getByTestId('add-word-input'), { target: { value: 'SDK' } });
      fireEvent.click(screen.getByLabelText('Case-sensitive matching'));
      fireEvent.click(screen.getByTestId('add-word-submit-button'));

      expect(onAdd).not.toHaveBeenCalled();
      expect(screen.getByText(/already exists in your dictionary/i)).toBeInTheDocument();

      // Adding case-sensitive "go" alongside case-sensitive "Go" -> must succeed!
      fireEvent.change(screen.getByTestId('add-word-input'), { target: { value: 'go' } });
      fireEvent.click(screen.getByTestId('add-word-submit-button'));

      await waitFor(() => {
        expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ phrase: 'go', caseSensitive: true }));
      });
    });

    it('preserves $-tokens and respects word boundaries in SnippetsView contains tester', () => {
      const initialEntries: SnippetEntry[] = [
        {
          id: 's-1',
          trigger: 'price',
          expansion: 'USD $100 ($&)',
          description: '',
          aliases: [],
          matchMode: 'contains',
          enabled: true,
          usageCount: 0,
          createdAt: 1,
          updatedAt: 1,
        },
      ];

      render(<SnippetsView initialEntries={initialEntries} />);

      fireEvent.click(screen.getByRole('button', { name: /test trigger/i }));
      const testerInput = screen.getByLabelText('Test a spoken phrase');

      // Substring inside "priceless" must NOT match
      fireEvent.change(testerInput, { target: { value: 'a priceless gift' } });
      expect(screen.getByText(/No active snippet matched/i)).toBeInTheDocument();

      // Whole word "price" matches and preserves $100 ($&) literally
      fireEvent.change(testerInput, { target: { value: 'the price is fair' } });
      expect(screen.getByText('the USD $100 ($&) is fair')).toBeInTheDocument();
    });
  });
});
