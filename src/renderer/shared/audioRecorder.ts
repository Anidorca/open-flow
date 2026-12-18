/**
 * Browser / Electron renderer audio recorder built on `navigator.mediaDevices.getUserMedia`,
 * WebAudio `AnalyserNode` (for real-time waveform visualization), and `MediaRecorder` / PCM WAV encoding.
 */

export type AudioRecordingFormat = 'wav' | 'webm';

export type RecorderState =
  | 'idle'
  | 'starting'
  | 'recording'
  | 'paused'
  | 'stopping'
  | 'error';

export type AudioRecorderErrorCode =
  | 'UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'DEVICE_NOT_FOUND'
  | 'DEVICE_BUSY'
  | 'OVERCONSTRAINED'
  | 'INVALID_STATE'
  | 'ENCODING_FAILED'
  | 'TRACK_ENDED'
  | 'ABORTED'
  | 'UNKNOWN';

export class AudioRecorderError extends Error {
  readonly code: AudioRecorderErrorCode;
  override readonly cause?: unknown;

  constructor(code: AudioRecorderErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'AudioRecorderError';
    this.code = code;
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

export interface AudioInputDevice {
  deviceId: string;
  label: string;
  groupId: string;
  isDefault: boolean;
}

export interface WaveformLevel {
  /** Normalized root-mean-square amplitude in [0, 1]. */
  rms: number;
  /** Normalized peak amplitude in [0, 1]. */
  peak: number;
  /** Decibels relative to full scale, clamped to [-100, 0]. */
  dbfs: number;
  /** Normalized bar amplitudes in [0, 1] suitable for waveform rendering. */
  bars: number[];
  /** Whether current RMS meets or exceeds `silenceThreshold`. */
  isSpeaking: boolean;
  /** Active recording duration in milliseconds (excluding paused intervals). */
  durationMs: number;
  /** High-resolution or epoch timestamp in milliseconds when sampled. */
  timestamp: number;
}

export interface AudioRecordingResult {
  blob: Blob;
  format: AudioRecordingFormat;
  mimeType: string;
  durationMs: number;
  sampleRate: number;
  channelCount: number;
  byteLength: number;
  peakLevel: number;
  averageRms: number;
  hasSpeech: boolean;
}

export interface AudioRecorderOptions {
  /** Output format. `'wav'` captures lossless PCM via WebAudio; `'webm'` uses `MediaRecorder`. Default: `'wav'`. */
  format?: AudioRecordingFormat;
  /** Preferred `MediaRecorder` MIME type when `format === 'webm'`. */
  mimeType?: string;
  /** Target bitrate in bps passed to `MediaRecorder` when `format === 'webm'`. */
  audioBitsPerSecond?: number;
  /** Target sample rate in Hz. Defaults to `16000` for `'wav'` and device rate for `'webm'`. */
  sampleRate?: number;
  /** Number of channels (`1` mono or `2` stereo). Default: `1`. */
  channelCount?: 1 | 2;
  /** Preferred audio input `deviceId` from `enumerateDevices()`. */
  deviceId?: string;
  /** Enable browser echo cancellation. Default: `true`. */
  echoCancellation?: boolean;
  /** Enable browser noise suppression. Default: `true`. */
  noiseSuppression?: boolean;
  /** Enable browser auto gain control. Default: `true`. */
  autoGainControl?: boolean;
  /** Additional constraints merged into `audio` constraints for `getUserMedia`. */
  audioConstraints?: MediaTrackConstraints;
  /** Optional pre-acquired `MediaStream` (skips `getUserMedia` when supplied). */
  stream?: MediaStream;
  /** Whether to stop tracks on a caller-supplied `stream` during cleanup. Default: `false`. */
  stopProvidedStream?: boolean;
  /** Analyser FFT size (power of 2 in [32, 32768]). Default: `256`. */
  fftSize?: number;
  /** Analyser smoothing constant in [0, 1]. Default: `0.75`. */
  smoothingTimeConstant?: number;
  /** Number of waveform bars emitted in `WaveformLevel.bars`. Default: `24`. */
  waveformBars?: number;
  /** RMS threshold in [0, 1] used to flag `isSpeaking` and `hasSpeech`. Default: `0.015`. */
  silenceThreshold?: number;
  /** Fixed polling interval in ms for waveform updates. Defaults to `requestAnimationFrame` when available. */
  levelPollIntervalMs?: number;
  /** `MediaRecorder` timeslice in ms for incremental `onChunk` delivery. Default: `250`. */
  timesliceMs?: number;
  onStateChange?: (state: RecorderState) => void;
  onLevel?: (level: WaveformLevel) => void;
  onChunk?: (chunk: Blob) => void;
  onError?: (error: AudioRecorderError) => void;
  onTrackEnded?: () => void;
}

export interface AudioRecorderEventMap {
  stateChange: (state: RecorderState) => void;
  level: (level: WaveformLevel) => void;
  chunk: (chunk: Blob) => void;
  error: (error: AudioRecorderError) => void;
  trackEnded: () => void;
}

type AnalyserFloatBuffer = Parameters<AnalyserNode['getFloatTimeDomainData']>[0];
type AnalyserByteBuffer = Parameters<AnalyserNode['getByteFrequencyData']>[0];

const DEFAULT_WAV_SAMPLE_RATE = 16_000;
const DEFAULT_CHANNEL_COUNT = 1;
const DEFAULT_FFT_SIZE = 256;
const DEFAULT_SMOOTHING = 0.75;
const DEFAULT_WAVEFORM_BARS = 24;
const DEFAULT_SILENCE_THRESHOLD = 0.015;
const DEFAULT_TIMESLICE_MS = 250;
const DEFAULT_FALLBACK_POLL_MS = 33;
const WORKLET_BATCH_FRAMES = 2048;

const PREFERRED_WEBM_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
] as const;

const WORKLET_PROCESSOR_SOURCE = `
class OpenFlowPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this._channelCount = Math.max(1, opts.channelCount || 1);
    this._batchFrames = Math.max(128, opts.batchFrames || 2048);
    this._paused = false;
    this._resetBuffers();
    this.port.onmessage = (event) => {
      const data = event.data || {};
      if (data.type === 'pause') {
        this._paused = true;
      } else if (data.type === 'resume') {
        this._paused = false;
      } else if (data.type === 'flush') {
        this._flush();
        this.port.postMessage({ type: 'flushed' });
      }
    };
  }

  _resetBuffers() {
    this._buffers = [];
    for (let c = 0; c < this._channelCount; c++) {
      this._buffers.push(new Float32Array(this._batchFrames));
    }
    this._offset = 0;
  }

  _flush() {
    if (this._offset === 0) return;
    const out = [];
    const transfer = [];
    for (let c = 0; c < this._channelCount; c++) {
      const slice = this._buffers[c].slice(0, this._offset);
      out.push(slice);
      transfer.push(slice.buffer);
    }
    this.port.postMessage({ type: 'samples', channels: out }, transfer);
    this._offset = 0;
  }

  process(inputs) {
    if (this._paused) return true;
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0] || input[0].length === 0) {
      return true;
    }
    const frameCount = input[0].length;
    let readIdx = 0;
    while (readIdx < frameCount) {
      const remainingSpace = this._batchFrames - this._offset;
      const toCopy = Math.min(remainingSpace, frameCount - readIdx);
      for (let c = 0; c < this._channelCount; c++) {
        const src = input[c] || input[0];
        this._buffers[c].set(src.subarray(readIdx, readIdx + toCopy), this._offset);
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
registerProcessor('open-flow-pcm-capture', OpenFlowPcmCaptureProcessor);
`;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function isValidFftSize(fftSize: number): boolean {
  return (
    Number.isInteger(fftSize) &&
    fftSize >= 32 &&
    fftSize <= 32768 &&
    (fftSize & (fftSize - 1)) === 0
  );
}

function getAudioContextConstructor(): typeof AudioContext | undefined {
  const g = globalThis as typeof globalThis & {
    webkitAudioContext?: typeof AudioContext;
  };
  return g.AudioContext ?? g.webkitAudioContext;
}

function mapMediaError(error: unknown): AudioRecorderError {
  if (error instanceof AudioRecorderError) {
    return error;
  }
  const errObj = error as { name?: string; message?: string } | undefined;
  const name = errObj?.name ?? '';
  const rawMessage = errObj?.message ?? 'Failed to access microphone.';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return new AudioRecorderError(
        'PERMISSION_DENIED',
        'Microphone permission was denied.',
        error,
      );
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return new AudioRecorderError(
        'DEVICE_NOT_FOUND',
        'No microphone input device was found.',
        error,
      );
    case 'NotReadableError':
    case 'TrackStartError':
      return new AudioRecorderError(
        'DEVICE_BUSY',
        'Microphone is in use or could not be started.',
        error,
      );
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return new AudioRecorderError(
        'OVERCONSTRAINED',
        'Requested microphone constraints are not supported by the selected device.',
        error,
      );
    case 'AbortError':
      return new AudioRecorderError('ABORTED', 'Audio capture was aborted.', error);
    default:
      return new AudioRecorderError('UNKNOWN', rawMessage, error);
  }
}

