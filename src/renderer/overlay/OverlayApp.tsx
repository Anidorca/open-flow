import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IPC_CHANNELS,
  type AudioChunk,
  type NotchStyle,
  type OverlayPosition,
} from '../../shared/types';
import {
  computeWaveformFromAnalyser,
  computeWaveformFromTimeDomain,
  isAudioRecordingSupported,
  resamplePcm,
} from '../shared/audioRecorder';
import './overlay.css';

export type { NotchStyle, OverlayPosition };

/** Supported lifecycle states for the transcription notch & floating overlay pill. */
export type OverlayStatus = 'idle' | 'listening' | 'transcribing' | 'done' | 'error';

/** State payload rendered by the overlay notch / pill. */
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
  /** Screen anchor position (`top` MacBook notch, `bottom` floating pill, or `cursor`). */
  position?: OverlayPosition;
  /** Visual geometry when anchored at the top (`notch` Dynamic Island style or `pill`). */
  notchStyle?: NotchStyle;
  /** Number of waveform bars to render (clamped to 3..64, default 10). */
  barCount?: number;
  /** Keep the resting notch/pill visible even when status is `idle`. */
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
  platform?: string;
  isWebShim?: boolean;
  onStateChange?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  onOverlayState?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  onAudioLevel?: (cb: (level: unknown) => void) => Unsubscribe | void;
  onSettingsChanged?: (cb: (settings: unknown) => void) => Unsubscribe | void;
  on?: (channel: string, cb: (payload: unknown) => void) => Unsubscribe | void;
  send?: (channel: string, payload: unknown) => void;
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  cancel?: () => void;
  retry?: () => void;
  dismiss?: () => void;
  app?: {
    getState?: () => Promise<unknown>;
    toggleOverlay?: (visible?: boolean) => Promise<boolean>;
  };
  audio?: {
    sendChunk?: (chunk: AudioChunk) => void;
    listDevices?: () => Promise<unknown>;
  };
  settings?: {
    get?: () => Promise<unknown>;
  };
  dictation?: DictationBridge;
  events?: {
    onStateChanged?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onAudioLevel?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onPartialTranscript?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onTranscriptCreated?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onSettingsChanged?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onError?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onRecordingStart?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    onRecordingStop?: (cb: (payload: unknown) => void) => Unsubscribe | void;
  };
  overlay?: {
    onStateChange?: (cb: (payload: unknown) => void) => Unsubscribe | void;
    setInteractive?: (interactive: boolean) => Promise<void> | void;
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

interface HydratedVisualSettings {
  position?: OverlayPosition;
  notchStyle?: NotchStyle;
  alwaysVisible?: boolean;
}

interface HydratedAudioSettings {
  inputDeviceId?: string;
  noiseSuppression?: boolean;
  echoCancellation?: boolean;
  autoGainControl?: boolean;
}

const DEFAULT_BAR_COUNT = 10;
const MIN_BAR_COUNT = 3;
const MAX_BAR_COUNT = 64;
const MIN_BAR_SCALE = 0.18;
const EMA_PREV_WEIGHT = 0.85;
const EMA_NEXT_WEIGHT = 0.15;
const MAX_TRANSCRIPT_PREVIEW_CHARS = 72;
const DONE_AUTO_MORPH_MS = 2200;
const DEFAULT_STATE: OverlayState = { status: 'listening' };
const CAPTURE_SAMPLE_RATE = 16_000;
const CAPTURE_SILENCE_RMS_THRESHOLD = 0.015;
const OVERLAY_WORKLET_PROCESSOR_NAME = 'open-flow-overlay-pcm-capture';

const OVERLAY_PCM_WORKLET_SOURCE = `
class OpenFlowOverlayPcmProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this._batchFrames = Math.max(128, opts.batchFrames || 1024);
    this._buffer = new Float32Array(this._batchFrames);
    this._offset = 0;
  }

  _flush() {
    if (this._offset === 0) return;
    const chunk = this._buffer.slice(0, this._offset);
    this.port.postMessage({ type: 'samples', samples: chunk }, [chunk.buffer]);
    this._offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0] || input[0].length === 0) {
      return true;
    }
    const ch0 = input[0];
    const chCount = input.length;
    const frameCount = ch0.length;
    let readIdx = 0;
    while (readIdx < frameCount) {
      const toCopy = Math.min(this._batchFrames - this._offset, frameCount - readIdx);
      if (chCount === 1) {
        this._buffer.set(ch0.subarray(readIdx, readIdx + toCopy), this._offset);
      } else {
        const scale = 1 / chCount;
        for (let i = 0; i < toCopy; i += 1) {
          let sum = 0;
          for (let c = 0; c < chCount; c += 1) {
            const ch = input[c];
            sum += ch ? ch[readIdx + i] : 0;
          }
          this._buffer[this._offset + i] = sum * scale;
        }
      }
      this._offset += toCopy;
      readIdx += toCopy;
      if (this._offset >= this._batchFrames) {
        this._flush();
      }
    }
    return true;
  }
}
registerProcessor('${OVERLAY_WORKLET_PROCESSOR_NAME}', OpenFlowOverlayPcmProcessor);
`;

function getAudioContextConstructor(): typeof AudioContext | undefined {
  const g = globalThis as typeof globalThis & {
    webkitAudioContext?: typeof AudioContext;
  };
  return g.AudioContext ?? g.webkitAudioContext;
}

function float32ToPcmS16Le(samples: Float32Array): Uint8Array {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const raw = samples[i] ?? 0;
    const finite = Number.isFinite(raw) ? raw : 0;
    const clamped = finite <= -1 ? -1 : finite >= 1 ? 1 : finite;
    const intSample =
      clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(i * 2, intSample, true);
  }
  return new Uint8Array(buffer);
}

