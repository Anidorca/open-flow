import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  buildStructuredPromptTemplate,
  buildTransformLlmMessages,
  extractInlineKeywords,
  formatContextSummary,
  formatNoteMarkdown,
  mergeKeywords,
  normalizeTransformText,
  parseKeywords,
  parseStructuredPromptSections,
  slugifyTitle,
  type DeliveryOutcome,
  type NoteBotDeliveryConfig,
  type NoteBotDeliveryMode,
  type StructuredPromptSections,
  type T3DeliveryConfig,
  type T3DeliveryMode,
  type TransformAppContext,
  type TransformPreset,
  type TransformProvider,
  type TransformRequest,
  type TransformResult,
} from '../shared/transformer';
import type {
  ActiveAppContext,
  Settings as SharedSettings,
  T3NotePayload,
  T3NoteSendResult,
} from '../shared/types';
import type { AppSettings } from './store';
import { cleanupTranscript, type DictionaryEntry } from './transcriber';

// ---------------------------------------------------------------------------
// Types & Errors
// ---------------------------------------------------------------------------

export type TransformerErrorCode =
  | 'EMPTY_TRANSCRIPT'
  | 'MISSING_API_KEY'
  | 'PROVIDER_ERROR'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'
  | 'DELIVERY_FAILED'
  | 'ABORTED';

export class TransformerError extends Error {
  public readonly code: TransformerErrorCode;
  public readonly provider?: Exclude<TransformProvider, 'auto'>;
  public readonly statusCode?: number;
  public readonly retryable: boolean;

  constructor(
    code: TransformerErrorCode,
    message: string,
    options?: {
      provider?: Exclude<TransformProvider, 'auto'>;
      statusCode?: number;
      retryable?: boolean;
      cause?: unknown;
    },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'TransformerError';
    this.code = code;
    this.provider = options?.provider;
    this.statusCode = options?.statusCode;
    this.retryable = options?.retryable ?? false;
  }
}

export type CommandRunner = (
  command: string,
  args: string[],
  options: { timeoutMs: number; stdin?: string; signal?: AbortSignal },
) => Promise<{ stdout: string; stderr: string }>;

export interface TransformerConfig {
  provider?: TransformProvider;
  allowFallback?: boolean;

  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;

  anthropicApiKey?: string;
  anthropicBaseUrl?: string;
  anthropicModel?: string;

  groqApiKey?: string;
  groqBaseUrl?: string;
  groqModel?: string;

  ollamaBaseUrl?: string;
  ollamaModel?: string;

  customEndpointUrl?: string;
  customApiKey?: string;
  customModel?: string;

  defaultPreset?: TransformPreset;
  defaultT3?: T3DeliveryConfig;
  defaultNoteBot?: NoteBotDeliveryConfig;

  dictionary?: DictionaryEntry[];
  timeoutMs?: number;
  maxRetries?: number;

  fetchFn?: typeof fetch;
  runCommandFn?: CommandRunner;
  writeClipboardFn?: (text: string) => Promise<void> | void;
  nowFn?: () => number;
}

export interface TransformerCapabilities {
  openaiConfigured: boolean;
  anthropicConfigured: boolean;
  groqConfigured: boolean;
  ollamaConfigured: boolean;
  customConfigured: boolean;
  heuristicAvailable: boolean;
  effectiveProvider: Exclude<TransformProvider, 'auto'>;
}

type ResolvedLlmProvider = Exclude<TransformProvider, 'auto' | 'heuristic'>;

interface ResolvedLlmTarget {
  provider: ResolvedLlmProvider;
  apiKey?: string;
  baseUrl: string;
  model: string;
}

const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_ANTHROPIC_BASE_URL = 'https://api.anthropic.com/v1';
const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_ANTHROPIC_MODEL = 'claude-3-5-haiku-latest';
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_OLLAMA_MODEL = 'llama3.2';

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 1;
const MAX_RETRY_DELAY_MS = 5_000;

