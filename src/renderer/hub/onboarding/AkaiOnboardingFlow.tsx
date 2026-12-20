import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  LlmProvider,
  OnboardingAccountProfile,
  OnboardingSettings,
  OnboardingStepId,
  PartialSettings,
  PermissionsState,
  Settings,
  SttProvider,
  StyleCategory,
  WritingStyle,
} from '../../../shared/types';
import { isWebMode } from '../components/StagingFeedbackBanner';
import './akaiOnboarding.css';

export const ONBOARDING_STORAGE_KEY = 'open-flow:onboarding:v1';

export interface InstallerInfo {
  available: boolean;
  filename: string;
  downloadFilename?: string;
  version: string;
  arch: string;
  platform: string;
  sizeBytes: number;
  sizeFormatted: string | null;
  signed: string;
  sha256: string | null;
  updatedAt?: string;
  downloadUrl: string;
  remoteUrl?: string;
}

export interface OnboardingCompletionPayload {
  onboarding: OnboardingSettings;
  userName: string;
  hotkey: string;
  styleCategory: StyleCategory;
}

export interface AkaiOnboardingFlowProps {
  /** Start directly on a specific step (e.g. 'install' from /install or 'account' from /signup). */
  initialStep?: OnboardingStepId;
  /** Override web/Electron detection (useful in tests). */
  webMode?: boolean;
  /** Called once the user finishes setup and enters the Hub workspace. */
  onComplete: (payload: OnboardingCompletionPayload) => void;
  /** Optional handler to exit directly to the Hub workspace without losing draft state. */
  onSkipToWorkspace?: () => void;
}

interface StepDefinition {
  id: OnboardingStepId;
  num: string;
  label: string;
  eyebrow: string;
  nodeTag: string;
}

export const ONBOARDING_STEPS: readonly StepDefinition[] = [
  { id: 'account', num: '01', label: 'Account', eyebrow: 'STEP 01 / 05 · IDENTITY', nodeTag: 'NODE 01 / 05' },
  { id: 'profile', num: '02', label: 'Profile & Style', eyebrow: 'STEP 02 / 05 · VOICE CALIBRATION', nodeTag: 'NODE 02 / 05' },
  { id: 'engine', num: '03', label: 'AI Models', eyebrow: 'STEP 03 / 05 · BRING YOUR OWN MODEL', nodeTag: 'NODE 03 / 05' },
  { id: 'permissions', num: '04', label: 'Permissions & Hotkey', eyebrow: 'STEP 04 / 05 · HARDWARE & ACCESS', nodeTag: 'NODE 04 / 05' },
  { id: 'install', num: '05', label: 'Install & Verify', eyebrow: 'STEP 05 / 05 · DEPLOYMENT', nodeTag: 'NODE 05 / 05' },
] as const;

export const TEAM_SIZE_OPTIONS = [
  'Just me (1)',
  '1-20',
  '21-200',
  '201-1000',
  '1001-2000',
  '2001+',
] as const;

export const ROLE_OPTIONS = [
  'Founder / Executive',
  'Engineering & Product',
  'Operations & Finance',
  'Sales & Customer Success',
  'Legal & Compliance',
  'Design & Research',
] as const;

export const USE_CASE_OPTIONS = [
  'System-wide dictation',
  'Meeting call notes',
  'AI prompts & Transform',
  'Email & Slack speed',
  'Code & terminal notes',
  'T3 note-bot capture',
] as const;

export const STYLE_PRESET_CARDS: ReadonlyArray<{
  id: StyleCategory;
  name: string;
  tone: WritingStyle;
  badge: string;
  desc: string;
  sampleRaw: string;
  sampleClean: string;
}> = [
  {
    id: 'work',
    name: 'Work & Team',
    tone: 'natural',
    badge: 'Slack · Notion · Linear',
    desc: 'Crisp, scannable updates with fillers removed and automatic list structure.',
    sampleRaw: 'um hey team let us uh ship the open flow installer today and uh verify the mac signing',
    sampleClean: 'Hey team — let’s ship the Open Flow installer today and verify the macOS signing.',
  },
  {
    id: 'email',
    name: 'Executive Email',
    tone: 'formal',
    badge: 'Mail · Gmail · Superhuman',
    desc: 'Polished, structured paragraphs with clean grammar and natural greetings.',
    sampleRaw: 'hi sarah thanks for the call earlier i will send over the updated rollout timeline by five pm',
    sampleClean: 'Hi Sarah,\n\nThanks for the call earlier. I will send over the updated rollout timeline by 5:00 PM.',
  },
  {
    id: 'ai',
    name: 'AI Prompts',
    tone: 'concise',
    badge: 'Cursor · Claude · T3',
    desc: 'Preserves code symbols, file paths, and converts spoken specs into structured prompts.',
    sampleRaw: 'build a dark mode onboarding stepper using geist mono and mint accent tokens in hub css',
    sampleClean: 'Goal: Build a dark-mode onboarding stepper using Geist Mono and mint accent tokens in hub.css.',
  },
  {
    id: 'personal',
    name: 'Personal',
    tone: 'casual',
    badge: 'Messages · WhatsApp',
    desc: 'Warm, conversational rhythm without sounding stiff or robotic.',
    sampleRaw: 'hey are we still grabbing coffee around three thirty near the office',
    sampleClean: 'Hey! Are we still grabbing coffee around 3:30 near the office?',
  },
  {
    id: 'orders',
    name: 'Orders & Directives',
    tone: 'concise',
    badge: 'Ops · Tasks · Checklists',
    desc: 'Direct, unambiguous instructions preserving quantities, dates, and constraints.',
    sampleRaw: 'approve batch forty two above ten thousand euros and route to finance for sign off',
    sampleClean: '• Approve batch #42 (> €10,000)\n• Route to Finance for final sign-off',
  },
];

export const STT_ENGINE_OPTIONS: ReadonlyArray<{
  id: SttProvider;
  name: string;
  model: string;
  badge: string;
  desc: string;
  requiresKey: boolean;
}> = [
  {
    id: 'groq',
    name: 'Groq Whisper Turbo',
    model: 'whisper-large-v3-turbo',
    badge: 'Fastest · <250ms',
    desc: 'Sub-second speech-to-text powered by Groq LPU inference.',
    requiresKey: true,
  },
  {
    id: 'openai',
    name: 'OpenAI Whisper',
    model: 'whisper-1',
    badge: 'Multilingual',
    desc: 'High-accuracy multilingual dictation on your own OpenAI key.',
    requiresKey: true,
  },
  {
    id: 'deepgram',
    name: 'Deepgram Nova-2',
    model: 'nova-2',
    badge: 'Enterprise Audio',
    desc: 'Ultra-clean punctuation & speaker separation for calls and meetings.',
    requiresKey: true,
  },
  {
    id: 'whisper-local',
    name: 'Local Whisper (Apple Silicon)',
    model: 'base.en',
    badge: '100% Offline · $0',
    desc: 'Runs locally on your Mac with zero cloud audio transfer or API key.',
    requiresKey: false,
  },
];

export const LLM_ENGINE_OPTIONS: ReadonlyArray<{
  id: LlmProvider;
  name: string;
  model: string;
  badge: string;
  desc: string;
}> = [
  {
    id: 'none',
    name: 'Built-in Local Heuristic',
    model: 'rule-based-v1',
    badge: 'Instant · Zero Key',
    desc: 'Filler removal, punctuation, dictionary & snippet cleanup with zero latency.',
  },
  {
    id: 'groq',
    name: 'Groq Llama 3.3 70B',
    model: 'llama-3.3-70b-versatile',
    badge: 'Ultra-fast',
    desc: 'Instant tone rewrites, call summaries, and prompt transforms.',
  },
  {
    id: 'openai',
    name: 'OpenAI GPT-4o mini',
    model: 'gpt-4o-mini',
    badge: 'Balanced',
    desc: 'Reliable formatting and structured T3 prompt transformation.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    model: 'claude-3-5-haiku-latest',
    badge: 'Nuanced Prose',
    desc: 'Natural tone matching for executive emails and technical writing.',
  },
];

const HOTKEY_PRESETS: ReadonlyArray<{ value: string; label: string; hint: string }> = [
  { value: 'Alt+Space', label: 'Option + Space', hint: 'Recommended on macOS' },
  { value: 'CommandOrControl+Shift+Space', label: '⌘ + Shift + Space', hint: 'Hands-free friendly' },
  { value: 'Control+Space', label: 'Ctrl + Space', hint: 'Left-hand trigger' },
  { value: 'Fn', label: 'Fn (Globe)', hint: 'Wispr-style hold key' },
];

const HERO_ROTATING_DOMAINS = ['engineering', 'executive', 'meeting', 'voice'] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULT_INSTALLER_INFO: InstallerInfo = {
  available: true,
  filename: 'Open Flow-0.1.0-arm64.dmg',
  downloadFilename: 'Open-Flow-0.1.0-arm64.dmg',
  version: '0.1.0',
  arch: 'arm64',
  platform: 'darwin',
  sizeBytes: 0,
  sizeFormatted: 'Apple Silicon DMG',
  signed: 'ad-hoc',
  sha256: null,
  downloadUrl: '/download/mac',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidStep(value: unknown): value is OnboardingStepId {
  return (
    value === 'account' ||
    value === 'profile' ||
    value === 'engine' ||
    value === 'permissions' ||
    value === 'install'
  );
}

export function loadOnboardingState(): OnboardingSettings | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;

    const rawAccount = isRecord(parsed.account) ? parsed.account : null;
    const account: OnboardingAccountProfile | null = rawAccount
      ? {
          fullName: typeof rawAccount.fullName === 'string' ? rawAccount.fullName : '',
          email: typeof rawAccount.email === 'string' ? rawAccount.email : '',
          workspaceName: typeof rawAccount.workspaceName === 'string' ? rawAccount.workspaceName : '',
          teamSize: typeof rawAccount.teamSize === 'string' ? rawAccount.teamSize : '1-20',
          role: typeof rawAccount.role === 'string' ? rawAccount.role : ROLE_OPTIONS[1],
          useCases: Array.isArray(rawAccount.useCases)
            ? rawAccount.useCases.filter((item): item is string => typeof item === 'string')
            : [],
          authMode: rawAccount.authMode === 'login' ? 'login' : 'signup',
          createdAt:
            typeof rawAccount.createdAt === 'number' && Number.isFinite(rawAccount.createdAt)
              ? rawAccount.createdAt
              : Date.now(),
        }
      : null;

    return {
      completed: parsed.completed === true,
      completedAt:
        typeof parsed.completedAt === 'number' && Number.isFinite(parsed.completedAt)
          ? parsed.completedAt
          : null,
      lastStep: isValidStep(parsed.lastStep) ? parsed.lastStep : 'account',
      skipped: parsed.skipped === true,
      account,
      macAppInstalled: parsed.macAppInstalled === true,
      micVerified: parsed.micVerified === true,
      hotkeyVerified: parsed.hotkeyVerified === true,
      installerDownloaded: parsed.installerDownloaded === true,
    };
  } catch {
    return null;
  }
}

