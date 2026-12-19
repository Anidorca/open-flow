import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildStructuredPromptTemplate,
  cleanSpokenTranscriptBasic,
  extractInlineKeywords,
  formatNoteMarkdown,
  matchKeywordRules,
  mergeKeywords,
  parseKeywords,
  parseStructuredPromptSections,
  slugifyTitle,
} from '../src/shared/transformer';
import {
  PromptTransformer,
  TransformerError,
  createPromptTransformer,
  createTransformerFromSettings,
  transformTranscript,
  type CommandRunner,
} from '../src/main/transformer';
import { DEFAULT_SETTINGS } from '../src/main/store';

describe('shared/transformer helpers', () => {
  it('parses and deduplicates keywords from strings and arrays', () => {
    expect(parseKeywords('  #TypeScript, react ; React\n#OpenFlow | vite ')).toEqual([
      'TypeScript',
      'react',
      'OpenFlow',
      'vite',
    ]);
    expect(mergeKeywords(['T3', 'auth'], '#Auth, PostgreSQL')).toEqual([
      'T3',
      'auth',
      'PostgreSQL',
    ]);
    expect(parseKeywords(null)).toEqual([]);
  });

  it('extracts inline directives and hashtags without mangling URLs, C#, or issue IDs', () => {
    const res = extractInlineKeywords(
      'Check https://example.com/docs#auth and issue #123 in C# for #OpenFlow.\nKeywords: TypeScript, Vitest',
    );
    expect(res.keywords).toEqual(['TypeScript', 'Vitest', 'OpenFlow']);
    expect(res.cleanedTranscript).toContain('https://example.com/docs#auth');
    expect(res.cleanedTranscript).toContain('issue #123 in C#');
    expect(res.cleanedTranscript).not.toContain('Keywords:');
  });

  it('cleans spoken fillers while preserving filenames, domains, and times', () => {
    const cleaned = cleanSpokenTranscriptBasic(
      'um, please update transformer.ts and check example.com at 10:30, you know, i think it works',
    );
    expect(cleaned).toContain('transformer.ts');
    expect(cleaned).toContain('example.com');
    expect(cleaned).toContain('10:30');
    expect(cleaned).toContain('I think it works');
    expect(cleaned.toLowerCase()).not.toContain('um');
  });

  it('builds structured prompts across presets and classifies constraints/verification', () => {
    const coding = buildStructuredPromptTemplate({
      transcript:
        'Build a transformer module that polishes voice notes. Support user keywords and markdown output. Do not touch existing renderer files. Verify with unit tests.',
      keywords: ['TypeScript', 'OpenFlow', 'T3'],
      preset: 'coding-task',
      context: {
        appName: 'Cursor',
        windowTitle: 'open-flow',
      },
    });

    expect(coding.prompt).toContain('## Goal');
    expect(coding.prompt).toContain('## Keywords & Focus');
    expect(coding.prompt).toContain('- TypeScript');
    expect(coding.prompt).toContain('## Context');
    expect(coding.prompt).toContain('App: Cursor | Window: open-flow');
    expect(coding.prompt).toContain('## Implementation Requirements');
    expect(coding.prompt).toContain('## Constraints');
    expect(coding.prompt).toContain('Do not touch existing renderer files.');
    expect(coding.prompt).toContain('## Verification & Done Criteria');
    expect(coding.prompt).toContain('Verify with unit tests.');

    const note = buildStructuredPromptTemplate({
      transcript: 'Summarize the Q4 roadmap meeting. Ship voice macros first. Ensure latency stays under 300ms.',
      keywords: ['roadmap', 'voice'],
      preset: 'note',
    });
    expect(note.prompt).toContain('**Keywords:** roadmap, voice');
    expect(note.prompt).toContain('## Summary');
    expect(note.prompt).toContain('## Key Points');
    expect(note.prompt).toContain('- [ ] Ensure latency stays under 300ms.');

    const actions = buildStructuredPromptTemplate({
      transcript: 'Email the client. Update the deployment script.',
      preset: 'action-items',
    });
    expect(actions.prompt).toContain('- [ ] Email the client.');
    expect(actions.prompt).toContain('- [ ] Update the deployment script.');
  });

  it('parses LLM markdown sections and formats note markdown safely', () => {
    const parsed = parseStructuredPromptSections(
      [
        '# Voice Prompt Engine',
        '**Keywords:** OpenFlow, T3',
        '',
        '## Goal',
        'Polish transcripts into structured prompts.',
        '',
        '## Implementation Requirements',
        '- Support custom keywords',
        '- Save notes to disk',
        '',
        '## Constraints',
        '- Keep renderer safe',
        '',
        '## Verification',
        '- Run vitest suite',
      ].join('\n'),
      {
        rawTranscript: 'um polish transcripts',
        keywords: ['Vitest'],
      },
    );

    expect(parsed.title).toBe('Voice Prompt Engine');
    expect(parsed.goal).toBe('Polish transcripts into structured prompts.');
    expect(parsed.keywords).toEqual(['Vitest', 'OpenFlow', 'T3']);
    expect(parsed.requirements).toEqual(['Support custom keywords', 'Save notes to disk']);
    expect(parsed.constraints).toEqual(['Keep renderer safe']);
    expect(parsed.acceptanceCriteria).toEqual(['Run vitest suite']);

    const md = formatNoteMarkdown({
      title: 'Meeting "Sync" \\ Plan',
      structuredPrompt: '# Meeting\n\n## Summary\nAlign launch.',
      keywords: ['launch'],
      tags: ['notes'],
      rawTranscript: 'line one\nline two',
      preset: 'note',
      createdAt: Date.UTC(2026, 11, 19, 0, 0, 0),
    });

    expect(md).toContain('title: "Meeting \\"Sync\\" \\\\ Plan"');
    expect(md).toContain('keywords: ["launch", "notes"]');
    expect(md).toContain('> line one\n> line two');
    expect(slugifyTitle('  Hello, World! #2026  ')).toBe('hello-world-2026');
  });

  it('matches spoken KeywordRules by priority and strips matched trigger', () => {
    const match = matchKeywordRules('note to T3: buy milk and eggs', [
      {
        id: 'low',
        name: 'Low',
        keywords: ['note'],
        matchPosition: 'prefix',
        caseSensitive: false,
        stripKeyword: false,
        action: 'transform',
        priority: 1,
        enabled: true,
        usageCount: 0,
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: 'high',
        name: 'Send to T3',
        keywords: ['note to T3'],
        matchPosition: 'prefix',
        caseSensitive: false,
        stripKeyword: true,
        action: 'send-t3-note',
        t3Target: 'inbox',
        priority: 10,
        enabled: true,
        usageCount: 0,
        createdAt: 0,
        updatedAt: 0,
      },
    ]);

    expect(match?.rule.id).toBe('high');
    expect(match?.remainingText).toBe('buy milk and eggs');
  });
});

