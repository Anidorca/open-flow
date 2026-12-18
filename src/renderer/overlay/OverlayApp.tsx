import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './overlay.css';

/** Supported lifecycle states for the floating dictation overlay pill. */
export type OverlayStatus = 'idle' | 'listening' | 'transcribing' | 'done' | 'error';

/** State payload rendered by the overlay pill. */
export interface OverlayState {
  status: OverlayStatus;
  /** Normalized microphone RMS/peak level in [0, 1]. */
  level?: number;
  /** Normalized multi-band waveform levels in [0, 1]. */
  levels?: number[];
  /** Recording duration in milliseconds (auto-tracked while listening if omitted). */
  durationMs?: number;
  /** Optional epoch timestamp (ms) when listening started, for live duration tracking. */
  startedAt?: number;
  /** Optional transcribed text snippet shown briefly in the done state. */
  transcript?: string;
  /** Optional human-readable message shown in the error state. */
  errorMessage?: string;
  /** Optional label override shown in the listening state. */
  modeLabel?: string;
}

/** Props for {@link OverlayApp}. */
export interface OverlayAppProps {
  /** Controlled overlay state. When omitted, state is managed via IPC/DOM events. */
  state?: OverlayState;
  /** Initial state used in uncontrolled mode (defaults to `listening`). */
  initialState?: OverlayState;
  /** Number of waveform bars to render (clamped to 3..64, default 15). */
  barCount?: number;
  /** Keep the pill visible even when status is `idle`. */
  showIdle?: boolean;
  /** Called when the user clicks Cancel or presses Escape while listening. */
  onCancel?: () => void;
  /** Called when the user clicks Retry in the error state. */
  onRetry?: () => void;
  /** Called when the user dismisses the error or done pill. */
  onDismiss?: () => void;
  /** Optional extra class name for the root container. */
  className?: string;
}

type Unsubscribe = () => void;

interface DictationBridge {
  getState?: () => Promise<unknown>;
  cancel?: () => Promise<void> | void;
  start?: () => Promise<void> | void;
  onStateChange?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  onAudioLevel?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  onTranscript?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  onError?: (cb: (payload: unknown) => void) => Unsubscribe | void;
}

interface OverlayPreloadBridge {
  onStateChange?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  onOverlayState?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  onAudioLevel?: (cb: (level: unknown) => void) => Unsubscribe | void;
  on?: (channel: string, cb: (payload: unknown) => void) => Unsubscribe | void;
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  cancel?: () => void;
  retry?: () => void;
  dismiss?: () => void;
  app?: {
    getState?: () => Promise<unknown>;
    toggleOverlay?: (visible?: boolean) => Promise<boolean>;
  };
  dictation?: DictationBridge;
  events?: {
    onStateChanged?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onAudioLevel?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onPartialTranscript?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onTranscriptCreated?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onError?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  };
  overlay?: {
    onStateChange?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    cancel?: () => void;
    retry?: () => void;
    dismiss?: () => void;
  };
}

interface ElectronIpcBridge {
  ipcRenderer?: {
    on?: (channel: string, listener: (...args: unknown[]) => void) => Unsubscribe | void;
    removeListener?: (channel: string, listener: (...args: unknown[]) => void) => void;
    send?: (channel: string, ...args: unknown[]) => void;
  };
}

type WindowWithBridges = {
  openflow?: OverlayPreloadBridge;
  openFlow?: OverlayPreloadBridge;
  openFlowOverlay?: OverlayPreloadBridge;
  electronAPI?: OverlayPreloadBridge;
  electron?: ElectronIpcBridge;
};