/**
 * Returns whether the current environment provides microphone capture (`getUserMedia`)
 * and WebAudio (`AudioContext`).
 */
export function isAudioRecordingSupported(): boolean {
  const hasMediaDevices =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function';
  return hasMediaDevices && getAudioContextConstructor() !== undefined;
}

/**
 * Returns the subset of common `MediaRecorder` audio MIME types supported by this runtime.
 */
export function getSupportedMimeTypes(): string[] {
  if (typeof MediaRecorder === 'undefined') {
    return [];
  }
  if (typeof MediaRecorder.isTypeSupported !== 'function') {
    return [];
  }
  return PREFERRED_WEBM_MIME_TYPES.filter((mime) =>
    MediaRecorder.isTypeSupported(mime),
  );
}

/**
 * Selects the best supported `MediaRecorder` MIME type, honoring `preferredMimeType` when valid.
 */
export function selectSupportedMimeType(preferredMimeType?: string): string {
  if (typeof MediaRecorder === 'undefined') {
    return '';
  }
  const canCheck = typeof MediaRecorder.isTypeSupported === 'function';
  if (preferredMimeType) {
    if (!canCheck || MediaRecorder.isTypeSupported(preferredMimeType)) {
      return preferredMimeType;
    }
  }
  if (canCheck) {
    for (const candidate of PREFERRED_WEBM_MIME_TYPES) {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    }
  }
  return '';
}

/**
 * Lists available audio input devices (`audioinput`).
 */
export async function listAudioInputDevices(): Promise<AudioInputDevice[]> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.mediaDevices?.enumerateDevices !== 'function'
  ) {
    throw new AudioRecorderError(
      'UNSUPPORTED',
      'navigator.mediaDevices.enumerateDevices is not supported in this environment.',
    );
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const audioInputs = devices.filter((device) => device.kind === 'audioinput');
  const hasExplicitDefault = audioInputs.some((d) => d.deviceId === 'default');
  return audioInputs.map((device, index) => ({
    deviceId: device.deviceId,
    label: device.label || `Microphone ${index + 1}`,
    groupId: device.groupId,
    isDefault: hasExplicitDefault ? device.deviceId === 'default' : index === 0,
  }));
}

/**
 * Best-effort query of microphone permission status (`'granted' | 'denied' | 'prompt' | 'unknown'`).
 */
export async function checkMicrophonePermission(): Promise<
  PermissionState | 'unknown'
> {
  try {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.permissions?.query !== 'function'
    ) {
      return 'unknown';
    }
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    return status.state;
  } catch {
    return 'unknown';
  }
}

/**
 * Concatenates an array of `Float32Array` chunks into a single contiguous `Float32Array`.
 */