function parseAudioSettingsPayload(raw: unknown): HydratedAudioSettings | null {
  if (!isRecord(raw) || !isRecord(raw.audio)) return null;
  const audio = raw.audio;
  const parsed: HydratedAudioSettings = {};
  if (typeof audio.inputDeviceId === 'string') parsed.inputDeviceId = audio.inputDeviceId;
  if (typeof audio.noiseSuppression === 'boolean') parsed.noiseSuppression = audio.noiseSuppression;
  if (typeof audio.echoCancellation === 'boolean') parsed.echoCancellation = audio.echoCancellation;
  if (typeof audio.autoGainControl === 'boolean') parsed.autoGainControl = audio.autoGainControl;
  return Object.keys(parsed).length > 0 ? parsed : null;
}

const SPINNER_SPOKE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const SPINNER_SPOKE_OPACITIES = [1, 0.86, 0.72, 0.58, 0.44, 0.32, 0.22, 0.14] as const;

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

function parseOverlayPosition(value: unknown): OverlayPosition | undefined {
  if (value === 'top' || value === 'bottom' || value === 'cursor') {
    return value;
  }
  return undefined;
}

function parseNotchStyle(value: unknown): NotchStyle | undefined {
  if (value === 'notch' || value === 'pill') {
    return value;
  }
  return undefined;
}