describe('main/transformer PromptTransformer', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'openflow-transformer-'));
  });

  afterEach(async () => {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  });

  it('rejects empty transcripts with TransformerError', async () => {
    const transformer = createPromptTransformer();
    await expect(transformer.transform({ transcript: '   \n\t ' })).rejects.toMatchObject({
      name: 'TransformerError',
      code: 'EMPTY_TRANSCRIPT',
    });
  });

  it('polishes voice transcript + keywords offline in heuristic mode', async () => {
    const result = await transformTranscript({
      transcript:
        'um, we need to build a prompt engine in typescript for openflow. Do not break existing tests. Make sure vitest passes.',
      keywords: ['TypeScript', 'OpenFlow', 'T3'],
      preset: 'coding-task',
    });

    expect(result.providerUsed).toBe('heuristic');
    expect(result.fallbackUsed).toBe(false);
    expect(result.keywords).toEqual(['TypeScript', 'OpenFlow', 'T3']);
    expect(result.cleanedTranscript).toContain('TypeScript');
    expect(result.cleanedTranscript).toContain('OpenFlow');
    expect(result.cleanedTranscript.toLowerCase()).not.toContain('um,');
    expect(result.structuredPrompt).toContain('## Implementation Requirements');
    expect(result.structuredPrompt).toContain('Do not break existing tests.');
    expect(result.structuredPrompt).toContain('Make sure vitest passes.');
  });

  it('calls OpenAI-compatible provider, strips markdown fences, and retries on 429', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('rate limited', {
          status: 429,
          headers: { 'retry-after': '0' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    '```markdown\n# Polished Task\n\n## Goal\nShip transform engine.\n\n## Keywords & Focus\n- T3\n- OpenFlow\n\n## Requirements\n- Clean dictation\n```',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const transformer = new PromptTransformer({
      provider: 'openai',
      openaiApiKey: 'sk-test-123',
      maxRetries: 1,
      fetchFn: fetchMock,
    });

    const result = await transformer.transform({
      transcript: 'um ship transform engine for openflow and t3',
      keywords: ['T3', 'OpenFlow'],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.providerUsed).toBe('openai');
    expect(result.fallbackUsed).toBe(false);
    expect(result.title).toBe('Polished Task');
    expect(result.structuredPrompt.startsWith('# Polished Task')).toBe(true);
    expect(result.structuredPrompt).not.toContain('```markdown');
  });

  it('supports Anthropic and Ollama providers', async () => {
    const anthropicFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: '# Anthropic Prompt\n\n## Goal\nRefactor auth.' }],
        }),
        { status: 200 },
      ),
    );

    const anthropicRes = await new PromptTransformer({
      provider: 'anthropic',
      anthropicApiKey: 'sk-ant-test',
      fetchFn: anthropicFetch,
    }).transform({
      transcript: 'refactor auth module',
      keywords: ['Auth'],
    });

    expect(anthropicRes.providerUsed).toBe('anthropic');
    expect(anthropicRes.title).toBe('Anthropic Prompt');

    const ollamaFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: { role: 'assistant', content: '# Ollama Note\n\n## Summary\nLocal note saved.' },
        }),
        { status: 200 },
      ),
    );

    const ollamaRes = await new PromptTransformer({
      provider: 'ollama',
      ollamaBaseUrl: 'http://127.0.0.1:11434',
      fetchFn: ollamaFetch,
    }).transform({
      transcript: 'local note saved',
      preset: 'note',
    });

    expect(ollamaRes.providerUsed).toBe('ollama');
    expect(ollamaRes.title).toBe('Ollama Note');
  });

  it('falls back cleanly to heuristic when LLM fails and throws when allowFallback=false', async () => {
    const failingFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('upstream error', { status: 500 }),
    );

    const withFallback = new PromptTransformer({
      provider: 'openai',
      openaiApiKey: 'sk-test',
      maxRetries: 0,
      allowFallback: true,
      fetchFn: failingFetch,
    });

    const fallbackResult = await withFallback.transform({
      transcript: 'Create a weekly summary note.',
      keywords: ['weekly'],
      preset: 'note',
    });

    expect(fallbackResult.providerUsed).toBe('heuristic');
    expect(fallbackResult.fallbackUsed).toBe(true);
    expect(fallbackResult.warnings.length).toBeGreaterThan(0);

    const strict = new PromptTransformer({
      provider: 'openai',
      openaiApiKey: 'sk-test',
      maxRetries: 0,
      allowFallback: false,
      fetchFn: failingFetch,
    });

    await expect(
      strict.transform({ transcript: 'Create a weekly summary note.' }),
    ).rejects.toBeInstanceOf(TransformerError);
  });

  it('delivers transformed prompt to T3 via CLI, HTTP, and clipboard', async () => {
    const runCommandFn = vi.fn<CommandRunner>(async () => ({
      stdout: JSON.stringify({ id: 'thread-abc-123' }),
      stderr: '',
    }));

    const cliResult = await new PromptTransformer({
      provider: 'heuristic',
      runCommandFn,
    }).transform({
      transcript: 'Add dark mode toggle to settings.',
      keywords: ['React', 'CSS'],
      t3: {
        enabled: true,
        mode: 'cli',
        project: '/tmp/open-flow',
        provider: 'anthropic',
        model: 'claude-sonnet',
      },
    });

    expect(runCommandFn).toHaveBeenCalledTimes(1);
    const [cmd, args, opts] = runCommandFn.mock.calls[0]!;
    expect(cmd).toBe('t3');
    expect(args).toContain('thread');
    expect(args).toContain('start');
    expect(args).toContain('--json');
    expect(args).toContain('/tmp/open-flow');
    expect(args[args.length - 1]).toBe('-');
    expect(opts.stdin).toBe(cliResult.structuredPrompt);
    expect(cliResult.deliveries.t3?.success).toBe(true);
    expect(cliResult.deliveries.t3?.threadId).toBe('thread-abc-123');

    const httpFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(JSON.stringify({ threadId: 't3-http-9' }), { status: 201 }),
    );
    const httpResult = await new PromptTransformer({
      provider: 'heuristic',
      fetchFn: httpFetch,
    }).transform({
      transcript: 'Send update to existing thread.',
      t3: {
        enabled: true,
        mode: 'http',
        endpointUrl: 'https://t3.local/api/threads',
        authToken: 'tok-1',
        threadId: 't3-http-9',
      },
    });
    expect(httpResult.deliveries.t3?.success).toBe(true);
    expect(httpResult.deliveries.t3?.statusCode).toBe(201);

    const copied: string[] = [];
    const clipResult = await new PromptTransformer({
      provider: 'heuristic',
      writeClipboardFn: (text) => {
        copied.push(text);
      },
    }).transform({
      transcript: 'Copy structured prompt for T3.',
      t3: { enabled: true, mode: 'clipboard' },
    });
    expect(clipResult.deliveries.t3?.method).toBe('clipboard');
    expect(copied[0]).toBe(clipResult.structuredPrompt);
  });

  it('saves and dispatches notes to a note-taking bot (file directory, append file, and webhook)', async () => {
    const notesDir = path.join(tmpDir, 'notes');
    const inboxFile = path.join(tmpDir, 'inbox.json');
    const webhookPayloads: Array<Record<string, unknown>> = [];

    const webhookFetch = vi.fn<typeof fetch>(async (_url, init) => {
      webhookPayloads.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const transformer = new PromptTransformer({
      provider: 'heuristic',
      fetchFn: webhookFetch,
      nowFn: () => Date.UTC(2026, 11, 19, 1, 2, 3),
    });

    // 1. Save standalone markdown note + webhook simultaneously ('both')
    const bothResult = await transformer.transform({
      transcript: 'Plan Q1 product sprint with mobile and desktop milestones.',
      keywords: ['Q1', 'sprint'],
      preset: 'note',
      noteBot: {
        enabled: true,
        mode: 'both',
        outputDir: notesDir,
        webhookUrl: 'https://notes-bot.example.com/webhook',
        tags: ['planning'],
      },
    });

    expect(bothResult.deliveries.noteBot?.success).toBe(true);
    expect(bothResult.deliveries.noteBot?.method).toBe('both');
    expect(webhookPayloads).toHaveLength(1);
    expect(webhookPayloads[0]?.tags).toEqual(['Q1', 'sprint', 'planning']);

    const savedFiles = await fsp.readdir(notesDir);
    expect(savedFiles).toHaveLength(1);
    const savedMd = await fsp.readFile(path.join(notesDir, savedFiles[0]!), 'utf8');
    expect(savedMd).toContain('keywords: ["Q1", "sprint", "planning"]');
    expect(savedMd).toContain('## Summary');

    // 2. Append two JSON notes to a single filePath
    await transformer.transform({
      transcript: 'First quick idea.',
      keywords: ['idea1'],
      noteBot: { enabled: true, mode: 'file', filePath: inboxFile, format: 'json', append: true },
    });
    await transformer.transform({
      transcript: 'Second quick idea.',
      keywords: ['idea2'],
      noteBot: { enabled: true, mode: 'file', filePath: inboxFile, format: 'json', append: true },
    });

    const jsonNotes = JSON.parse(await fsp.readFile(inboxFile, 'utf8')) as Array<{
      keywords: string[];
    }>;
    expect(jsonNotes).toHaveLength(2);
    expect(jsonNotes[0]?.keywords).toEqual(['idea1']);
    expect(jsonNotes[1]?.keywords).toEqual(['idea2']);
  });

  it('supports AbortSignal cancellation and throwOnDeliveryError', async () => {
    const controller = new AbortController();
    controller.abort(new Error('user cancelled'));
    const transformer = new PromptTransformer({ provider: 'heuristic' });

    await expect(
      transformer.transform({ transcript: 'hello world' }, { signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'ABORTED' });

    const badFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('bad', { status: 502 }));
    await expect(
      new PromptTransformer({ provider: 'heuristic', fetchFn: badFetch }).transform({
        transcript: 'save this note',
        throwOnDeliveryError: true,
        noteBot: {
          enabled: true,
          mode: 'webhook',
          webhookUrl: 'https://notes.example.com/hook',
        },
      }),
    ).rejects.toMatchObject({ code: 'DELIVERY_FAILED' });
  });

  it('creates configured transformer from AppSettings and sends T3NotePayload', async () => {
    const transformer = createTransformerFromSettings({
      ...DEFAULT_SETTINGS,
      postProcessingProvider: 'openai',
      postProcessingModel: 'gpt-4o',
      apiKeys: { openai: 'sk-from-settings' },
    });

    const caps = transformer.getCapabilities();
    expect(caps.openaiConfigured).toBe(true);
    expect(caps.effectiveProvider).toBe('openai');
    expect(transformer.getConfig().openaiModel).toBe('gpt-4o');

    const sentPayload = await new PromptTransformer({
      provider: 'heuristic',
      writeClipboardFn: () => {},
    }).sendT3NotePayload({
      id: 'note-1',
      title: 'Quick Thought',
      body: 'Ship Build-3 cleanly.',
      tags: ['build3'],
      createdAt: Date.now(),
    });
    expect(sentPayload.ok).toBe(true);
  });
});