export function mergeFloat32Chunks(
  chunks: readonly Float32Array[],
): Float32Array {
  let totalLength = 0;
  for (let i = 0; i < chunks.length; i++) {
    totalLength += chunks[i]!.length;
  }
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

/**
 * Downmixes multi-channel PCM data to mono by averaging channels per frame.
 */
export function mixToMono(channels: readonly Float32Array[]): Float32Array {
  if (channels.length === 0) {
    return new Float32Array(0);
  }
  if (channels.length === 1) {
    return new Float32Array(channels[0]!);
  }
  let frameCount = channels[0]!.length;
  for (let c = 1; c < channels.length; c++) {
    if (channels[c]!.length < frameCount) {
      frameCount = channels[c]!.length;
    }
  }
  const mono = new Float32Array(frameCount);
  const scale = 1 / channels.length;
  for (let i = 0; i < frameCount; i++) {
    let sum = 0;
    for (let c = 0; c < channels.length; c++) {
      sum += channels[c]![i]!;
    }
    mono[i] = sum * scale;
  }
  return mono;
}

/**
 * Resamples mono `Float32Array` PCM audio using windowed averaging (on downsample)
 * and linear interpolation.
 */
export function resamplePcm(
  samples: Float32Array,
  fromSampleRate: number,
  toSampleRate: number,
): Float32Array {
  if (
    !Number.isFinite(fromSampleRate) ||
    !Number.isFinite(toSampleRate) ||
    fromSampleRate <= 0 ||
    toSampleRate <= 0
  ) {
    throw new AudioRecorderError(
      'ENCODING_FAILED',
      `Invalid sample rates for resampling: ${fromSampleRate} -> ${toSampleRate}`,
    );
  }
  if (samples.length === 0 || fromSampleRate === toSampleRate) {
    return samples;
  }

  const ratio = fromSampleRate / toSampleRate;
  const outputLength = Math.max(1, Math.round(samples.length / ratio));
  const output = new Float32Array(outputLength);

  if (ratio > 1) {
    for (let i = 0; i < outputLength; i++) {
      const start = i * ratio;
      const end = Math.min(samples.length, (i + 1) * ratio);
      const firstIdx = Math.floor(start);
      const lastIdx = Math.min(
        samples.length - 1,
        Math.max(firstIdx, Math.ceil(end) - 1),
      );

      if (firstIdx >= lastIdx) {
        output[i] = samples[Math.min(samples.length - 1, firstIdx)]!;
      } else {
        let sum = 0;
        let count = 0;
        for (let j = firstIdx; j <= lastIdx; j++) {
          sum += samples[j]!;
          count++;
        }
        output[i] = count > 0 ? sum / count : 0;
      }
    }
    return output;
  }

  for (let i = 0; i < outputLength; i++) {
    const srcPos = i * ratio;
    const lower = Math.floor(srcPos);
    const upper = Math.min(samples.length - 1, lower + 1);
    const frac = srcPos - lower;
    output[i] = samples[lower]! * (1 - frac) + samples[upper]! * frac;
  }
  return output;
}

/**
 * Encodes mono or multi-channel `Float32Array` samples (`[-1, 1]`) into a 16-bit PCM RIFF/WAVE `ArrayBuffer`.
 */
export function encodeWavBuffer(
  channels: Float32Array | readonly Float32Array[],
  sampleRate: number,
): ArrayBuffer {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new AudioRecorderError(
      'ENCODING_FAILED',
      `Invalid WAV sample rate: ${sampleRate}`,
    );
  }
  const channelList = Array.isArray(channels)
    ? (channels as readonly Float32Array[])
    : [channels as Float32Array];

  if (channelList.length === 0) {
    throw new AudioRecorderError(
      'ENCODING_FAILED',
      'Cannot encode WAV with zero channels.',
    );
  }

  const numChannels = channelList.length;
  let frameCount = channelList[0]!.length;
  for (let c = 1; c < numChannels; c++) {
    if (channelList[c]!.length < frameCount) {
      frameCount = channelList[c]!.length;
    }
  }

  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const roundedRate = Math.round(sampleRate);
  const byteRate = roundedRate * blockAlign;
  const dataByteLength = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, roundedRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  let writeOffset = 44;
  for (let i = 0; i < frameCount; i++) {
    for (let c = 0; c < numChannels; c++) {
      const raw = channelList[c]![i]!;
      const finite = Number.isFinite(raw) ? raw : 0;
      const clamped = finite <= -1 ? -1 : finite >= 1 ? 1 : finite;
      const intSample =
        clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
      view.setInt16(writeOffset, intSample, true);
      writeOffset += 2;
    }
  }

  return buffer;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Encodes mono or multi-channel `Float32Array` samples (`[-1, 1]`) into a `Blob` (`audio/wav`).
 */
export function encodeWav(
  channels: Float32Array | readonly Float32Array[],
  sampleRate: number,
): Blob {
  const buffer = encodeWavBuffer(channels, sampleRate);
  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Computes RMS, peak, dBFS, and bar amplitudes directly from a `Float32Array` time-domain buffer.
 */
export function computeWaveformFromTimeDomain(
  samples: Float32Array,
  barCount = DEFAULT_WAVEFORM_BARS,
): Omit<WaveformLevel, 'durationMs' | 'timestamp' | 'isSpeaking'> {
  const safeBars = Math.max(1, Math.floor(barCount));
  if (samples.length === 0) {
    return {
      rms: 0,
      peak: 0,
      dbfs: -100,
      bars: new Array<number>(safeBars).fill(0),
    };
  }

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const rawSample = samples[i]!;
    const sample = Number.isFinite(rawSample) ? rawSample : 0;
    const abs = sample < 0 ? -sample : sample;
    if (abs > peak) peak = abs;
    sumSq += sample * sample;
  }

  const rms = clamp01(Math.sqrt(sumSq / samples.length));
  const clampedPeak = clamp01(peak);
  const dbfs = rms > 0 ? Math.max(-100, 20 * Math.log10(rms)) : -100;

  const bars = new Array<number>(safeBars);
  const step = samples.length / safeBars;
  for (let b = 0; b < safeBars; b++) {
    const start = Math.floor(b * step);
    const end = Math.max(start + 1, Math.floor((b + 1) * step));
    let bucketSq = 0;
    let count = 0;
    for (let i = start; i < end && i < samples.length; i++) {
      const raw = samples[i]!;
      const s = Number.isFinite(raw) ? raw : 0;
      bucketSq += s * s;
      count++;
    }
    bars[b] = count > 0 ? clamp01(Math.sqrt(bucketSq / count)) : 0;
  }

  return { rms, peak: clampedPeak, dbfs, bars };
}

/**
 * Reads time-domain and frequency-domain data from a WebAudio `AnalyserNode`
 * to produce real-time waveform metrics and voice-band bars.
 */
export function computeWaveformFromAnalyser(
  analyser: AnalyserNode,
  barCount = DEFAULT_WAVEFORM_BARS,
  scratchTime?: AnalyserFloatBuffer,
  scratchFreq?: AnalyserByteBuffer,
): Omit<WaveformLevel, 'durationMs' | 'timestamp' | 'isSpeaking'> {
  const safeBars = Math.max(1, Math.floor(barCount));
  const timeBuf =
    scratchTime && scratchTime.length === analyser.fftSize
      ? scratchTime
      : new Float32Array(analyser.fftSize);
  const freqBuf =
    scratchFreq && scratchFreq.length === analyser.frequencyBinCount
      ? scratchFreq
      : new Uint8Array(analyser.frequencyBinCount);

  if (typeof analyser.getFloatTimeDomainData === 'function') {
    analyser.getFloatTimeDomainData(timeBuf);
  } else {
    const byteTime = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(byteTime);
    for (let i = 0; i < byteTime.length; i++) {
      timeBuf[i] = (byteTime[i]! - 128) / 128;
    }
  }

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < timeBuf.length; i++) {
    const rawSample = timeBuf[i]!;
    const sample = Number.isFinite(rawSample) ? rawSample : 0;
    const abs = sample < 0 ? -sample : sample;
    if (abs > peak) peak = abs;
    sumSq += sample * sample;
  }

  const rms = clamp01(Math.sqrt(sumSq / Math.max(1, timeBuf.length)));
  const clampedPeak = clamp01(peak);
  const dbfs = rms > 0 ? Math.max(-100, 20 * Math.log10(rms)) : -100;

  analyser.getByteFrequencyData(freqBuf);

  // Focus bar binning on the primary voice frequency range (up to ~8 kHz)
  // rather than stretching out to Nyquist where upper bins are largely silent.
  const nyquist = (analyser.context?.sampleRate ?? 48_000) / 2;
  const maxVoiceHz = 8_000;
  const usableBins = Math.max(
    1,
    Math.min(
      freqBuf.length,
      Math.ceil(freqBuf.length * Math.min(1, maxVoiceHz / Math.max(1, nyquist))),
    ),
  );

  const bars = new Array<number>(safeBars);
  for (let b = 0; b < safeBars; b++) {
    const start = Math.floor((b * usableBins) / safeBars);
    const end = Math.max(
      start + 1,
      Math.floor(((b + 1) * usableBins) / safeBars),
    );
    let maxVal = 0;
    for (let i = start; i < end && i < usableBins; i++) {
      if (freqBuf[i]! > maxVal) {
        maxVal = freqBuf[i]!;
      }
    }
    bars[b] = clamp01(maxVal / 255);
  }

  return { rms, peak: clampedPeak, dbfs, bars };
}