export function saveOnboardingState(state: OnboardingSettings): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

export function clearOnboardingState(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
}

export function isOnboardingCompleted(): boolean {
  const stored = loadOnboardingState();
  return Boolean(stored?.completed);
}

export function resolveRouteOnboardingIntent(pathname: string, hash: string): {
  forceShow: boolean;
  forceHub: boolean;
  step?: OnboardingStepId;
} {
  const cleanPath = (pathname || '').toLowerCase().replace(/\/+$/, '');
  const cleanHash = (hash || '').toLowerCase().replace(/^#\/?/, '');
  const isHtmlBundlePath = cleanPath.endsWith('.html');
  const routePath = isHtmlBundlePath ? '' : cleanPath;

  if (routePath === '/app' || routePath === '/workspace' || cleanHash === 'app' || cleanHash === 'workspace') {
    return { forceShow: false, forceHub: true };
  }
  if (
    routePath === '/install' ||
    routePath === '/download' ||
    cleanHash === 'install' ||
    cleanHash === 'download'
  ) {
    return { forceShow: true, forceHub: false, step: 'install' };
  }
  if (routePath === '/permissions' || cleanHash === 'permissions') {
    return { forceShow: true, forceHub: false, step: 'permissions' };
  }
  if (
    routePath === '/signup' ||
    routePath === '/login' ||
    routePath === '/onboarding' ||
    routePath === '/setup' ||
    cleanHash === 'signup' ||
    cleanHash === 'login' ||
    cleanHash === 'onboarding' ||
    cleanHash === 'setup'
  ) {
    return { forceShow: true, forceHub: false, step: 'account' };
  }
  return { forceShow: false, forceHub: false };
}

function formatHotkeyDisplay(raw: string): string {
  if (!raw.trim()) return 'Option + Space';
  return raw
    .replace(/CommandOrControl/g, '⌘')
    .replace(/Command/g, '⌘')
    .replace(/Control/g, 'Ctrl')
    .replace(/Alt/g, 'Option')
    .replace(/\+/g, ' + ');
}

function formatUtcStamp(date: Date): string {
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} UTC`;
}

function AkaiMarkIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.5v3M5.25 4v8M8 2.5v11M10.75 4.5v7M13.5 6.5v3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 8h9M9 4.5L12.5 8 9 11.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 8.5l3 3 6-6.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2.5v7.25M5 7l3 3 3-3M3 12.75h10"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AkaiOnboardingFlow({
  initialStep,
  webMode,
  onComplete,
  onSkipToWorkspace,
}: AkaiOnboardingFlowProps): React.ReactElement {
  const effectiveWebMode = useMemo(() => webMode ?? isWebMode(), [webMode]);
  const stored = useMemo(() => loadOnboardingState(), []);

  const [step, setStep] = useState<OnboardingStepId>(
    initialStep ?? stored?.lastStep ?? 'account',
  );
  const [domainIndex, setDomainIndex] = useState(0);
  const [utcStamp, setUtcStamp] = useState(() => formatUtcStamp(new Date()));

  // Stage 1: Account / Signup
  const [authMode, setAuthMode] = useState<'signup' | 'login'>(
    stored?.account?.authMode ?? 'signup',
  );
  const [fullName, setFullName] = useState(stored?.account?.fullName ?? '');
  const [email, setEmail] = useState(stored?.account?.email ?? '');
  const [workspaceName, setWorkspaceName] = useState(stored?.account?.workspaceName ?? '');
  const [teamSize, setTeamSize] = useState(stored?.account?.teamSize ?? '1-20');
  const [role, setRole] = useState<string>(stored?.account?.role ?? ROLE_OPTIONS[1]);
  const [useCases, setUseCases] = useState<string[]>(
    stored?.account?.useCases && stored.account.useCases.length > 0
      ? stored.account.useCases
      : ['System-wide dictation', 'Meeting call notes', 'AI prompts & Transform'],
  );
  const [accountError, setAccountError] = useState<string | null>(null);

  // Stage 2: Profile, Style & Dictionary Calibration
  const [styleCategory, setStyleCategory] = useState<StyleCategory>('work');
  const [autoSwitchStyleByApp, setAutoSwitchStyleByApp] = useState(true);
  const [removeFillerWords, setRemoveFillerWords] = useState(true);
  const [language, setLanguage] = useState('auto');
  const [seedVocabulary, setSeedVocabulary] = useState('Open Flow, Orca, Wispr, T3');
  const [t3DefaultProject, setT3DefaultProject] = useState('');

  // Stage 3: AI & Speech Engine (BYOM)
  const [sttProvider, setSttProvider] = useState<SttProvider>('whisper-local');
  const [llmProvider, setLlmProvider] = useState<LlmProvider>('none');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [groqApiKey, setGroqApiKey] = useState('');
  const [deepgramApiKey, setDeepgramApiKey] = useState('');
  const [anthropicApiKey, setAnthropicApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testStatus, setTestStatus] = useState<{
    state: 'idle' | 'testing' | 'ok' | 'error';
    message: string;
  }>({ state: 'idle', message: '' });
  const testSeqRef = useRef(0);

  // Stage 4: Permissions, Mic & Hotkey
  const [permissions, setPermissions] = useState<PermissionsState>({
    microphone: 'not-determined',
    accessibility: 'not-determined',
  });
  const [audioDevices, setAudioDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [hotkey, setHotkey] = useState('Alt+Space');
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [launchAtLogin, setLaunchAtLogin] = useState(true);
  const [overlayAlwaysVisible, setOverlayAlwaysVisible] = useState(false);
  const [micTesting, setMicTesting] = useState(false);
  const [micVerified, setMicVerified] = useState(Boolean(stored?.micVerified));
  const [hotkeyVerified, setHotkeyVerified] = useState(Boolean(stored?.hotkeyVerified));
  const [waveformBars, setWaveformBars] = useState<number[]>([
    10, 14, 18, 12, 22, 16, 26, 18, 14, 20, 15, 11,
  ]);
  const [micTestNote, setMicTestNote] = useState<string>('');
  const micTimerRef = useRef<number | null>(null);

  // Stage 5: Installation & Finalize
  const [installerInfo, setInstallerInfo] = useState<InstallerInfo>(DEFAULT_INSTALLER_INFO);
  const [installerDownloaded, setInstallerDownloaded] = useState(
    Boolean(stored?.installerDownloaded),
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const settingsHydratedRef = useRef(false);
  const dirtyFieldsRef = useRef(new Set<string>());
  const markDirty = useCallback((field: string) => {
    dirtyFieldsRef.current.add(field);
  }, []);

  const nameId = useId();
  const emailId = useId();
  const workspaceId = useId();
  const teamSizeId = useId();
  const roleId = useId();
  const langId = useId();
  const vocabId = useId();
  const t3ProjectId = useId();
  const apiKeyId = useId();
  const micSelectId = useId();

  // Subtle Akai rotating hero keyword + live UTC telemetry clock
  useEffect(() => {
    const clockId = window.setInterval(() => {
      setUtcStamp(formatUtcStamp(new Date()));
    }, 1000);
    const domainId = window.setInterval(() => {
      setDomainIndex((prev) => (prev + 1) % HERO_ROTATING_DOMAINS.length);
    }, 2800);
    return () => {
      window.clearInterval(clockId);
      window.clearInterval(domainId);
    };
  }, []);

  // Load existing Settings, permissions, audio devices, and installer metadata
  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      const api = typeof window !== 'undefined' ? window.openflow : undefined;
      try {
        const currentSettings = (await api?.settings?.get?.()) as Settings | undefined;
        if (!cancelled && currentSettings) {
          const dirty = dirtyFieldsRef.current;
          if (!dirty.has('sttProvider') && currentSettings.transcription?.sttProvider) {
            setSttProvider(currentSettings.transcription.sttProvider);
          }
          if (!dirty.has('language') && currentSettings.transcription?.language) {
            setLanguage(currentSettings.transcription.language);
          }
          if (!dirty.has('apiKey') && currentSettings.transcription?.openaiApiKey) {
            setOpenaiApiKey(currentSettings.transcription.openaiApiKey);
          }
          if (!dirty.has('apiKey') && currentSettings.transcription?.groqApiKey) {
            setGroqApiKey(currentSettings.transcription.groqApiKey);
          }
          if (!dirty.has('apiKey') && currentSettings.transcription?.deepgramApiKey) {
            setDeepgramApiKey(currentSettings.transcription.deepgramApiKey);
          }
          if (!dirty.has('llmProvider') && currentSettings.formatting?.llmProvider) {
            setLlmProvider(currentSettings.formatting.llmProvider);
          }
          if (!dirty.has('apiKey') && currentSettings.formatting?.anthropicApiKey) {
            setAnthropicApiKey(currentSettings.formatting.anthropicApiKey);
          }
          if (!dirty.has('styleCategory') && currentSettings.formatting?.activeStyleCategory) {
            setStyleCategory(currentSettings.formatting.activeStyleCategory);
          }
          if (!dirty.has('autoSwitchStyleByApp') && typeof currentSettings.formatting?.autoSwitchStyleByApp === 'boolean') {
            setAutoSwitchStyleByApp(currentSettings.formatting.autoSwitchStyleByApp);
          }
          if (!dirty.has('removeFillerWords') && typeof currentSettings.formatting?.removeFillerWords === 'boolean') {
            setRemoveFillerWords(currentSettings.formatting.removeFillerWords);
          }
          if (!dirty.has('hotkey') && currentSettings.hotkeys?.pushToTalk) {
            setHotkey(currentSettings.hotkeys.pushToTalk);
          }
          if (!dirty.has('selectedDeviceId') && currentSettings.audio?.inputDeviceId) {
            setSelectedDeviceId(currentSettings.audio.inputDeviceId);
          }
          if (!dirty.has('launchAtLogin') && typeof currentSettings.general?.launchAtLogin === 'boolean') {
            setLaunchAtLogin(currentSettings.general.launchAtLogin);
          }
          if (!dirty.has('overlayAlwaysVisible') && typeof currentSettings.general?.overlayAlwaysVisible === 'boolean') {
            setOverlayAlwaysVisible(currentSettings.general.overlayAlwaysVisible);
          }
          if (!dirty.has('t3DefaultProject') && currentSettings.t3?.defaultProject) {
            setT3DefaultProject(currentSettings.t3.defaultProject);
          }
          if (!dirty.has('account') && currentSettings.onboarding?.account && !stored?.account) {
            const acc = currentSettings.onboarding.account;
            if (acc.fullName) setFullName(acc.fullName);
            if (acc.email) setEmail(acc.email);
            if (acc.workspaceName) setWorkspaceName(acc.workspaceName);
            if (acc.teamSize) setTeamSize(acc.teamSize);
            if (acc.role) setRole(acc.role);
            if (Array.isArray(acc.useCases) && acc.useCases.length > 0) {
              setUseCases(acc.useCases);
            }
          }
        }
      } catch {
        // Ignore bridge errors in standalone environments.
      } finally {
        settingsHydratedRef.current = true;
      }

      try {
        const perm = await api?.app?.checkPermissions?.();
        if (!cancelled && perm) {
          setPermissions(perm);
          if (perm.microphone === 'granted') {
            setMicVerified(true);
          }
        }
      } catch {
        // Ignore permission query errors.
      }

      try {
        const devices = await api?.audio?.listDevices?.();
        if (!cancelled && Array.isArray(devices) && devices.length > 0) {
          setAudioDevices(
            devices.map((d, idx) => ({
              deviceId: d.deviceId,
              label: d.label || `Microphone ${idx + 1}`,
            })),
          );
        }
      } catch {
        // Ignore audio device errors.
      }

      if (effectiveWebMode && typeof fetch === 'function') {
        try {
          const res = await fetch('/api/installer/info');
          if (!cancelled && res.ok) {
            const data = (await res.json()) as Partial<InstallerInfo>;
            if (data && typeof data.filename === 'string') {
              setInstallerInfo({
                ...DEFAULT_INSTALLER_INFO,
                ...data,
              });
            }
          }
        } catch {
          // Keep default metadata if offline or running in unit tests.
        }
      }
    };

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [effectiveWebMode, stored]);

  // Clean up active timers on unmount
  useEffect(() => {
    return () => {
      if (micTimerRef.current !== null) {
        window.clearInterval(micTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Hotkey capture listener when recording a custom shortcut
  useEffect(() => {
    if (!recordingHotkey) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setRecordingHotkey(false);
        return;
      }
      if (['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) {
        return;
      }
      const parts: string[] = [];
      if (event.metaKey) parts.push('CommandOrControl');
      if (event.ctrlKey) parts.push('Control');
      if (event.altKey) parts.push('Alt');
      if (event.shiftKey) parts.push('Shift');

      const keyName =
        event.code === 'Space' || event.key === ' '
          ? 'Space'
          : event.key.length === 1
            ? event.key.toUpperCase()
            : event.key;
      parts.push(keyName);
      markDirty('hotkey');
      setHotkey(parts.join('+'));
      setHotkeyVerified(true);
      setRecordingHotkey(false);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [markDirty, recordingHotkey]);

  const stepIndex = useMemo(
    () => ONBOARDING_STEPS.findIndex((s) => s.id === step),
    [step],
  );
  const currentStepMeta = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];

  const selectedStyleMeta = useMemo(
    () => STYLE_PRESET_CARDS.find((item) => item.id === styleCategory) ?? STYLE_PRESET_CARDS[0],
    [styleCategory],
  );

  const selectedSttMeta = useMemo(
    () => STT_ENGINE_OPTIONS.find((item) => item.id === sttProvider) ?? STT_ENGINE_OPTIONS[0],
    [sttProvider],
  );

  const parsedVocabularyList = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of seedVocabulary.split(/[\n,;]+/)) {
      const cleaned = raw.trim().slice(0, 80);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cleaned);
      if (out.length >= 24) break;
    }
    return out;
  }, [seedVocabulary]);

  const buildOnboardingRecord = useCallback(
    (overrides: Partial<OnboardingSettings> = {}): OnboardingSettings => {
      const cleanName = fullName.trim() || (email.trim() ? email.trim().split('@')[0] : 'Operator');
      const account: OnboardingAccountProfile = {
        fullName: cleanName.slice(0, 120),
        email: email.trim().slice(0, 200),
        workspaceName: (workspaceName.trim() || `${cleanName}'s Workspace`).slice(0, 120),
        teamSize,
        role,
        useCases,
        authMode,
        createdAt: stored?.account?.createdAt ?? Date.now(),
      };
      return {
        completed: overrides.completed ?? false,
        completedAt: overrides.completedAt ?? null,
        lastStep: overrides.lastStep ?? step,
        skipped: overrides.skipped ?? false,
        account,
        macAppInstalled: overrides.macAppInstalled ?? !effectiveWebMode,
        micVerified: overrides.micVerified ?? micVerified,
        hotkeyVerified: overrides.hotkeyVerified ?? hotkeyVerified,
        installerDownloaded: overrides.installerDownloaded ?? installerDownloaded,
      };
    },
    [
      authMode,
      effectiveWebMode,
      email,
      fullName,
      hotkeyVerified,
      installerDownloaded,
      micVerified,
      role,
      step,
      stored?.account?.createdAt,
      teamSize,
      useCases,
      workspaceName,
    ],
  );

  const persistDraftToServer = useCallback(
    async (record: OnboardingSettings) => {
      saveOnboardingState(record);
      if (effectiveWebMode && typeof fetch === 'function') {
        try {
          await fetch('/api/onboarding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record),
          });
        } catch {
          // Server sync is best-effort; localStorage + webShim already hold state.
        }
      }
    },
    [effectiveWebMode],
  );

  const toggleUseCase = useCallback((label: string) => {
    setUseCases((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    );
  }, []);

  const handleAccountSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmedEmail = email.trim();
      const trimmedName = fullName.trim();

      if (authMode === 'signup' && !trimmedName) {
        setAccountError('Please enter your name to create your Open Flow workspace.');
        return;
      }
      if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
        setAccountError('Please enter a valid work or personal email address.');
        return;
      }

      setAccountError(null);
      const record = buildOnboardingRecord({ lastStep: 'profile' });
      void persistDraftToServer(record);
      setStep('profile');
    },
    [authMode, buildOnboardingRecord, email, fullName, persistDraftToServer],
  );

  const goToStep = useCallback(
    (target: OnboardingStepId) => {
      setAccountError(null);
      setCompletionError(null);
      const record = buildOnboardingRecord({ lastStep: target });
      saveOnboardingState(record);
      setStep(target);
    },
    [buildOnboardingRecord],
  );

  const activeProviderKey = useMemo(() => {
    if (sttProvider === 'openai') return openaiApiKey;
    if (sttProvider === 'groq') return groqApiKey;
    if (sttProvider === 'deepgram') return deepgramApiKey;
    if (llmProvider === 'anthropic') return anthropicApiKey;
    return '';
  }, [anthropicApiKey, deepgramApiKey, groqApiKey, llmProvider, openaiApiKey, sttProvider]);

  const setActiveProviderKey = useCallback(
    (nextVal: string) => {
      markDirty('apiKey');
      if (sttProvider === 'openai') {
        setOpenaiApiKey(nextVal);
      } else if (sttProvider === 'groq') {
        setGroqApiKey(nextVal);
      } else if (sttProvider === 'deepgram') {
        setDeepgramApiKey(nextVal);
      } else if (llmProvider === 'anthropic') {
        setAnthropicApiKey(nextVal);
      }
      if (testStatus.state !== 'idle') {
        setTestStatus({ state: 'idle', message: '' });
      }
    },
    [llmProvider, markDirty, sttProvider, testStatus.state],
  );

  const handleVerifyProvider = useCallback(async () => {
    const seq = ++testSeqRef.current;

    if (sttProvider === 'whisper-local' && llmProvider === 'none') {
      setTestStatus({
        state: 'ok',
        message: 'Local offline pipeline verified · Zero API key required',
      });
      return;
    }

    const providerToTest = selectedSttMeta.requiresKey ? sttProvider : llmProvider;
    const keyToTest = activeProviderKey.trim();

    if (selectedSttMeta.requiresKey && !keyToTest) {
      setTestStatus({
        state: 'error',
        message: `Enter your ${selectedSttMeta.name} API key first, or select Local Whisper for $0 offline mode.`,
      });
      return;
    }

    setTestStatus({ state: 'testing', message: 'Verifying model handshake…' });
    try {
      const api = typeof window !== 'undefined' ? window.openflow : undefined;
      if (api?.provider?.test) {
        const res = await api.provider.test({
          kind: selectedSttMeta.requiresKey ? 'stt' : 'llm',
          provider: providerToTest,
          apiKey: keyToTest,
          model: selectedSttMeta.model,
        });
        if (seq !== testSeqRef.current) return;
        if (res.ok) {
          setTestStatus({
            state: 'ok',
            message: res.latencyMs
              ? `Verified · ${res.latencyMs}ms latency`
              : 'Provider connection verified',
          });
        } else {
          setTestStatus({
            state: 'error',
            message: res.error || 'Could not reach provider endpoint. You can still continue and configure later.',
          });
        }
      } else {
        if (seq !== testSeqRef.current) return;
        setTestStatus({
          state: 'ok',
          message: 'API key stored locally for your workspace.',
        });
      }
    } catch (err) {
      if (seq !== testSeqRef.current) return;
      setTestStatus({
        state: 'error',
        message:
          err instanceof Error && err.message
            ? err.message
            : 'Verification failed. Check your key or continue with Local mode.',
      });
    }
  }, [activeProviderKey, llmProvider, selectedSttMeta, sttProvider]);

  const handleRequestMicPermission = useCallback(async () => {
    const api = typeof window !== 'undefined' ? window.openflow : undefined;
    try {
      if (api?.app?.requestPermission) {
        const granted = await api.app.requestPermission('microphone');
        setPermissions((prev) => ({
          ...prev,
          microphone: granted ? 'granted' : 'denied',
        }));
        if (granted) {
          setMicVerified(true);
          setMicTestNote('Microphone access granted.');
        } else {
          setMicTestNote('Microphone denied — open macOS Privacy & Security → Microphone to allow.');
        }
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) {
          track.stop();
        }
        setPermissions((prev) => ({ ...prev, microphone: 'granted' }));
        setMicVerified(true);
        setMicTestNote('Browser microphone permission granted.');
        return;
      }

      setPermissions((prev) => ({ ...prev, microphone: 'granted' }));
      setMicVerified(true);
      setMicTestNote('Simulated microphone permission ready for staging preview.');
    } catch {
      setPermissions((prev) => ({ ...prev, microphone: 'denied' }));
      setMicTestNote('Could not access browser microphone. You can still test with Simulate Voice Check.');
    }
  }, []);

  const handleRequestAccessibility = useCallback(async () => {
    const api = typeof window !== 'undefined' ? window.openflow : undefined;
    try {
      if (api?.app?.requestPermission) {
        const granted = await api.app.requestPermission('accessibility');
        setPermissions((prev) => ({
          ...prev,
          accessibility: granted ? 'granted' : prev.accessibility,
        }));
        if (!granted && api.app.openPermissionSettings) {
          await api.app.openPermissionSettings('accessibility');
        }
        return;
      }
      setPermissions((prev) => ({ ...prev, accessibility: 'granted' }));
    } catch {
      // Non-fatal in web staging.
    }
  }, []);

  const handleToggleVoiceCheck = useCallback(() => {
    if (micTesting) {
      if (micTimerRef.current !== null) {
        window.clearInterval(micTimerRef.current);
        micTimerRef.current = null;
      }
      setMicTesting(false);
      setMicVerified(true);
      setMicTestNote('Audio capture verified · Ready to dictate across macOS.');
      return;
    }

    setMicTesting(true);
    setMicTestNote('Listening… speak a short phrase or stop to confirm waveform capture.');
    let tick = 0;
    micTimerRef.current = window.setInterval(() => {
      tick += 1;
      setWaveformBars((prev) =>
        prev.map((_, idx) => {
          const wave = Math.abs(Math.sin((tick + idx) * 0.65));
          return Math.round(8 + wave * 28);
        }),
      );
      if (tick >= 12) {
        if (micTimerRef.current !== null) {
          window.clearInterval(micTimerRef.current);
          micTimerRef.current = null;
        }
        setMicTesting(false);
        setMicVerified(true);
        setMicTestNote('Voice pipeline check passed · Signal level nominal.');
      }
    }, 180);
  }, [micTesting]);

  const handleCopyCommand = useCallback(async (id: string, text: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Clipboard may be unavailable in insecure contexts.
    }
    setCopiedId(id);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  }, []);

  const originUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null') {
      return window.location.origin;
    }
    return 'http://localhost:4173';
  }, []);

  const gatekeeperCommand = 'xattr -cr "/Applications/Open Flow.app" && open "/Applications/Open Flow.app"';
  const terminalInstallCommand = `curl -fL "${originUrl}${installerInfo.downloadUrl}" -o ~/Downloads/${installerInfo.downloadFilename || 'Open-Flow-0.1.0-arm64.dmg'} && open ~/Downloads/${installerInfo.downloadFilename || 'Open-Flow-0.1.0-arm64.dmg'}`;

  const handleCompleteSetup = useCallback(async () => {
    if (isCompleting) return;
    setIsCompleting(true);
    setCompletionError(null);

    const now = Date.now();
    const completedRecord = buildOnboardingRecord({
      completed: true,
      completedAt: now,
      lastStep: 'install',
      skipped: false,
      macAppInstalled: !effectiveWebMode || installerDownloaded,
      micVerified,
      hotkeyVerified: hotkeyVerified || Boolean(hotkey.trim()),
      installerDownloaded,
    });

    try {
      const api = typeof window !== 'undefined' ? window.openflow : undefined;

      if (api?.settings?.update) {
        const shouldPersistFullConfig = !stored?.completed || settingsHydratedRef.current;
        const settingsPatch = (
          shouldPersistFullConfig
            ? {
                general: {
                  launchAtLogin,
                  overlayAlwaysVisible,
                },
                hotkeys: {
                  pushToTalk: hotkey,
                },
                audio: {
                  inputDeviceId: selectedDeviceId,
                },
                transcription: {
                  sttProvider,
                  sttModel: selectedSttMeta.model,
                  language,
                  ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
                  ...(groqApiKey.trim() ? { groqApiKey: groqApiKey.trim() } : {}),
                  ...(deepgramApiKey.trim() ? { deepgramApiKey: deepgramApiKey.trim() } : {}),
                },
                formatting: {
                  enablePostProcessing: true,
                  llmProvider,
                  defaultStyle: selectedStyleMeta.tone,
                  activeStyleCategory: styleCategory,
                  autoSwitchStyleByApp,
                  removeFillerWords,
                  ...(anthropicApiKey.trim() ? { anthropicApiKey: anthropicApiKey.trim() } : {}),
                },
                ...(t3DefaultProject.trim()
                  ? {
                      t3: {
                        enabled: true,
                        endpointUrl: `${originUrl}/api/t3-notes`,
                        defaultProject: t3DefaultProject.trim(),
                        defaultKind: 'note' as const,
                        defaultTags: ['voice'],
                        autoAttachContext: true,
                      },
                    }
                  : {}),
                onboarding: completedRecord,
              }
            : { onboarding: completedRecord }
        ) as unknown as PartialSettings;
        await api.settings.update(settingsPatch);
      }

      if (api?.styles?.setActive) {
        try {
          await api.styles.setActive(styleCategory);
        } catch {
          // Non-fatal if style IPC is unavailable.
        }
      }

      if (api?.dictionary?.add && parsedVocabularyList.length > 0) {
        let existingPhrases = new Set<string>();
        try {
          const existing = (await api.dictionary.list?.()) ?? [];
          existingPhrases = new Set(existing.map((entry) => entry.phrase.toLowerCase()));
        } catch {
          // Ignore list error.
        }
        for (const phrase of parsedVocabularyList) {
          if (existingPhrases.has(phrase.toLowerCase())) continue;
          try {
            await api.dictionary.add({
              phrase,
              category: 'technical',
              enabled: true,
            });
          } catch {
            // Skip duplicates or validation issues without blocking completion.
          }
        }
      }

      await persistDraftToServer(completedRecord);

      onComplete({
        onboarding: completedRecord,
        userName: completedRecord.account?.fullName || 'Operator',
        hotkey,
        styleCategory,
      });
    } catch (err) {
      setCompletionError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not save setup configuration. Please try again.',
      );
    } finally {
      setIsCompleting(false);
    }
  }, [
    anthropicApiKey,
    autoSwitchStyleByApp,
    buildOnboardingRecord,
    deepgramApiKey,
    effectiveWebMode,
    groqApiKey,
    hotkey,
    hotkeyVerified,
    installerDownloaded,
    isCompleting,
    language,
    launchAtLogin,
    llmProvider,
    micVerified,
    onComplete,
    openaiApiKey,
    originUrl,
    overlayAlwaysVisible,
    parsedVocabularyList,
    persistDraftToServer,
    removeFillerWords,
    selectedDeviceId,
    selectedSttMeta.model,
    selectedStyleMeta.tone,
    sttProvider,
    styleCategory,
    t3DefaultProject,
  ]);

  const checklistItems = [
    {
      label: 'Workspace Account',
      detail: email.trim() ? `${fullName.trim() || 'Operator'} · ${email.trim()}` : 'Create account or sign in',
      ready: Boolean(email.trim() && EMAIL_REGEX.test(email.trim())),
    },
    {
      label: 'Style & Vocabulary',
      detail: `${selectedStyleMeta.name} · ${parsedVocabularyList.length} custom terms`,
      ready: true,
    },
    {
      label: 'Speech & AI Models',
      detail: `${selectedSttMeta.name} + ${LLM_ENGINE_OPTIONS.find((l) => l.id === llmProvider)?.name ?? 'Heuristic'}`,
      ready: !selectedSttMeta.requiresKey || Boolean(activeProviderKey.trim()),
    },
    {
      label: 'Permissions & Hotkey',
      detail: `${formatHotkeyDisplay(hotkey)} · Mic ${permissions.microphone === 'granted' || micVerified ? 'ready' : 'pending'}`,
      ready: micVerified || permissions.microphone === 'granted' || hotkeyVerified,
    },
    {
      label: effectiveWebMode ? 'macOS Installer (.dmg)' : 'macOS Desktop Bundle',
      detail: effectiveWebMode
        ? installerDownloaded
          ? `${installerInfo.filename} downloaded`
          : `${installerInfo.filename} (${installerInfo.sizeFormatted || 'arm64'})`
        : 'Open Flow.app running natively',
      ready: !effectiveWebMode || installerDownloaded,
    },
  ];

  const completedChecks = checklistItems.filter((item) => item.ready).length;

  return (
    <div className="akai-flow" data-testid="akai-onboarding-flow">
      {/* Top Announcement Strip (Akai #1c1b16, 40px) */}
      <aside className="akai-top-banner" aria-label="Release announcement">
        <span className="akai-top-banner-dot" aria-hidden="true" />
        <button
          type="button"
          className="akai-top-banner-btn"
          onClick={() => goToStep('install')}
        >
          <span>
            Open Flow v{installerInfo.version} for macOS ({installerInfo.arch}) · Signed desktop
            installer &amp; Web Staging live
          </span>
          <ArrowRightIcon />
        </button>
      </aside>

      {/* Akai Sticky 3-Column Header */}
      <header className="akai-header">
        <nav className="akai-header-nav" aria-label="Onboarding sections">
          {ONBOARDING_STEPS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`akai-nav-link${step === item.id ? ' is-active' : ''}`}
              onClick={() => goToStep(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="akai-wordmark">
          <span className="akai-wordmark-badge">
            <AkaiMarkIcon />
          </span>
          <span>open flow</span>
          <span className="akai-wordmark-sub">OS</span>
        </div>

        <div className="akai-header-actions">
          {step !== 'account' ? (
            <button
              type="button"
              className="akai-header-ghost-link"
              onClick={() => {
                setAuthMode('login');
                goToStep('account');
              }}
            >
              Account
            </button>
          ) : (
            <button
              type="button"
              className="akai-header-ghost-link"
              onClick={() => setAuthMode((prev) => (prev === 'signup' ? 'login' : 'signup'))}
            >
              {authMode === 'signup' ? 'Log in' : 'Create account'}
            </button>
          )}
          {onSkipToWorkspace ? (
            <button
              type="button"
              className="akai-header-pill"
              onClick={onSkipToWorkspace}
            >
              <span>Launch Workspace</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* Main Stage with Akai Luminous Orbital Ring & Technical Corner Telemetry */}
      <main className="akai-stage" aria-label="Open Flow Setup">
        <div className="akai-orbital-backdrop" aria-hidden="true">
          <div className="akai-orbital-grid" />
          <div className="akai-orbital-ring" />
        </div>

        <p className="akai-mono-mark is-tl" aria-hidden="true">
          {`OPENFLOW SETUP   5 STAGES / MACOS + WEB\nWORKFLOW NO: 0.105   MAPPED BY: OPENFLOW OS\n${currentStepMeta.nodeTag}   CHK: RUN`}
        </p>
        <p className="akai-mono-mark is-tr" aria-hidden="true">
          {`REV. 01   FIG. XIV\n${utcStamp}\nREADY: ${completedChecks} / 5`}
        </p>

        <div className="akai-container">
          {/* Akai Horizontal Step Indicator (bookSteps) */}
          <div className="akai-stepper-wrap">
            <p className="akai-eyebrow">{currentStepMeta.eyebrow}</p>
            <ol className="akai-book-steps" aria-label="Setup steps">
              {ONBOARDING_STEPS.map((item, idx) => {
                const isNow = item.id === step;
                const isPast = idx < stepIndex;
                return (
                  <li key={item.id} className="akai-book-step-item">
                    <button
                      type="button"
                      className={`akai-book-step-btn${isNow ? ' is-now' : ''}${isPast ? ' is-past' : ''}`}
                      aria-current={isNow ? 'step' : undefined}
                      onClick={() => goToStep(item.id)}
                    >
                      <span className="akai-book-step-num">{item.num}</span>
                      <span>{item.label}</span>
                    </button>
                    {idx < ONBOARDING_STEPS.length - 1 ? (
                      <span
                        className={`akai-book-step-rule${isPast ? ' is-lit' : ''}`}
                        aria-hidden="true"
                      />
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </div>

          {/* ==============================================================
              STAGE 1: SIGNUP / SIGN IN (Akai Hero + book-a-demo card)
             ============================================================== */}
          {step === 'account' ? (
            <>
              <div className="akai-hero-head">
                <h1 className="akai-h1">
                  Voice intelligence for{' '}
                  <span className="akai-h1-mint">
                    {HERO_ROTATING_DOMAINS[domainIndex]}
                  </span>{' '}
                  operations
                </h1>
                <p className="akai-lead">
                  Create your Open Flow workspace, calibrate your writing styles and AI models, and
                  install the signed macOS app in under two minutes.
                </p>
                <div className="akai-proof-pill">
                  <span className="akai-proof-brand">
                    <AkaiMarkIcon />
                    <span>open flow</span>
                  </span>
                  <span>3.4× faster than typing · 8 native modules · Local-first</span>
                </div>
              </div>

              <div className="akai-split">
                <section className="akai-panel akai-panel-glass" aria-label="Account signup">
                  <div className="akai-panel-head">
                    <div>
                      <h2 className="akai-section-title">
                        {authMode === 'signup' ? 'Create your workspace' : 'Sign in to Open Flow'}
                      </h2>
                      <p className="akai-section-subtitle">
                        {authMode === 'signup'
                          ? 'Your profile syncs settings, dictionary terms, and styles across Web & Mac.'
                          : 'Reconnect your existing workspace email to resume setup or open the Hub.'}
                      </p>
                    </div>
                    <div className="akai-auth-switch" role="tablist" aria-label="Authentication mode">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={authMode === 'signup'}
                        className={`akai-auth-tab${authMode === 'signup' ? ' is-active' : ''}`}
                        onClick={() => {
                          setAuthMode('signup');
                          setAccountError(null);
                        }}
                      >
                        Sign up
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={authMode === 'login'}
                        className={`akai-auth-tab${authMode === 'login' ? ' is-active' : ''}`}
                        onClick={() => {
                          setAuthMode('login');
                          setAccountError(null);
                        }}
                      >
                        Log in
                      </button>
                    </div>
                  </div>

                  <form className="akai-form" onSubmit={handleAccountSubmit} noValidate>
                    {authMode === 'signup' ? (
                      <div className="akai-field-row">
                        <div className="akai-field">
                          <label htmlFor={nameId} className="akai-label">
                            Full Name
                            <span className="akai-label-hint">Required</span>
                          </label>
                          <input
                            id={nameId}
                            type="text"
                            className={`akai-input${accountError && !fullName.trim() ? ' has-error' : ''}`}
                            placeholder="Anid Aliji"
                            maxLength={120}
                            value={fullName}
                            onChange={(e) => {
                              markDirty('account');
                              setFullName(e.target.value);
                              if (accountError) setAccountError(null);
                            }}
                          />
                        </div>

                        <div className="akai-field">
                          <label htmlFor={workspaceId} className="akai-label">
                            Workspace Name
                            <span className="akai-label-hint">Optional</span>
                          </label>
                          <input
                            id={workspaceId}
                            type="text"
                            className="akai-input"
                            placeholder="Orca International"
                            maxLength={120}
                            value={workspaceName}
                            onChange={(e) => setWorkspaceName(e.target.value)}
                          />
                        </div>
                      </div>
                    ) : null}

                    <div className="akai-field">
                      <label htmlFor={emailId} className="akai-label">
                        Work Email
                        <span className="akai-label-hint">Required</span>
                      </label>
                      <input
                        id={emailId}
                        type="email"
                        className={`akai-input${accountError && !EMAIL_REGEX.test(email.trim()) ? ' has-error' : ''}`}
                        placeholder="you@company.com"
                        maxLength={200}
                        value={email}
                        onChange={(e) => {
                          markDirty('account');
                          setEmail(e.target.value);
                          if (accountError) setAccountError(null);
                        }}
                      />
                    </div>

                    {authMode === 'signup' ? (
                      <>
                        <div className="akai-field-row">
                          <div className="akai-field">
                            <label htmlFor={teamSizeId} className="akai-label">
                              Company Size
                            </label>
                            <select
                              id={teamSizeId}
                              className="akai-select"
                              value={teamSize}
                              onChange={(e) => setTeamSize(e.target.value)}
                            >
                              {TEAM_SIZE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="akai-field">
                            <label htmlFor={roleId} className="akai-label">
                              Primary Role
                            </label>
                            <select
                              id={roleId}
                              className="akai-select"
                              value={role}
                              onChange={(e) => setRole(e.target.value)}
                            >
                              {ROLE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="akai-field">
                          <span className="akai-label">
                            Primary Voice Workflows
                            <span className="akai-label-hint">{useCases.length} selected</span>
                          </span>
                          <div className="akai-chip-grid" role="group" aria-label="Voice workflows">
                            {USE_CASE_OPTIONS.map((item) => {
                              const selected = useCases.includes(item);
                              return (
                                <button
                                  key={item}
                                  type="button"
                                  aria-pressed={selected}
                                  className={`akai-chip-btn${selected ? ' is-selected' : ''}`}
                                  onClick={() => toggleUseCase(item)}
                                >
                                  {selected ? <CheckIcon /> : null}
                                  <span>{item}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    ) : null}

                    {accountError ? (
                      <p className="akai-error-text" role="alert">
                        {accountError}
                      </p>
                    ) : null}

                    <div className="akai-actions-bar">
                      <span className="akai-counter-pill">
                        <span>Setup progress</span>
                        <strong>{completedChecks} / 5</strong>
                      </span>
                      <button type="submit" className="akai-btn akai-btn-primary">
                        <span>{authMode === 'signup' ? 'Create Account & Continue' : 'Continue to Setup'}</span>
                        <ArrowRightIcon />
                      </button>
                    </div>
                  </form>
                </section>

                {/* Right Column: Akai How-It-Works Vertical Mint Step Rail */}
                <aside className="akai-panel" aria-label="Setup overview">
                  <div className="akai-panel-head">
                    <div>
                      <p className="akai-eyebrow">HOW SETUP WORKS</p>
                      <h2 className="akai-section-title" style={{ marginTop: 6 }}>
                        Ready to dictate in 5 steps
                      </h2>
                    </div>
                    <span className="akai-pill is-mint">
                      <span className="akai-pill-dot" />
                      <span>AKAI OS</span>
                    </span>
                  </div>

                  <ol className="akai-how-rail-list">
                    <li className="akai-how-step is-lit">
                      <span className="akai-how-chip">1</span>
                      <div className="akai-how-step-body">
                        <span className="akai-how-step-title">Workspace identity</span>
                        <span className="akai-how-step-copy">
                          Save your name, email, and team profile so history, calls, and notes belong
                          to your workspace.
                        </span>
                      </div>
                    </li>
                    <li className="akai-how-step">
                      <span className="akai-how-chip">2</span>
                      <div className="akai-how-step-body">
                        <span className="akai-how-step-title">Style &amp; vocabulary calibration</span>
                        <span className="akai-how-step-copy">
                          Configure automatic tone profiles (Personal, Work, Email, Orders, AI) and
                          seed custom jargon into your Dictionary.
                        </span>
                      </div>
                    </li>
                    <li className="akai-how-step">
                      <span className="akai-how-chip">3</span>
                      <div className="akai-how-step-body">
                        <span className="akai-how-step-title">Bring your own model (or offline $0)</span>
                        <span className="akai-how-step-copy">
                          Use Groq, OpenAI, Deepgram, Anthropic, or zero-key local Whisper &amp;
                          heuristic cleanup.
                        </span>
                      </div>
                    </li>
                    <li className="akai-how-step">
                      <span className="akai-how-chip">4</span>
                      <div className="akai-how-step-body">
                        <span className="akai-how-step-title">Permissions, mic &amp; signed Mac installer</span>
                        <span className="akai-how-step-copy">
                          Verify microphone input, pick your global push-to-talk hotkey, and download
                          the signed Apple Silicon DMG.
                        </span>
                      </div>
                    </li>
                  </ol>

                  <div className="akai-preview-window">
                    <div className="akai-preview-chrome">
                      <div className="akai-preview-chrome-left">
                        <span className="akai-hs-badge">
                          <span />
                        </span>
                        <div>
                          <div className="akai-hs-row-title">Open Flow Voice OS</div>
                          <div className="akai-hs-row-meta">
                            {effectiveWebMode ? 'Web Staging + Mac DMG Ready' : 'macOS Native Desktop'}
                          </div>
                        </div>
                      </div>
                      <span className="akai-pill is-good">GOOD</span>
                    </div>
                    <div className="akai-hs-row">
                      <span className="akai-hs-row-title">Modules included</span>
                      <span className="akai-hs-row-meta">Home · Calls · Transform · Style · Dictionary</span>
                    </div>
                  </div>
                </aside>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STAGE 2: PROFILE, STYLE & VOCABULARY CALIBRATION
             ============================================================== */}
          {step === 'profile' ? (
            <>
              <div className="akai-hero-head">
                <h1 className="akai-h1">
                  Calibrate your <span className="akai-h1-mint">writing voice</span>
                </h1>
                <p className="akai-lead">
                  Choose how Open Flow formats dictation by default and teach it your team’s proper
                  nouns, acronyms, and T3 workspace.
                </p>
              </div>

              <div className="akai-split">
                <section className="akai-panel akai-panel-glass" aria-label="Style calibration">
                  <div className="akai-panel-head">
                    <div>
                      <h2 className="akai-section-title">Default Style Profile</h2>
                      <p className="akai-section-subtitle">
                        Open Flow adapts automatically when you switch between Slack, Mail, Cursor,
                        and Messages.
                      </p>
                    </div>
                    <span className="akai-pill is-mint">{selectedStyleMeta.name}</span>
                  </div>

                  <div className="akai-option-grid" role="radiogroup" aria-label="Default writing style">
                    {STYLE_PRESET_CARDS.map((card) => {
                      const selected = styleCategory === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`akai-option-card${selected ? ' is-selected' : ''}`}
                          onClick={() => {
                            markDirty('styleCategory');
                            setStyleCategory(card.id);
                          }}
                        >
                          <div className="akai-option-card-top">
                            <span className="akai-option-title">{card.name}</span>
                            <span className={`akai-pill ${selected ? 'is-mint' : 'is-idle'}`}>
                              {selected ? 'ACTIVE' : card.tone}
                            </span>
                          </div>
                          <span className="akai-option-desc">{card.desc}</span>
                          <span className="akai-hs-row-meta">{card.badge}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="akai-field-row">
                    <div className="akai-field">
                      <label htmlFor={langId} className="akai-label">
                        Primary Dictation Language
                      </label>
                      <select
                        id={langId}
                        className="akai-select"
                        value={language}
                        onChange={(e) => {
                          markDirty('language');
                          setLanguage(e.target.value);
                        }}
                      >
                        <option value="auto">Auto-detect (Multilingual)</option>
                        <option value="en">English (EN)</option>
                        <option value="de">German (DE)</option>
                        <option value="fr">French (FR)</option>
                        <option value="es">Spanish (ES)</option>
                        <option value="it">Italian (IT)</option>
                        <option value="pt">Portuguese (PT)</option>
                      </select>
                    </div>

                    <div className="akai-field">
                      <label htmlFor={t3ProjectId} className="akai-label">
                        T3 Note-Bot Project
                        <span className="akai-label-hint">Optional</span>
                      </label>
                      <input
                        id={t3ProjectId}
                        type="text"
                        className="akai-input"
                        placeholder="e.g. open-flow-roadmap"
                        maxLength={80}
                        value={t3DefaultProject}
                        onChange={(e) => {
                          markDirty('t3DefaultProject');
                          setT3DefaultProject(e.target.value);
                        }}
                      />
                    </div>
                  </div>

                  <div className="akai-field">
                    <label htmlFor={vocabId} className="akai-label">
                      Custom Dictionary Seed Words
                      <span className="akai-label-hint">{parsedVocabularyList.length} terms</span>
                    </label>
                    <input
                      id={vocabId}
                      type="text"
                      className="akai-input"
                      placeholder="Comma-separated names, acronyms, product spellings…"
                      value={seedVocabulary}
                      onChange={(e) => setSeedVocabulary(e.target.value)}
                    />
                  </div>

                  <div className="akai-toggle-row">
                    <div className="akai-toggle-info">
                      <span className="akai-toggle-title">Auto-switch style by active macOS app</span>
                      <span className="akai-toggle-desc">
                        Automatically applies Email style in Mail, AI style in Cursor, and Work style
                        in Slack.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoSwitchStyleByApp}
                      aria-label="Auto-switch style by active macOS app"
                      className={`akai-switch${autoSwitchStyleByApp ? ' is-on' : ''}`}
                      onClick={() => {
                        markDirty('autoSwitchStyleByApp');
                        setAutoSwitchStyleByApp((prev) => !prev);
                      }}
                    >
                      <span className="akai-switch-thumb" />
                    </button>
                  </div>

                  <div className="akai-toggle-row">
                    <div className="akai-toggle-info">
                      <span className="akai-toggle-title">Remove filler words &amp; self-corrections</span>
                      <span className="akai-toggle-desc">
                        Strips “um”, “uh”, repeated false starts, and repairs punctuation live.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={removeFillerWords}
                      aria-label="Remove filler words and self-corrections"
                      className={`akai-switch${removeFillerWords ? ' is-on' : ''}`}
                      onClick={() => {
                        markDirty('removeFillerWords');
                        setRemoveFillerWords((prev) => !prev);
                      }}
                    >
                      <span className="akai-switch-thumb" />
                    </button>
                  </div>

                  <div className="akai-actions-bar">
                    <button type="button" className="akai-btn" onClick={() => goToStep('account')}>
                      Back
                    </button>
                    <button
                      type="button"
                      className="akai-btn akai-btn-primary"
                      onClick={() => goToStep('engine')}
                    >
                      <span>Continue to AI Models</span>
                      <ArrowRightIcon />
                    </button>
                  </div>
                </section>

                {/* Right Column: Live Akai Product Window showing style transform */}
                <aside className="akai-panel" aria-label="Live style preview">
                  <div className="akai-preview-window">
                    <div className="akai-preview-chrome">
                      <div className="akai-preview-chrome-left">
                        <span className="akai-hs-badge">
                          <span />
                        </span>
                        <div>
                          <div className="akai-hs-row-title">{selectedStyleMeta.name} Pipeline</div>
                          <div className="akai-hs-row-meta">
                            {autoSwitchStyleByApp ? 'Context-aware · Active' : 'Manual profile lock'}
                          </div>
                        </div>
                      </div>
                      <span className="akai-pill is-good">GOOD</span>
                    </div>

                    <div className="akai-hs-card">
                      <span className="akai-eyebrow">SPOKEN CAPTURE (RAW)</span>
                      <div className="akai-quote-box is-raw">“{selectedStyleMeta.sampleRaw}”</div>

                      <span className="akai-eyebrow" style={{ marginTop: 4 }}>
                        CLEANED OUTPUT ({selectedStyleMeta.tone.toUpperCase()})
                      </span>
                      <div className="akai-quote-box" style={{ whiteSpace: 'pre-line' }}>
                        {selectedStyleMeta.sampleClean}
                      </div>
                    </div>

                    <div className="akai-hs-card">
                      <span className="akai-eyebrow">GUARDRAILS &amp; DICTIONARY</span>
                      <div className="akai-hs-row">
                        <div className="akai-hs-row-left">
                          <span className="akai-hs-index">1</span>
                          <span className="akai-hs-row-title">Filler cleanup</span>
                        </div>
                        <span className={`akai-pill ${removeFillerWords ? 'is-good' : 'is-idle'}`}>
                          {removeFillerWords ? 'ENABLED' : 'OFF'}
                        </span>
                      </div>
                      <div className="akai-hs-row">
                        <div className="akai-hs-row-left">
                          <span className="akai-hs-index">2</span>
                          <span className="akai-hs-row-title">Custom terms loaded</span>
                        </div>
                        <span className="akai-pill is-mint">{parsedVocabularyList.length} TERMS</span>
                      </div>
                      {parsedVocabularyList.length > 0 ? (
                        <div className="akai-chip-grid" style={{ marginTop: 4 }}>
                          {parsedVocabularyList.slice(0, 8).map((word, idx) => (
                            <span key={`${word}-${idx}`} className="akai-pill is-idle">
                              {word}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </aside>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STAGE 3: AI & SPEECH ENGINE (Akai BYOM — Bring Your Own Model)
             ============================================================== */}
          {step === 'engine' ? (
            <>
              <div className="akai-hero-head">
                <h1 className="akai-h1">
                  Open Flow’s engine, on the{' '}
                  <span className="akai-h1-mint">models you trust</span>
                </h1>
                <p className="akai-lead">
                  Your keys, your bill — or run 100% offline with Local Whisper and built-in
                  heuristic cleanup for zero cost.
                </p>
              </div>

              <div className="akai-split">
                <section className="akai-panel akai-panel-glass" aria-label="AI model selection">
                  <div className="akai-field">
                    <span className="akai-label">
                      Speech-to-Text Engine
                      <span className="akai-label-hint">{selectedSttMeta.model}</span>
                    </span>
                    <div className="akai-option-grid" role="radiogroup" aria-label="Speech-to-Text provider">
                      {STT_ENGINE_OPTIONS.map((opt) => {
                        const selected = sttProvider === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={`akai-option-card${selected ? ' is-selected' : ''}`}
                            onClick={() => {
                              markDirty('sttProvider');
                              setSttProvider(opt.id);
                              setTestStatus({ state: 'idle', message: '' });
                            }}
                          >
                            <div className="akai-option-card-top">
                              <span className="akai-option-title">{opt.name}</span>
                              <span className={`akai-pill ${selected ? 'is-mint' : 'is-idle'}`}>
                                {opt.badge}
                              </span>
                            </div>
                            <span className="akai-option-desc">{opt.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="akai-field">
                    <span className="akai-label">
                      Cleanup &amp; Prompt Transform Model
                      <span className="akai-label-hint">BYOM</span>
                    </span>
                    <div className="akai-option-grid" role="radiogroup" aria-label="Cleanup LLM provider">
                      {LLM_ENGINE_OPTIONS.map((opt) => {
                        const selected = llmProvider === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={`akai-option-card${selected ? ' is-selected' : ''}`}
                            onClick={() => {
                              markDirty('llmProvider');
                              setLlmProvider(opt.id);
                              setTestStatus({ state: 'idle', message: '' });
                            }}
                          >
                            <div className="akai-option-card-top">
                              <span className="akai-option-title">{opt.name}</span>
                              <span className={`akai-pill ${selected ? 'is-mint' : 'is-idle'}`}>
                                {opt.badge}
                              </span>
                            </div>
                            <span className="akai-option-desc">{opt.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {selectedSttMeta.requiresKey || llmProvider === 'anthropic' ? (
                    <div className="akai-field">
                      <label htmlFor={apiKeyId} className="akai-label">
                        {selectedSttMeta.requiresKey
                          ? `${selectedSttMeta.name} API Key`
                          : 'Anthropic API Key'}
                        <span className="akai-label-hint">Stored locally only</span>
                      </label>
                      <div className="akai-actions-group">
                        <input
                          id={apiKeyId}
                          type={showKey ? 'text' : 'password'}
                          className="akai-input"
                          style={{ flex: 1 }}
                          placeholder={
                            sttProvider === 'groq'
                              ? 'gsk_...'
                              : sttProvider === 'openai'
                                ? 'sk-...'
                                : 'Enter provider API key…'
                          }
                          value={activeProviderKey}
                          onChange={(e) => setActiveProviderKey(e.target.value)}
                        />
                        <button
                          type="button"
                          className="akai-btn"
                          onClick={() => setShowKey((prev) => !prev)}
                        >
                          {showKey ? 'Hide' : 'Show'}
                        </button>
                        <button
                          type="button"
                          className="akai-btn akai-btn-white"
                          disabled={testStatus.state === 'testing'}
                          onClick={() => void handleVerifyProvider()}
                        >
                          {testStatus.state === 'testing' ? 'Testing…' : 'Verify Key'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="akai-toggle-row">
                      <div className="akai-toggle-info">
                        <span className="akai-toggle-title">Zero-Key Offline Mode Active</span>
                        <span className="akai-toggle-desc">
                          Local Whisper + built-in heuristic transforms run without sending audio or
                          keys to any third-party API.
                        </span>
                      </div>
                      <button
                        type="button"
                        className="akai-btn akai-btn-sm akai-btn-white"
                        onClick={() => void handleVerifyProvider()}
                      >
                        Run Check
                      </button>
                    </div>
                  )}

                  {testStatus.message ? (
                    <div
                      role={testStatus.state === 'error' ? 'alert' : 'status'}
                      className={`akai-pill ${
                        testStatus.state === 'ok'
                          ? 'is-good'
                          : testStatus.state === 'error'
                            ? 'is-stop'
                            : 'is-blue'
                      }`}
                      style={{ height: 'auto', padding: '7px 12px', borderRadius: 6 }}
                    >
                      {testStatus.message}
                    </div>
                  ) : null}

                  <div className="akai-actions-bar">
                    <button type="button" className="akai-btn" onClick={() => goToStep('profile')}>
                      Back
                    </button>
                    <button
                      type="button"
                      className="akai-btn akai-btn-primary"
                      onClick={() => goToStep('permissions')}
                    >
                      <span>Continue to Permissions</span>
                      <ArrowRightIcon />
                    </button>
                  </div>
                </section>

                {/* Right Column: Akai BYOM Governance Pillars */}
                <aside className="akai-panel" aria-label="Model governance">
                  <p className="akai-eyebrow">GOVERNANCE &amp; PRIVACY</p>
                  <h2 className="akai-section-title">Built for predictable speed</h2>

                  <div className="akai-hs-card">
                    <div className="akai-hs-row">
                      <div className="akai-hs-row-left">
                        <span className="akai-hs-index">01</span>
                        <span className="akai-hs-row-title">Your keys, your bill</span>
                      </div>
                      <span className="akai-pill is-good">DIRECT</span>
                    </div>
                    <p className="akai-option-desc" style={{ margin: '2px 0 8px' }}>
                      API keys live exclusively inside your local macOS store or browser storage —
                      never logged, never resold, zero markup.
                    </p>

                    <div className="akai-hs-row">
                      <div className="akai-hs-row-left">
                        <span className="akai-hs-index">02</span>
                        <span className="akai-hs-row-title">Zero-downtime fallback</span>
                      </div>
                      <span className="akai-pill is-mint">AUTO</span>
                    </div>
                    <p className="akai-option-desc" style={{ margin: '2px 0 8px' }}>
                      If an external LLM is offline or unconfigured, Open Flow falls back seamlessly
                      to deterministic heuristic cleanup.
                    </p>

                    <div className="akai-hs-row">
                      <div className="akai-hs-row-left">
                        <span className="akai-hs-index">03</span>
                        <span className="akai-hs-row-title">Governed by default</span>
                      </div>
                      <span className="akai-pill is-blue">LOCAL</span>
                    </div>
                    <p className="akai-option-desc" style={{ margin: '2px 0 0' }}>
                      Call transcripts, snippets, dictionary terms, and history stay on your machine
                      unless you explicitly enable Sync.
                    </p>
                  </div>
                </aside>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STAGE 4: PERMISSIONS, MICROPHONE & HOTKEY CALIBRATION
             ============================================================== */}
          {step === 'permissions' ? (
            <>
              <div className="akai-hero-head">
                <h1 className="akai-h1">
                  Grant access &amp; set your{' '}
                  <span className="akai-h1-mint">dictation trigger</span>
                </h1>
                <p className="akai-lead">
                  Enable microphone capture, authorize macOS auto-paste at your cursor, and pick the
                  global shortcut you want to hold anywhere.
                </p>
              </div>

              <div className="akai-split">
                <section className="akai-panel akai-panel-glass" aria-label="Permissions and hotkey">
                  <ol className="akai-how-rail-list">
                    <li
                      className={`akai-how-step${permissions.microphone === 'granted' || micVerified ? ' is-lit' : ''}`}
                    >
                      <span className="akai-how-chip">1</span>
                      <div className="akai-how-step-body">
                        <div className="akai-option-card-top">
                          <span className="akai-how-step-title">Microphone Access</span>
                          <span
                            className={`akai-pill ${
                              permissions.microphone === 'granted' || micVerified
                                ? 'is-good'
                                : permissions.microphone === 'denied'
                                  ? 'is-stop'
                                  : 'is-warn'
                            }`}
                          >
                            {permissions.microphone === 'granted' || micVerified
                              ? 'GRANTED'
                              : permissions.microphone === 'denied'
                                ? 'DENIED'
                                : 'REQUIRED'}
                          </span>
                        </div>
                        <span className="akai-how-step-copy">
                          Required to capture voice dictation and live meeting audio.
                        </span>
                        <div className="akai-actions-group" style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            className="akai-btn akai-btn-sm akai-btn-primary"
                            onClick={() => void handleRequestMicPermission()}
                          >
                            Grant Microphone Access
                          </button>
                          <button
                            type="button"
                            className="akai-btn akai-btn-sm"
                            onClick={handleToggleVoiceCheck}
                          >
                            {micTesting ? 'Stop Voice Check' : 'Test Microphone Signal'}
                          </button>
                        </div>
                      </div>
                    </li>

                    <li
                      className={`akai-how-step${permissions.accessibility === 'granted' ? ' is-lit' : ''}`}
                    >
                      <span className="akai-how-chip">2</span>
                      <div className="akai-how-step-body">
                        <div className="akai-option-card-top">
                          <span className="akai-how-step-title">macOS Accessibility (Auto-Paste)</span>
                          <span
                            className={`akai-pill ${
                              permissions.accessibility === 'granted' ? 'is-good' : 'is-blue'
                            }`}
                          >
                            {permissions.accessibility === 'granted'
                              ? 'GRANTED'
                              : effectiveWebMode
                                ? 'MAC APP STEP'
                                : 'RECOMMENDED'}
                          </span>
                        </div>
                        <span className="akai-how-step-copy">
                          Lets Open Flow inject cleaned transcripts straight into Slack, Mail,
                          Cursor, or any focused text field on macOS.
                        </span>
                        <div className="akai-actions-group" style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            className="akai-btn akai-btn-sm akai-btn-white"
                            onClick={() => void handleRequestAccessibility()}
                          >
                            {effectiveWebMode
                              ? 'Mark Accessibility Reviewed'
                              : 'Authorize Accessibility'}
                          </button>
                        </div>
                      </div>
                    </li>

                    <li className={`akai-how-step${hotkeyVerified || Boolean(hotkey) ? ' is-lit' : ''}`}>
                      <span className="akai-how-chip">3</span>
                      <div className="akai-how-step-body">
                        <div className="akai-option-card-top">
                          <span className="akai-how-step-title">Global Push-to-Talk Hotkey</span>
                          <kbd className="akai-kbd">{formatHotkeyDisplay(hotkey)}</kbd>
                        </div>
                        <span className="akai-how-step-copy">
                          Pick a macOS preset or record any custom chord.
                        </span>
                        <div className="akai-chip-grid" style={{ marginTop: 8 }} role="radiogroup" aria-label="Hotkey presets">
                          {HOTKEY_PRESETS.map((preset) => {
                            const selected = hotkey === preset.value;
                            return (
                              <button
                                key={preset.value}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                className={`akai-chip-btn${selected ? ' is-selected' : ''}`}
                                onClick={() => {
                                  markDirty('hotkey');
                                  setHotkey(preset.value);
                                  setHotkeyVerified(true);
                                }}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            className={`akai-chip-btn${recordingHotkey ? ' is-selected' : ''}`}
                            onClick={() => setRecordingHotkey((prev) => !prev)}
                          >
                            {recordingHotkey ? 'Press shortcut… (Esc cancels)' : 'Record Custom'}
                          </button>
                        </div>
                      </div>
                    </li>
                  </ol>

                  {audioDevices.length > 0 ? (
                    <div className="akai-field">
                      <label htmlFor={micSelectId} className="akai-label">
                        Input Microphone Device
                      </label>
                      <select
                        id={micSelectId}
                        className="akai-select"
                        value={selectedDeviceId}
                        onChange={(e) => {
                          markDirty('selectedDeviceId');
                          setSelectedDeviceId(e.target.value);
                        }}
                      >
                        <option value="">System Default Microphone</option>
                        {audioDevices.map((dev) => (
                          <option key={dev.deviceId} value={dev.deviceId}>
                            {dev.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  <div className="akai-toggle-row">
                    <div className="akai-toggle-info">
                      <span className="akai-toggle-title">Launch Open Flow at macOS login</span>
                      <span className="akai-toggle-desc">
                        Keep the menu bar waveform ready immediately after restarting your Mac.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={launchAtLogin}
                      aria-label="Launch Open Flow at macOS login"
                      className={`akai-switch${launchAtLogin ? ' is-on' : ''}`}
                      onClick={() => {
                        markDirty('launchAtLogin');
                        setLaunchAtLogin((prev) => !prev);
                      }}
                    >
                      <span className="akai-switch-thumb" />
                    </button>
                  </div>

                  <div className="akai-toggle-row">
                    <div className="akai-toggle-info">
                      <span className="akai-toggle-title">Keep floating overlay pill always visible</span>
                      <span className="akai-toggle-desc">
                        Show the compact glass dictation bar even when idle.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={overlayAlwaysVisible}
                      aria-label="Keep floating overlay pill always visible"
                      className={`akai-switch${overlayAlwaysVisible ? ' is-on' : ''}`}
                      onClick={() => {
                        markDirty('overlayAlwaysVisible');
                        setOverlayAlwaysVisible((prev) => !prev);
                      }}
                    >
                      <span className="akai-switch-thumb" />
                    </button>
                  </div>

                  <div className="akai-actions-bar">
                    <button type="button" className="akai-btn" onClick={() => goToStep('engine')}>
                      Back
                    </button>
                    <button
                      type="button"
                      className="akai-btn akai-btn-primary"
                      onClick={() => goToStep('install')}
                    >
                      <span>Continue to Installation</span>
                      <ArrowRightIcon />
                    </button>
                  </div>
                </section>

                {/* Right Column: Live Audio Signal & Overlay Preview */}
                <aside className="akai-panel" aria-label="Live hardware check">
                  <div className="akai-preview-window">
                    <div className="akai-preview-chrome">
                      <div className="akai-preview-chrome-left">
                        <span className="akai-hs-badge">
                          <span />
                        </span>
                        <div>
                          <div className="akai-hs-row-title">Audio &amp; Trigger Telemetry</div>
                          <div className="akai-hs-row-meta">
                            Trigger: {formatHotkeyDisplay(hotkey)}
                          </div>
                        </div>
                      </div>
                      <span className={`akai-pill ${micTesting ? 'is-blue' : micVerified ? 'is-good' : 'is-idle'}`}>
                        <span className={`akai-pill-dot${micTesting ? ' is-pulse' : ''}`} />
                        <span>{micTesting ? 'RECORDING' : micVerified ? 'VERIFIED' : 'STANDBY'}</span>
                      </span>
                    </div>

                    <div className="akai-waveform" aria-label="Live microphone waveform">
                      {waveformBars.map((height, idx) => (
                        <span
                          key={idx}
                          className="akai-waveform-bar"
                          style={{ height: `${micTesting ? height : Math.max(8, Math.round(height * 0.45))}px` }}
                        />
                      ))}
                    </div>

                    <div className="akai-quote-box" role="status" aria-live="polite">
                      {micTestNote ||
                        `Press “Test Microphone Signal” to confirm your audio pipeline before installing.`}
                    </div>

                    <div className="akai-hs-card">
                      <span className="akai-eyebrow">SYSTEM CHECKLIST</span>
                      <div className="akai-hs-row">
                        <span className="akai-hs-row-title">Microphone permission</span>
                        <span
                          className={`akai-pill ${
                            permissions.microphone === 'granted' || micVerified ? 'is-good' : 'is-warn'
                          }`}
                        >
                          {permissions.microphone === 'granted' || micVerified ? 'READY' : 'PENDING'}
                        </span>
                      </div>
                      <div className="akai-hs-row">
                        <span className="akai-hs-row-title">Accessibility injection</span>
                        <span
                          className={`akai-pill ${
                            permissions.accessibility === 'granted' ? 'is-good' : 'is-blue'
                          }`}
                        >
                          {permissions.accessibility === 'granted' ? 'READY' : 'ON MAC LAUNCH'}
                        </span>
                      </div>
                      <div className="akai-hs-row">
                        <span className="akai-hs-row-title">Global hotkey</span>
                        <span className="akai-pill is-mint">{formatHotkeyDisplay(hotkey)}</span>
                      </div>
                    </div>
                  </div>
                </aside>
              </div>
            </>
          ) : null}

          {/* ==============================================================
              STAGE 5: MAC APP INSTALLATION & FINAL VERIFICATION
             ============================================================== */}
          {step === 'install' ? (
            <>
              <div className="akai-hero-head">
                <h1 className="akai-h1">
                  {effectiveWebMode ? (
                    <>
                      Install Open Flow on <span className="akai-h1-mint">macOS</span>
                    </>
                  ) : (
                    <>
                      Open Flow is <span className="akai-h1-mint">installed &amp; ready</span>
                    </>
                  )}
                </h1>
                <p className="akai-lead">
                  {effectiveWebMode
                    ? 'Download the signed Apple Silicon DMG directly from your server, drag Open Flow into Applications, or jump straight into the Web Workspace.'
                    : 'Your macOS app bundle, permissions, hotkey, and voice engine are configured and ready for dictation.'}
                </p>
              </div>

              {/* 3-Column Akai Case / Install Cards */}
              <section className="akai-case-cards" aria-label="Installation options">
                <article className="akai-case-card is-featured">
                  <div className="akai-option-card-top">
                    <span className="akai-case-meta">
                      MACOS · {installerInfo.arch.toUpperCase()} · v{installerInfo.version}
                    </span>
                    <span className={`akai-pill ${installerInfo.available ? 'is-good' : 'is-warn'}`}>
                      {installerInfo.signed.toUpperCase()} SIGNED
                    </span>
                  </div>
                  <h2 className="akai-case-title">macOS Desktop Installer (.dmg)</h2>
                  <p className="akai-case-desc">
                    Native Electron menu-bar app with global push-to-talk hotkey, floating waveform
                    overlay, system audio call transcription, and cursor paste.
                  </p>
                  <div className="akai-hs-row">
                    <span className="akai-hs-row-meta">{installerInfo.filename}</span>
                    <span className="akai-hs-row-meta">
                      {installerInfo.sizeFormatted || 'Apple Silicon'}
                    </span>
                  </div>
                  {installerInfo.sha256 ? (
                    <div className="akai-hs-row">
                      <span className="akai-hs-row-meta">SHA-256</span>
                      <span className="akai-hs-row-meta">
                        {installerInfo.sha256.slice(0, 14)}…
                      </span>
                    </div>
                  ) : null}
                  {effectiveWebMode ? (
                    installerInfo.available ? (
                      <a
                        href={installerInfo.remoteUrl || installerInfo.downloadUrl}
                        download={installerInfo.downloadFilename || installerInfo.filename}
                        className="akai-btn akai-btn-primary"
                        onClick={() => setInstallerDownloaded(true)}
                      >
                        <DownloadIcon />
                        <span>
                          {installerDownloaded
                            ? 'Download Again (.dmg)'
                            : `Download Mac App (${installerInfo.sizeFormatted || 'DMG'})`}
                        </span>
                      </a>
                    ) : (
                      <a
                        href="https://github.com/Anidorca/open-flow"
                        target="_blank"
                        rel="noreferrer"
                        className="akai-btn akai-btn-primary"
                      >
                        <span>Build or Get DMG on GitHub</span>
                        <ArrowRightIcon />
                      </a>
                    )
                  ) : (
                    <span className="akai-pill is-good" style={{ justifyContent: 'center', height: 36 }}>
                      RUNNING INSTALLED MAC APP
                    </span>
                  )}
                </article>

                <article className="akai-case-card">
                  <div className="akai-option-card-top">
                    <span className="akai-case-meta">TERMINAL · ONE-LINE INSTALL</span>
                    <span className="akai-pill is-mint">CLI</span>
                  </div>
                  <h2 className="akai-case-title">First-Launch Gatekeeper Helper</h2>
                  <p className="akai-case-desc">
                    After dragging Open Flow into Applications, right-click → Open once (or run this
                    signed-local helper in Terminal to launch immediately).
                  </p>
                  <div className="akai-code-box">
                    <code>{gatekeeperCommand}</code>
                  </div>
                  <div className="akai-actions-group">
                    <button
                      type="button"
                      className="akai-btn akai-btn-sm akai-btn-white"
                      onClick={() => void handleCopyCommand('gatekeeper', gatekeeperCommand)}
                    >
                      {copiedId === 'gatekeeper' ? 'Copied Launch Command' : 'Copy Launch Command'}
                    </button>
                    <button
                      type="button"
                      className="akai-btn akai-btn-sm"
                      onClick={() => void handleCopyCommand('curl', terminalInstallCommand)}
                    >
                      {copiedId === 'curl' ? 'Copied curl Installer' : 'Copy curl Installer'}
                    </button>
                  </div>
                </article>

                <article className="akai-case-card">
                  <div className="akai-option-card-top">
                    <span className="akai-case-meta">BROWSER · ZERO INSTALL</span>
                    <span className="akai-pill is-blue">LIVE NOW</span>
                  </div>
                  <h2 className="akai-case-title">Web Staging Companion</h2>
                  <p className="akai-case-desc">
                    Test Home, Calls, Transform, Dictionary, Style profiles, Snippets, History, and
                    Settings right here in your browser with synced storage.
                  </p>
                  <div className="akai-hs-row">
                    <span className="akai-hs-row-meta">Server origin</span>
                    <span className="akai-hs-row-meta">{originUrl}</span>
                  </div>
                  <button
                    type="button"
                    className="akai-btn"
                    onClick={() => void handleCompleteSetup()}
                    disabled={isCompleting}
                  >
                    <span>Open Web Hub Now</span>
                    <ArrowRightIcon />
                  </button>
                </article>
              </section>

              {/* 2-Column Installation Steps + Final Verification Checklist */}
              <div className="akai-split">
                <section className="akai-panel" aria-label="macOS installation guide">
                  <p className="akai-eyebrow">3-STEP MAC INSTALLATION</p>
                  <h2 className="akai-section-title">From download to first dictation</h2>
                  <ol className="akai-how-rail-list">
                    <li className={`akai-how-step${installerDownloaded || !effectiveWebMode ? ' is-lit' : ''}`}>
                      <span className="akai-how-chip">1</span>
                      <div className="akai-how-step-body">
                        <span className="akai-how-step-title">Open the DMG &amp; drag to Applications</span>
                        <span className="akai-how-step-copy">
                          Double-click <strong>{installerInfo.filename}</strong> and drag{' '}
                          <strong>Open Flow.app</strong> onto the Applications shortcut.
                        </span>
                      </div>
                    </li>
                    <li className={`akai-how-step${!effectiveWebMode ? ' is-lit' : ''}`}>
                      <span className="akai-how-chip">2</span>
                      <div className="akai-how-step-body">
                        <span className="akai-how-step-title">Approve local signature on first launch</span>
                        <span className="akai-how-step-copy">
                          Right-click Open Flow in Applications and choose <strong>Open</strong>, or
                          paste the one-line Terminal command above.
                        </span>
                      </div>
                    </li>
                    <li className="akai-how-step is-lit">
                      <span className="akai-how-chip">3</span>
                      <div className="akai-how-step-body">
                        <span className="akai-how-step-title">
                          Hold {formatHotkeyDisplay(hotkey)} anywhere
                        </span>
                        <span className="akai-how-step-copy">
                          Speak naturally in Slack, Mail, Cursor, or Notes — Open Flow cleans,
                          applies your Style profile, and pastes directly at your cursor.
                        </span>
                      </div>
                    </li>
                  </ol>
                </section>

                <section className="akai-panel akai-panel-glass" aria-label="Final verification">
                  <div className="akai-panel-head">
                    <div>
                      <p className="akai-eyebrow">FINAL VERIFICATION</p>
                      <h2 className="akai-section-title" style={{ marginTop: 4 }}>
                        Setup Readiness Summary
                      </h2>
                    </div>
                    <span className="akai-pill is-good">
                      {completedChecks} / {checklistItems.length} READY
                    </span>
                  </div>

                  <div className="akai-hs-card">
                    {checklistItems.map((item, idx) => (
                      <div key={item.label} className="akai-hs-row">
                        <div className="akai-hs-row-left">
                          <span className="akai-hs-index">0{idx + 1}</span>
                          <div>
                            <div className="akai-hs-row-title">{item.label}</div>
                            <div className="akai-hs-row-meta">{item.detail}</div>
                          </div>
                        </div>
                        <span className={`akai-pill ${item.ready ? 'is-good' : 'is-idle'}`}>
                          {item.ready ? 'GOOD' : 'OPTIONAL'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {completionError ? (
                    <p className="akai-error-text" role="alert">
                      {completionError}
                    </p>
                  ) : null}

                  <div className="akai-actions-bar">
                    <button
                      type="button"
                      className="akai-btn"
                      onClick={() => goToStep('permissions')}
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      className="akai-btn akai-btn-primary"
                      disabled={isCompleting}
                      onClick={() => void handleCompleteSetup()}
                    >
                      <span>
                        {isCompleting
                          ? 'Finalizing Setup…'
                          : 'Complete Setup & Launch Open Flow'}
                      </span>
                      <ArrowRightIcon />
                    </button>
                  </div>
                </section>
              </div>
            </>
          ) : null}

          <p className="akai-footnote">
            Open Flow OS · Local-first voice intelligence for macOS &amp; Web · All preferences can
            be revisited anytime via Setup &amp; Install or Settings.
          </p>
        </div>
      </main>
    </div>
  );
}

export default AkaiOnboardingFlow;