// ---------------------------------------------------------------------------
// Internal Helpers
// ---------------------------------------------------------------------------

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function isValidHttpUrl(value: string | undefined): value is string {
  if (!value?.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function stripOuterMarkdownFence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:markdown|md|text)?\r?\n([\s\S]*?)\r?\n```$/i);
  return match ? match[1].trim() : trimmed;
}

function createTimeoutController(
  timeoutMs: number,
  externalSignal?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = (): void => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  if (signal?.aborted) {
    throw new TransformerError('ABORTED', 'Operation aborted', { cause: signal.reason });
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new TransformerError('ABORTED', 'Operation aborted', { cause: signal?.reason }));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
  }
  const timestamp = Date.parse(headerValue);
  if (Number.isFinite(timestamp)) {
    return Math.max(0, Math.min(timestamp - Date.now(), MAX_RETRY_DELAY_MS));
  }
  return null;
}

const defaultCommandRunner: CommandRunner = (command, args, options) =>
  new Promise((resolve, reject) => {
    const child = execFile(
      command,
      args,
      {
        timeout: options.timeoutMs,
        maxBuffer: 4 * 1024 * 1024,
        signal: options.signal,
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = stderr?.trim() || error.message;
          reject(new Error(detail, { cause: error }));
          return;
        }
        resolve({ stdout: stdout ?? '', stderr: stderr ?? '' });
      },
    );

    if (options.stdin !== undefined) {
      child.stdin?.end(options.stdin);
    }
  });

async function writeTextToClipboardDefault(text: string): Promise<void> {
  try {
    const electronMod = (await import('electron')) as {
      clipboard?: { writeText: (value: string) => void | Promise<void> };
      default?: { clipboard?: { writeText: (value: string) => void | Promise<void> } };
    };
    const clip = electronMod.clipboard ?? electronMod.default?.clipboard;
    if (clip && typeof clip.writeText === 'function') {
      await clip.writeText(text);
      return;
    }
  } catch {
    // Fallback below when outside Electron runtime.
  }

  if (process.platform === 'darwin') {
    await defaultCommandRunner('/usr/bin/pbcopy', [], {
      timeoutMs: 3000,
      stdin: text,
    });
    return;
  }

  throw new Error('Clipboard is unavailable in this environment.');
}

async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await fsp.mkdir(dir, { recursive: true });
  const tempPath = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    await fsp.writeFile(tempPath, content, 'utf8');
    await fsp.rename(tempPath, filePath);
  } catch (err) {
    await fsp.unlink(tempPath).catch(() => undefined);
    throw err;
  }
}

function mergeT3Config(
  defaults?: T3DeliveryConfig,
  override?: T3DeliveryConfig,
): T3DeliveryConfig | null {
  if (!defaults && !override) return null;
  const merged: T3DeliveryConfig = {
    ...defaults,
    ...override,
    headers:
      defaults?.headers || override?.headers
        ? { ...defaults?.headers, ...override?.headers }
        : undefined,
    extraArgs: override?.extraArgs ?? defaults?.extraArgs,
  };
  const explicitlyEnabled = merged.enabled;
  const hasOverrideTarget = Boolean(
    override?.threadId?.trim() ||
      override?.project?.trim() ||
      override?.endpointUrl?.trim() ||
      override?.mode,
  );
  if (explicitlyEnabled === false) return null;
  if (explicitlyEnabled !== true && !hasOverrideTarget) return null;
  return merged;
}

function mergeNoteBotConfig(
  defaults?: NoteBotDeliveryConfig,
  override?: NoteBotDeliveryConfig,
): NoteBotDeliveryConfig | null {
  if (!defaults && !override) return null;
  const merged: NoteBotDeliveryConfig = {
    ...defaults,
    ...override,
    headers:
      defaults?.headers || override?.headers
        ? { ...defaults?.headers, ...override?.headers }
        : undefined,
    tags: mergeKeywords(defaults?.tags, override?.tags),
  };
  const explicitlyEnabled = merged.enabled;
  const hasOverrideTarget = Boolean(
    override?.outputDir?.trim() ||
      override?.filePath?.trim() ||
      override?.webhookUrl?.trim() ||
      override?.mode,
  );
  if (explicitlyEnabled === false) return null;
  if (explicitlyEnabled !== true && !hasOverrideTarget) return null;
  return merged;
}

// ---------------------------------------------------------------------------
// PromptTransformer Engine
// ---------------------------------------------------------------------------

/**
 * Main-process Transform & Prompt Engine.
 *
 * Takes a raw voice transcript + user keywords, cleans spoken artifacts, polishes
 * the content into a structured prompt (using configured LLMs or deterministic offline
 * rules), and optionally sends/saves the output to T3 and/or a note-taking bot.
 */
export class PromptTransformer {
  private config: TransformerConfig;
  private readonly fetchFn: typeof fetch;
  private readonly runCommandFn: CommandRunner;
  private readonly writeClipboardFn: (text: string) => Promise<void> | void;
  private readonly nowFn: () => number;

  constructor(config: TransformerConfig = {}) {
    this.config = { ...config };
    this.fetchFn = config.fetchFn ?? globalThis.fetch;
    this.runCommandFn = config.runCommandFn ?? defaultCommandRunner;
    this.writeClipboardFn = config.writeClipboardFn ?? writeTextToClipboardDefault;
    this.nowFn = config.nowFn ?? (() => Date.now());
  }

  public updateConfig(patch: Partial<TransformerConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  public getConfig(): Readonly<TransformerConfig> {
    return { ...this.config };
  }

  public getCapabilities(): TransformerCapabilities {
    const openaiConfigured = Boolean(this.config.openaiApiKey?.trim());
    const anthropicConfigured = Boolean(this.config.anthropicApiKey?.trim());
    const groqConfigured = Boolean(this.config.groqApiKey?.trim());
    const ollamaConfigured = isValidHttpUrl(this.config.ollamaBaseUrl);
    const customConfigured = isValidHttpUrl(this.config.customEndpointUrl);

    const chain = this.buildProviderChain(this.config.provider ?? 'auto');
    const effectiveProvider: Exclude<TransformProvider, 'auto'> =
      chain[0]?.provider ?? 'heuristic';

    return {
      openaiConfigured,
      anthropicConfigured,
      groqConfigured,
      ollamaConfigured,
      customConfigured,
      heuristicAvailable: true,
      effectiveProvider,
    };
  }

  /**
   * Transform a voice transcript and user keywords into a polished structured prompt,
   * then optionally deliver it to T3 and/or a note-taking bot.
   */
  public async transform(
    request: TransformRequest,
    options: { signal?: AbortSignal } = {},
  ): Promise<TransformResult> {
    const startedAt = this.nowFn();
    const rawTranscript = typeof request.transcript === 'string' ? request.transcript : '';
    if (!rawTranscript.trim()) {
      throw new TransformerError('EMPTY_TRANSCRIPT', 'Voice transcript is empty.');
    }

    if (options.signal?.aborted) {
      throw new TransformerError('ABORTED', 'Transform operation aborted.', {
        cause: options.signal.reason,
      });
    }

    const preset: TransformPreset = request.preset ?? this.config.defaultPreset ?? 'structured-prompt';
    const extractInline = request.extractInlineHashtags ?? true;
    const inline = extractInline
      ? extractInlineKeywords(rawTranscript)
      : { cleanedTranscript: normalizeTransformText(rawTranscript), keywords: [] };

    const keywords = mergeKeywords(request.keywords, inline.keywords);

    // Combine persisted dictionary entries with user keywords so exact keyword spellings
    // and casing (e.g., "PostgreSQL", "T3", "OpenFlow") are preserved during rule cleanup.
    const keywordDictionary: DictionaryEntry[] = keywords.map((kw) => ({
      phrase: kw,
      caseSensitive: false,
      wholeWord: true,
      enabled: true,
    }));
    const cleanupResult = cleanupTranscript(inline.cleanedTranscript, {
      removeFillers: request.removeFillers ?? true,
      fixPunctuation: true,
      autoCapitalization: true,
      smartFormatting: true,
      dictionary: [...(this.config.dictionary ?? []), ...keywordDictionary],
    });

    const cleanedTranscript = cleanupResult.text || inline.cleanedTranscript;
    const requestedProvider = request.provider ?? this.config.provider ?? 'auto';
    const allowFallback = request.allowFallback ?? this.config.allowFallback ?? true;
    const warnings: string[] = [];

    const providerChain = this.buildProviderChain(requestedProvider, {
      apiKey: request.apiKey,
      baseUrl: request.baseUrl,
      model: request.model,
    });

    let structuredPrompt = '';
    let sections: StructuredPromptSections | null = null;
    let providerUsed: Exclude<TransformProvider, 'auto'> = 'heuristic';
    let modelUsed = 'rule-based-v1';
    let fallbackUsed = false;

    if (requestedProvider !== 'heuristic' && providerChain.length === 0 && !allowFallback) {
      throw new TransformerError(
        'MISSING_API_KEY',
        `Requested transform provider "${requestedProvider}" is not configured.`,
        { provider: requestedProvider === 'auto' ? undefined : requestedProvider },
      );
    }

    if (requestedProvider !== 'heuristic' && providerChain.length > 0) {
      let lastError: unknown;
      for (const target of providerChain) {
        try {
          const llmText = await this.runLlmTransform(target, {
            cleanedTranscript,
            keywords,
            preset,
            title: request.title,
            context: request.context,
            customInstructions: request.customInstructions,
            writingStyle: request.writingStyle,
            language: request.language,
            signal: options.signal,
          });
          structuredPrompt = stripOuterMarkdownFence(llmText);
          sections = parseStructuredPromptSections(structuredPrompt, {
            rawTranscript,
            keywords,
            title: request.title,
            context: formatContextSummary(request.context),
          });
          providerUsed = target.provider;
          modelUsed = target.model;
          break;
        } catch (err) {
          if (err instanceof TransformerError && err.code === 'ABORTED') {
            throw err;
          }
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          warnings.push(`Transform provider "${target.provider}" failed: ${msg}`);
          if (!allowFallback) {
            throw err;
          }
        }
      }

      if (!structuredPrompt && lastError && !allowFallback) {
        throw lastError;
      }
      if (!structuredPrompt && lastError) {
        fallbackUsed = true;
      }
    }

    if (!structuredPrompt || !sections) {
      const built = buildStructuredPromptTemplate({
        transcript: cleanedTranscript,
        keywords,
        preset,
        title: request.title,
        context: request.context,
        customInstructions: request.customInstructions,
        writingStyle: request.writingStyle,
      });
      structuredPrompt = built.prompt;
      sections = built.sections;
      providerUsed = 'heuristic';
      modelUsed = 'rule-based-v1';
    }

    const result: TransformResult = {
      rawTranscript,
      cleanedTranscript,
      keywords,
      preset,
      title: sections.title,
      structuredPrompt,
      sections,
      providerUsed,
      modelUsed,
      fallbackUsed,
      durationMs: Math.max(0, this.nowFn() - startedAt),
      warnings,
      deliveries: {},
    };

    const t3Config = mergeT3Config(this.config.defaultT3, request.t3);
    if (t3Config) {
      const outcome = await this.deliverToT3(result, t3Config, options.signal);
      result.deliveries.t3 = outcome;
      if (!outcome.success && outcome.error) {
        warnings.push(`T3 delivery failed: ${outcome.error}`);
      }
    }

    const noteConfig = mergeNoteBotConfig(this.config.defaultNoteBot, request.noteBot);
    if (noteConfig) {
      const outcome = await this.deliverToNoteBot(result, noteConfig, options.signal);
      result.deliveries.noteBot = outcome;
      if (!outcome.success && outcome.error) {
        warnings.push(`Note-taking bot delivery failed: ${outcome.error}`);
      }
    }

    if (request.throwOnDeliveryError) {
      const failed = [result.deliveries.t3, result.deliveries.noteBot].find(
        (d): d is DeliveryOutcome => Boolean(d && d.attempted && !d.success),
      );
      if (failed) {
        throw new TransformerError(
          'DELIVERY_FAILED',
          `Failed to deliver transformed prompt to ${failed.target}: ${failed.error ?? 'Unknown error'}`,
        );
      }
    }

    result.durationMs = Math.max(0, this.nowFn() - startedAt);
    return result;
  }

  /**
   * Dispatch a `T3NotePayload` (`src/shared/types.ts`) via configured T3 delivery.
   */
  public async sendT3NotePayload(
    payload: T3NotePayload,
    overrideConfig?: T3DeliveryConfig,
    signal?: AbortSignal,
  ): Promise<T3NoteSendResult> {
    const merged = mergeT3Config(this.config.defaultT3, {
      ...overrideConfig,
      enabled: overrideConfig?.enabled ?? true,
      threadId: overrideConfig?.threadId ?? payload.threadId ?? undefined,
      project: overrideConfig?.project ?? payload.project ?? undefined,
      title: overrideConfig?.title ?? payload.title,
    });

    if (!merged) {
      return {
        ok: false,
        error: 'T3 delivery is disabled.',
        sentAt: this.nowFn(),
      };
    }

    const title = payload.title?.trim() || 'Voice Note';
    const tagsLine = payload.tags && payload.tags.length > 0 ? `\n\nTags: ${payload.tags.join(', ')}` : '';
    const structuredPrompt = `# ${title}\n\n${payload.body}${tagsLine}`.trim();

    const outcome = await this.deliverToT3(
      {
        title,
        structuredPrompt,
        rawTranscript: payload.rawTranscript ?? payload.body,
        cleanedTranscript: payload.body,
        keywords: payload.tags ?? [],
        preset: 'note',
      },
      merged,
      signal,
    );

    return {
      ok: outcome.success,
      noteId: outcome.threadId ?? payload.id,
      url: outcome.location,
      error: outcome.error,
      sentAt: outcome.timestamp,
    };
  }

  /**
   * Send a transformed prompt to T3 via HTTP endpoint, `t3` CLI (`thread send` / `thread start`),
   * or clipboard fallback.
   */
  public async deliverToT3(
    result: Pick<
      TransformResult,
      'title' | 'structuredPrompt' | 'rawTranscript' | 'cleanedTranscript' | 'keywords' | 'preset'
    >,
    config: T3DeliveryConfig,
    signal?: AbortSignal,
  ): Promise<DeliveryOutcome> {
    const timestamp = this.nowFn();
    const mode = this.resolveT3Mode(config);

    try {
      if (mode === 'http') {
        const endpointUrl = config.endpointUrl?.trim();
        if (!isValidHttpUrl(endpointUrl)) {
          return {
            target: 't3',
            attempted: true,
            success: false,
            method: 'http',
            error: 'Invalid or missing T3 HTTP endpoint URL.',
            timestamp,
          };
        }

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...config.headers,
        };
        if (config.authToken?.trim()) {
          headers.Authorization = `Bearer ${config.authToken.trim()}`;
        }

        const payload = {
          source: 'open-flow',
          title: result.title,
          prompt: result.structuredPrompt,
          rawTranscript: result.rawTranscript,
          cleanedTranscript: result.cleanedTranscript,
          keywords: result.keywords,
          preset: result.preset,
          threadId: config.threadId?.trim() || undefined,
          project: config.project?.trim() || undefined,
          timestamp,
        };

        const response = await this.fetchWithTimeout(
          endpointUrl,
          {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
          },
          signal,
        );

        const responseText = await response.text().catch(() => '');
        if (!response.ok) {
          return {
            target: 't3',
            attempted: true,
            success: false,
            method: 'http',
            location: endpointUrl,
            statusCode: response.status,
            error: `T3 HTTP endpoint returned ${response.status}: ${responseText.slice(0, 240) || response.statusText}`,
            timestamp,
          };
        }

        let threadId = config.threadId?.trim() || undefined;
        try {
          const parsed = JSON.parse(responseText) as Record<string, unknown>;
          if (typeof parsed.threadId === 'string') threadId = parsed.threadId;
          else if (typeof parsed.id === 'string') threadId = parsed.id;
        } catch {
          // Non-JSON success response is acceptable.
        }

        return {
          target: 't3',
          attempted: true,
          success: true,
          method: 'http',
          location: endpointUrl,
          threadId,
          statusCode: response.status,
          responseText: responseText.slice(0, 500) || undefined,
          timestamp,
        };
      }

      if (mode === 'cli') {
        const command = config.cliCommand?.trim() || 't3';
        const threadId = config.threadId?.trim();
        const project = config.project?.trim();
        if (!threadId && !project) {
          return {
            target: 't3',
            attempted: true,
            success: false,
            method: 'cli',
            error: 'T3 CLI delivery requires either `threadId` or `project`.',
            timestamp,
          };
        }

        const args: string[] = ['thread', threadId ? 'send' : 'start', '--json'];
        if (config.baseDir?.trim()) {
          args.push('--base-dir', config.baseDir.trim());
        }
        if (!threadId) {
          const title = config.title?.trim() || result.title;
          if (title) {
            args.push('--title', title);
          }
          if (config.provider?.trim() && config.model?.trim()) {
            args.push('--provider', config.provider.trim(), '--model', config.model.trim());
          }
        }
        if (config.wait) {
          args.push('--wait');
        }
        if (config.extraArgs && config.extraArgs.length > 0) {
          args.push(...config.extraArgs);
        }
        args.push(threadId ?? project!, '-');

        const timeoutMs = Math.max(1000, this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
        const { stdout } = await this.runCommandFn(command, args, {
          timeoutMs,
          stdin: result.structuredPrompt,
          signal,
        });

        const trimmedOut = stdout.trim();
        let resolvedThreadId = threadId;
        if (!resolvedThreadId && trimmedOut) {
          try {
            const parsed = JSON.parse(trimmedOut) as Record<string, unknown>;
            if (typeof parsed.id === 'string') resolvedThreadId = parsed.id;
            else if (typeof parsed.threadId === 'string') resolvedThreadId = parsed.threadId;
            else if (
              parsed.thread &&
              typeof parsed.thread === 'object' &&
              typeof (parsed.thread as Record<string, unknown>).id === 'string'
            ) {
              resolvedThreadId = (parsed.thread as Record<string, unknown>).id as string;
            }
          } catch {
            // Plain-text output from `t3 thread start` prints the thread id on stdout.
            const firstLine = trimmedOut.split(/\r?\n/)[0]?.trim();
            if (firstLine && !/\s/.test(firstLine)) {
              resolvedThreadId = firstLine;
            }
          }
        }

        return {
          target: 't3',
          attempted: true,
          success: true,
          method: 'cli',
          location: resolvedThreadId ?? project,
          threadId: resolvedThreadId,
          responseText: trimmedOut.slice(0, 500) || undefined,
          timestamp,
        };
      }

      // 'clipboard' mode
      await this.writeClipboardFn(result.structuredPrompt);
      return {
        target: 't3',
        attempted: true,
        success: true,
        method: 'clipboard',
        location: 'clipboard',
        timestamp,
      };
    } catch (err) {
      return {
        target: 't3',
        attempted: true,
        success: false,
        method: mode,
        error: err instanceof Error ? err.message : String(err),
        timestamp,
      };
    }
  }

  /**
   * Save or dispatch a transformed prompt/note to a local note directory/file
   * and/or a note-taking bot HTTP webhook.
   */
  public async deliverToNoteBot(
    result: Pick<
      TransformResult,
      | 'title'
      | 'structuredPrompt'
      | 'rawTranscript'
      | 'cleanedTranscript'
      | 'keywords'
      | 'preset'
      | 'sections'
    >,
    config: NoteBotDeliveryConfig,
    signal?: AbortSignal,
  ): Promise<DeliveryOutcome> {
    const timestamp = this.nowFn();
    const mode = this.resolveNoteBotMode(config);
    const mergedTags = mergeKeywords(result.keywords, config.tags);
    const markdown = formatNoteMarkdown({
      title: result.title,
      structuredPrompt: result.structuredPrompt,
      keywords: result.keywords,
      rawTranscript: result.rawTranscript,
      preset: result.preset,
      createdAt: timestamp,
      tags: config.tags,
    });

    const wantFile = mode === 'file' || mode === 'both';
    const wantWebhook = mode === 'webhook' || mode === 'both';

    if (!wantFile && !wantWebhook) {
      return {
        target: 'note-bot',
        attempted: false,
        success: false,
        error: 'Note-taking bot delivery requires outputDir, filePath, or webhookUrl.',
        timestamp,
      };
    }

    let fileOutcome: { ok: boolean; location?: string; error?: string } | null = null;
    let webhookOutcome: {
      ok: boolean;
      location?: string;
      statusCode?: number;
      responseText?: string;
      error?: string;
    } | null = null;

    if (wantFile) {
      fileOutcome = await this.writeNoteToFile(result, config, markdown, mergedTags, timestamp);
    }

    if (wantWebhook) {
      webhookOutcome = await this.postNoteWebhook(
        result,
        config,
        markdown,
        mergedTags,
        timestamp,
        signal,
      );
    }

    const successes = [fileOutcome?.ok, webhookOutcome?.ok].filter((v) => v === true).length;
    const failures = [fileOutcome, webhookOutcome].filter((o) => o && !o.ok);
    const allSucceeded = failures.length === 0 && successes > 0;

    const locations = [fileOutcome?.location, webhookOutcome?.location].filter(
      (v): v is string => Boolean(v),
    );

    return {
      target: 'note-bot',
      attempted: true,
      success: allSucceeded,
      method: mode,
      location: locations.join(', ') || undefined,
      statusCode: webhookOutcome?.statusCode,
      responseText: webhookOutcome?.responseText,
      error:
        failures.length > 0
          ? failures.map((f) => f?.error).filter(Boolean).join('; ')
          : undefined,
      timestamp,
    };
  }

  // -------------------------------------------------------------------------
  // Private Helpers
  // -------------------------------------------------------------------------

  private resolveT3Mode(config: T3DeliveryConfig): Exclude<T3DeliveryMode, 'auto'> {
    if (config.mode && config.mode !== 'auto') {
      return config.mode;
    }
    if (config.endpointUrl?.trim()) {
      return 'http';
    }
    if (config.threadId?.trim() || config.project?.trim()) {
      return 'cli';
    }
    return 'clipboard';
  }

  private resolveNoteBotMode(config: NoteBotDeliveryConfig): Exclude<NoteBotDeliveryMode, 'auto'> | 'none' {
    if (config.mode && config.mode !== 'auto') {
      return config.mode;
    }
    const hasFile = Boolean(config.filePath?.trim() || config.outputDir?.trim());
    const hasWebhook = Boolean(config.webhookUrl?.trim());
    if (hasFile && hasWebhook) return 'both';
    if (hasWebhook) return 'webhook';
    if (hasFile) return 'file';
    return 'none';
  }

  private buildProviderChain(
    preference: TransformProvider,
    overrides?: { apiKey?: string; baseUrl?: string; model?: string },
  ): ResolvedLlmTarget[] {
    if (preference === 'heuristic') {
      return [];
    }

    const makeOpenAi = (explicit = false): ResolvedLlmTarget | null => {
      const apiKey = (explicit ? overrides?.apiKey : undefined) ?? this.config.openaiApiKey;
      if (!apiKey?.trim()) return null;
      return {
        provider: 'openai',
        apiKey: apiKey.trim(),
        baseUrl: normalizeBaseUrl(
          (explicit ? overrides?.baseUrl : undefined) ??
            this.config.openaiBaseUrl ??
            DEFAULT_OPENAI_BASE_URL,
        ),
        model:
          (explicit ? overrides?.model : undefined)?.trim() ||
          this.config.openaiModel?.trim() ||
          DEFAULT_OPENAI_MODEL,
      };
    };

    const makeAnthropic = (explicit = false): ResolvedLlmTarget | null => {
      const apiKey = (explicit ? overrides?.apiKey : undefined) ?? this.config.anthropicApiKey;
      if (!apiKey?.trim()) return null;
      return {
        provider: 'anthropic',
        apiKey: apiKey.trim(),
        baseUrl: normalizeBaseUrl(
          (explicit ? overrides?.baseUrl : undefined) ??
            this.config.anthropicBaseUrl ??
            DEFAULT_ANTHROPIC_BASE_URL,
        ),
        model:
          (explicit ? overrides?.model : undefined)?.trim() ||
          this.config.anthropicModel?.trim() ||
          DEFAULT_ANTHROPIC_MODEL,
      };
    };

    const makeGroq = (explicit = false): ResolvedLlmTarget | null => {
      const apiKey = (explicit ? overrides?.apiKey : undefined) ?? this.config.groqApiKey;
      if (!apiKey?.trim()) return null;
      return {
        provider: 'groq',
        apiKey: apiKey.trim(),
        baseUrl: normalizeBaseUrl(
          (explicit ? overrides?.baseUrl : undefined) ??
            this.config.groqBaseUrl ??
            DEFAULT_GROQ_BASE_URL,
        ),
        model:
          (explicit ? overrides?.model : undefined)?.trim() ||
          this.config.groqModel?.trim() ||
          DEFAULT_GROQ_MODEL,
      };
    };

    const makeCustom = (explicit = false): ResolvedLlmTarget | null => {
      const baseUrl =
        (explicit ? overrides?.baseUrl : undefined) ?? this.config.customEndpointUrl;
      if (!isValidHttpUrl(baseUrl)) return null;
      const apiKey = (explicit ? overrides?.apiKey : undefined) ?? this.config.customApiKey;
      return {
        provider: 'custom',
        apiKey: apiKey?.trim() || undefined,
        baseUrl: normalizeBaseUrl(baseUrl),
        model:
          (explicit ? overrides?.model : undefined)?.trim() ||
          this.config.customModel?.trim() ||
          DEFAULT_OPENAI_MODEL,
      };
    };

    const makeOllama = (explicit = false): ResolvedLlmTarget | null => {
      const baseUrl =
        (explicit ? overrides?.baseUrl : undefined) ?? this.config.ollamaBaseUrl;
      if (!isValidHttpUrl(baseUrl)) return null;
      return {
        provider: 'ollama',
        baseUrl: normalizeBaseUrl(baseUrl),
        model:
          (explicit ? overrides?.model : undefined)?.trim() ||
          this.config.ollamaModel?.trim() ||
          DEFAULT_OLLAMA_MODEL,
      };
    };

    if (preference !== 'auto') {
      const builderMap: Record<ResolvedLlmProvider, () => ResolvedLlmTarget | null> = {
        openai: () => makeOpenAi(true),
        anthropic: () => makeAnthropic(true),
        groq: () => makeGroq(true),
        custom: () => makeCustom(true),
        ollama: () => makeOllama(true),
      };
      const target = builderMap[preference]();
      return target ? [target] : [];
    }

    const candidates = [
      makeOpenAi(false),
      makeAnthropic(false),
      makeGroq(false),
      makeCustom(false),
      makeOllama(false),
    ];
    return candidates.filter((c): c is ResolvedLlmTarget => c !== null);
  }

  private async runLlmTransform(
    target: ResolvedLlmTarget,
    params: {
      cleanedTranscript: string;
      keywords: readonly string[];
      preset: TransformPreset;
      title?: string;
      context?: TransformAppContext | ActiveAppContext | null;
      customInstructions?: string;
      writingStyle?: TransformRequest['writingStyle'];
      language?: string;
      signal?: AbortSignal;
    },
  ): Promise<string> {
    const messages = buildTransformLlmMessages({
      cleanedTranscript: params.cleanedTranscript,
      keywords: params.keywords,
      preset: params.preset,
      title: params.title,
      context: params.context,
      customInstructions: params.customInstructions,
      writingStyle: params.writingStyle,
      language: params.language,
    });

    if (target.provider === 'anthropic') {
      const endpoint = `${target.baseUrl}/messages`;
      const json = await this.fetchJsonWithRetry<Record<string, unknown>>(
        target.provider,
        endpoint,
        () => ({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': target.apiKey ?? '',
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: target.model,
            max_tokens: 2048,
            temperature: 0.2,
            system: messages.systemPrompt,
            messages: [{ role: 'user', content: messages.userPrompt }],
          }),
        }),
        params.signal,
      );

      const blocks = Array.isArray(json.content) ? json.content : [];
      const text = blocks
        .filter(
          (b): b is { type: string; text: string } =>
            Boolean(b && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string'),
        )
        .map((b) => b.text)
        .join('')
        .trim();

      if (!text) {
        throw new TransformerError(
          'INVALID_RESPONSE',
          'Anthropic transform response contained empty content.',
          { provider: target.provider },
        );
      }
      return text;
    }

    if (target.provider === 'ollama') {
      const endpoint = `${target.baseUrl}/api/chat`;
      const json = await this.fetchJsonWithRetry<Record<string, unknown>>(
        target.provider,
        endpoint,
        () => ({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: target.model,
            stream: false,
            messages: [
              { role: 'system', content: messages.systemPrompt },
              { role: 'user', content: messages.userPrompt },
            ],
          }),
        }),
        params.signal,
      );

      const msgObj = json.message as Record<string, unknown> | undefined;
      const content = typeof msgObj?.content === 'string' ? msgObj.content.trim() : '';
      if (!content) {
        throw new TransformerError(
          'INVALID_RESPONSE',
          'Ollama transform response contained empty content.',
          { provider: target.provider },
        );
      }
      return content;
    }

    // OpenAI / Groq / Custom OpenAI-compatible
    const endpoint = target.baseUrl.endsWith('/chat/completions')
      ? target.baseUrl
      : `${target.baseUrl}/chat/completions`;
    const json = await this.fetchJsonWithRetry<Record<string, unknown>>(
      target.provider,
      endpoint,
      () => {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (target.apiKey) {
          headers.Authorization = `Bearer ${target.apiKey}`;
        }
        return {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: target.model,
            temperature: 0.2,
            messages: [
              { role: 'system', content: messages.systemPrompt },
              { role: 'user', content: messages.userPrompt },
            ],
          }),
        };
      },
      params.signal,
    );

    const choices = Array.isArray(json.choices) ? json.choices : [];
    const first = choices[0] as Record<string, unknown> | undefined;
    const msg = first?.message as Record<string, unknown> | undefined;
    const content = typeof msg?.content === 'string' ? msg.content.trim() : '';
    if (!content) {
      throw new TransformerError(
        'INVALID_RESPONSE',
        `Transform provider (${target.provider}) returned empty content.`,
        { provider: target.provider },
      );
    }

    return content;
  }

  private async writeNoteToFile(
    result: Pick<
      TransformResult,
      | 'title'
      | 'structuredPrompt'
      | 'rawTranscript'
      | 'cleanedTranscript'
      | 'keywords'
      | 'preset'
      | 'sections'
    >,
    config: NoteBotDeliveryConfig,
    markdown: string,
    mergedTags: string[],
    timestamp: number,
  ): Promise<{ ok: boolean; location?: string; error?: string }> {
    const format = config.format ?? 'markdown';
    const explicitPath = config.filePath?.trim();
    const outputDir = config.outputDir?.trim();

    if (!explicitPath && !outputDir) {
      return { ok: false, error: 'Missing `filePath` or `outputDir` for note file delivery.' };
    }

    try {
      if (explicitPath) {
        const resolvedPath = path.resolve(explicitPath);
        if (format === 'json') {
          const entry = {
            id: randomUUID(),
            title: result.title,
            createdAt: new Date(timestamp).toISOString(),
            preset: result.preset,
            keywords: result.keywords,
            tags: mergedTags,
            structuredPrompt: result.structuredPrompt,
            cleanedTranscript: result.cleanedTranscript,
            rawTranscript: result.rawTranscript,
            sections: result.sections,
          };

          let records: unknown[] = [];
          if (config.append !== false) {
            try {
              const existingRaw = await fsp.readFile(resolvedPath, 'utf8');
              const parsed = JSON.parse(existingRaw);
              if (Array.isArray(parsed)) {
                records = parsed;
              }
            } catch {
              // File doesn't exist yet or isn't an array; start fresh.
            }
          }
          records.push(entry);
          await writeFileAtomic(resolvedPath, `${JSON.stringify(records, null, 2)}\n`);
          return { ok: true, location: resolvedPath };
        }

        if (config.append !== false) {
          await fsp.mkdir(path.dirname(resolvedPath), { recursive: true });
          let hasExisting = false;
          try {
            const stat = await fsp.stat(resolvedPath);
            hasExisting = stat.size > 0;
          } catch {
            hasExisting = false;
          }
          const prefix = hasExisting ? '\n\n---\n\n' : '';
          await fsp.appendFile(resolvedPath, `${prefix}${markdown}`, 'utf8');
        } else {
          await writeFileAtomic(resolvedPath, markdown);
        }
        return { ok: true, location: resolvedPath };
      }

      const resolvedDir = path.resolve(outputDir!);
      await fsp.mkdir(resolvedDir, { recursive: true });
      const isoStamp = new Date(timestamp).toISOString().replace(/[:.]/g, '-');
      const baseSlug = slugifyTitle(result.title);
      const ext = format === 'json' ? 'json' : 'md';
      const fileName = `${isoStamp}-${baseSlug}.${ext}`;
      const targetPath = path.join(resolvedDir, path.basename(fileName));

      if (format === 'json') {
        const payload = {
          id: randomUUID(),
          title: result.title,
          createdAt: new Date(timestamp).toISOString(),
          preset: result.preset,
          keywords: result.keywords,
          tags: mergedTags,
          structuredPrompt: result.structuredPrompt,
          cleanedTranscript: result.cleanedTranscript,
          rawTranscript: result.rawTranscript,
          sections: result.sections,
        };
        await writeFileAtomic(targetPath, `${JSON.stringify(payload, null, 2)}\n`);
      } else {
        await writeFileAtomic(targetPath, markdown);
      }

      return { ok: true, location: targetPath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  private async postNoteWebhook(
    result: Pick<
      TransformResult,
      | 'title'
      | 'structuredPrompt'
      | 'rawTranscript'
      | 'cleanedTranscript'
      | 'keywords'
      | 'preset'
      | 'sections'
    >,
    config: NoteBotDeliveryConfig,
    markdown: string,
    mergedTags: string[],
    timestamp: number,
    signal?: AbortSignal,
  ): Promise<{
    ok: boolean;
    location?: string;
    statusCode?: number;
    responseText?: string;
    error?: string;
  }> {
    const webhookUrl = config.webhookUrl?.trim();
    if (!isValidHttpUrl(webhookUrl)) {
      return { ok: false, error: 'Invalid or missing note-taking bot webhook URL.' };
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...config.headers,
      };
      if (config.authToken?.trim()) {
        headers.Authorization = `Bearer ${config.authToken.trim()}`;
      }

      const payload = {
        source: 'open-flow',
        title: result.title,
        text: result.structuredPrompt,
        content: result.structuredPrompt,
        markdown,
        preset: result.preset,
        keywords: result.keywords,
        tags: mergedTags,
        cleanedTranscript: result.cleanedTranscript,
        rawTranscript: result.rawTranscript,
        sections: result.sections,
        createdAt: new Date(timestamp).toISOString(),
      };

      const response = await this.fetchWithTimeout(
        webhookUrl,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        },
        signal,
      );

      const responseText = await response.text().catch(() => '');
      if (!response.ok) {
        return {
          ok: false,
          location: webhookUrl,
          statusCode: response.status,
          error: `Note-taking bot webhook returned ${response.status}: ${responseText.slice(0, 240) || response.statusText}`,
        };
      }

      return {
        ok: true,
        location: webhookUrl,
        statusCode: response.status,
        responseText: responseText.slice(0, 500) || undefined,
      };
    } catch (err) {
      return {
        ok: false,
        location: webhookUrl,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    externalSignal?: AbortSignal,
  ): Promise<Response> {
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const timeoutCtrl = createTimeoutController(timeoutMs, externalSignal);
    try {
      return await this.fetchFn(url, {
        ...init,
        signal: timeoutCtrl.signal,
      });
    } finally {
      timeoutCtrl.cleanup();
    }
  }

  private async fetchJsonWithRetry<T>(
    provider: Exclude<TransformProvider, 'auto' | 'heuristic'>,
    url: string,
    initFactory: () => RequestInit,
    externalSignal?: AbortSignal,
  ): Promise<T> {
    const maxRetries = Math.max(0, this.config.maxRetries ?? DEFAULT_MAX_RETRIES);
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    let attempt = 0;
    while (true) {
      const timeoutCtrl = createTimeoutController(timeoutMs, externalSignal);
      try {
        const response = await this.fetchFn(url, {
          ...initFactory(),
          signal: timeoutCtrl.signal,
        });

        if (!response.ok) {
          const errorBody = await response.text().catch(() => '');
          const retryable = response.status === 429 || response.status >= 500;
          const err = new TransformerError(
            'PROVIDER_ERROR',
            `${provider} API returned HTTP ${response.status}: ${errorBody.slice(0, 300) || response.statusText}`,
            {
              provider,
              statusCode: response.status,
              retryable,
            },
          );

          if (retryable && attempt < maxRetries) {
            const retryAfterMs =
              parseRetryAfterMs(response.headers.get('retry-after')) ??
              Math.min(400 * 2 ** attempt, MAX_RETRY_DELAY_MS);
            attempt += 1;
            await sleepWithAbort(retryAfterMs, externalSignal);
            continue;
          }
          throw err;
        }

        let parsed: T;
        try {
          parsed = (await response.json()) as T;
        } catch (parseErr) {
          throw new TransformerError(
            'INVALID_RESPONSE',
            `${provider} API returned invalid JSON payload.`,
            { provider, cause: parseErr },
          );
        }
        if (!parsed || typeof parsed !== 'object') {
          throw new TransformerError(
            'INVALID_RESPONSE',
            `${provider} API returned non-object JSON payload.`,
            { provider },
          );
        }
        return parsed;
      } catch (err) {
        if (err instanceof TransformerError) {
          throw err;
        }
        if (externalSignal?.aborted) {
          throw new TransformerError('ABORTED', 'Request aborted by caller.', {
            provider,
            cause: err,
          });
        }
        if (timeoutCtrl.didTimeout()) {
          const timeoutErr = new TransformerError(
            'TIMEOUT',
            `${provider} request timed out after ${timeoutMs}ms.`,
            { provider, retryable: true, cause: err },
          );
          if (attempt < maxRetries) {
            attempt += 1;
            await sleepWithAbort(Math.min(400 * 2 ** attempt, MAX_RETRY_DELAY_MS), externalSignal);
            continue;
          }
          throw timeoutErr;
        }

        const netErr = new TransformerError(
          'NETWORK_ERROR',
          `Network error calling ${provider}: ${err instanceof Error ? err.message : String(err)}`,
          { provider, retryable: true, cause: err },
        );
        if (attempt < maxRetries) {
          attempt += 1;
          await sleepWithAbort(Math.min(400 * 2 ** attempt, MAX_RETRY_DELAY_MS), externalSignal);
          continue;
        }
        throw netErr;
      } finally {
        timeoutCtrl.cleanup();
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Factory & Convenience Exports
// ---------------------------------------------------------------------------

export function createPromptTransformer(config?: TransformerConfig): PromptTransformer {
  return new PromptTransformer(config);
}

/**
 * Create a `PromptTransformer` configured from Open Flow's shared `Settings`
 * (`src/shared/types.ts`) or `AppSettings` (`src/main/store.ts`).
 */
export function createTransformerFromSettings(
  settings: SharedSettings | AppSettings,
  overrides: Partial<TransformerConfig> = {},
): PromptTransformer {
  if ('transcription' in settings && 'formatting' in settings) {
    const llmProvider = settings.formatting.llmProvider;
    const provider: TransformProvider =
      llmProvider === 'none'
        ? 'heuristic'
        : llmProvider === 'openai' ||
            llmProvider === 'anthropic' ||
            llmProvider === 'groq' ||
            llmProvider === 'ollama' ||
            llmProvider === 'custom'
          ? llmProvider
          : 'auto';

    return new PromptTransformer({
      provider,
      allowFallback: true,
      openaiApiKey: settings.transcription.openaiApiKey || undefined,
      groqApiKey: settings.transcription.groqApiKey || undefined,
      anthropicApiKey: settings.formatting.anthropicApiKey || undefined,
      ollamaBaseUrl: settings.formatting.ollamaBaseUrl || undefined,
      customEndpointUrl: settings.formatting.customLlmEndpointUrl || undefined,
      openaiModel:
        llmProvider === 'openai' && settings.formatting.llmModel
          ? settings.formatting.llmModel
          : undefined,
      anthropicModel:
        llmProvider === 'anthropic' && settings.formatting.llmModel
          ? settings.formatting.llmModel
          : undefined,
      groqModel:
        llmProvider === 'groq' && settings.formatting.llmModel
          ? settings.formatting.llmModel
          : undefined,
      ollamaModel:
        llmProvider === 'ollama' && settings.formatting.llmModel
          ? settings.formatting.llmModel
          : undefined,
      customModel:
        llmProvider === 'custom' && settings.formatting.llmModel
          ? settings.formatting.llmModel
          : undefined,
      defaultT3: settings.t3?.enabled
        ? {
            enabled: true,
            endpointUrl: settings.t3.endpointUrl || undefined,
            authToken: settings.t3.apiKey || undefined,
            project: settings.t3.defaultProject || undefined,
          }
        : undefined,
      ...overrides,
    });
  }

  const raw = settings as AppSettings;
  const apiKeys = raw.apiKeys ?? {};
  const provider: TransformProvider =
    raw.postProcessingProvider === 'none'
      ? 'heuristic'
      : raw.postProcessingProvider === 'openai' ||
          raw.postProcessingProvider === 'anthropic' ||
          raw.postProcessingProvider === 'groq' ||
          raw.postProcessingProvider === 'ollama' ||
          raw.postProcessingProvider === 'custom'
        ? raw.postProcessingProvider
        : 'auto';

  return new PromptTransformer({
    provider,
    allowFallback: true,
    openaiApiKey: apiKeys.openai || undefined,
    groqApiKey: apiKeys.groq || undefined,
    anthropicApiKey: apiKeys.anthropic || undefined,
    ollamaBaseUrl: provider === 'ollama' ? raw.customEndpointUrl || DEFAULT_OLLAMA_BASE_URL : undefined,
    customEndpointUrl: provider === 'custom' ? raw.customEndpointUrl || undefined : undefined,
    openaiModel:
      provider === 'openai' && raw.postProcessingModel ? raw.postProcessingModel : undefined,
    anthropicModel:
      provider === 'anthropic' && raw.postProcessingModel ? raw.postProcessingModel : undefined,
    groqModel:
      provider === 'groq' && raw.postProcessingModel ? raw.postProcessingModel : undefined,
    ollamaModel:
      provider === 'ollama' && raw.postProcessingModel ? raw.postProcessingModel : undefined,
    customModel:
      provider === 'custom' && raw.postProcessingModel ? raw.postProcessingModel : undefined,
    ...overrides,
  });
}

export async function transformTranscript(
  request: TransformRequest,
  config?: TransformerConfig,
): Promise<TransformResult> {
  const transformer = new PromptTransformer(config);
  return transformer.transform(request);
}