/**
 * Decodes an encoded audio `Blob` (e.g. WebM/Opus) via `AudioContext.decodeAudioData`
 * and re-encodes it as 16-bit PCM WAV at `targetSampleRate`.
 */
export async function decodeAndEncodeWav(
  blob: Blob,
  targetSampleRate = DEFAULT_WAV_SAMPLE_RATE,
): Promise<Blob> {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    throw new AudioRecorderError(
      'UNSUPPORTED',
      'AudioContext is not supported for WAV conversion.',
    );
  }

  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channels: Float32Array[] = [];
    for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
      channels.push(audioBuffer.getChannelData(c));
    }
    const mono = mixToMono(channels);
    const resampled = resamplePcm(
      mono,
      audioBuffer.sampleRate,
      targetSampleRate,
    );
    return encodeWav(resampled, targetSampleRate);
  } catch (error) {
    throw new AudioRecorderError(
      'ENCODING_FAILED',
      'Failed to decode audio blob to WAV.',
      error,
    );
  } finally {
    if (ctx.state !== 'closed') {
      await ctx.close().catch(() => undefined);
    }
  }
}

/**
 * Real-time audio recorder managing microphone acquisition, WebAudio waveform analysis,
 * and WAV (WebAudio PCM) or WebM (`MediaRecorder`) encoding.
 */
export class AudioRecorder {
  private readonly baseOptions: AudioRecorderOptions;
  private activeOptions: AudioRecorderOptions;

  private state: RecorderState = 'idle';
  private listeners: {
    [K in keyof AudioRecorderEventMap]: Set<AudioRecorderEventMap[K]>;
  } = {
    stateChange: new Set(),
    level: new Set(),
    chunk: new Set(),
    error: new Set(),
    trackEnded: new Set(),
  };

  private stream: MediaStream | null = null;
  private ownsStream = false;
  private audioContext: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletBlobUrl: string | null = null;
  private silentGainNode: GainNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;

  private scratchTime: AnalyserFloatBuffer | null = null;
  private scratchFreq: AnalyserByteBuffer | null = null;

  private rafId: number | null = null;
  private pollIntervalId: ReturnType<typeof setInterval> | null = null;

  private pcmChannelChunks: Float32Array[][] = [];
  private encodedChunks: Blob[] = [];
  private mediaRecorderStopPromise: Promise<void> | null = null;
  private resolveMediaRecorderStop: (() => void) | null = null;
  private activeMimeType = 'audio/wav';
  private activeSampleRate = DEFAULT_WAV_SAMPLE_RATE;
  private activeChannelCount: 1 | 2 = DEFAULT_CHANNEL_COUNT;

  private accumulatedDurationMs = 0;
  private segmentStartTimeMs: number | null = null;

  private peakObserved = 0;
  private rmsSum = 0;
  private rmsCount = 0;
  private speechDetected = false;

  private cancelRequestedDuringStart = false;
  private sessionSeq = 0;
  private trackEndedHandlers: Array<{
    track: MediaStreamTrack;
    handler: () => void;
  }> = [];

  constructor(options: AudioRecorderOptions = {}) {
    this.baseOptions = { ...options };
    this.activeOptions = { ...options };
  }

  getState(): RecorderState {
    return this.state;
  }