function parseSettingsPayload(raw: unknown): HydratedVisualSettings | null {
  if (!isRecord(raw)) return null;
  const general = isRecord(raw.general) ? raw.general : raw;
  const position = parseOverlayPosition(general.overlayPosition ?? general.position);
  const notchStyle = parseNotchStyle(general.notchStyle);
  const alwaysVisible =
    typeof general.overlayAlwaysVisible === 'boolean'
      ? general.overlayAlwaysVisible
      : typeof general.showIdle === 'boolean'
        ? general.showIdle
        : undefined;

  if (position === undefined && notchStyle === undefined && alwaysVisible === undefined) {
    return null;
  }
  return { position, notchStyle, alwaysVisible };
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

function formatTranscriptPreview(text: string | undefined): string {
  const trimmed = text?.trim() ?? '';
  if (!trimmed) {
    return '';
  }
  if (trimmed.length <= MAX_TRANSCRIPT_PREVIEW_CHARS) {
    return trimmed;
  }
  return `${trimmed.slice(0, MAX_TRANSCRIPT_PREVIEW_CHARS - 1).trimEnd()}…`;
}

/**
 * Wispr Flow bell-curve envelope for symmetric center-weighted waveform bars.
 */
function getBellEnvelope(index: number, count: number): number {
  if (count <= 1) return 1;
  const center = (count - 1) / 2;
  const distFromCenter = index - center;
  return Math.max(MIN_BAR_SCALE, 1 - (distFromCenter * distFromCenter) / 48);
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

function computeRawBarScales(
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

function computeFrozenFallbackScales(barCount: number): number[] {
  return Array.from({ length: barCount }, (_, i) => {
    const envelope = getBellEnvelope(i, barCount);
    return MIN_BAR_SCALE + 0.54 * envelope;
  });
}

/** Crisp 14×14px 8-spoke rotating SVG spinner in mint (#c2eae0). */
function CheckingSpinnerIcon(): React.ReactElement {
  return (
    <svg
      className="of-spinner of-spinner--svg"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      {SPINNER_SPOKE_ANGLES.map((angle, idx) => (
        <line
          key={angle}
          x1="7"
          y1="1.35"
          x2="7"
          y2="4.05"
          stroke="#c2eae0"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeOpacity={SPINNER_SPOKE_OPACITIES[idx]}
          transform={`rotate(${angle} 7 7)`}
        />
      ))}
    </svg>
  );
}

function StatusGlyph({ status }: { status: OverlayStatus }): React.ReactElement {
  switch (status) {
    case 'listening':
      return <span className="of-live-dot" aria-hidden="true" />;
    case 'transcribing':
      return <CheckingSpinnerIcon />;
    case 'done':
      return (
        <svg
          className="of-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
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
 * Transcription Notch & Floating Pill UI for Open Flow dictation states:
 * - `idle` (sleek resting notch tab or hidden)
 * - `listening` (live 10-bar bell-curve EMA waveform + timer + cancel)
 * - `transcribing` (frozen dimmed waveform + 14×14px 8-spoke mint spinner + "Checking text…")
 * - `done` ("Checked ✓" badge + 72-char preview before morphing back to resting)
 * - `error` (coral/amber alert with Retry & Dismiss)
 */
export function OverlayApp({
  state: controlledState,
  initialState,
  position: controlledPosition,
  notchStyle: controlledNotchStyle,
  barCount: rawBarCount,
  showIdle: controlledShowIdle,
  onCancel,
  onRetry,
  onDismiss,
  className,
}: OverlayAppProps): React.ReactElement {
  const barCount = clampBarCount(rawBarCount);
  const [internalState, setInternalState] = useState<OverlayState>(
    () => initialState ?? DEFAULT_STATE,
  );
  const [hydratedPosition, setHydratedPosition] = useState<OverlayPosition>('top');
  const [hydratedNotchStyle, setHydratedNotchStyle] = useState<NotchStyle | undefined>(undefined);
  const [hydratedAlwaysVisible, setHydratedAlwaysVisible] = useState<boolean>(false);

  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [phaseStep, setPhaseStep] = useState<number>(0);

  const listenStartedAtRef = useRef<number | null>(null);
  const emaScalesRef = useRef<number[] | null>(null);
  const frozenScalesRef = useRef<number[] | null>(null);
  const lastRawScalesRef = useRef<number[] | null>(null);
  const doneLingerUntilRef = useRef<number>(0);
  const doneTimerRef = useRef<number | null>(null);
  const isInteractiveRef = useRef<boolean>(false);
  const audioSettingsRef = useRef<HydratedAudioSettings>({});
  const barCountRef = useRef<number>(barCount);
  barCountRef.current = barCount;

  const isElectronMac = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const bridge = (window as unknown as WindowWithBridges).openflow;
    return Boolean(bridge && bridge.isWebShim !== true && bridge.platform === 'darwin');
  }, []);

  const activeState = controlledState ?? internalState;
  const { status, level, levels, durationMs, startedAt, transcript, errorMessage, modeLabel } =
    activeState;
  const isUncontrolled = controlledState === undefined;

  const activePosition: OverlayPosition = controlledPosition ?? hydratedPosition;
  const activeNotchStyle: NotchStyle =
    controlledNotchStyle ?? hydratedNotchStyle ?? (activePosition === 'top' ? 'notch' : 'pill');
  const showIdle = controlledShowIdle ?? hydratedAlwaysVisible;

  const setOverlayInteractive = useCallback((interactive: boolean) => {
    if (typeof window === 'undefined') return;
    if (isInteractiveRef.current === interactive) return;
    isInteractiveRef.current = interactive;

    const bridge = (window as unknown as WindowWithBridges).openflow;
    if (!bridge) return;

    try {
      if (typeof bridge.overlay?.setInteractive === 'function') {
        void Promise.resolve(bridge.overlay.setInteractive(interactive)).catch(() => undefined);
      } else if (typeof bridge.invoke === 'function') {
        void Promise.resolve(
          bridge.invoke(IPC_CHANNELS.OVERLAY_SET_INTERACTIVE, interactive),
        ).catch(() => undefined);
      }
    } catch {
      // Ignore unauthorized or partial-mock invoke errors in unit tests.
    }
  }, []);

  const handlePillMouseEnter = useCallback(() => {
    if (status === 'idle' && !showIdle) return;
    setOverlayInteractive(true);
  }, [setOverlayInteractive, showIdle, status]);

  const handlePillMouseLeave = useCallback(() => {
    setOverlayInteractive(false);
  }, [setOverlayInteractive]);

  // Always release click-through when entering idle state so a hidden or shrunk pill never traps clicks.
  useEffect(() => {
    if (status === 'idle') {
      setOverlayInteractive(false);
    }
  }, [setOverlayInteractive, status]);

  // Reset overlay mouse pass-through on blur or unmount.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onBlur = () => setOverlayInteractive(false);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      setOverlayInteractive(false);
    };
  }, [setOverlayInteractive]);

  const canCancel = Boolean(onCancel) || isUncontrolled;
  const canRetry = Boolean(onRetry) || isUncontrolled;
  const canDismiss = Boolean(onDismiss) || isUncontrolled;

  const clearDoneTimer = useCallback(() => {
    if (doneTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
  }, []);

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

  // Auto-hydrate overlay position & notch style from settings when uncontrolled.
  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    if (
      controlledPosition !== undefined &&
      controlledNotchStyle !== undefined &&
      controlledShowIdle !== undefined
    ) {
      return undefined;
    }

    const win = window as unknown as WindowWithBridges;
    const cleanups: Unsubscribe[] = [];
    let isMounted = true;

    const handleSettingsPayload = (payload: unknown) => {
      if (!isMounted) return;
      const audioParsed = parseAudioSettingsPayload(payload);
      if (audioParsed) {
        audioSettingsRef.current = { ...audioSettingsRef.current, ...audioParsed };
      }
      const parsed = parseSettingsPayload(payload);
      if (!parsed) return;
      if (parsed.position !== undefined) {
        setHydratedPosition(parsed.position);
      }
      if (parsed.notchStyle !== undefined) {
        setHydratedNotchStyle(parsed.notchStyle);
      }
      if (parsed.alwaysVisible !== undefined) {
        setHydratedAlwaysVisible(parsed.alwaysVisible);
      }
    };

    const registerSettingsBridge = (bridge: OverlayPreloadBridge | undefined) => {
      if (!bridge) return;

      const unsubDirect = bridge.onSettingsChanged?.(handleSettingsPayload);
      if (typeof unsubDirect === 'function') cleanups.push(unsubDirect);

      if (typeof bridge.on === 'function') {
        try {
          const unsubEvt = bridge.on('event:settings-changed', handleSettingsPayload);
          if (typeof unsubEvt === 'function') cleanups.push(unsubEvt);
        } catch {
          // Ignore unauthorized channel errors in partial mocks.
        }
      } else if (bridge.events?.onSettingsChanged) {
        const unsubEvt = bridge.events.onSettingsChanged(handleSettingsPayload);
        if (typeof unsubEvt === 'function') cleanups.push(unsubEvt);
      }

      if (typeof bridge.settings?.get === 'function') {
        void Promise.resolve(bridge.settings.get())
          .then(handleSettingsPayload)
          .catch(() => undefined);
      } else if (typeof bridge.invoke === 'function') {
        void Promise.resolve(bridge.invoke('settings:get'))
          .then(handleSettingsPayload)
          .catch(() => undefined);
      }
    };

    registerSettingsBridge(win.openflow);
    registerSettingsBridge(win.openFlow);
    registerSettingsBridge(win.openFlowOverlay);
    registerSettingsBridge(win.electronAPI);

    const onCustomSettingsEvent = (event: Event) => {
      if (event instanceof CustomEvent) {
        handleSettingsPayload(event.detail);
      }
    };
    const onWindowSettingsMessage = (event: MessageEvent<unknown>) => {
      if (!isRecord(event.data)) return;
      if (event.data.type === 'open-flow:settings-changed') {
        handleSettingsPayload(event.data.payload ?? event.data);
      }
    };

    window.addEventListener('open-flow:settings-changed', onCustomSettingsEvent);
    window.addEventListener('message', onWindowSettingsMessage);

    return () => {
      isMounted = false;
      cleanups.forEach((fn) => fn());
      window.removeEventListener('open-flow:settings-changed', onCustomSettingsEvent);
      window.removeEventListener('message', onWindowSettingsMessage);
    };
  }, [controlledNotchStyle, controlledPosition, controlledShowIdle]);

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
      if (!parsed) return;

      // When main emits `idle` with `lastTranscript` milliseconds after `transcript-created`,
      // keep the "Checked ✓" confirmation visible briefly before auto-morphing back to resting.
      if (
        parsed.status === 'idle' &&
        doneLingerUntilRef.current > Date.now() &&
        isRecord(payload) &&
        isRecord(payload.lastTranscript)
      ) {
        const text =
          typeof payload.lastTranscript.formattedText === 'string'
            ? payload.lastTranscript.formattedText
            : undefined;
        if (text) {
          applyPatch({ status: 'done', transcript: text });
        }
        return;
      }

      if (parsed.status && parsed.status !== 'done') {
        doneLingerUntilRef.current = 0;
        clearDoneTimer();
      } else if (parsed.status === 'done') {
        doneLingerUntilRef.current = Date.now() + DONE_AUTO_MORPH_MS;
      }

      applyPatch(parsed);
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

    const handleTranscriptCreated = (item: unknown) => {
      if (!isMounted || !isRecord(item)) return;
      const text =
        typeof item.formattedText === 'string' && item.formattedText.length > 0
          ? item.formattedText
          : typeof item.rawText === 'string'
            ? item.rawText
            : undefined;
      if (text) {
        doneLingerUntilRef.current = Date.now() + DONE_AUTO_MORPH_MS;
        applyPatch({ status: 'done', transcript: text });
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
            doneLingerUntilRef.current = Date.now() + DONE_AUTO_MORPH_MS;
            applyPatch({ status: 'done', ...(text !== undefined ? { transcript: text } : {}) });
          } else if (text) {
            applyPatch({ transcript: text });
          }
        });
        if (typeof unsubDictTranscript === 'function') cleanups.push(unsubDictTranscript);

        const unsubDictError = bridge.dictation.onError?.((err) => {
          if (!isMounted) return;
          doneLingerUntilRef.current = 0;
          clearDoneTimer();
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

        const unsubEvtCreated = bridge.on('event:transcript-created', handleTranscriptCreated);
        if (typeof unsubEvtCreated === 'function') cleanups.push(unsubEvtCreated);

        const unsubEvtErr = bridge.on('event:error', (err) => {
          if (!isMounted) return;
          doneLingerUntilRef.current = 0;
          clearDoneTimer();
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

        const unsubEvtCreated = bridge.events.onTranscriptCreated?.(handleTranscriptCreated);
        if (typeof unsubEvtCreated === 'function') cleanups.push(unsubEvtCreated);

        const unsubEvtErr = bridge.events.onError?.((err) => {
          if (!isMounted) return;
          doneLingerUntilRef.current = 0;
          clearDoneTimer();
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
  }, [applyPatch, clearDoneTimer, controlledState]);

  // Electron global audio capture: the Overlay window stays alive in the background,
  // so it captures 16kHz mono PCM on `event:recording-start`, streams chunks to main
  // via `audio:chunk`, drives the live 10-bar notch waveform, and releases the mic
  // cleanly on `event:recording-stop` (or unmount). Disabled in web-shim & jsdom tests.
  useEffect(() => {
    if (controlledState !== undefined || typeof window === 'undefined') {
      return undefined;
    }

    const win = window as unknown as WindowWithBridges;
    const bridge = win.openflow;
    if (!bridge || bridge.isWebShim === true) {
      return undefined;
    }

    const sendAudioChunk =
      typeof bridge.audio?.sendChunk === 'function'
        ? (chunk: AudioChunk) => bridge.audio!.sendChunk!(chunk)
        : typeof bridge.send === 'function'
          ? (chunk: AudioChunk) => bridge.send!(IPC_CHANNELS.AUDIO_CHUNK, chunk)
          : null;

    if (!sendAudioChunk) {
      return undefined;
    }

    let isMounted = true;
    let captureSessionId = 0;
    let captureActive = false;
    let activeStream: MediaStream | null = null;
    let activeContext: AudioContext | null = null;
    let activeSource: MediaStreamAudioSourceNode | null = null;
    let activeAnalyser: AnalyserNode | null = null;
    let activeWorklet: AudioWorkletNode | null = null;
    let activeProcessor: ScriptProcessorNode | null = null;
    let activeSilentGain: GainNode | null = null;
    let activeWorkletBlobUrl: string | null = null;

    const releaseAudioResources = () => {
      if (activeWorklet) {
        try {
          activeWorklet.port.onmessage = null;
          activeWorklet.disconnect();
        } catch {
          // Ignore disconnect errors during cleanup.
        }
        activeWorklet = null;
      }

      if (activeWorkletBlobUrl) {
        try {
          URL.revokeObjectURL(activeWorkletBlobUrl);
        } catch {
          // Ignore blob URL cleanup errors.
        }
        activeWorkletBlobUrl = null;
      }

      if (activeProcessor) {
        try {
          activeProcessor.onaudioprocess = null;
          activeProcessor.disconnect();
        } catch {
          // Ignore disconnect errors during cleanup.
        }
        activeProcessor = null;
      }

      if (activeAnalyser) {
        try {
          activeAnalyser.disconnect();
        } catch {
          // Ignore disconnect errors during cleanup.
        }
        activeAnalyser = null;
      }

      if (activeSource) {
        try {
          activeSource.disconnect();
        } catch {
          // Ignore disconnect errors during cleanup.
        }
        activeSource = null;
      }

      if (activeSilentGain) {
        try {
          activeSilentGain.disconnect();
        } catch {
          // Ignore disconnect errors during cleanup.
        }
        activeSilentGain = null;
      }

      if (activeStream) {
        for (const track of activeStream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors.
          }
        }
        activeStream = null;
      }

      if (activeContext) {
        const ctxToClose = activeContext;
        activeContext = null;
        if (ctxToClose.state !== 'closed') {
          void ctxToClose.close().catch(() => undefined);
        }
      }
    };

    const stopCapture = () => {
      captureSessionId += 1;
      captureActive = false;
      releaseAudioResources();
    };

    const startCapture = async () => {
      if (!isMounted || !isAudioRecordingSupported()) {
        return;
      }

      stopCapture();
      captureActive = true;
      const sessionId = captureSessionId;

      const AudioCtx = getAudioContextConstructor();
      if (!AudioCtx) {
        captureActive = false;
        return;
      }

      const audioPrefs = audioSettingsRef.current;
      const preferredDeviceId =
        audioPrefs.inputDeviceId && audioPrefs.inputDeviceId !== 'default'
          ? audioPrefs.inputDeviceId
          : undefined;

      const baseConstraints: MediaTrackConstraints = {
        channelCount: 1,
        echoCancellation: audioPrefs.echoCancellation ?? true,
        noiseSuppression: audioPrefs.noiseSuppression ?? true,
        autoGainControl: audioPrefs.autoGainControl ?? true,
        ...(preferredDeviceId ? { deviceId: { ideal: preferredDeviceId } } : {}),
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: baseConstraints,
          video: false,
        });
      } catch (firstErr) {
        if (preferredDeviceId) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: { channelCount: 1 },
              video: false,
            });
          } catch (fallbackErr) {
            if (isMounted && sessionId === captureSessionId) {
              const message =
                fallbackErr instanceof Error
                  ? fallbackErr.message
                  : 'Microphone access failed.';
              applyPatch({ status: 'error', errorMessage: message });
            }
            return;
          }
        } else {
          if (isMounted && sessionId === captureSessionId) {
            const message =
              firstErr instanceof Error ? firstErr.message : 'Microphone access failed.';
            applyPatch({ status: 'error', errorMessage: message });
          }
          return;
        }
      }

      if (!isMounted || sessionId !== captureSessionId) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors.
          }
        }
        return;
      }

      activeStream = stream;

      let ctx: AudioContext;
      try {
        ctx = new AudioCtx({ sampleRate: CAPTURE_SAMPLE_RATE });
      } catch {
        ctx = new AudioCtx();
      }
      activeContext = ctx;

      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
      } catch {
        // Proceed if resume rejects; audio graph setup below will catch unusable contexts.
      }

      if (!isMounted || sessionId !== captureSessionId) {
        releaseAudioResources();
        return;
      }

      try {
        const source = ctx.createMediaStreamSource(stream);
        activeSource = source;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        activeAnalyser = analyser;
        source.connect(analyser);

        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        silentGain.connect(ctx.destination);
        activeSilentGain = silentGain;

        const scratchTime = new Float32Array(analyser.fftSize);
        const scratchFreq = new Uint8Array(analyser.frequencyBinCount);
        let sequence = 0;

        const handleMonoSamples = (monoSamples: Float32Array) => {
          if (!isMounted || sessionId !== captureSessionId || monoSamples.length === 0) {
            return;
          }

          const sourceRate = ctx.sampleRate || CAPTURE_SAMPLE_RATE;
          const resampled =
            sourceRate === CAPTURE_SAMPLE_RATE
              ? monoSamples
              : resamplePcm(monoSamples, sourceRate, CAPTURE_SAMPLE_RATE);

          const pcmBytes = float32ToPcmS16Le(resampled);
          const targetBars = barCountRef.current;
          const timeStats = computeWaveformFromTimeDomain(resampled, targetBars);
          const analyserStats = activeAnalyser
            ? computeWaveformFromAnalyser(activeAnalyser, targetBars, scratchTime, scratchFreq)
            : null;
          const rmsLevel = analyserStats
            ? Math.max(timeStats.rms, analyserStats.rms)
            : timeStats.rms;
          const visualLevel = clamp01(Math.max(rmsLevel * 3.2, timeStats.peak * 0.85));
          const bars =
            analyserStats && analyserStats.bars.some((v) => v > 0)
              ? analyserStats.bars
              : timeStats.bars.map((v) => clamp01(v * 3.5));

          const chunk: AudioChunk = {
            data: pcmBytes,
            sampleRate: CAPTURE_SAMPLE_RATE,
            channels: 1,
            format: 'pcm_s16le',
            sequence: sequence++,
            timestamp: Date.now(),
            durationMs: Math.max(1, Math.round((resampled.length / CAPTURE_SAMPLE_RATE) * 1000)),
            rmsLevel,
            isSpeech: rmsLevel >= CAPTURE_SILENCE_RMS_THRESHOLD,
            isFinal: false,
          };

          try {
            sendAudioChunk(chunk);
          } catch {
            // Ignore IPC send errors if window is tearing down.
          }

          setInternalState((prev) =>
            prev.status === 'listening'
              ? { ...prev, level: visualLevel, levels: bars }
              : prev,
          );
        };

        let attachedWorklet = false;
        if (
          typeof AudioWorkletNode !== 'undefined' &&
          ctx.audioWorklet &&
          typeof URL?.createObjectURL === 'function'
        ) {
          try {
            const workletBlob = new Blob([OVERLAY_PCM_WORKLET_SOURCE], {
              type: 'application/javascript',
            });
            const workletUrl = URL.createObjectURL(workletBlob);
            activeWorkletBlobUrl = workletUrl;
            await ctx.audioWorklet.addModule(workletUrl);

            if (!isMounted || sessionId !== captureSessionId) {
              releaseAudioResources();
              return;
            }

            const batchFrames = ctx.sampleRate > 24_000 ? 2048 : 1024;
            const workletNode = new AudioWorkletNode(ctx, OVERLAY_WORKLET_PROCESSOR_NAME, {
              numberOfInputs: 1,
              numberOfOutputs: 1,
              outputChannelCount: [1],
              processorOptions: { batchFrames },
            });
            workletNode.port.onmessage = (event: MessageEvent) => {
              const payload = event.data as
                | { type?: string; samples?: Float32Array }
                | undefined;
              if (payload?.type === 'samples' && payload.samples instanceof Float32Array) {
                handleMonoSamples(payload.samples);
              }
            };
            source.connect(workletNode);
            workletNode.connect(silentGain);
            activeWorklet = workletNode;
            attachedWorklet = true;
          } catch {
            if (activeWorkletBlobUrl) {
              try {
                URL.revokeObjectURL(activeWorkletBlobUrl);
              } catch {
                // Ignore cleanup error.
              }
              activeWorkletBlobUrl = null;
            }
          }
        }

        if (!attachedWorklet) {
          const processor = ctx.createScriptProcessor(2048, 1, 1);
          processor.onaudioprocess = (event: AudioProcessingEvent) => {
            if (!isMounted || sessionId !== captureSessionId) return;
            const ch0 = event.inputBuffer.getChannelData(0);
            handleMonoSamples(new Float32Array(ch0));
          };
          source.connect(processor);
          processor.connect(silentGain);
          activeProcessor = processor;
        }
      } catch (err) {
        releaseAudioResources();
        if (isMounted && sessionId === captureSessionId) {
          const message = err instanceof Error ? err.message : 'Audio capture failed.';
          applyPatch({ status: 'error', errorMessage: message });
        }
      }
    };

    const cleanups: Unsubscribe[] = [];

    const onRecordingStart = () => {
      void startCapture();
    };
    const onRecordingStop = () => {
      stopCapture();
    };
    const onStateChanged = (payload: unknown) => {
      if (isRecord(payload) && payload.isRecording === false && captureActive) {
        stopCapture();
      }
    };

    if (typeof bridge.on === 'function') {
      try {
        const unsubStart = bridge.on(IPC_CHANNELS.EVENT_RECORDING_START, onRecordingStart);
        if (typeof unsubStart === 'function') cleanups.push(unsubStart);
        const unsubStop = bridge.on(IPC_CHANNELS.EVENT_RECORDING_STOP, onRecordingStop);
        if (typeof unsubStop === 'function') cleanups.push(unsubStop);
        const unsubState = bridge.on(IPC_CHANNELS.EVENT_STATE_CHANGED, onStateChanged);
        if (typeof unsubState === 'function') cleanups.push(unsubState);
      } catch {
        // Ignore unauthorized channel errors in partial mocks.
      }
    } else if (bridge.events) {
      const unsubStart = bridge.events.onRecordingStart?.(onRecordingStart);
      if (typeof unsubStart === 'function') cleanups.push(unsubStart);
      const unsubStop = bridge.events.onRecordingStop?.(onRecordingStop);
      if (typeof unsubStop === 'function') cleanups.push(unsubStop);
      const unsubState = bridge.events.onStateChanged?.(onStateChanged);
      if (typeof unsubState === 'function') cleanups.push(unsubState);
    }

    return () => {
      isMounted = false;
      cleanups.forEach((fn) => fn());
      stopCapture();
    };
  }, [applyPatch, controlledState]);

  // Auto-morph from "done" ("Checked ✓") back to resting "idle" after a brief moment in uncontrolled mode.
  useEffect(() => {
    clearDoneTimer();
    if (!isUncontrolled || status !== 'done' || typeof window === 'undefined') {
      return undefined;
    }

    doneTimerRef.current = window.setTimeout(() => {
      doneTimerRef.current = null;
      doneLingerUntilRef.current = 0;
      setInternalState((prev) => (prev.status === 'done' ? { status: 'idle' } : prev));
    }, DONE_AUTO_MORPH_MS);

    return () => {
      clearDoneTimer();
    };
  }, [clearDoneTimer, isUncontrolled, status, transcript]);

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

    const anchor =
      typeof startedAt === 'number' && Number.isFinite(startedAt) ? startedAt : Date.now();
    listenStartedAtRef.current = anchor;
    setElapsedMs(Math.max(0, Date.now() - anchor));

    const timer = window.setInterval(() => {
      if (listenStartedAtRef.current === null) return;
      const nextMs = Math.max(0, Date.now() - listenStartedAtRef.current);
      setElapsedMs((prev) =>
        Math.floor(prev / 1000) === Math.floor(nextMs / 1000) ? prev : nextMs,
      );
    }, 250);

    return () => {
      window.clearInterval(timer);
    };
  }, [status, durationMs, startedAt]);

  const invokeAction = useCallback(
    (action: 'cancel' | 'retry' | 'dismiss') => {
      doneLingerUntilRef.current = 0;
      clearDoneTimer();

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
    [applyPatch, clearDoneTimer, isUncontrolled, onCancel, onDismiss, onRetry],
  );

  // Allow Escape to cancel listening or dismiss errors/done.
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

  // Compute raw target bar scales while listening, then apply Wispr EMA (0.85 * prev + 0.15 * next).
  const rawBarScales = useMemo(
    () => computeRawBarScales(barCount, status, level, levels, phaseStep),
    [barCount, status, level, levels, phaseStep],
  );

  let activeBarScales: number[] | null = null;
  if (status === 'listening') {
    if (rawBarScales) {
      if (lastRawScalesRef.current !== rawBarScales) {
        const prev = emaScalesRef.current;
        const smoothed =
          prev && prev.length === barCount
            ? rawBarScales.map((nextVal, i) => EMA_PREV_WEIGHT * prev[i] + EMA_NEXT_WEIGHT * nextVal)
            : rawBarScales;
        emaScalesRef.current = smoothed;
        frozenScalesRef.current = smoothed;
        lastRawScalesRef.current = rawBarScales;
      }
      activeBarScales = emaScalesRef.current ?? rawBarScales;
    } else {
      emaScalesRef.current = null;
      lastRawScalesRef.current = null;
      activeBarScales = null;
    }
  } else if (status === 'transcribing') {
    // Freeze the last listening bar heights (or deterministic bell-curve silhouette) dimmed at 0.38.
    activeBarScales =
      frozenScalesRef.current && frozenScalesRef.current.length === barCount
        ? frozenScalesRef.current
        : computeFrozenFallbackScales(barCount);
  } else {
    emaScalesRef.current = null;
    lastRawScalesRef.current = null;
    activeBarScales = null;
  }

  const isAmbientListening = status === 'listening' && activeBarScales === null;
  const shownDurationMs = typeof durationMs === 'number' ? durationMs : elapsedMs;
  const transcriptPreview = useMemo(() => formatTranscriptPreview(transcript), [transcript]);
  const fullTranscriptTrimmed = transcript?.trim() ?? '';
  const customModeLabel = modeLabel?.trim() ?? '';

  const statusText = useMemo(() => {
    switch (status) {
      case 'listening':
        return customModeLabel || 'Listening';
      case 'transcribing':
        return 'Checking text…';
      case 'done':
        return transcriptPreview ? `Checked — ${transcriptPreview}` : 'Checked';
      case 'error': {
        const trimmed = errorMessage?.trim();
        return trimmed ? trimmed : 'Transcription failed';
      }
      case 'idle':
      default:
        return 'Ready';
    }
  }, [customModeLabel, errorMessage, status, transcriptPreview]);

  const hasActions =
    (status === 'listening' && canCancel) ||
    (status === 'error' && (canRetry || canDismiss));

  const pillClasses = [
    'of-pill',
    `of-pill--${status}`,
    status === 'idle' && showIdle ? 'of-pill--visible' : '',
    hasActions ? 'of-pill--has-actions' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const waveformClasses = [
    'of-waveform',
    `of-waveform--${status}`,
    isAmbientListening ? 'of-waveform--ambient' : '',
    status === 'transcribing' ? 'of-waveform--frozen' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const rootClasses = ['of-overlay-root', className].filter(Boolean).join(' ');

  return (
    <div
      className={rootClasses}
      data-bar-position={activePosition}
      data-notch-style={activeNotchStyle}
      data-electron-mac={isElectronMac ? 'true' : undefined}
    >
      <div
        className={pillClasses}
        data-state={status}
        data-bar-position={activePosition}
        data-notch-style={activeNotchStyle}
        role="status"
        aria-hidden={status === 'idle' && !showIdle}
        aria-live={status === 'error' ? 'assertive' : 'polite'}
        aria-label={`Dictation status: ${statusText}`}
        onMouseEnter={handlePillMouseEnter}
        onMouseLeave={handlePillMouseLeave}
      >
        {status === 'idle' && <span className="of-resting-indicator" aria-hidden="true" />}

        {status === 'listening' && (
          <>
            <span className="of-status-badge of-status-badge--listening">
              <StatusGlyph status="listening" />
            </span>

            <div className={waveformClasses} aria-hidden="true">
              {Array.from({ length: barCount }, (_, index) => {
                const envelope = getBellEnvelope(index, barCount);
                const delayMs = Math.round(Math.abs(index - (barCount - 1) / 2) * 75);
                const barStyle = {
                  '--bar-envelope': envelope.toFixed(3),
                  '--bar-delay': `${delayMs}ms`,
                  ...(activeBarScales ? { '--bar-scale': activeBarScales[index].toFixed(3) } : {}),
                } as React.CSSProperties;

                return <span key={index} className="of-wave-bar" style={barStyle} />;
              })}
            </div>

            <div className="of-content of-content--listening">
              {customModeLabel && (
                <span className="of-label of-label--mode" title={customModeLabel}>
                  {customModeLabel}
                </span>
              )}
              <span className="of-timer" aria-label="Recording duration">
                {formatDuration(shownDurationMs)}
              </span>
            </div>

            {canCancel && (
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
          </>
        )}

        {status === 'transcribing' && (
          <>
            <div className={waveformClasses} aria-hidden="true">
              {Array.from({ length: barCount }, (_, index) => {
                const envelope = getBellEnvelope(index, barCount);
                const barStyle = {
                  '--bar-envelope': envelope.toFixed(3),
                  '--bar-scale': (activeBarScales?.[index] ?? envelope).toFixed(3),
                } as React.CSSProperties;

                return <span key={index} className="of-wave-bar" style={barStyle} />;
              })}
            </div>

            <div className="of-checking-group">
              <span className="of-status-badge of-status-badge--transcribing">
                <StatusGlyph status="transcribing" />
              </span>
              <span className="of-label of-label--checking" title="Checking text…">
                Checking text…
              </span>
            </div>
          </>
        )}

        {status === 'done' && (
          <div className="of-done-group">
            <span className="of-checked-badge">Checked ✓</span>
            {transcriptPreview && (
              <span
                className="of-label of-transcript-preview"
                title={fullTranscriptTrimmed}
              >
                {transcriptPreview}
              </span>
            )}
          </div>
        )}

        {status === 'error' && (
          <>
            <span className="of-status-badge of-status-badge--error">
              <StatusGlyph status="error" />
            </span>

            <div className="of-content">
              <span className="of-label of-label--error" title={statusText}>
                {statusText}
              </span>
            </div>

            {canRetry && (
              <button
                type="button"
                className="of-action-btn of-action-btn--retry"
                onClick={() => invokeAction('retry')}
                aria-label="Retry transcription"
              >
                Retry
              </button>
            )}

            {canDismiss && (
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
          </>
        )}
      </div>
    </div>
  );
}

export default OverlayApp;