const DEFAULT_BAR_COUNT = 15;
const MIN_BAR_COUNT = 3;
const MAX_BAR_COUNT = 64;
const MIN_BAR_SCALE = 0.18;
const DEFAULT_STATE: OverlayState = { status: 'listening' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function mapStatus(value: unknown): OverlayStatus | null {
  if (typeof value !== 'string') return null;
  switch (value) {
    case 'idle':
      return 'idle';
    case 'listening':
      return 'listening';
    case 'transcribing':
    case 'processing':
      return 'transcribing';
    case 'done':
    case 'injecting':
    case 'inserting':
      return 'done';
    case 'error':
      return 'error';
    default:
      return null;
  }
}

function clamp01(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampBarCount(count: number | undefined): number {
  if (typeof count !== 'number' || !Number.isFinite(count)) {
    return DEFAULT_BAR_COUNT;
  }
  const rounded = Math.round(count);
  return Math.min(MAX_BAR_COUNT, Math.max(MIN_BAR_COUNT, rounded));
}

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor((Number.isFinite(durationMs) ? durationMs : 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function getBellEnvelope(index: number, count: number): number {
  if (count <= 1) return 1;
  const normalized = (index + 0.5) / count;
  return 0.42 + 0.58 * Math.sin(Math.PI * normalized);
}

function extractLevelArray(raw: Record<string, unknown>): number[] | undefined {
  if (Array.isArray(raw.levels)) {
    return raw.levels.map((v) => clamp01(v));
  }
  if (Array.isArray(raw.bands)) {
    return raw.bands.map((v) => clamp01(v));
  }
  if (Array.isArray(raw.bars)) {
    return raw.bars.map((v) => clamp01(v));
  }
  return undefined;
}

function extractErrorMessage(raw: Record<string, unknown>): string | undefined {
  if (typeof raw.errorMessage === 'string') {
    return raw.errorMessage;
  }
  if (typeof raw.error === 'string') {
    return raw.error;
  }
  if (isRecord(raw.error) && typeof raw.error.message === 'string') {
    return raw.error.message;
  }
  if (typeof raw.message === 'string' && raw.status === 'error') {
    return raw.message;
  }
  return undefined;
}

function parseOverlayPayload(raw: unknown): Partial<OverlayState> | null {
  const directStatus = mapStatus(raw);
  if (directStatus) {
    return { status: directStatus };
  }
  if (!isRecord(raw)) {
    return null;
  }

  const next: Partial<OverlayState> = {};
  const mappedStatus = mapStatus(raw.status) ?? mapStatus(raw.state);
  if (mappedStatus) {
    next.status = mappedStatus;
  }

  if (typeof raw.level === 'number' && Number.isFinite(raw.level)) {
    next.level = clamp01(raw.level);
  } else if (typeof raw.audioLevel === 'number' && Number.isFinite(raw.audioLevel)) {
    next.level = clamp01(raw.audioLevel);
  } else if (typeof raw.rms === 'number' && Number.isFinite(raw.rms)) {
    next.level = clamp01(raw.rms);
  }

  const extractedLevels = extractLevelArray(raw);
  if (extractedLevels) {
    next.levels = extractedLevels;
  }

  if (typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs)) {
    next.durationMs = Math.max(0, raw.durationMs);
  } else if (typeof raw.startedAt === 'number' && Number.isFinite(raw.startedAt)) {
    next.startedAt = raw.startedAt;
  }

  if (typeof raw.transcript === 'string') {
    next.transcript = raw.transcript;
  } else if (typeof raw.partialTranscript === 'string' && raw.partialTranscript.length > 0) {
    next.transcript = raw.partialTranscript;
  } else if (
    (mappedStatus === 'done' || mappedStatus === null) &&
    isRecord(raw.lastTranscript) &&
    typeof raw.lastTranscript.formattedText === 'string'
  ) {
    next.transcript = raw.lastTranscript.formattedText;
  }

  const errMsg = extractErrorMessage(raw);
  if (errMsg !== undefined) {
    next.errorMessage = errMsg;
  }

  if (typeof raw.modeLabel === 'string') {
    next.modeLabel = raw.modeLabel;
  }

  return Object.keys(next).length > 0 ? next : null;
}

function computeBarScales(
  barCount: number,
  status: OverlayStatus,
  level: number | undefined,
  levels: number[] | undefined,
  phaseStep: number,
): number[] | null {
  if (status !== 'listening') {
    return null;
  }

  if (Array.isArray(levels) && levels.length > 0) {
    const scales: number[] = [];
    for (let i = 0; i < barCount; i += 1) {
      const samplePos = ((i + 0.5) / barCount) * levels.length;
      const idx = Math.min(levels.length - 1, Math.max(0, Math.floor(samplePos)));
      const amplitude = clamp01(levels[idx]);
      const envelope = getBellEnvelope(i, barCount);
      scales.push(MIN_BAR_SCALE + (1 - MIN_BAR_SCALE) * amplitude * envelope);
    }
    return scales;
  }

  if (typeof level === 'number' && Number.isFinite(level)) {
    const clampedLevel = clamp01(level);
    const scales: number[] = [];
    for (let i = 0; i < barCount; i += 1) {
      const envelope = getBellEnvelope(i, barCount);
      const wave = 0.78 + 0.22 * Math.sin(phaseStep * 0.7 + i * 0.95);
      const amplitude = clamp01(clampedLevel * envelope * wave);
      scales.push(MIN_BAR_SCALE + (1 - MIN_BAR_SCALE) * amplitude);
    }
    return scales;
  }

  return null;
}

function StatusGlyph({ status }: { status: OverlayStatus }): React.ReactElement {
  switch (status) {
    case 'listening':
      return <span className="of-live-dot" aria-hidden="true" />;
    case 'transcribing':
      return <span className="of-spinner" aria-hidden="true" />;
    case 'done':
      return (
        <svg
          className="of-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
        </svg>
      );
    case 'error':
      return (
        <svg
          className="of-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 4.25v4.25" />
          <circle cx="8" cy="11.5" r="0.65" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'idle':
    default:
      return (
        <svg
          className="of-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="6" y="2.5" width="4" height="6.5" rx="2" />
          <path d="M4 7.75a4 4 0 0 0 8 0M8 11.75v2" />
        </svg>
      );
  }
}

function CloseIcon(): React.ReactElement {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M2.5 2.5 9.5 9.5M9.5 2.5 2.5 9.5" />
    </svg>
  );
}

/**
 * Floating pill UI for Open Flow dictation states:
 * `listening` (live animated waveform), `transcribing`, `done`, `error`, and `idle`.
 */
export function OverlayApp({
  state: controlledState,
  initialState,
  barCount: rawBarCount,
  showIdle = false,
  onCancel,
  onRetry,
  onDismiss,
  className,
}: OverlayAppProps): React.ReactElement {
  const barCount = clampBarCount(rawBarCount);
  const [internalState, setInternalState] = useState<OverlayState>(
    () => initialState ?? DEFAULT_STATE,
  );
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [phaseStep, setPhaseStep] = useState<number>(0);
  const listenStartedAtRef = useRef<number | null>(null);

  const activeState = controlledState ?? internalState;
  const { status, level, levels, durationMs, startedAt, transcript, errorMessage, modeLabel } = activeState;
  const isUncontrolled = controlledState === undefined;
  const canCancel = Boolean(onCancel) || isUncontrolled;
  const canRetry = Boolean(onRetry) || isUncontrolled;
  const canDismiss = Boolean(onDismiss) || isUncontrolled;

  const applyPatch = useCallback((patch: Partial<OverlayState>) => {
    setInternalState((prev) => {
      const nextStatus = patch.status ?? prev.status;
      const statusChanged = nextStatus !== prev.status;
      return {
        status: nextStatus,
        level: patch.level !== undefined ? patch.level : statusChanged ? undefined : prev.level,
        levels: patch.levels !== undefined ? patch.levels : statusChanged ? undefined : prev.levels,
        durationMs:
          patch.durationMs !== undefined
            ? patch.durationMs
            : statusChanged
              ? undefined
              : prev.durationMs,
        startedAt:
          patch.startedAt !== undefined
            ? patch.startedAt
            : statusChanged
              ? undefined
              : prev.startedAt,
        transcript:
          patch.transcript !== undefined
            ? patch.transcript
            : statusChanged
              ? undefined
              : prev.transcript,
        errorMessage:
          patch.errorMessage !== undefined
            ? patch.errorMessage
            : statusChanged
              ? undefined
              : prev.errorMessage,
        modeLabel:
          patch.modeLabel !== undefined
            ? patch.modeLabel
            : statusChanged
              ? undefined
              : prev.modeLabel,
      };
    });
  }, []);

  // Subscribe to Electron preload bridges (`window.openflow`, etc.) and DOM events when uncontrolled.
  useEffect(() => {
    if (controlledState !== undefined || typeof window === 'undefined') {
      return undefined;
    }

    const win = window as unknown as WindowWithBridges;
    const cleanups: Unsubscribe[] = [];
    let isMounted = true;

    const handleStatePayload = (payload: unknown) => {
      if (!isMounted) return;
      const parsed = parseOverlayPayload(payload);
      if (parsed) {
        applyPatch(parsed);
      }
    };

    const handleLevelPayload = (payload: unknown) => {
      if (!isMounted) return;
      if (typeof payload === 'number') {
        applyPatch({ level: clamp01(payload) });
        return;
      }
      if (Array.isArray(payload)) {
        applyPatch({ levels: payload.map((v) => clamp01(v)) });
        return;
      }
      if (isRecord(payload)) {
        const parsed = parseOverlayPayload(payload);
        if (parsed) {
          applyPatch(parsed);
        }
      }
    };

    const registerBridge = (bridge: OverlayPreloadBridge | undefined) => {
      if (!bridge) return;

      const unsub1 = bridge.onStateChange?.(handleStatePayload);
      if (typeof unsub1 === 'function') cleanups.push(unsub1);

      const unsub2 = bridge.onOverlayState?.(handleStatePayload);
      if (typeof unsub2 === 'function') cleanups.push(unsub2);

      const unsub3 = bridge.onAudioLevel?.(handleLevelPayload);
      if (typeof unsub3 === 'function') cleanups.push(unsub3);

      const unsub4 = bridge.overlay?.onStateChange?.(handleStatePayload);
      if (typeof unsub4 === 'function') cleanups.push(unsub4);

      if (bridge.dictation) {
        const unsubDictState = bridge.dictation.onStateChange?.(handleStatePayload);
        if (typeof unsubDictState === 'function') cleanups.push(unsubDictState);

        const unsubDictLevel = bridge.dictation.onAudioLevel?.(handleLevelPayload);
        if (typeof unsubDictLevel === 'function') cleanups.push(unsubDictLevel);

        const unsubDictTranscript = bridge.dictation.onTranscript?.((event) => {
          if (!isMounted || !isRecord(event)) return;
          const text = typeof event.text === 'string' ? event.text : undefined;
          if (event.isFinal === true) {
            applyPatch({ status: 'done', ...(text !== undefined ? { transcript: text } : {}) });
          } else if (text) {
            applyPatch({ transcript: text });
          }
        });
        if (typeof unsubDictTranscript === 'function') cleanups.push(unsubDictTranscript);

        const unsubDictError = bridge.dictation.onError?.((err) => {
          if (!isMounted) return;
          if (isRecord(err) && typeof err.message === 'string') {
            applyPatch({ status: 'error', errorMessage: err.message });
          } else if (typeof err === 'string') {
            applyPatch({ status: 'error', errorMessage: err });
          }
        });
        if (typeof unsubDictError === 'function') cleanups.push(unsubDictError);

        void bridge.dictation.getState?.()?.then((initial) => {
          handleStatePayload(initial);
        }).catch(() => undefined);
      }

      if (typeof bridge.on === 'function') {
        const unsubEvtState = bridge.on('event:state-changed', handleStatePayload);
        if (typeof unsubEvtState === 'function') cleanups.push(unsubEvtState);

        const unsubEvtLevel = bridge.on('event:audio-level', handleLevelPayload);
        if (typeof unsubEvtLevel === 'function') cleanups.push(unsubEvtLevel);

        const unsubEvtPartial = bridge.on('event:partial-transcript', (payload) => {
          if (!isMounted || !isRecord(payload)) return;
          if (typeof payload.text === 'string' && payload.text.length > 0) {
            applyPatch({ transcript: payload.text });
          }
        });
        if (typeof unsubEvtPartial === 'function') cleanups.push(unsubEvtPartial);

        const unsubEvtCreated = bridge.on('event:transcript-created', (item) => {
          if (!isMounted || !isRecord(item)) return;
          const text =
            typeof item.formattedText === 'string' && item.formattedText.length > 0
              ? item.formattedText
              : typeof item.rawText === 'string'
                ? item.rawText
                : undefined;
          if (text) {
            applyPatch({ transcript: text });
          }
        });
        if (typeof unsubEvtCreated === 'function') cleanups.push(unsubEvtCreated);

        const unsubEvtErr = bridge.on('event:error', (err) => {
          if (!isMounted) return;
          if (isRecord(err) && typeof err.message === 'string') {
            applyPatch({ status: 'error', errorMessage: err.message });
          }
        });
        if (typeof unsubEvtErr === 'function') cleanups.push(unsubEvtErr);
      } else if (bridge.events) {
        const unsubEvtState = bridge.events.onStateChanged?.(handleStatePayload);
        if (typeof unsubEvtState === 'function') cleanups.push(unsubEvtState);

        const unsubEvtLevel = bridge.events.onAudioLevel?.(handleLevelPayload);
        if (typeof unsubEvtLevel === 'function') cleanups.push(unsubEvtLevel);

        const unsubEvtPartial = bridge.events.onPartialTranscript?.((payload) => {
          if (!isMounted || !isRecord(payload)) return;
          if (typeof payload.text === 'string' && payload.text.length > 0) {
            applyPatch({ transcript: payload.text });
          }
        });
        if (typeof unsubEvtPartial === 'function') cleanups.push(unsubEvtPartial);

        const unsubEvtCreated = bridge.events.onTranscriptCreated?.((item) => {
          if (!isMounted || !isRecord(item)) return;
          const text =
            typeof item.formattedText === 'string' && item.formattedText.length > 0
              ? item.formattedText
              : typeof item.rawText === 'string'
                ? item.rawText
                : undefined;
          if (text) {
            applyPatch({ transcript: text });
          }
        });
        if (typeof unsubEvtCreated === 'function') cleanups.push(unsubEvtCreated);

        const unsubEvtErr = bridge.events.onError?.((err) => {
          if (!isMounted) return;
          if (isRecord(err) && typeof err.message === 'string') {
            applyPatch({ status: 'error', errorMessage: err.message });
          }
        });
        if (typeof unsubEvtErr === 'function') cleanups.push(unsubEvtErr);
      }

      if (typeof bridge.app?.getState === 'function') {
        void Promise.resolve(bridge.app.getState())
          .then((initial) => {
            handleStatePayload(initial);
          })
          .catch(() => undefined);
      } else if (typeof bridge.invoke === 'function') {
        void Promise.resolve(bridge.invoke('app:get-state'))
          .then((initial) => {
            handleStatePayload(initial);
          })
          .catch(() => undefined);
      }
    };

    registerBridge(win.openflow);
    registerBridge(win.openFlow);
    registerBridge(win.openFlowOverlay);
    registerBridge(win.electronAPI);

    const ipc = win.electron?.ipcRenderer;
    if (ipc?.on) {
      const ipcStateListener = (...args: unknown[]) => {
        const payload = args.length > 1 ? args[1] : args[0];
        handleStatePayload(payload);
      };
      const ipcLevelListener = (...args: unknown[]) => {
        const payload = args.length > 1 ? args[1] : args[0];
        handleLevelPayload(payload);
      };

      const unsubState = ipc.on('overlay:state', ipcStateListener);
      const unsubDictation = ipc.on('dictation:state', ipcStateListener);
      const unsubLevel = ipc.on('overlay:audio-level', ipcLevelListener);

      cleanups.push(() => {
        if (typeof unsubState === 'function') unsubState();
        else ipc.removeListener?.('overlay:state', ipcStateListener);
      });
      cleanups.push(() => {
        if (typeof unsubDictation === 'function') unsubDictation();
        else ipc.removeListener?.('dictation:state', ipcStateListener);
      });
      cleanups.push(() => {
        if (typeof unsubLevel === 'function') unsubLevel();
        else ipc.removeListener?.('overlay:audio-level', ipcLevelListener);
      });
    }

    const onCustomStateEvent = (event: Event) => {
      if (event instanceof CustomEvent) {
        handleStatePayload(event.detail);
      }
    };
    const onCustomLevelEvent = (event: Event) => {
      if (event instanceof CustomEvent) {
        handleLevelPayload(event.detail);
      }
    };
    const onWindowMessage = (event: MessageEvent<unknown>) => {
      if (!isRecord(event.data)) return;
      if (event.data.type === 'open-flow:overlay-state') {
        handleStatePayload(event.data.payload ?? event.data);
      } else if (event.data.type === 'open-flow:audio-level') {
        handleLevelPayload(event.data.payload ?? event.data.level ?? event.data.levels);
      }
    };

    window.addEventListener('open-flow:overlay-state', onCustomStateEvent);
    window.addEventListener('open-flow:audio-level', onCustomLevelEvent);
    window.addEventListener('message', onWindowMessage);

    return () => {
      isMounted = false;
      cleanups.forEach((fn) => fn());
      window.removeEventListener('open-flow:overlay-state', onCustomStateEvent);
      window.removeEventListener('open-flow:audio-level', onCustomLevelEvent);
      window.removeEventListener('message', onWindowMessage);
    };
  }, [applyPatch, controlledState]);

  // Advance wave phase slightly whenever scalar level updates arrive.
  useEffect(() => {
    if (status === 'listening' && typeof level === 'number') {
      setPhaseStep((prev) => (prev + 1) % 10000);
    }
  }, [status, level]);

  // Track elapsed recording time while listening when durationMs isn't externally provided.
  useEffect(() => {
    if (status !== 'listening') {
      listenStartedAtRef.current = null;
      setElapsedMs(0);
      return undefined;
    }
    if (typeof durationMs === 'number') {
      return undefined;
    }

    const anchor = typeof startedAt === 'number' && Number.isFinite(startedAt) ? startedAt : Date.now();
    listenStartedAtRef.current = anchor;
    setElapsedMs(Math.max(0, Date.now() - anchor));

    const timer = window.setInterval(() => {
      if (listenStartedAtRef.current === null) return;
      const nextMs = Math.max(0, Date.now() - listenStartedAtRef.current);
      setElapsedMs((prev) => (Math.floor(prev / 1000) === Math.floor(nextMs / 1000) ? prev : nextMs));
    }, 250);

    return () => {
      window.clearInterval(timer);
    };
  }, [status, durationMs, startedAt]);

  const invokeAction = useCallback(
    (action: 'cancel' | 'retry' | 'dismiss') => {
      if (action === 'cancel' && onCancel) {
        onCancel();
        return;
      }
      if (action === 'retry' && onRetry) {
        onRetry();
        return;
      }
      if (action === 'dismiss' && onDismiss) {
        onDismiss();
        return;
      }

      if (typeof window === 'undefined') return;
      const win = window as unknown as WindowWithBridges;

      if (action === 'cancel') {
        if (typeof win.openflow?.dictation?.cancel === 'function') {
          void Promise.resolve(win.openflow.dictation.cancel()).catch(() => undefined);
          return;
        }
        if (typeof win.openflow?.invoke === 'function') {
          void Promise.resolve(win.openflow.invoke('dictation:cancel')).catch(() => undefined);
          return;
        }
      }

      if (action === 'retry') {
        if (typeof win.openflow?.dictation?.start === 'function') {
          void Promise.resolve(win.openflow.dictation.start()).catch(() => undefined);
          return;
        }
        if (typeof win.openflow?.invoke === 'function') {
          void Promise.resolve(win.openflow.invoke('dictation:start')).catch(() => undefined);
          return;
        }
      }

      const bridges = [
        win.openflow?.overlay,
        win.openflow,
        win.openFlow?.overlay,
        win.openFlow,
        win.openFlowOverlay,
        win.electronAPI,
      ];
      let handledByBridge = false;
      for (const bridge of bridges) {
        const fn = bridge?.[action];
        if (typeof fn === 'function') {
          fn();
          handledByBridge = true;
          break;
        }
      }
      if (!handledByBridge && win.electron?.ipcRenderer?.send) {
        win.electron.ipcRenderer.send(`overlay:${action}`);
        handledByBridge = true;
      }

      if (action === 'dismiss') {
        if (!handledByBridge && typeof win.openflow?.dictation?.cancel === 'function') {
          void Promise.resolve(win.openflow.dictation.cancel()).catch(() => undefined);
        }
        if (isUncontrolled) {
          applyPatch({ status: 'idle' });
        }
      } else if (!handledByBridge && action === 'cancel' && isUncontrolled) {
        applyPatch({ status: 'idle' });
      }
    },
    [applyPatch, isUncontrolled, onCancel, onDismiss, onRetry],
  );

  // Allow Escape to cancel listening or dismiss errors.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (status === 'listening' && canCancel) {
        invokeAction('cancel');
      } else if ((status === 'error' || status === 'done') && canDismiss) {
        invokeAction('dismiss');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canCancel, canDismiss, invokeAction, status]);

  const barScales = useMemo(
    () => computeBarScales(barCount, status, level, levels, phaseStep),
    [barCount, status, level, levels, phaseStep],
  );

  const isAmbientListening = status === 'listening' && barScales === null;
  const shownDurationMs = typeof durationMs === 'number' ? durationMs : elapsedMs;

  const statusText = useMemo(() => {
    switch (status) {
      case 'listening':
        return modeLabel?.trim() || 'Listening';
      case 'transcribing':
        return 'Transcribing…';
      case 'done': {
        const trimmed = transcript?.trim();
        return trimmed ? trimmed : 'Done';
      }
      case 'error': {
        const trimmed = errorMessage?.trim();
        return trimmed ? trimmed : 'Transcription failed';
      }
      case 'idle':
      default:
        return 'Ready';
    }
  }, [errorMessage, modeLabel, status, transcript]);

  const pillClasses = [
    'of-pill',
    `of-pill--${status}`,
    status === 'idle' && showIdle ? 'of-pill--visible' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const waveformClasses = [
    'of-waveform',
    `of-waveform--${status}`,
    isAmbientListening ? 'of-waveform--ambient' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const rootClasses = ['of-overlay-root', className].filter(Boolean).join(' ');

  return (
    <div className={rootClasses}>
      <div
        className={pillClasses}
        data-state={status}
        role="status"
        aria-hidden={status === 'idle' && !showIdle}
        aria-live={status === 'error' ? 'assertive' : 'polite'}
        aria-label={`Dictation status: ${statusText}`}
      >
        <span className={`of-status-badge of-status-badge--${status}`}>
          <StatusGlyph status={status} />
        </span>

        {(status === 'listening' || status === 'transcribing' || (status === 'idle' && showIdle)) && (
          <div className={waveformClasses} aria-hidden="true">
            {Array.from({ length: barCount }, (_, index) => {
              const envelope = getBellEnvelope(index, barCount);
              const delayMs =
                status === 'transcribing'
                  ? index * 55
                  : Math.round(Math.abs(index - (barCount - 1) / 2) * 80);

              const barStyle = {
                '--bar-envelope': envelope.toFixed(3),
                '--bar-delay': `${delayMs}ms`,
                ...(barScales ? { '--bar-scale': barScales[index].toFixed(3) } : {}),
              } as React.CSSProperties;

              return <span key={index} className="of-wave-bar" style={barStyle} />;
            })}
          </div>
        )}

        <div className="of-content">
          <span
            className={[
              'of-label',
              status === 'transcribing' ? 'of-label--muted' : '',
              status === 'error' ? 'of-label--error' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            title={statusText}
          >
            {statusText}
          </span>

          {status === 'listening' && (
            <span className="of-timer" aria-label="Recording duration">
              {formatDuration(shownDurationMs)}
            </span>
          )}
        </div>

        {status === 'listening' && canCancel && (
          <button
            type="button"
            className="of-action-btn of-action-btn--icon"
            onClick={() => invokeAction('cancel')}
            aria-label="Cancel dictation"
            title="Cancel (Esc)"
          >
            <CloseIcon />
          </button>
        )}

        {status === 'error' && canRetry && (
          <button
            type="button"
            className="of-action-btn"
            onClick={() => invokeAction('retry')}
            aria-label="Retry transcription"
          >
            Retry
          </button>
        )}

        {status === 'error' && canDismiss && (
          <button
            type="button"
            className="of-action-btn of-action-btn--icon"
            onClick={() => invokeAction('dismiss')}
            aria-label="Dismiss error"
            title="Dismiss (Esc)"
          >
            <CloseIcon />
          </button>
        )}
      </div>
    </div>
  );
}

export default OverlayApp;
