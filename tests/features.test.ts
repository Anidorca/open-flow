import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CallError,
  CallsManager,
  createCallsManager,
  detectCallPlatform,
  exportCallToFormat,
  formatTimestampMs,
  formatTranscript,
  normalizeSpeakerId,
  type CallSummary,
} from '../src/main/calls';
import {
  BUILT_IN_STYLE_PROFILE_IDS,
  DEFAULT_STYLE_PROFILES as STORE_DEFAULT_STYLE_PROFILES,
  LocalStore,
  StoreValidationError,
  createLocalStore,
} from '../src/main/store';
import {
  cleanupTranscript,
  detectStyleProfileFromContext,
  normalizeStyleProfileId,
  resolveStyleProfile,
  type AudioInput,
  type TranscriptionResult,
} from '../src/main/transcriber';
import {
  PromptTransformer,
  TransformerError,
  createPromptTransformer,
  createTransformerFromSettings,
  transformTranscript,
  type CommandRunner,
} from '../src/main/transformer';
import {
  STYLE_CATEGORY_META,
  cloneDefaultStyleProfiles,
  formatStylePreview,
} from '../src/renderer/hub/views/StyleView';
import {
  TRANSFORM_PRESETS,
  buildStructuredPromptTemplate,
  buildTransformLlmMessages,
  cleanSpokenTranscriptBasic,
  derivePromptTitle,
  extractInlineKeywords,
  formatContextSummary,
  formatNoteMarkdown,
  matchKeywordRules,
  mergeKeywords,
  parseKeywords,
  parseStructuredPromptSections,
  slugifyTitle,
} from '../src/shared/transformer';
import {
  STYLE_CATEGORIES,
  type KeywordRule,
  type Settings as SharedSettings,
  type StyleCategory,
} from '../src/shared/types';

function makePcmS16Chunk(sampleCount = 320, amplitude = 8000): Int16Array {
  const buf = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    buf[i] = i % 2 === 0 ? amplitude : -amplitude;
  }
  return buf;
}

function makePcmF32Chunk(sampleCount = 320, amplitude = 0.25): Float32Array {
  const buf = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    buf[i] = i % 2 === 0 ? amplitude : -amplitude;
  }
  return buf;
}

function makeJsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
}