  getDurationMs(): number {
    if (this.segmentStartTimeMs !== null) {
      return (
        this.accumulatedDurationMs + (performance.now() - this.segmentStartTimeMs)
      );
    }
    return this.accumulatedDurationMs;
  }

  /**
   * Registers an event listener and returns an unsubscribe function.
   */
  on<K extends keyof AudioRecorderEventMap>(
    event: K,
    listener: AudioRecorderEventMap[K],
  ): () => void {
    const set = this.listeners[event] as Set<AudioRecorderEventMap[K]>;
    set.add(listener);
    return () => this.off(event, listener);
  }

  off<K extends keyof AudioRecorderEventMap>(
    event: K,
    listener: AudioRecorderEventMap[K],
  ): void {
    const set = this.listeners[event] as Set<AudioRecorderEventMap[K]>;
    set.delete(listener);
  }

  /**
   * Samples the current WebAudio `AnalyserNode` for waveform levels.
   */
  getWaveformData(barCount?: number): WaveformLevel {
    const targetBars =
      barCount ?? this.activeOptions.waveformBars ?? DEFAULT_WAVEFORM_BARS;
    const threshold =
      this.activeOptions.silenceThreshold ?? DEFAULT_SILENCE_THRESHOLD;
    const durationMs = this.getDurationMs();
    const timestamp = performance.now();

    if (!this.analyserNode) {
      return {
        rms: 0,
        peak: 0,
        dbfs: -100,
        bars: new Array<number>(Math.max(1, Math.floor(targetBars))).fill(0),
        isSpeaking: false,
        durationMs,
        timestamp,
      };
    }

    const metrics = computeWaveformFromAnalyser(
      this.analyserNode,
      targetBars,
      this.scratchTime ?? undefined,
      this.scratchFreq ?? undefined,
    );

    const isSpeaking =
      this.state === 'recording' && metrics.rms >= threshold;

    if (this.state === 'recording') {
      if (metrics.peak > this.peakObserved) {
        this.peakObserved = metrics.peak;
      }
      this.rmsSum += metrics.rms;
      this.rmsCount += 1;
      if (isSpeaking) {
        this.speechDetected = true;
      }
    }

    return {
      ...metrics,
      isSpeaking,
      durationMs,
      timestamp,
    };
  }

  /**
   * Requests microphone access (unless `stream` is provided), initializes WebAudio analysis,
   * and starts recording in the configured format (`'wav'` or `'webm'`).
   */
  async start(overrideOptions?: Partial<AudioRecorderOptions>): Promise<void> {
    if (this.state !== 'idle' && this.state !== 'error') {
      throw new AudioRecorderError(
        'INVALID_STATE',
        `Cannot start recorder while in '${this.state}' state.`,
      );
    }

    this.activeOptions = { ...this.baseOptions, ...overrideOptions };
    if (
      this.activeOptions.sampleRate !== undefined &&
      (!Number.isFinite(this.activeOptions.sampleRate) || this.activeOptions.sampleRate <= 0)
    ) {
      throw new AudioRecorderError(
        'INVALID_STATE',
        `Invalid sampleRate: ${this.activeOptions.sampleRate}. Must be a positive finite number.`,
      );
    }

    this.sessionSeq += 1;
    const currentSession = this.sessionSeq;
    this.resetSessionCounters();
    this.cancelRequestedDuringStart = false;
    this.setState('starting');

    const format = this.activeOptions.format ?? 'wav';
    const requestedChannels = this.activeOptions.channelCount ?? DEFAULT_CHANNEL_COUNT;
    const targetSampleRate =
      this.activeOptions.sampleRate ??
      (format === 'wav' ? DEFAULT_WAV_SAMPLE_RATE : undefined);

    if (format === 'webm' && typeof MediaRecorder === 'undefined') {
      const err = new AudioRecorderError(
        'UNSUPPORTED',
        'MediaRecorder is not supported in this environment.',
      );
      this.failWith(err);
      throw err;
    }

    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) {
      const err = new AudioRecorderError(
        'UNSUPPORTED',
        'WebAudio AudioContext is not supported in this environment.',
      );
      this.failWith(err);
      throw err;
    }

    try {
      const stream = await this.acquireStream(
        requestedChannels,
        targetSampleRate,
      );

      if (this.cancelRequestedDuringStart) {
        this.stopTracksIfOwned(stream, !this.activeOptions.stream);
        this.setState('idle');
        throw new AudioRecorderError(
          'ABORTED',
          'Recording was cancelled before initialization completed.',
        );
      }

      this.stream = stream;
      this.ownsStream = !this.activeOptions.stream;

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        throw new AudioRecorderError(
          'DEVICE_NOT_FOUND',
          'Acquired MediaStream contains no audio tracks.',
        );
      }
      this.attachTrackEndedListeners(audioTracks);