describe('Build-19 Features: Calls, Style & Transform', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'openflow-features-'));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fsp.rm(tmpDir, { recursive: true, force: true });
  });

  // =========================================================================
  // 1. Calls Feature (CallsManager + LocalStore)
  // =========================================================================

  describe('Calls feature', () => {
    it('normalizes speaker IDs, formats timestamps/transcripts, and detects call platforms', () => {
      expect(normalizeSpeakerId('  Alice Smith (PM) ')).toBe('alice-smith-pm');
      expect(normalizeSpeakerId('---')).toBe('speaker');

      expect(formatTimestampMs(-50)).toBe('00:00');
      expect(formatTimestampMs(65_000)).toBe('01:05');
      expect(formatTimestampMs(3_661_000)).toBe('01:01:01');

      expect(detectCallPlatform(null)).toBeNull();
      expect(detectCallPlatform({ appName: 'zoom.us', bundleId: 'us.zoom.xos', processName: null, windowTitle: null, url: null })).toBe('Zoom');
      expect(detectCallPlatform({ appName: 'Google Chrome', bundleId: null, processName: null, windowTitle: 'Weekly Sync', url: 'https://meet.google.com/abc-defg-hij' })).toBe('Google Meet');
      expect(detectCallPlatform({ appName: 'Teams', bundleId: 'com.microsoft.teams2', processName: null, windowTitle: null, url: null })).toBe('Microsoft Teams');
      expect(detectCallPlatform({ appName: 'Slack', bundleId: 'com.tinyspeck.slackmacgap', processName: null, windowTitle: 'Huddle', url: null })).toBe('Slack Huddle');
      expect(detectCallPlatform({ appName: 'FaceTime', bundleId: 'com.apple.facetime', processName: null, windowTitle: null, url: null })).toBe('FaceTime');
      expect(detectCallPlatform({ appName: 'Discord', bundleId: 'com.hnc.discord', processName: null, windowTitle: null, url: null })).toBe('Discord');
      expect(detectCallPlatform({ appName: 'Custom Dialer', bundleId: null, processName: null, windowTitle: null, url: null })).toBe('Custom Dialer');

      const formatted = formatTranscript([
        { speakerLabel: 'You', startMs: 0, text: 'Hello everyone' },
        { speakerLabel: 'Alex', startMs: 5000, text: '   ' },
        { speakerLabel: 'Alex', startMs: 12_000, text: 'Let us begin' },
      ]);
      expect(formatted).toBe('[00:00] You: Hello everyone\n[00:12] Alex: Let us begin');
      expect(
        formatTranscript(
          [{ speakerLabel: 'You', startMs: 1000, text: 'Hi' }],
          { includeTimestamps: false },
        ),
      ).toBe('You: Hi');
    });

    it('manages full call lifecycle: start, conflict/replace, pause, resume, cancel, and stop', async () => {
      const manager = createCallsManager({
        userDataDir: tmpDir,
        mergeAdjacentOnStop: true,
        mergeGapMs: 3000,
      });
      await manager.init();

      const startedEvents: string[] = [];
      const stoppedEvents: string[] = [];
      manager.on('call:started', ({ call }) => startedEvents.push(call.id));
      manager.on('call:stopped', ({ call }) => stoppedEvents.push(call.id));

      const call1 = await manager.startCall({
        id: 'call-1',
        title: 'Sprint Planning',
        appContext: {
          appName: 'zoom.us',
          bundleId: 'us.zoom.xos',
          processName: 'zoom.us',
          windowTitle: 'Zoom Meeting',
          url: null,
        },
        participants: ['You', 'Sarah'],
        tags: ['sprint', 'planning'],
      });

      expect(call1.status).toBe('recording');
      expect(call1.platform).toBe('Zoom');
      expect(manager.getActiveCall()?.id).toBe('call-1');
      expect(startedEvents).toEqual(['call-1']);

      // Starting another call without replaceActive rejects with CALL_ALREADY_ACTIVE
      await expect(manager.startCall({ title: 'Duplicate' })).rejects.toMatchObject({
        name: 'CallError',
        code: 'CALL_ALREADY_ACTIVE',
      });

      // Pause & resume lifecycle
      const paused = await manager.pauseCall('call-1');
      expect(paused.status).toBe('paused');
      expect(paused.pausedAt).not.toBeNull();

      await expect(manager.pauseCall('call-1')).rejects.toBeInstanceOf(CallError);

      const resumed = await manager.resumeCall('call-1');
      expect(resumed.status).toBe('recording');
      expect(resumed.pausedAt).toBeNull();
      expect(resumed.totalPausedMs).toBeGreaterThanOrEqual(0);

      // Add adjacent segments from same speaker; stopCall should merge them
      await manager.addSegment('call-1', {
        speakerLabel: 'You',
        isLocalUser: true,
        startMs: 1000,
        endMs: 2500,
        text: 'First part of update.',
      });
      await manager.addSegment('call-1', {
        speakerLabel: 'You',
        isLocalUser: true,
        startMs: 3200,
        endMs: 5000,
        text: 'We must ship tests by Friday.',
      });
      await manager.addSegment('call-1', {
        speakerLabel: 'Sarah',
        startMs: 6000,
        endMs: 8000,
        text: 'Agreed, I will review the PR.',
      });

      const stopped = await manager.stopCall('call-1', {
        autoGenerateSummary: true,
        summaryTemplate: 'standup',
      });

      expect(stopped.status).toBe('completed');
      expect(stopped.segments).toHaveLength(2);
      expect(stopped.segments[0].text).toContain('First part of update.');
      expect(stopped.segments[0].text).toContain('We must ship tests by Friday.');
      expect(stopped.summary).not.toBeNull();
      expect(stopped.summary?.template).toBe('standup');
      expect(stopped.summary?.generator).toBe('heuristic');
      expect(stopped.notes.some((n) => n.kind === 'auto-summary')).toBe(true);
      expect(stoppedEvents).toEqual(['call-1']);
      expect(manager.getActiveCall()).toBeNull();

      // replaceActive stops existing active call first; cancelCall with discard removes it
      const call2 = await manager.startCall({ id: 'call-2', title: 'Quick Sync' });
      expect(call2.status).toBe('recording');
      const call3 = await manager.startCall({
        id: 'call-3',
        title: 'Replacement Call',
        replaceActive: true,
      });
      expect(call3.status).toBe('recording');
      expect((await manager.getCall('call-2'))?.status).toBe('completed');

      const discarded = await manager.cancelCall('call-3', { discard: true });
      expect(discarded).toBeNull();
      expect(await manager.getCall('call-3')).toBeNull();

      // cancelCall without discard preserves cancelled call
      await manager.startCall({ id: 'call-4', title: 'Cancelled Sync' });
      const cancelled = await manager.cancelCall('call-4');
      expect(cancelled?.status).toBe('cancelled');
      expect((await manager.getCall('call-4'))?.status).toBe('cancelled');

      await manager.close();
    });

    it('ingests audio chunks (PCM16/F32), flushes on silence/final, and enforces requireSpeechForAutoFlush', async () => {
      const transcribeMock = vi.fn<(audio: AudioInput) => Promise<TranscriptionResult>>(
        async (audio) => {
          const text = audio.fileName?.includes('system')
            ? 'Remote update from Alex'
            : 'Local spoken update';
          return {
            text,
            rawText: text,
            language: 'en',
            durationMs: 12,
            audioDurationMs: 600,
            providerUsed: 'mock',
            modelUsed: 'mock-whisper',
            cleanupApplied: {
              mode: 'rules',
              fillersRemoved: 0,
              stuttersRemoved: 0,
              dictionaryReplacements: 0,
              snippetExpansions: 0,
              punctuationFixed: false,
              appliedDictionaryIds: [],
              appliedSnippetIds: [],
            },
          };
        },
      );

      const manager = createCallsManager({
        userDataDir: tmpDir,
        transcribeFn: transcribeMock,
        silenceFlushMs: 500,
        segmentMaxDurationMs: 10_000,
        requireSpeechForAutoFlush: true,
      });
      await manager.init();

      await manager.startCall({
        id: 'audio-call',
        title: 'Audio Pipeline Test',
        localSpeakerLabel: 'Anid',
        remoteSpeakerLabel: 'Alex',
      });

      // Silent chunk alone when forced via maxDuration should be skipped when requireSpeechForAutoFlush=true
      const silentRes = await manager.ingestAudioChunk({
        data: new Int16Array(160),
        format: 'pcm_s16le',
        durationMs: 10_500,
        rmsLevel: 0,
        isSpeech: false,
        timestamp: 1_000,
        source: 'mic',
      });
      expect(silentRes.flushedSegments).toHaveLength(0);
      expect(transcribeMock).not.toHaveBeenCalled();

      // Speech chunk buffered, then silence after silenceFlushMs triggers auto-flush
      const speechRes = await manager.ingestAudioChunk({
        data: makePcmS16Chunk(320, 9000),
        format: 'pcm_s16le',
        durationMs: 400,
        rmsLevel: 0.4,
        isSpeech: true,
        timestamp: 2_000,
        source: 'mic',
      });
      expect(speechRes.bufferedChunks).toBe(1);
      expect(speechRes.flushedSegments).toHaveLength(0);

      const silenceAfterSpeech = await manager.ingestAudioChunk({
        data: new Int16Array(160),
        format: 'pcm_s16le',
        durationMs: 200,
        rmsLevel: 0,
        isSpeech: false,
        timestamp: 2_700,
        source: 'mic',
      });
      expect(silenceAfterSpeech.flushedSegments).toHaveLength(1);
      expect(silenceAfterSpeech.flushedSegments[0].speakerLabel).toBe('Anid');
      expect(silenceAfterSpeech.flushedSegments[0].source).toBe('mic');

      // Remote system-audio F32 chunk with isFinal flushes immediately
      const remoteRes = await manager.ingestAudioChunk({
        data: makePcmF32Chunk(320, 0.3),
        format: 'pcm_f32le',
        durationMs: 500,
        rmsLevel: 0.3,
        isSpeech: true,
        isFinal: true,
        timestamp: 3_500,
        source: 'system',
      });
      expect(remoteRes.flushedSegments).toHaveLength(1);
      expect(remoteRes.flushedSegments[0].speakerLabel).toBe('Alex');
      expect(remoteRes.flushedSegments[0].source).toBe('system');
      expect(transcribeMock).toHaveBeenCalledTimes(2);

      const stopped = await manager.stopCall('audio-call', { autoGenerateSummary: false });
      expect(stopped.audioMeta.chunkCount).toBe(4);
      expect(stopped.audioMeta.totalBytes).toBeGreaterThan(0);
      expect(stopped.speakers).toHaveLength(2);

      await manager.close();
    });

    it('supports segment cleanup, speaker renaming, notes, action items, LLM summary + fallback, and all export formats', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          makeJsonResponse({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    title: 'Architecture Review',
                    overview: 'Team finalized the OpenFlow sync protocol.',
                    keyPoints: ['Use atomic JSON writes', 'Support offline fallback'],
                    decisions: ['Ship Build-19 tests today'],
                    actionItems: [
                      { text: 'Write features.test.ts', assignee: 'Anid', dueDate: 'Today' },
                    ],
                    followUps: ['Run full vitest suite'],
                    topics: ['Testing', 'Architecture'],
                  }),
                },
              },
            ],
          }),
        )
        .mockRejectedValueOnce(new Error('Network down'));

      const manager = createCallsManager({
        userDataDir: tmpDir,
        dictionary: [{ phrase: 'OpenFlow', replacement: 'open flow', aliases: [], caseSensitive: false, wholeWord: true, enabled: true }],
        summarizer: {
          provider: 'openai',
          openaiApiKey: 'sk-test-call',
          fetchFn: fetchMock,
        },
      });
      await manager.init();

      await manager.startCall({ id: 'edit-call', title: 'Call 2026-12-19 01:00' });
      const seg1 = await manager.addSegment('edit-call', {
        speakerLabel: 'Speaker 1',
        startMs: 0,
        endMs: 4000,
        text: 'um welcome to open flow sync review',
        applyCleanup: true,
      });
      expect(seg1.text).toContain('OpenFlow');
      expect(seg1.text.toLowerCase()).not.toContain('um ');

      const seg2 = await manager.addSegment('edit-call', {
        speakerLabel: 'Speaker 2',
        startMs: 4500,
        endMs: 8000,
        text: 'Action: please finalize the release notes.',
      });

      await manager.updateSegment('edit-call', seg2.id, {
        text: 'Action: finalize release notes before noon.',
      });
      await manager.renameSpeaker('edit-call', seg1.speakerId, 'Anid');
      await manager.reassignSegmentSpeaker('edit-call', seg2.id, {
        speakerId: seg1.speakerId,
        speakerLabel: 'Anid',
      });
      const mergedCall = await manager.mergeAdjacentSegments('edit-call', { maxGapMs: 2000 });
      expect(mergedCall.segments).toHaveLength(1);
      expect(mergedCall.segments[0].speakerLabel).toBe('Anid');

      // User notes & bookmarks
      const note = await manager.addNote('edit-call', {
        kind: 'bookmark',
        title: 'Key Decision',
        content: 'Approved atomic writes',
        timestampMs: 2500,
      });
      expect(note.kind).toBe('bookmark');
      await manager.updateNote('edit-call', note.id, { content: 'Approved atomic writes & backups' });

      await manager.stopCall('edit-call', { autoGenerateSummary: false });

      // LLM summary generation & action item toggle
      const summary = await manager.generateSummary('edit-call', { template: 'executive' });
      expect(summary.generator).toBe('llm');
      expect(summary.title).toBe('Architecture Review');
      expect(summary.actionItems).toHaveLength(1);
      expect(summary.actionItems[0].completed).toBe(false);

      const toggled = await manager.toggleActionItem('edit-call', summary.actionItems[0].id);
      expect(toggled?.completed).toBe(true);

      const afterToggle = await manager.getCall('edit-call');
      expect(afterToggle?.title).toBe('Architecture Review');
      expect(afterToggle?.summary?.markdown).toContain('[x] Write features.test.ts');

      // LLM failure with allowHeuristicFallback: false throws CallError('SUMMARY_FAILED')
      await expect(
        manager.generateSummary('edit-call', { allowHeuristicFallback: false }),
      ).rejects.toMatchObject({
        name: 'CallError',
        code: 'SUMMARY_FAILED',
      });

      // Exports in all 5 formats
      const md = await manager.exportCall('edit-call', 'markdown');
      const json = await manager.exportCall('edit-call', 'json');
      const txt = await manager.exportCall('edit-call', 'txt');
      const srt = await manager.exportCall('edit-call', 'srt');
      const vtt = await manager.exportCall('edit-call', 'vtt');

      expect(md).toContain('# Architecture Review');
      expect(md).toContain('## Notes & Bookmarks');
      expect(md).toContain('## Transcript');
      expect(JSON.parse(json).id).toBe('edit-call');
      expect(txt).toContain('Architecture Review');
      expect(srt).toContain('00:00:00,000 --> ');
      expect(vtt.startsWith('WEBVTT')).toBe(true);
      expect(vtt).toContain('<v Anid>');

      // Direct exportCallToFormat check with empty segments
      const emptyVtt = exportCallToFormat({ ...afterToggle!, segments: [] }, 'vtt');
      expect(emptyVtt).toBe('WEBVTT');

      // Filtering, stats & reload persistence
      await manager.updateCall('edit-call', { starred: true, platform: 'Zoom', tags: ['q4'] });
      const listed = await manager.listCalls({ query: 'atomic', starredOnly: true, platform: 'Zoom' });
      expect(listed.total).toBe(1);
      const stats = await manager.getStats();
      expect(stats.totalCalls).toBe(1);
      expect(stats.completedCalls).toBe(1);
      expect(stats.totalActionItems).toBe(1);
      expect(stats.topPlatforms[0]).toEqual({ platform: 'Zoom', count: 1 });

      // Delete note & call
      expect(await manager.deleteNote('edit-call', note.id)).toBe(true);
      await manager.close();

      // Reload from disk in fresh CallsManager instance
      const reloaded = createCallsManager({ userDataDir: tmpDir });
      await reloaded.init();
      const loadedCall = await reloaded.getCall('edit-call');
      expect(loadedCall?.title).toBe('Architecture Review');
      expect(loadedCall?.notes.some((n) => n.id === note.id)).toBe(false);
      expect(await reloaded.deleteCall('edit-call')).toBe(true);
      expect((await reloaded.listCalls()).total).toBe(0);
      await reloaded.close();
    });

    it('persists, queries, appends segments, clears, and exports Calls in LocalStore', async () => {
      const store = createLocalStore({ userDataDir: tmpDir });
      await store.init();

      const c1 = await store.addCall({
        id: 'store-call-1',
        title: 'Customer Onboarding',
        source: 'zoom',
        status: 'completed',
        startedAt: 1_700_000_000_000,
        endedAt: 1_700_000_120_000,
        participants: ['Anid', 'Client'],
        tags: ['sales', 'q4'],
        starred: true,
        segments: [
          { speaker: 'Anid', text: 'Welcome aboard.', startMs: 0, endMs: 2000 },
        ],
      });
      expect(c1.durationMs).toBe(120_000);
      expect(c1.wordCount).toBe(2);

      const appended = await store.appendCallSegment('store-call-1', {
        speaker: 'Client',
        text: 'Thanks, happy to get started!',
        startMs: 2500,
        endMs: 5000,
      });
      expect(appended?.segments).toHaveLength(2);
      expect(appended?.wordCount).toBe(7);

      const c2 = await store.addCall({
        id: 'store-call-2',
        title: 'Internal Standup',
        source: 'slack',
        status: 'completed',
        startedAt: 1_700_000_200_000,
        transcriptText: 'Daily status check.',
        starred: false,
      });
      expect(c2.wordCount).toBe(3);

      const searchRes = await store.listCalls({ query: 'onboarding', source: 'zoom', tag: 'sales' });
      expect(searchRes.total).toBe(1);
      expect(searchRes.items[0].id).toBe('store-call-1');

      const stats = await store.getCallStats();
      expect(stats.totalCalls).toBe(2);
      expect(stats.totalWords).toBe(10);
      expect(stats.starredCount).toBe(1);

      const removed = await store.clearCalls({ keepStarred: true });
      expect(removed).toBe(1);
      expect((await store.listCalls()).total).toBe(1);

      const exported = await store.exportAll();
      expect(exported.calls).toHaveLength(1);
      expect(exported.calls[0].id).toBe('store-call-1');

      await store.close();
    });
  });

  // =========================================================================
  // 2. Style Feature (personal / work / email / orders / ai)
  // =========================================================================

  describe('Style feature (personal / work / email / orders / ai)', () => {
    it('initializes all five built-in style categories in LocalStore and validates CRUD & defaults', async () => {
      const store = createLocalStore({ userDataDir: tmpDir });
      await store.init();

      const expectedCategories: StyleCategory[] = ['personal', 'work', 'email', 'orders', 'ai'];
      expect([...STYLE_CATEGORIES]).toEqual(expectedCategories);
      expect([...BUILT_IN_STYLE_PROFILE_IDS]).toEqual(expectedCategories);
      expect(STORE_DEFAULT_STYLE_PROFILES.map((p) => p.category)).toEqual(expectedCategories);

      const profiles = await store.listStyleProfiles();
      expect(profiles).toHaveLength(5);
      for (const cat of expectedCategories) {
        const byCat = await store.getStyleProfileByCategory(cat);
        expect(byCat.category).toBe(cat);
        expect(byCat.isBuiltIn).toBe(true);
      }

      // Built-in profiles cannot be deleted
      await expect(store.deleteStyleProfile('email')).rejects.toBeInstanceOf(StoreValidationError);

      // Adding custom profile + duplicate name validation + default switching
      const custom = await store.addStyleProfile({
        name: 'Legal Briefs',
        tone: 'formal',
        formality: 'formal',
        appBundleIds: ['com.microsoft.Word'],
        appNames: ['Microsoft Word'],
        urlPatterns: ['docs.google.com/legal'],
        isDefault: true,
      });
      expect(custom.category).toBe('custom');
      expect(custom.isDefault).toBe(true);
      expect((await store.getStyleProfileByCategory('personal')).isDefault).toBe(false);

      await expect(
        store.addStyleProfile({ name: 'legal briefs' }),
      ).rejects.toBeInstanceOf(StoreValidationError);

      // Record usage & delete custom restores 'personal' as default
      const used = await store.recordStyleProfileUsage(custom.id);
      expect(used?.usageCount).toBe(1);
      expect(used?.lastUsedAt).not.toBeNull();

      expect(await store.deleteStyleProfile(custom.id)).toBe(true);
      expect((await store.getStyleProfileByCategory('personal')).isDefault).toBe(true);

      // Reset single profile and reset all profiles
      await store.updateStyleProfile('work', { tone: 'formal', useLists: false });
      const resetWork = await store.resetStyleProfile('work');
      expect(resetWork.tone).toBe('natural');
      expect(resetWork.useLists).toBe(true);

      const resetAll = await store.resetStyleProfiles();
      expect(resetAll).toHaveLength(5);

      await store.close();
    });

    it('resolves style profiles by bundleId > url > appName > default and excludes disabled profiles', async () => {
      const store = createLocalStore({ userDataDir: tmpDir });
      await store.init();

      // Bundle ID match -> work (Slack)
      const slackByBundle = await store.resolveStyleProfileForContext({
        appBundleId: 'com.tinyspeck.slackmacgap',
        appName: 'Messages',
      });
      expect(slackByBundle?.id).toBe('work');

      // URL match -> email (Gmail)
      const gmailByUrl = await store.resolveStyleProfileForContext({
        appName: 'Google Chrome',
        url: 'https://mail.google.com/mail/u/0/#inbox',
      });
      expect(gmailByUrl?.id).toBe('email');

      // App name match -> ai (Cursor)
      const cursorByName = await store.resolveStyleProfileForContext({
        appName: 'Cursor',
      });
      expect(cursorByName?.id).toBe('ai');

      // Configure orders app match and verify resolution
      await store.updateStyleProfile('orders', {
        appNames: ['DoorDash'],
        urlPatterns: ['doordash.com'],
      });
      const ordersMatch = await store.resolveStyleProfileForContext({
        url: 'https://www.doordash.com/checkout',
      });
      expect(ordersMatch?.id).toBe('orders');

      // Unknown context falls back to default (personal)
      const fallback = await store.resolveStyleProfileForContext({
        appName: 'Unknown App',
      });
      expect(fallback?.id).toBe('personal');

      // Disabling a matched profile prevents it from matching
      await store.updateStyleProfile('work', { enabled: false });
      const disabledWorkFallback = await store.resolveStyleProfileForContext({
        appBundleId: 'com.tinyspeck.slackmacgap',
      });
      expect(disabledWorkFallback?.id).toBe('personal');

      // Filtering by enabledOnly & query
      const enabledOnly = await store.listStyleProfiles({ enabledOnly: true });
      expect(enabledOnly).toHaveLength(4);
      const aiSearch = await store.listStyleProfiles({ query: 'chatgpt' });
      expect(aiSearch.map((p) => p.id)).toEqual(['ai']);

      await store.close();
    });

    it('formats live style previews accurately across personal, work, email, orders, and ai profiles', () => {
      expect(STYLE_CATEGORY_META.map((m) => m.id)).toEqual([
        'personal',
        'work',
        'email',
        'orders',
        'ai',
      ]);

      const profiles = cloneDefaultStyleProfiles();

      // 1. Personal: removes fillers, smart formats time ("seven thirty" -> "7:30")
      const personalPreview = formatStylePreview(profiles.personal);
      expect(personalPreview).not.toMatch(/\buh\b/i);
      expect(personalPreview).toContain('7:30');

      // 2. Work: removes fillers, concise phrasing, preserves "PR" & "10 minutes"
      const workPreview = formatStylePreview(profiles.work);
      expect(workPreview).toContain('PR');
      expect(workPreview).not.toMatch(/\bum\b/i);

      // 3. Email: wraps output with greeting and sign-off (formal formality maps "hi sarah" -> "Dear Sarah,")
      const emailPreview = formatStylePreview(profiles.email);
      expect(emailPreview).toMatch(/^(?:Dear|Hi) Sarah,/);
      expect(emailPreview).toContain('Thursday afternoon');
      expect(emailPreview.endsWith('Best,')).toBe(true);

      // 4. Orders: splits itemized request into bullet points & converts spoken numbers
      const ordersPreview = formatStylePreview(profiles.orders);
      expect(ordersPreview).toContain('- 2 iced oat lattes');
      expect(ordersPreview).toContain('- 1 blueberry muffin');
      expect(ordersPreview).toContain('- Leave it at the front porch');

      // 5. AI: structured lead + bullet points + technical terms preserved
      const aiPreview = formatStylePreview(profiles.ai);
      expect(aiPreview).toContain('TypeScript');
      expect(aiPreview).toContain('AbortController');
      expect(aiPreview).toContain('\n- ');

      // Custom systemPrompt note & empty fallback
      const customNote = formatStylePreview(
        { ...profiles.personal, systemPrompt: 'Keep sentences under 8 words' },
        'uh hey there',
      );
      expect(customNote).toContain('[Prompt rule: Keep sentences under 8 words]');
      expect(formatStylePreview({ ...profiles.personal, exampleInput: '' }, '   ')).toContain(
        'Enter or speak a sample sentence',
      );
    });

    it('detects and applies personal/work/email/orders/ai style profiles in transcriber cleanup', () => {
      expect(normalizeStyleProfileId('personal')).toBe('personal_message');
      expect(normalizeStyleProfileId('work')).toBe('work');
      expect(normalizeStyleProfileId('email')).toBe('email');
      expect(normalizeStyleProfileId('orders')).toBe('orders');
      expect(normalizeStyleProfileId('ai')).toBe('ais');

      expect(
        detectStyleProfileFromContext({
          appName: 'Messages',
          bundleId: 'com.apple.MobileSMS',
        }),
      ).toBe('personal_message');
      expect(
        detectStyleProfileFromContext({
          appName: 'Slack',
          bundleId: 'com.tinyspeck.slackmacgap',
        }),
      ).toBe('work');
      expect(
        detectStyleProfileFromContext({
          appName: 'Google Chrome',
          url: 'https://mail.google.com/mail/u/0/',
        }),
      ).toBe('email');
      expect(
        detectStyleProfileFromContext({
          appName: 'Cursor',
          url: 'https://claude.ai/new',
        }),
      ).toBe('ais');

      const personalResolved = resolveStyleProfile({ styleProfile: 'personal' });
      expect(personalResolved?.id).toBe('personal_message');

      const personalClean = cleanupTranscript('uh hey are you free tonight', {
        styleProfile: 'personal',
      });
      expect(personalClean.text).toBe('Hey are you free tonight');

      const emailClean = cleanupTranscript(
        'hi Sarah, thanks for sending over the latest quarterly proposal. Best, Anid',
        { styleProfile: 'email' },
      );
      expect(emailClean.text).toBe(
        'Hi Sarah,\n\nThanks for sending over the latest quarterly proposal.\n\nBest,\nAnid',
      );

      const ordersClean = cleanupTranscript(
        'two iced oat lattes next item one blueberry muffin',
        { styleProfile: 'orders' },
      );
      expect(ordersClean.text).toContain('\n- One blueberry muffin');

      const aiClean = cleanupTranscript('uh write a function in `useEffect`', {
        styleProfile: 'ai',
      });
      expect(aiClean.text).toContain('`useEffect`');
    });
  });

  // =========================================================================
  // 3. Transform Keyword Prompt Polishing
  // =========================================================================

  describe('Transform keyword prompt polishing', () => {
    it('parses, merges, and extracts inline keywords/hashtags without corrupting URLs or C#', () => {
      expect(parseKeywords('  #React, TypeScript ; typescript | Vitest\nOpenFlow ')).toEqual([
        'React',
        'TypeScript',
        'Vitest',
        'OpenFlow',
      ]);
      expect(parseKeywords('a, b, c, d', { maxKeywords: 2 })).toEqual(['a', 'b']);
      expect(mergeKeywords(['T3', 'auth'], '#Auth, PostgreSQL')).toEqual([
        'T3',
        'auth',
        'PostgreSQL',
      ]);

      const extracted = extractInlineKeywords(
        'Fix https://example.com/docs#section and ticket #42 in C# using #OpenFlow.\nKeywords: PostgreSQL, Vitest\nTags: auth, #PostgreSQL',
      );
      expect(extracted.keywords).toEqual(['PostgreSQL', 'Vitest', 'auth', 'OpenFlow']);
      expect(extracted.cleanedTranscript).toContain('https://example.com/docs#section');
      expect(extracted.cleanedTranscript).toContain('ticket #42 in C#');
      expect(extracted.cleanedTranscript).not.toContain('Keywords:');
      expect(extracted.cleanedTranscript).not.toContain('Tags:');
    });

    it('matches spoken KeywordRules across prefix, suffix, exact, anywhere, regex, and priority order', () => {
      const baseRule = {
        id: 'r1',
        name: 'Base',
        keywords: ['polish prompt'],
        matchPosition: 'prefix' as const,
        caseSensitive: false,
        stripKeyword: true,
        action: 'transform' as const,
        transformPresetId: 'structured-prompt',
        priority: 10,
        enabled: true,
        usageCount: 0,
        createdAt: 1,
        updatedAt: 1,
      };

      const rules: KeywordRule[] = [
        { ...baseRule, id: 'low', priority: 1, keywords: ['prompt'], matchPosition: 'anywhere' },
        { ...baseRule, id: 'disabled', priority: 100, enabled: false, keywords: ['polish'] },
        { ...baseRule, id: 'high', priority: 20, keywords: ['polish prompt'], matchPosition: 'prefix' },
        { ...baseRule, id: 'suffix', priority: 15, keywords: ['send to t3'], matchPosition: 'suffix', action: 'send-t3-note' },
        { ...baseRule, id: 'exact', priority: 12, keywords: ['summarize call'], matchPosition: 'exact' },
        { ...baseRule, id: 'regex', priority: 8, keywords: ['bad[unclosed', '\\bdeploy\\s+prod\\b'], matchPosition: 'regex' },
      ];

      // Priority chooses 'high' over 'low' and ignores 'disabled'
      const prefixMatch = matchKeywordRules('Polish prompt: build a login form', rules);
      expect(prefixMatch?.rule.id).toBe('high');
      expect(prefixMatch?.remainingText).toBe('build a login form');

      const suffixMatch = matchKeywordRules('Refactor billing flow, send to T3.', rules);
      expect(suffixMatch?.rule.id).toBe('suffix');
      expect(suffixMatch?.remainingText).toBe('Refactor billing flow');

      const exactMatch = matchKeywordRules('Summarize call!', rules);
      expect(exactMatch?.rule.id).toBe('exact');
      expect(exactMatch?.remainingText).toBe('');

      const regexMatch = matchKeywordRules('Please deploy prod now', rules);
      expect(regexMatch?.rule.id).toBe('regex');
      expect(regexMatch?.matchedKeyword).toBe('deploy prod');

      expect(matchKeywordRules('Nothing matches here', rules)).toBeNull();
    });

    it('builds structured prompt templates, LLM messages, section parses, and YAML note markdown', () => {
      expect(Object.keys(TRANSFORM_PRESETS)).toEqual([
        'structured-prompt',
        'coding-task',
        'note',
        'summary',
        'action-items',
        'custom',
      ]);

      const cleaned = cleanSpokenTranscriptBasic(
        'uh i want to update auth.ts before 10:30, you know, without breaking tests',
      );
      expect(cleaned).toContain('I want to update auth.ts');
      expect(cleaned).toContain('10:30');
      expect(cleaned.toLowerCase()).not.toContain('uh ');

      const contextLine = formatContextSummary({
        appName: 'Cursor',
        windowTitle: 'open-flow',
        url: 'https://github.com/open-flow',
        selectedText: 'export function transform() {}',
      });
      expect(contextLine).toContain('App: Cursor | Window: open-flow');
      expect(contextLine).toContain('Selected Text: "export function transform() {}"');

      expect(derivePromptTitle('Please build an offline cache for audio chunks')).toBe(
        'Build an offline cache for audio chunks',
      );

      const coding = buildStructuredPromptTemplate({
        transcript:
          'Build a prompt polisher in TypeScript. Preserve exact technical keywords. Do not modify unrelated files. Verify all unit tests pass.',
        keywords: ['TypeScript', 'OpenFlow'],
        preset: 'coding-task',
        writingStyle: 'technical',
        customInstructions: 'Keep functions small.',
      });
      expect(coding.prompt).toContain('## Goal');
      expect(coding.prompt).toContain('## Keywords & Focus');
      expect(coding.prompt).toContain('- TypeScript');
      expect(coding.prompt).toContain('## Implementation Requirements');
      expect(coding.prompt).toContain('## Constraints');
      expect(coding.sections.constraints).toContain('Do not modify unrelated files.');
      expect(coding.sections.acceptanceCriteria).toContain('Verify all unit tests pass.');

      const actionItems = buildStructuredPromptTemplate({
        transcript: 'Draft Q4 roadmap. Review budget constraints. Confirm launch date.',
        keywords: ['Roadmap'],
        preset: 'action-items',
      });
      expect(actionItems.prompt).toContain('- [ ] Draft Q4 roadmap.');

      const llmMsgs = buildTransformLlmMessages({
        cleanedTranscript: 'Ship OpenFlow v1.',
        keywords: ['OpenFlow'],
        preset: 'note',
        writingStyle: 'concise',
        language: 'en',
        customInstructions: 'Use bullet lists.',
      });
      expect(llmMsgs.systemPrompt).toContain('Target writing style: concise.');
      expect(llmMsgs.systemPrompt).toContain('Output language: en.');
      expect(llmMsgs.userPrompt).toContain('User Keywords: OpenFlow');
      expect(llmMsgs.userPrompt).toContain('<transcript>\nShip OpenFlow v1.\n</transcript>');

      const parsed = parseStructuredPromptSections(
        '# Custom Prompt\n\n## Goal\nPolish dictation.\n\n## Keywords\n- `OpenFlow`\n\n## Constraints\n- Never invent facts.',
        { rawTranscript: 'polish dictation', keywords: ['TypeScript'] },
      );
      expect(parsed.title).toBe('Custom Prompt');
      expect(parsed.goal).toBe('Polish dictation.');
      expect(parsed.keywords).toEqual(['TypeScript', 'OpenFlow']);
      expect(parsed.constraints).toEqual(['Never invent facts.']);

      const noteMd = formatNoteMarkdown({
        title: 'Voice "Note"',
        structuredPrompt: '# Voice "Note"\n\n## Summary\nReady.',
        keywords: ['OpenFlow'],
        rawTranscript: 'raw line 1\nraw line 2',
        preset: 'note',
        createdAt: Date.UTC(2026, 11, 19, 1, 0, 0),
        appName: 'Cursor',
        tags: ['t3'],
      });
      expect(noteMd).toContain('title: "Voice \\"Note\\""');
      expect(noteMd).toContain('keywords: ["OpenFlow", "t3"]');
      expect(noteMd).toContain('> raw line 1\n> raw line 2');
      expect(slugifyTitle('Build-19: Calls, Style & Transform!')).toBe(
        'build-19-calls-style-transform',
      );
    });

    it('polishes voice transcripts with PromptTransformer (heuristic, LLM retry/fallback, and delivery targets)', async () => {
      // 1. Offline heuristic keyword prompt polishing
      const offlineResult = await transformTranscript(
        {
          transcript:
            'um please build a postgresql migration script for openflow. do not drop user tables. verify with vitest. #Migration\nKeywords: PostgreSQL, OpenFlow',
          keywords: ['T3'],
          preset: 'coding-task',
          provider: 'heuristic',
        },
      );
      expect(offlineResult.providerUsed).toBe('heuristic');
      expect(offlineResult.keywords).toEqual(['T3', 'PostgreSQL', 'OpenFlow', 'Migration']);
      expect(offlineResult.cleanedTranscript).toContain('PostgreSQL');
      expect(offlineResult.cleanedTranscript).toContain('OpenFlow');
      expect(offlineResult.structuredPrompt).toContain('- OpenFlow');
      expect(offlineResult.sections.constraints.some((c) => /do not drop/i.test(c))).toBe(true);
      expect(offlineResult.sections.acceptanceCriteria.some((a) => /verify/i.test(a))).toBe(true);

      // 2. Empty transcript & pre-aborted signal errors
      await expect(transformTranscript({ transcript: '   ' })).rejects.toMatchObject({
        name: 'TransformerError',
        code: 'EMPTY_TRANSCRIPT',
      });
      const ac = new AbortController();
      ac.abort('cancelled');
      await expect(
        createPromptTransformer().transform({ transcript: 'Hello world' }, { signal: ac.signal }),
      ).rejects.toMatchObject({
        name: 'TransformerError',
        code: 'ABORTED',
      });

      // 3. LLM polishing with retry on 429, stripping ```markdown fence, and T3 + NoteBot delivery
      const fetchMock = vi
        .fn<typeof fetch>()
        // Attempt 1: OpenAI 429 rate-limit
        .mockResolvedValueOnce(makeJsonResponse({ error: 'rate limited' }, 429, { 'retry-after': '0' }))
        // Attempt 2: OpenAI success with markdown fence
        .mockResolvedValueOnce(
          makeJsonResponse({
            choices: [
              {
                message: {
                  content:
                    '```markdown\n# Polished Task\n\n## Goal\nImplement keyword polishing.\n\n## Keywords & Focus\n- OpenFlow\n- T3\n\n## Constraints\n- Keep scope tight.\n```',
                },
              },
            ],
          }),
        )
        // T3 HTTP delivery success
        .mockResolvedValueOnce(makeJsonResponse({ threadId: 'thread-abc' }, 200))
        // NoteBot webhook delivery success
        .mockResolvedValueOnce(makeJsonResponse({ ok: true }, 201));

      const transformer = new PromptTransformer({
        provider: 'openai',
        openaiApiKey: 'sk-test-transform',
        maxRetries: 1,
        fetchFn: fetchMock,
      });

      const noteDir = path.join(tmpDir, 'notes');
      const llmResult = await transformer.transform({
        transcript: 'uh implement keyword polishing for openflow and t3',
        keywords: ['OpenFlow', 'T3'],
        t3: {
          enabled: true,
          mode: 'http',
          endpointUrl: 'https://t3.local/api/ingest',
          authToken: 'secret-token',
        },
        noteBot: {
          enabled: true,
          mode: 'both',
          outputDir: noteDir,
          webhookUrl: 'https://notes.local/webhook',
          tags: ['voice'],
        },
      });

      expect(llmResult.providerUsed).toBe('openai');
      expect(llmResult.fallbackUsed).toBe(false);
      expect(llmResult.structuredPrompt.startsWith('# Polished Task')).toBe(true);
      expect(llmResult.deliveries.t3?.success).toBe(true);
      expect(llmResult.deliveries.t3?.threadId).toBe('thread-abc');
      expect(llmResult.deliveries.noteBot?.success).toBe(true);

      const savedFiles = await fsp.readdir(noteDir);
      expect(savedFiles).toHaveLength(1);
      const savedNote = await fsp.readFile(path.join(noteDir, savedFiles[0]), 'utf8');
      expect(savedNote).toContain('keywords: ["OpenFlow", "T3", "voice"]');

      // 4. T3 CLI & Clipboard delivery + fallback when LLM fails
      const runCommandMock = vi.fn<CommandRunner>(async () => ({
        stdout: JSON.stringify({ thread: { id: 'cli-thread-99' } }),
        stderr: '',
      }));
      const writeClipboardMock = vi.fn(async () => undefined);
      const failingFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));

      const cliTransformer = new PromptTransformer({
        provider: 'anthropic',
        anthropicApiKey: 'sk-ant-test',
        allowFallback: true,
        maxRetries: 0,
        fetchFn: failingFetch,
        runCommandFn: runCommandMock,
        writeClipboardFn: writeClipboardMock,
      });

      const fallbackRes = await cliTransformer.transform({
        transcript: 'Prepare release checklist for OpenFlow',
        keywords: ['Release'],
        t3: { enabled: true, mode: 'cli', project: 'open-flow', wait: true },
      });
      expect(fallbackRes.providerUsed).toBe('heuristic');
      expect(fallbackRes.fallbackUsed).toBe(true);
      expect(fallbackRes.warnings.length).toBeGreaterThan(0);
      expect(fallbackRes.deliveries.t3?.success).toBe(true);
      expect(fallbackRes.deliveries.t3?.threadId).toBe('cli-thread-99');
      expect(runCommandMock).toHaveBeenCalledWith(
        't3',
        expect.arrayContaining(['thread', 'start', '--json', '--wait', 'open-flow', '-']),
        expect.objectContaining({ stdin: expect.stringContaining('# Prepare Release checklist') }),
      );

      // Clipboard delivery & throwOnDeliveryError
      const clipOutcome = await cliTransformer.deliverToT3(fallbackRes, { mode: 'clipboard' });
      expect(clipOutcome.success).toBe(true);
      expect(writeClipboardMock).toHaveBeenCalledWith(fallbackRes.structuredPrompt);

      await expect(
        cliTransformer.transform({
          transcript: 'Test missing endpoint',
          provider: 'heuristic',
          t3: { enabled: true, mode: 'http', endpointUrl: 'not-a-url' },
          throwOnDeliveryError: true,
        }),
      ).rejects.toMatchObject({
        name: 'TransformerError',
        code: 'DELIVERY_FAILED',
      });

      // Missing API key with allowFallback: false
      await expect(
        new PromptTransformer({ provider: 'openai', allowFallback: false }).transform({
          transcript: 'Needs key',
        }),
      ).rejects.toBeInstanceOf(TransformerError);

      // createTransformerFromSettings maps SharedSettings cleanly
      const fromShared = createTransformerFromSettings({
        general: {
          launchAtLogin: false,
          showDockIcon: true,
          showInMenuBar: true,
          overlayPosition: 'bottom',
          overlayAlwaysVisible: false,
          soundEffects: false,
          theme: 'system',
        },
        hotkeys: {
          pushToTalk: 'Alt+Space',
          toggleDictation: 'CommandOrControl+Shift+Space',
          commandMode: 'CommandOrControl+Shift+K',
          cancelKey: 'Escape',
        },
        audio: {
          inputDeviceId: 'default',
          sampleRate: 16000,
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
          silenceTimeoutMs: 1500,
          minSpeechDurationMs: 250,
          muteSystemAudioWhileRecording: false,
        },
        transcription: {
          sttProvider: 'openai',
          sttModel: 'whisper-1',
          language: 'en',
          openaiApiKey: 'sk-from-settings',
          groqApiKey: '',
          deepgramApiKey: '',
          localWhisperModelPath: '',
          customEndpointUrl: '',
        },
        formatting: {
          enablePostProcessing: true,
          llmProvider: 'openai',
          llmModel: 'gpt-4o',
          anthropicApiKey: '',
          ollamaBaseUrl: '',
          customLlmEndpointUrl: '',
          defaultStyle: 'natural',
          removeFillerWords: true,
          autoPunctuation: true,
          autoCapitalization: true,
          smartFormatting: true,
          appStyleOverrides: {},
          customPrompt: '',
        },
        privacy: {
          saveHistory: true,
          historyRetentionDays: 30,
          sendAnalytics: false,
        },
      } satisfies SharedSettings);
      expect(fromShared.getCapabilities().openaiConfigured).toBe(true);
      expect(fromShared.getCapabilities().effectiveProvider).toBe('openai');
    });

    it('manages Transform Presets and Transform History in LocalStore', async () => {
      const store = createLocalStore({ userDataDir: tmpDir });
      await store.init();

      const defaults = await store.listTransformPresets();
      expect(defaults.length).toBeGreaterThanOrEqual(3);

      const customPreset = await store.addTransformPreset({
        name: 'Keyword Prompt Polisher',
        description: 'Polishes voice dictation with explicit keywords.',
        prompt: 'Polish transcript and highlight keywords.',
        category: 'prompt',
        outputFormat: 'markdown',
        pinned: true,
      });
      expect(customPreset.pinned).toBe(true);
      expect(customPreset.outputFormat).toBe('markdown');

      await expect(
        store.addTransformPreset({ name: 'keyword prompt polisher', prompt: 'dup' }),
      ).rejects.toBeInstanceOf(StoreValidationError);

      const updated = await store.updateTransformPreset(customPreset.id, {
        description: 'Updated description',
      });
      expect(updated?.description).toBe('Updated description');

      const used = await store.recordTransformPresetUsage(customPreset.id);
      expect(used?.usageCount).toBe(1);

      const h1 = await store.addTransformHistoryEntry({
        presetId: customPreset.id,
        prompt: customPreset.prompt,
        inputText: 'uh build auth',
        outputText: '# Build Auth\n\n## Goal\nImplement auth.',
        starred: true,
      });
      expect(h1.presetName).toBe('Keyword Prompt Polisher');
      expect(h1.inputWordCount).toBe(3);
      expect(h1.outputWordCount).toBeGreaterThan(3);

      const h2 = await store.addTransformHistoryEntry({
        inputText: 'quick note',
        outputText: 'Quick note.',
        starred: false,
      });
      await store.updateTransformHistoryEntry(h2.id, { outputText: 'Quick updated note.' });
      expect((await store.getTransformHistoryEntry(h2.id))?.outputWordCount).toBe(3);

      const pinnedPresets = await store.listTransformPresets({ pinnedOnly: true });
      expect(pinnedPresets.some((p) => p.id === customPreset.id)).toBe(true);

      const removedHistory = await store.clearTransformHistory({ keepStarred: true });
      expect(removedHistory).toBe(1);
      expect((await store.listTransformHistory()).total).toBe(1);

      expect(await store.deleteTransformPreset(customPreset.id)).toBe(true);
      await store.resetTransformPresets();
      await store.close();
    });
  });
});