      const audioContext = this.createAudioContext(AudioCtx, targetSampleRate);
      this.audioContext = audioContext;
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }

      if (this.cancelRequestedDuringStart) {
        await this.cleanup();
        this.setState('idle');
        throw new AudioRecorderError(
          'ABORTED',
          'Recording was cancelled during audio context setup.',
        );
      }

      const sourceNode = audioContext.createMediaStreamSource(stream);
      this.sourceNode = sourceNode;

      const analyserNode = audioContext.createAnalyser();
      const fftSize = this.activeOptions.fftSize ?? DEFAULT_FFT_SIZE;
      if (!isValidFftSize(fftSize)) {
        throw new AudioRecorderError(
          'INVALID_STATE',
          `fftSize must be a power of 2 between 32 and 32768 (received ${fftSize}).`,
        );
      }
      analyserNode.fftSize = fftSize;
      analyserNode.smoothingTimeConstant = clamp01(
        this.activeOptions.smoothingTimeConstant ?? DEFAULT_SMOOTHING,
      );
      this.analyserNode = analyserNode;
      this.scratchTime = new Float32Array(analyserNode.fftSize);
      this.scratchFreq = new Uint8Array(analyserNode.frequencyBinCount);

      sourceNode.connect(analyserNode);

      this.activeChannelCount = requestedChannels === 2 ? 2 : 1;
      this.activeSampleRate = targetSampleRate ?? audioContext.sampleRate;

      if (format === 'wav') {
        this.activeMimeType = 'audio/wav';
        await this.setupWavCapture(audioContext, sourceNode, this.activeChannelCount);
      } else {
        this.setupWebmCapture(stream);
      }

      if (this.cancelRequestedDuringStart) {
        await this.cleanup();
        this.setState('idle');
        throw new AudioRecorderError(
          'ABORTED',
          'Recording was cancelled before start.',
        );
      }

      this.segmentStartTimeMs = performance.now();
      this.setState('recording');
      this.startLevelMonitor();
    } catch (error) {
      const mapped = mapMediaError(error);
      await this.cleanup(currentSession);
      if (this.cancelRequestedDuringStart) {
        this.setState('idle');
        throw new AudioRecorderError(
          'ABORTED',
          'Recording was cancelled before initialization completed.',
          error,
        );
      }
      this.failWith(mapped);
      throw mapped;
    }
  }

  /**
   * Pauses audio capture and freezes elapsed recording duration.
   */
  pause(): void {
    if (this.state !== 'recording') {
      throw new AudioRecorderError(
        'INVALID_STATE',
        `Cannot pause recorder while in '${this.state}' state.`,
      );
    }

    if (this.segmentStartTimeMs !== null) {
      this.accumulatedDurationMs += performance.now() - this.segmentStartTimeMs;
      this.segmentStartTimeMs = null;
    }

    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: 'pause' });
    }
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.pause();
    }

    this.stopLevelMonitor();
    this.setState('paused');
  }

  /**
   * Resumes a paused recording.
   */
  resume(): void {
    if (this.state !== 'paused') {
      throw new AudioRecorderError(
        'INVALID_STATE',
        `Cannot resume recorder while in '${this.state}' state.`,
      );
    }

    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: 'resume' });
    }
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      this.mediaRecorder.resume();
    }

    this.segmentStartTimeMs = performance.now();
    this.setState('recording');
    this.startLevelMonitor();
  }

  /**
   * Stops recording, finalizes encoding, releases microphone resources, and returns the encoded result.
   */
  async stop(): Promise<AudioRecordingResult> {
    if (this.state !== 'recording' && this.state !== 'paused') {
      throw new AudioRecorderError(
        'INVALID_STATE',
        `Cannot stop recorder while in '${this.state}' state.`,
      );
    }

    this.setState('stopping');
    this.stopLevelMonitor();

    if (this.segmentStartTimeMs !== null) {
      this.accumulatedDurationMs += performance.now() - this.segmentStartTimeMs;
      this.segmentStartTimeMs = null;
    }
    const durationMs = Math.max(0, Math.round(this.accumulatedDurationMs));
    const format = this.activeOptions.format ?? 'wav';

    try {
      let blob: Blob;
      let mimeType: string;
      let sampleRate: number;
      let channelCount: number;

      if (format === 'wav') {
        await this.flushWorklet();
        const contextSampleRate =
          this.audioContext?.sampleRate ?? this.activeSampleRate;
        const targetSampleRate =
          this.activeOptions.sampleRate ?? DEFAULT_WAV_SAMPLE_RATE;
        const mergedChannels = this.pcmChannelChunks.map((chunks) =>
          mergeFloat32Chunks(chunks),
        );
        const processedChannels = mergedChannels.map((ch) =>
          resamplePcm(ch, contextSampleRate, targetSampleRate),
        );
        const finalChannels =
          processedChannels.length > 0
            ? processedChannels
            : [new Float32Array(0)];

        if (this.peakObserved === 0 && finalChannels.some((ch) => ch.length > 0)) {
          const monoPreview =
            finalChannels.length === 1
              ? finalChannels[0]!
              : mixToMono(finalChannels);
          const stats = computeWaveformFromTimeDomain(
            monoPreview,
            this.activeOptions.waveformBars ?? DEFAULT_WAVEFORM_BARS,
          );
          this.peakObserved = stats.peak;
          this.rmsSum += stats.rms;
          this.rmsCount += 1;
          if (
            stats.rms >=
            (this.activeOptions.silenceThreshold ?? DEFAULT_SILENCE_THRESHOLD)
          ) {
            this.speechDetected = true;
          }
        }

        blob = encodeWav(finalChannels, targetSampleRate);
        mimeType = 'audio/wav';
        sampleRate = targetSampleRate;
        channelCount = finalChannels.length;
      } else {
        await this.stopMediaRecorder();
        mimeType =
          this.encodedChunks.find((c) => c.type)?.type ||
          this.activeMimeType ||
          'audio/webm';
        blob = new Blob(this.encodedChunks, { type: mimeType });
        sampleRate = this.activeSampleRate;
        channelCount = this.activeChannelCount;
      }

      const result: AudioRecordingResult = {
        blob,
        format,
        mimeType,
        durationMs,
        sampleRate,
        channelCount,
        byteLength: blob.size,
        peakLevel: clamp01(this.peakObserved),
        averageRms:
          this.rmsCount > 0 ? clamp01(this.rmsSum / this.rmsCount) : 0,
        hasSpeech: this.speechDetected,
      };

      await this.cleanup();
      this.setState('idle');
      return result;
    } catch (error) {
      const mapped = mapMediaError(error);
      await this.cleanup();
      this.failWith(mapped);
      throw mapped;
    }
  }

  /**
   * Cancels an active or pending recording and discards all buffered audio.
   */
  async cancel(): Promise<void> {
    if (this.state === 'idle' || this.state === 'stopping') {
      return;
    }
    if (this.state === 'starting') {
      this.cancelRequestedDuringStart = true;
      return;
    }

    this.stopLevelMonitor();
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        await this.stopMediaRecorder();
      } catch {
        // Ignore recorder stop errors during cancellation.
      }
    }

    await this.cleanup();
    this.resetSessionCounters();
    this.setState('idle');
  }

  /**
   * Releases all resources and clears registered event listeners.
   */
  async dispose(): Promise<void> {
    await this.cancel();
    (Object.keys(this.listeners) as Array<keyof AudioRecorderEventMap>).forEach(
      (key) => {
        this.listeners[key].clear();
      },
    );
  }

  private async acquireStream(
    channelCount: number,
    sampleRate?: number,
  ): Promise<MediaStream> {
    if (this.activeOptions.stream) {
      return this.activeOptions.stream;
    }
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.mediaDevices?.getUserMedia !== 'function'
    ) {
      throw new AudioRecorderError(
        'UNSUPPORTED',
        'navigator.mediaDevices.getUserMedia is not available.',
      );
    }

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: this.activeOptions.echoCancellation ?? true,
      noiseSuppression: this.activeOptions.noiseSuppression ?? true,
      autoGainControl: this.activeOptions.autoGainControl ?? true,
      channelCount,
      ...(sampleRate ? { sampleRate } : {}),
      ...(this.activeOptions.deviceId &&
      this.activeOptions.deviceId !== 'default'
        ? { deviceId: { exact: this.activeOptions.deviceId } }
        : {}),
      ...this.activeOptions.audioConstraints,
    };

    return navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
      video: false,
    });
  }

  private createAudioContext(
    AudioCtx: typeof AudioContext,
    sampleRate?: number,
  ): AudioContext {
    if (sampleRate) {
      try {
        return new AudioCtx({ sampleRate });
      } catch {
        // Hardware/driver may reject non-native sample rates; fall back and resample on stop.
      }
    }
    return new AudioCtx();
  }

  private async setupWavCapture(
    audioContext: AudioContext,
    sourceNode: MediaStreamAudioSourceNode,
    channelCount: 1 | 2,
  ): Promise<void> {
    this.pcmChannelChunks = Array.from({ length: channelCount }, () => []);

    const silentGain = audioContext.createGain();
    silentGain.gain.value = 0;
    silentGain.connect(audioContext.destination);
    this.silentGainNode = silentGain;

    if (
      typeof AudioWorkletNode !== 'undefined' &&
      audioContext.audioWorklet &&
      typeof URL?.createObjectURL === 'function'
    ) {
      try {
        const workletBlob = new Blob([WORKLET_PROCESSOR_SOURCE], {
          type: 'application/javascript',
        });
        const workletUrl = URL.createObjectURL(workletBlob);
        this.workletBlobUrl = workletUrl;
        await audioContext.audioWorklet.addModule(workletUrl);

        const workletNode = new AudioWorkletNode(
          audioContext,
          'open-flow-pcm-capture',
          {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [channelCount],
            processorOptions: {
              channelCount,
              batchFrames: WORKLET_BATCH_FRAMES,
            },
          },
        );
        workletNode.port.onmessage = (event: MessageEvent) => {
          const payload = event.data as
            | { type?: string; channels?: Float32Array[] }
            | undefined;
          if (payload?.type === 'samples' && Array.isArray(payload.channels)) {
            this.pushPcmChannels(payload.channels);
          }
        };
        sourceNode.connect(workletNode);
        workletNode.connect(silentGain);
        this.workletNode = workletNode;
        return;
      } catch {
        // Fall back to ScriptProcessorNode when AudioWorklet or blob URLs are blocked.
        if (this.workletBlobUrl) {
          URL.revokeObjectURL(this.workletBlobUrl);
          this.workletBlobUrl = null;
        }
      }
    }

    const bufferSize = 4096;
    const processor = audioContext.createScriptProcessor(
      bufferSize,
      channelCount,
      channelCount,
    );
    processor.onaudioprocess = (event: AudioProcessingEvent) => {
      if (this.state !== 'recording') return;
      const channels: Float32Array[] = [];
      for (let c = 0; c < channelCount; c++) {
        const inputChannel =
          c < event.inputBuffer.numberOfChannels
            ? event.inputBuffer.getChannelData(c)
            : event.inputBuffer.getChannelData(0);
        channels.push(new Float32Array(inputChannel));
      }
      this.pushPcmChannels(channels);
    };
    sourceNode.connect(processor);
    processor.connect(silentGain);
    this.processorNode = processor;
  }

  private pushPcmChannels(channels: Float32Array[]): void {
    for (let c = 0; c < this.pcmChannelChunks.length; c++) {
      const channelData = channels[c] ?? channels[0];
      if (channelData && channelData.length > 0) {
        this.pcmChannelChunks[c]!.push(channelData);
      }
    }
  }

  private async flushWorklet(): Promise<void> {
    const worklet = this.workletNode;
    if (!worklet) return;
    await new Promise<void>((resolve) => {
      const prevHandler = worklet.port.onmessage;
      const timeoutId = setTimeout(() => {
        worklet.port.onmessage = prevHandler;
        resolve();
      }, 250);

      worklet.port.onmessage = (event: MessageEvent) => {
        const payload = event.data as
          | { type?: string; channels?: Float32Array[] }
          | undefined;
        if (payload?.type === 'samples' && Array.isArray(payload.channels)) {
          this.pushPcmChannels(payload.channels);
        } else if (payload?.type === 'flushed') {
          clearTimeout(timeoutId);
          worklet.port.onmessage = prevHandler;
          resolve();
        }
      };
      worklet.port.postMessage({ type: 'flush' });
    });
  }

  private setupWebmCapture(stream: MediaStream): void {
    const mimeType = selectSupportedMimeType(this.activeOptions.mimeType);
    this.activeMimeType = mimeType || 'audio/webm';

    const recorderOptions: MediaRecorderOptions = {};
    if (mimeType) {
      recorderOptions.mimeType = mimeType;
    }
    if (
      typeof this.activeOptions.audioBitsPerSecond === 'number' &&
      this.activeOptions.audioBitsPerSecond > 0
    ) {
      recorderOptions.audioBitsPerSecond = this.activeOptions.audioBitsPerSecond;
    }

    const recorder = new MediaRecorder(stream, recorderOptions);
    this.encodedChunks = [];

    this.mediaRecorderStopPromise = new Promise<void>((resolve) => {
      this.resolveMediaRecorderStop = resolve;
    });

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.encodedChunks.push(event.data);
        this.emitChunk(event.data);
      }
    };

    recorder.onerror = (event: Event) => {
      const errEvent = event as Event & { error?: unknown };
      const err = mapMediaError(
        errEvent.error ?? new Error('MediaRecorder encountered an error.'),
      );
      this.failWith(err);
      this.resolveMediaRecorderStop?.();
      this.resolveMediaRecorderStop = null;
    };

    recorder.onstop = () => {
      this.resolveMediaRecorderStop?.();
      this.resolveMediaRecorderStop = null;
    };

    if (recorder.mimeType) {
      this.activeMimeType = recorder.mimeType;
    }

    const timeslice =
      this.activeOptions.timesliceMs ?? DEFAULT_TIMESLICE_MS;
    if (typeof timeslice === 'number' && Number.isFinite(timeslice) && timeslice > 0) {
      recorder.start(timeslice);
    } else {
      recorder.start();
    }
    this.mediaRecorder = recorder;
  }

  private async stopMediaRecorder(): Promise<void> {
    const recorder = this.mediaRecorder;
    if (!recorder || recorder.state === 'inactive') {
      return;
    }
    const stopPromise = this.mediaRecorderStopPromise;
    recorder.stop();
    if (stopPromise) {
      await Promise.race([
        stopPromise,
        new Promise<void>((resolve) => {
          setTimeout(resolve, 2000);
        }),
      ]);
    }
  }

  private startLevelMonitor(): void {
    this.stopLevelMonitor();
    const fixedInterval = this.activeOptions.levelPollIntervalMs;

    if (
      typeof fixedInterval === 'number' &&
      fixedInterval > 0
    ) {
      this.pollIntervalId = setInterval(() => {
        if (this.state !== 'recording') return;
        this.emitLevel(this.getWaveformData());
      }, fixedInterval);
      return;
    }

    if (typeof requestAnimationFrame === 'function') {
      const tick = () => {
        if (this.state !== 'recording') return;
        this.emitLevel(this.getWaveformData());
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
      return;
    }

    this.pollIntervalId = setInterval(() => {
      if (this.state !== 'recording') return;
      this.emitLevel(this.getWaveformData());
    }, DEFAULT_FALLBACK_POLL_MS);
  }

  private stopLevelMonitor(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.pollIntervalId !== null) {
      clearInterval(this.pollIntervalId);
      this.pollIntervalId = null;
    }
  }

  private attachTrackEndedListeners(tracks: MediaStreamTrack[]): void {
    this.detachTrackEndedListeners();
    const boundSession = this.sessionSeq;
    for (const track of tracks) {
      const handler = () => {
        if (
          this.sessionSeq === boundSession &&
          (this.state === 'recording' || this.state === 'paused')
        ) {
          this.stopLevelMonitor();
          this.emitTrackEnded();
          void this.cleanup(boundSession).finally(() => {
            if (this.sessionSeq === boundSession) {
              this.failWith(
                new AudioRecorderError(
                  'TRACK_ENDED',
                  'Audio input track ended unexpectedly.',
                ),
              );
            }
          });
        }
      };
      track.addEventListener('ended', handler);
      this.trackEndedHandlers.push({ track, handler });
    }
  }

  private detachTrackEndedListeners(): void {
    for (const { track, handler } of this.trackEndedHandlers) {
      track.removeEventListener('ended', handler);
    }
    this.trackEndedHandlers = [];
  }

  private stopTracksIfOwned(stream: MediaStream, shouldStop: boolean): void {
    if (!shouldStop) return;
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore errors stopping tracks.
      }
    }
  }

  private async cleanup(expectedSessionSeq?: number): Promise<void> {
    if (expectedSessionSeq !== undefined && expectedSessionSeq !== this.sessionSeq) {
      return;
    }
    this.stopLevelMonitor();
    this.detachTrackEndedListeners();

    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      this.workletNode = null;
    }

    if (this.workletBlobUrl) {
      URL.revokeObjectURL(this.workletBlobUrl);
      this.workletBlobUrl = null;
    }

    if (this.processorNode) {
      try {
        this.processorNode.onaudioprocess = null;
        this.processorNode.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      this.processorNode = null;
    }

    if (this.analyserNode) {
      try {
        this.analyserNode.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      this.analyserNode = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      this.sourceNode = null;
    }

    if (this.silentGainNode) {
      try {
        this.silentGainNode.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      this.silentGainNode = null;
    }

    this.mediaRecorder = null;
    this.mediaRecorderStopPromise = null;
    this.resolveMediaRecorderStop = null;
    this.scratchTime = null;
    this.scratchFreq = null;

    if (this.stream) {
      const shouldStop =
        this.ownsStream || Boolean(this.activeOptions.stopProvidedStream);
      this.stopTracksIfOwned(this.stream, shouldStop);
      this.stream = null;
      this.ownsStream = false;
    }

    if (this.audioContext) {
      const ctx = this.audioContext;
      this.audioContext = null;
      if (ctx.state !== 'closed') {
        await ctx.close().catch(() => undefined);
      }
    }
  }

  private resetSessionCounters(): void {
    this.pcmChannelChunks = [];
    this.encodedChunks = [];
    this.accumulatedDurationMs = 0;
    this.segmentStartTimeMs = null;
    this.peakObserved = 0;
    this.rmsSum = 0;
    this.rmsCount = 0;
    this.speechDetected = false;
  }

  private setState(next: RecorderState): void {
    if (this.state === next) return;
    this.state = next;
    this.activeOptions.onStateChange?.(next);
    for (const listener of this.listeners.stateChange) {
      listener(next);
    }
  }

  private emitLevel(level: WaveformLevel): void {
    this.activeOptions.onLevel?.(level);
    for (const listener of this.listeners.level) {
      listener(level);
    }
  }

  private emitChunk(chunk: Blob): void {
    this.activeOptions.onChunk?.(chunk);
    for (const listener of this.listeners.chunk) {
      listener(chunk);
    }
  }

  private emitTrackEnded(): void {
    this.activeOptions.onTrackEnded?.();
    for (const listener of this.listeners.trackEnded) {
      listener();
    }
  }

  private failWith(error: AudioRecorderError): void {
    this.setState('error');
    this.activeOptions.onError?.(error);
    for (const listener of this.listeners.error) {
      listener(error);
    }
  }
}

export function createAudioRecorder(
  options?: AudioRecorderOptions,
): AudioRecorder {
  return new AudioRecorder(options);
}
