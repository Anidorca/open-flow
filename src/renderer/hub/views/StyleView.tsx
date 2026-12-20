import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  IPC_CHANNELS,
  STYLE_CATEGORIES,
  type PartialSettings,
  type StyleCategory,
  type StyleFormality,
  type StyleFormattingRules,
  type StyleLengthPreference,
  type StyleProfile,
  type StyleProfileMap,
  type WritingStyle,
} from '../../../shared/types';

export type { StyleCategory, StyleFormality, StyleLengthPreference, StyleProfile, StyleProfileMap };

export interface StyleCategoryMeta {
  id: StyleCategory;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  defaultApps: readonly string[];
  defaultBundleIds: readonly string[];
  defaultUrlPatterns: readonly string[];
  sampleInput: string;
}

export interface StyleToneOption {
  id: WritingStyle;
  label: string;
  summary: string;
}

export interface StyleViewProps {
  activeCategory?: StyleCategory;
  initialCategory?: StyleCategory;
  onCategoryChange?: (category: StyleCategory) => void;
  profiles?: Partial<Record<StyleCategory, Partial<StyleProfile>>>;
  initialProfiles?: Partial<Record<StyleCategory, Partial<StyleProfile>>>;
  autoSwitchByApp?: boolean;
  onAutoSwitchChange?: (enabled: boolean) => void;
  onChange?: (profiles: StyleProfileMap) => void;
  onSave?: (profiles: StyleProfileMap) => Promise<void> | void;
  className?: string;
}

interface GenericStyleBridge {
  invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
  settings?: {
    get?: () => Promise<unknown>;
    update?: (patch: PartialSettings) => Promise<unknown>;
  };
  styles?: {
    list?: () => Promise<unknown>;
    update?: (profile: StyleProfile) => Promise<unknown>;
    setActive?: (category: StyleCategory) => Promise<unknown>;
  };
}

interface BridgeWindow {
  openflow?: GenericStyleBridge;
  openFlow?: GenericStyleBridge;
}

const STORAGE_KEY = 'open-flow:style-profiles:v1';
const STORAGE_AUTO_SWITCH_KEY = 'open-flow:style-auto-switch:v1';
const MAX_PROMPT_LENGTH = 500;
const MAX_APP_NAME_LENGTH = 80;

export const STYLE_CATEGORY_META: readonly StyleCategoryMeta[] = [
  {
    id: 'personal',
    label: 'Personal Message',
    shortLabel: 'Personal',
    tagline: 'Texts & chats',
    description: 'Warm and natural for personal chats.',
    defaultApps: ['Messages', 'WhatsApp', 'Telegram', 'Signal', 'iMessage'],
    defaultBundleIds: ['com.apple.MobileSMS', 'net.whatsapp.WhatsApp', 'ru.keepcoder.Telegram'],
    defaultUrlPatterns: ['web.whatsapp.com', 'web.telegram.org'],
    sampleInput:
      'uh hey are you still free for dinner tonight around seven thirty maybe we can grab tacos',
  },
  {
    id: 'work',
    label: 'Work',
    shortLabel: 'Work',
    tagline: 'Slack & team docs',
    description: 'Clear, short updates for work chat and docs.',
    defaultApps: ['Slack', 'Microsoft Teams', 'Discord', 'Notion', 'Linear'],
    defaultBundleIds: ['com.tinyspeck.slackmacgap', 'com.microsoft.teams2', 'notion.id'],
    defaultUrlPatterns: ['app.slack.com', 'linear.app', 'notion.so'],
    sampleInput:
      'hey team um quick update i finished the auth refactor and pushed the pr ready for review whenever someone has ten minutes',
  },
  {
    id: 'email',
    label: 'Email',
    shortLabel: 'Email',
    tagline: 'Mail & inbox',
    description: 'Polite emails with greeting and sign-off.',
    defaultApps: ['Mail', 'Gmail', 'Superhuman', 'Outlook', 'Spark'],
    defaultBundleIds: ['com.apple.mail', 'com.microsoft.Outlook', 'com.superhuman.Electron'],
    defaultUrlPatterns: ['mail.google.com', 'outlook.office.com'],
    sampleInput:
      'hi sarah thanks so much for sending over the proposal looks great overall let us schedule a quick call thursday afternoon to finalize next steps',
  },
  {
    id: 'orders',
    label: 'Orders',
    shortLabel: 'Orders',
    tagline: 'Lists & shopping',
    description: 'Short itemized lists for orders and notes.',
    defaultApps: ['Amazon', 'DoorDash', 'Uber Eats', 'Instacart', 'Shopify'],
    defaultBundleIds: ['com.amazon.Amazon', 'com.doordash.DoorDash'],
    defaultUrlPatterns: ['amazon.com', 'doordash.com', 'ubereats.com', 'instacart.com'],
    sampleInput:
      'um two iced oat lattes light ice no sugar and uh one blueberry muffin please leave it at the front porch and ring the bell',
  },
  {
    id: 'ai',
    label: 'AIs',
    shortLabel: 'AIs',
    tagline: 'AI prompts & code',
    description: 'Clean prompts that keep code words intact.',
    defaultApps: ['ChatGPT', 'Claude', 'Cursor', 'Perplexity', 'Gemini'],
    defaultBundleIds: ['com.openai.chat', 'com.anthropic.claudefordesktop', 'com.todesktop.230313mzl4w4u92'],
    defaultUrlPatterns: ['chatgpt.com', 'claude.ai', 'perplexity.ai', 'gemini.google.com'],
    sampleInput:
      'uh write a typescript function that debounces async search requests cancels stale abort controllers and returns typed results',
  },
] as const;

export const STYLE_TONE_OPTIONS: readonly StyleToneOption[] = [
  { id: 'casual', label: 'Casual', summary: 'Friendly and relaxed.' },
  { id: 'natural', label: 'Natural', summary: 'Clean punctuation, your natural voice.' },
  { id: 'concise', label: 'Concise', summary: 'Short and straight to the point.' },
  { id: 'formal', label: 'Formal', summary: 'Polished and professional.' },
  { id: 'email', label: 'Email', summary: 'Greeting, body, and sign-off.' },
  { id: 'technical', label: 'Technical', summary: 'Keeps technical terms exact.' },
  { id: 'code', label: 'Code', summary: 'Formatted like a code comment.' },
] as const;

const VALID_WRITING_STYLES = new Set<WritingStyle>(STYLE_TONE_OPTIONS.map((t) => t.id));
const VALID_FORMALITIES = new Set<StyleFormality>(['casual', 'neutral', 'formal']);
const VALID_LENGTHS = new Set<StyleLengthPreference>(['brief', 'balanced', 'detailed']);
const BASE_TIMESTAMP = 1735689600000;

function createDefaultProfile(
  category: StyleCategory,
  overrides: Pick<
    StyleProfile,
    'tone' | 'formality' | 'lengthPreference' | 'systemPrompt' | 'formattingRules' | 'priority'
  >,
): StyleProfile {
  const meta = STYLE_CATEGORY_META.find((m) => m.id === category) ?? STYLE_CATEGORY_META[0];
  return {
    id: `style-${category}`,
    category,
    name: meta.label,
    description: meta.description,
    tone: overrides.tone,
    formality: overrides.formality,
    lengthPreference: overrides.lengthPreference,
    systemPrompt: overrides.systemPrompt,
    exampleInput: meta.sampleInput,
    formattingRules: { ...overrides.formattingRules },
    appBundleIds: [...meta.defaultBundleIds],
    appNames: [...meta.defaultApps],
    urlPatterns: [...meta.defaultUrlPatterns],
    enabled: true,
    isDefault: category === 'personal',
    priority: overrides.priority,
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  };
}

export const DEFAULT_STYLE_PROFILES: StyleProfileMap = {
  personal: createDefaultProfile('personal', {
    tone: 'casual',
    formality: 'casual',
    lengthPreference: 'balanced',
    systemPrompt: '',
    priority: 1,
    formattingRules: {
      removeFillerWords: true,
      autoPunctuation: true,
      autoCapitalization: true,
      smartFormatting: true,
      preserveTechnicalTerms: false,
      useBulletPoints: false,
      includeGreeting: false,
      includeSignOff: false,
    },
  }),
  work: createDefaultProfile('work', {
    tone: 'concise',
    formality: 'neutral',
    lengthPreference: 'brief',
    systemPrompt: '',
    priority: 2,
    formattingRules: {
      removeFillerWords: true,
      autoPunctuation: true,
      autoCapitalization: true,
      smartFormatting: true,
      preserveTechnicalTerms: true,
      useBulletPoints: false,
      includeGreeting: false,
      includeSignOff: false,
    },
  }),
  email: createDefaultProfile('email', {
    tone: 'email',
    formality: 'formal',
    lengthPreference: 'balanced',
    systemPrompt: '',
    priority: 3,
    formattingRules: {
      removeFillerWords: true,
      autoPunctuation: true,
      autoCapitalization: true,
      smartFormatting: true,
      preserveTechnicalTerms: false,
      useBulletPoints: false,
      includeGreeting: true,
      includeSignOff: true,
    },
  }),
  orders: createDefaultProfile('orders', {
    tone: 'concise',
    formality: 'neutral',
    lengthPreference: 'brief',
    systemPrompt: '',
    priority: 4,
    formattingRules: {
      removeFillerWords: true,
      autoPunctuation: true,
      autoCapitalization: true,
      smartFormatting: true,
      preserveTechnicalTerms: false,
      useBulletPoints: true,
      includeGreeting: false,
      includeSignOff: false,
    },
  }),
  ai: createDefaultProfile('ai', {
    tone: 'technical',
    formality: 'neutral',
    lengthPreference: 'detailed',
    systemPrompt: '',
    priority: 5,
    formattingRules: {
      removeFillerWords: true,
      autoPunctuation: true,
      autoCapitalization: true,
      smartFormatting: true,
      preserveTechnicalTerms: true,
      useBulletPoints: true,
      includeGreeting: false,
      includeSignOff: false,
    },
  }),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneProfile(profile: StyleProfile): StyleProfile {
  return {
    ...profile,
    formattingRules: { ...profile.formattingRules },
    appBundleIds: [...profile.appBundleIds],
    appNames: [...profile.appNames],
    urlPatterns: profile.urlPatterns ? [...profile.urlPatterns] : undefined,
  };
}

export function cloneDefaultStyleProfiles(): StyleProfileMap {
  return {
    personal: cloneProfile(DEFAULT_STYLE_PROFILES.personal),
    work: cloneProfile(DEFAULT_STYLE_PROFILES.work),
    email: cloneProfile(DEFAULT_STYLE_PROFILES.email),
    orders: cloneProfile(DEFAULT_STYLE_PROFILES.orders),
    ai: cloneProfile(DEFAULT_STYLE_PROFILES.ai),
  };
}

function normalizeStringList(raw: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed.slice(0, MAX_APP_NAME_LENGTH));
  }
  return result;
}

function normalizeFormattingRules(
  raw: unknown,
  fallback: StyleFormattingRules,
): StyleFormattingRules {
  if (!isRecord(raw)) return { ...fallback };
  return {
    removeFillerWords:
      typeof raw.removeFillerWords === 'boolean' ? raw.removeFillerWords : fallback.removeFillerWords,
    autoPunctuation:
      typeof raw.autoPunctuation === 'boolean' ? raw.autoPunctuation : fallback.autoPunctuation,
    autoCapitalization:
      typeof raw.autoCapitalization === 'boolean'
        ? raw.autoCapitalization
        : fallback.autoCapitalization,
    smartFormatting:
      typeof raw.smartFormatting === 'boolean' ? raw.smartFormatting : fallback.smartFormatting,
    preserveTechnicalTerms:
      typeof raw.preserveTechnicalTerms === 'boolean'
        ? raw.preserveTechnicalTerms
        : fallback.preserveTechnicalTerms,
    useBulletPoints:
      typeof raw.useBulletPoints === 'boolean' ? raw.useBulletPoints : fallback.useBulletPoints,
    includeGreeting:
      typeof raw.includeGreeting === 'boolean' ? raw.includeGreeting : fallback.includeGreeting,
    includeSignOff:
      typeof raw.includeSignOff === 'boolean' ? raw.includeSignOff : fallback.includeSignOff,
  };
}

function normalizeProfile(
  category: StyleCategory,
  raw: unknown,
  base: StyleProfile,
): StyleProfile {
  if (!isRecord(raw)) return cloneProfile(base);
  const tone =
    typeof raw.tone === 'string' && VALID_WRITING_STYLES.has(raw.tone as WritingStyle)
      ? (raw.tone as WritingStyle)
      : base.tone;
  const formality =
    typeof raw.formality === 'string' && VALID_FORMALITIES.has(raw.formality as StyleFormality)
      ? (raw.formality as StyleFormality)
      : base.formality;
  const lengthPreference =
    typeof raw.lengthPreference === 'string' &&
    VALID_LENGTHS.has(raw.lengthPreference as StyleLengthPreference)
      ? (raw.lengthPreference as StyleLengthPreference)
      : base.lengthPreference;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : base.id,
    category,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : base.name,
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description
        : base.description,
    tone,
    formality,
    lengthPreference,
    systemPrompt:
      typeof raw.systemPrompt === 'string'
        ? raw.systemPrompt.slice(0, MAX_PROMPT_LENGTH)
        : base.systemPrompt,
    exampleInput: typeof raw.exampleInput === 'string' ? raw.exampleInput : base.exampleInput,
    exampleOutput: typeof raw.exampleOutput === 'string' ? raw.exampleOutput : base.exampleOutput,
    formattingRules: normalizeFormattingRules(raw.formattingRules, base.formattingRules),
    appBundleIds: normalizeStringList(raw.appBundleIds, base.appBundleIds),
    appNames: normalizeStringList(raw.appNames, base.appNames),
    urlPatterns: normalizeStringList(raw.urlPatterns, base.urlPatterns ?? []),
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    isDefault: typeof raw.isDefault === 'boolean' ? raw.isDefault : base.isDefault,
    priority:
      typeof raw.priority === 'number' && Number.isFinite(raw.priority)
        ? raw.priority
        : base.priority,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : base.createdAt,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : base.updatedAt,
  };
}

function mergeProfileMaps(
  base: StyleProfileMap,
  overrides?: Partial<Record<StyleCategory, Partial<StyleProfile>>>,
): StyleProfileMap {
  const result = cloneDefaultStyleProfiles();
  for (const cat of STYLE_CATEGORIES) {
    const baseProfile = base[cat] ?? DEFAULT_STYLE_PROFILES[cat];
    const override = overrides?.[cat];
    result[cat] = override ? normalizeProfile(cat, override, baseProfile) : cloneProfile(baseProfile);
  }
  return result;
}

function readStoredProfiles(): StyleProfileMap {
  const defaults = cloneDefaultStyleProfiles();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return defaults;
    const next = cloneDefaultStyleProfiles();
    for (const cat of STYLE_CATEGORIES) {
      if (parsed[cat] !== undefined) {
        next[cat] = normalizeProfile(cat, parsed[cat], defaults[cat]);
      }
    }
    return next;
  } catch {
    return defaults;
  }
}

function writeStoredProfiles(profiles: StyleProfileMap): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage errors.
  }
}

function readStoredAutoSwitch(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    return window.localStorage.getItem(STORAGE_AUTO_SWITCH_KEY) !== 'false';
  } catch {
    return true;
  }
}

function writeStoredAutoSwitch(enabled: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_AUTO_SWITCH_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors.
  }
}

function getBridge(): GenericStyleBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as BridgeWindow;
  return win.openflow ?? win.openFlow;
}

function applyCapitalization(text: string, enabled: boolean, preserveTech: boolean): string {
  if (!text) return text;
  if (!enabled) return text.toLowerCase();
  const trimmed = text.trim();
  let next = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  next = next.replace(/\bi\b/g, 'I');
  if (preserveTech) {
    next = next
      .replace(/\btypescript\b/gi, 'TypeScript')
      .replace(/\babort controllers\b/gi, 'AbortController instances')
      .replace(/\bpr\b/gi, 'PR');
  }
  return next;
}

function stripFillerWords(text: string): string {
  return text
    .replace(/\b(uh+|um+|er+|ah+)\b[\s,]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatStylePreview(profile: StyleProfile, rawText?: string): string {
  const source = (rawText ?? profile.exampleInput ?? '').trim();
  if (!source) {
    return 'Enter or speak a sample sentence to preview how this style formats your speech.';
  }

  const rules = profile.formattingRules;
  let text = rules.removeFillerWords ? stripFillerWords(source) : source;
  text = text.replace(/\s+/g, ' ').trim();

  if (rules.smartFormatting) {
    text = text
      .replace(/\bseven thirty\b/gi, '7:30')
      .replace(/\bten minutes\b/gi, '10 minutes')
      .replace(/\bthursday afternoon\b/gi, 'Thursday afternoon')
      .replace(/\btwo\b/gi, '2')
      .replace(/\bone\b/gi, '1');
  }

  if (rules.preserveTechnicalTerms) {
    text = text
      .replace(/\btypescript\b/gi, 'TypeScript')
      .replace(/\babort controllers\b/gi, 'AbortController')
      .replace(/\bpr\b/gi, 'PR');
  }

  if (profile.tone === 'code') {
    const commented = applyCapitalization(text, true, true);
    return rules.autoPunctuation ? `// ${commented}.` : `// ${commented}`;
  }

  if (profile.category === 'orders' && rules.useBulletPoints) {
    const parts = text
      .split(/\s+and\s+|\s+please\s+/i)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 1) {
      return parts
        .map((part) => {
          const item = applyCapitalization(
            part,
            rules.autoCapitalization,
            Boolean(rules.preserveTechnicalTerms),
          );
          return rules.autoPunctuation ? `- ${item}.` : `- ${item}`;
        })
        .join('\n');
    }
  }

  if (profile.category === 'ai' && rules.useBulletPoints) {
    const parts = text
      .split(/\bthat\b|\band\b/i)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length >= 3) {
      const lead = applyCapitalization(
        parts[0]!,
        rules.autoCapitalization,
        Boolean(rules.preserveTechnicalTerms),
      );
      const bullets = parts.slice(1).map((part) => {
        const line = applyCapitalization(
          part,
          rules.autoCapitalization,
          Boolean(rules.preserveTechnicalTerms),
        );
        return rules.autoPunctuation ? `- ${line}.` : `- ${line}`;
      });
      return `${lead}:\n${bullets.join('\n')}`;
    }
  }

  if (profile.formality === 'formal' || profile.tone === 'formal') {
    text = text
      .replace(/^hey team\b/i, 'Hello team,')
      .replace(/^hey\b/i, 'Hello,')
      .replace(/^hi sarah\b/i, 'Dear Sarah,')
      .replace(/\bgrab tacos\b/gi, 'meet for dinner')
      .replace(/\blooks great overall\b/gi, 'It looks great overall.')
      .replace(/\bready for review\b/gi, 'and it is ready for review');
  } else if (profile.lengthPreference === 'brief' || profile.tone === 'concise') {
    text = text
      .replace(/^hey team\s*(quick update)?\s*/i, '')
      .replace(/\bwhenever someone has 10 minutes\b/gi, 'when available')
      .replace(/\bplease\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  } else if (profile.formality === 'casual' && profile.tone === 'casual') {
    text = text.replace(/\bhello\b/gi, 'hey');
  }

  let output = applyCapitalization(
    text,
    rules.autoCapitalization,
    Boolean(rules.preserveTechnicalTerms),
  );

  if (rules.autoPunctuation) {
    output = output.replace(/^((?:hi|hello|dear)\s+[a-z]+)/i, '$1,');
    if (!/[.!?]$/.test(output)) {
      output = `${output}.`;
    }
  } else {
    output = output.replace(/[.]+$/g, '');
  }

  if (rules.includeGreeting || rules.includeSignOff || profile.tone === 'email') {
    const greetingMatch = output.match(/^((?:hi|hello|dear|hey)[^,\n]*),?\s*(.*)$/i);
    let greeting = rules.includeGreeting ? 'Hi there,' : '';
    let body = output;

    if (greetingMatch) {
      greeting = `${greetingMatch[1]!.trim()},`;
      body = applyCapitalization(
        greetingMatch[2] || output,
        rules.autoCapitalization,
        Boolean(rules.preserveTechnicalTerms),
      );
      if (rules.autoPunctuation && !/[.!?]$/.test(body)) {
        body = `${body}.`;
      }
    }

    const parts: string[] = [];
    if (rules.includeGreeting || profile.tone === 'email') {
      parts.push(greeting || 'Hi there,');
    }
    parts.push(body);
    if (rules.includeSignOff || profile.tone === 'email') {
      parts.push('Best,');
    }
    output = parts.join('\n\n');
  }

  if (profile.systemPrompt.trim()) {
    const snippet = profile.systemPrompt.trim().slice(0, 72);
    output = `${output}\n\n[Prompt rule: ${snippet}${profile.systemPrompt.trim().length > 72 ? '…' : ''}]`;
  }

  return output;
}

export function StyleView({
  activeCategory: controlledCategory,
  initialCategory = 'personal',
  onCategoryChange,
  profiles: controlledProfiles,
  initialProfiles,
  autoSwitchByApp: controlledAutoSwitch,
  onAutoSwitchChange,
  onChange,
  onSave,
  className,
}: StyleViewProps = {}): React.ReactElement {
  const promptInputId = useId();
  const [internalCategory, setInternalCategory] = useState<StyleCategory>(initialCategory);
  const category = controlledCategory ?? internalCategory;

  const [internalProfiles, setInternalProfiles] = useState<StyleProfileMap>(() =>
    initialProfiles
      ? mergeProfileMaps(cloneDefaultStyleProfiles(), initialProfiles)
      : readStoredProfiles(),
  );

  const profiles = useMemo<StyleProfileMap>(
    () =>
      controlledProfiles
        ? mergeProfileMaps(internalProfiles, controlledProfiles)
        : internalProfiles,
    [controlledProfiles, internalProfiles],
  );

  const [internalAutoSwitch, setInternalAutoSwitch] = useState<boolean>(() =>
    readStoredAutoSwitch(),
  );
  const autoSwitch = controlledAutoSwitch ?? internalAutoSwitch;
  const [savedToast, setSavedToast] = useState<string>('');

  const currentProfile = profiles[category];
  const currentMeta =
    STYLE_CATEGORY_META.find((m) => m.id === category) ?? STYLE_CATEGORY_META[0]!;

  useEffect(() => {
    const bridge = getBridge();
    if (!bridge?.settings?.get) return;
    let cancelled = false;
    void Promise.resolve(bridge.settings.get())
      .then((raw) => {
        if (cancelled || !isRecord(raw)) return;
        if (isRecord(raw.styles) && typeof raw.styles.autoSwitchByApp === 'boolean') {
          setInternalAutoSwitch(raw.styles.autoSwitchByApp);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const persistProfileChange = useCallback(
    (nextMap: StyleProfileMap, updated: StyleProfile) => {
      if (!controlledProfiles) {
        setInternalProfiles(nextMap);
        writeStoredProfiles(nextMap);
      }
      onChange?.(nextMap);
      void onSave?.(nextMap);
      const bridge = getBridge();
      if (bridge?.styles?.update) {
        void Promise.resolve(bridge.styles.update(updated)).catch(() => undefined);
      } else if (bridge?.invoke) {
        void Promise.resolve(bridge.invoke(IPC_CHANNELS.STYLE_UPDATE, updated)).catch(
          () => undefined,
        );
      }
      setSavedToast('Saved ✓');
      window.setTimeout(() => setSavedToast(''), 1400);
    },
    [controlledProfiles, onChange, onSave],
  );

  const updateCurrentProfile = useCallback(
    (updater: (prev: StyleProfile) => StyleProfile) => {
      const updated = { ...updater(currentProfile), updatedAt: Date.now() };
      const nextMap: StyleProfileMap = { ...profiles, [category]: updated };
      persistProfileChange(nextMap, updated);
    },
    [category, currentProfile, persistProfileChange, profiles],
  );

  const handleSelectCategory = useCallback(
    (nextCat: StyleCategory) => {
      if (!controlledCategory) setInternalCategory(nextCat);
      onCategoryChange?.(nextCat);
      const bridge = getBridge();
      if (bridge?.styles?.setActive) {
        void Promise.resolve(bridge.styles.setActive(nextCat)).catch(() => undefined);
      }
    },
    [controlledCategory, onCategoryChange],
  );

  const handleToggleAutoSwitch = useCallback(() => {
    const next = !autoSwitch;
    if (controlledAutoSwitch === undefined) {
      setInternalAutoSwitch(next);
      writeStoredAutoSwitch(next);
    }
    onAutoSwitchChange?.(next);
    const bridge = getBridge();
    if (bridge?.settings?.update) {
      const patch = {
        styles: { autoSwitchByApp: next },
        formatting: { autoSwitchStyleByApp: next },
      } as unknown as PartialSettings;
      void Promise.resolve(bridge.settings.update(patch)).catch(() => undefined);
    }
  }, [autoSwitch, controlledAutoSwitch, onAutoSwitchChange]);

  const previewOutput = useMemo(() => formatStylePreview(currentProfile), [currentProfile]);

  return (
    <div className={`akai-style-root${className ? ` ${className}` : ''}`}>
      <style>{STYLE_AKAI_CSS}</style>

      {/* Calm Header */}
      <header className="akai-style-header">
        <div>
          <h2 className="akai-style-title">Style</h2>
          <p className="akai-style-subtitle">
            Pick how Open Flow shapes your words in each kind of app.
          </p>
        </div>

        <div className="akai-style-header-right">
          {savedToast ? <span className="akai-style-saved">{savedToast}</span> : null}
          <div className="akai-style-auto-wrap">
            <button
              type="button"
              role="switch"
              aria-label="Auto-switch style by app"
              aria-checked={autoSwitch}
              className={`akai-style-switch${autoSwitch ? ' is-on' : ''}`}
              onClick={handleToggleAutoSwitch}
            >
              <span className="akai-style-switch-thumb" />
            </button>
            <span className="akai-style-auto-label">Auto-switch by app</span>
          </div>
        </div>
      </header>

      {/* Clean 5-Category Pills */}
      <div className="akai-style-tabs" role="tablist" aria-label="Writing style categories">
        {STYLE_CATEGORY_META.map((meta) => {
          const active = meta.id === category;
          return (
            <button
              key={meta.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`akai-style-tab${active ? ' is-active' : ''}`}
              onClick={() => handleSelectCategory(meta.id)}
            >
              <span className="akai-style-tab-name">{meta.shortLabel}</span>
              <span className="akai-style-tab-sub">{meta.tagline}</span>
            </button>
          );
        })}
      </div>

      {/* Single Calm Editor + Live Before/After Card */}
      <section className="akai-style-card" aria-label={`${currentMeta.label} style settings`}>
        <div className="akai-style-card-top">
          <div>
            <h3 className="akai-style-card-title">{currentMeta.label}</h3>
            <p className="akai-style-card-desc">{currentMeta.description}</p>
          </div>
          <button
            type="button"
            className="akai-style-reset-btn"
            onClick={() =>
              updateCurrentProfile(() => cloneProfile(DEFAULT_STYLE_PROFILES[category]))
            }
          >
            Reset
          </button>
        </div>

        {/* Tone Pills */}
        <div className="akai-style-section">
          <span className="akai-style-label">Tone</span>
          <div className="akai-style-pills" role="radiogroup" aria-label="Tone">
            {STYLE_TONE_OPTIONS.map((opt) => {
              const selected = currentProfile.tone === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`akai-style-pill${selected ? ' is-selected' : ''}`}
                  onClick={() =>
                    updateCurrentProfile((prev) => ({
                      ...prev,
                      tone: opt.id,
                      formality:
                        opt.id === 'formal' || opt.id === 'email'
                          ? 'formal'
                          : opt.id === 'casual'
                            ? 'casual'
                            : 'neutral',
                    }))
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Simple Switches */}
        <div className="akai-style-rules">
          {(
            [
              { key: 'removeFillerWords', label: 'Remove "um" & "uh"' },
              { key: 'autoPunctuation', label: 'Auto punctuation' },
              { key: 'useBulletPoints', label: 'Use bullet points' },
              { key: 'includeGreeting', label: 'Add greeting & sign-off' },
            ] as const
          ).map((rule) => {
            const on =
              rule.key === 'includeGreeting'
                ? Boolean(
                    currentProfile.formattingRules.includeGreeting ||
                      currentProfile.formattingRules.includeSignOff,
                  )
                : Boolean(currentProfile.formattingRules[rule.key]);
            return (
              <div key={rule.key} className="akai-style-rule-row">
                <span>{rule.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-label={rule.label}
                  aria-checked={on}
                  className={`akai-style-switch${on ? ' is-on' : ''}`}
                  onClick={() =>
                    updateCurrentProfile((prev) => ({
                      ...prev,
                      formattingRules: {
                        ...prev.formattingRules,
                        ...(rule.key === 'includeGreeting'
                          ? { includeGreeting: !on, includeSignOff: !on }
                          : { [rule.key]: !on }),
                      },
                    }))
                  }
                >
                  <span className="akai-style-switch-thumb" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Crystal-Clear Before -> After Preview */}
        <div className="akai-style-preview-grid">
          <div className="akai-style-preview-box">
            <span className="akai-style-preview-label">If you say</span>
            <p className="akai-style-preview-raw">
              &ldquo;{currentProfile.exampleInput || currentMeta.sampleInput}&rdquo;
            </p>
          </div>
          <div className="akai-style-preview-box is-after">
            <span className="akai-style-preview-label is-mint">Open Flow types</span>
            <pre className="akai-style-preview-out">{previewOutput}</pre>
          </div>
        </div>

        {/* Quiet Collapsible Advanced Section */}
        <details className="akai-style-advanced">
          <summary>Advanced: apps &amp; custom rule</summary>
          <div className="akai-style-adv-body">
            <div className="akai-style-apps-line">
              <span className="akai-style-label">Apps using this style:</span>
              <span className="akai-style-apps-text">
                {currentProfile.appNames.join(', ') || 'None'}
              </span>
            </div>
            <label htmlFor={promptInputId} className="akai-style-adv-label">
              Extra instruction (optional)
            </label>
            <input
              id={promptInputId}
              type="text"
              className="akai-style-input"
              placeholder="e.g. Keep sentences short and friendly"
              value={currentProfile.systemPrompt}
              onChange={(e) =>
                updateCurrentProfile((prev) => ({
                  ...prev,
                  systemPrompt: e.target.value.slice(0, MAX_PROMPT_LENGTH),
                }))
              }
            />
          </div>
        </details>
      </section>
    </div>
  );
}

const STYLE_AKAI_CSS = `
.akai-style-root {
  display: flex;
  flex-direction: column;
  gap: 18px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-style-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-style-title {
  margin: 0;
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.akai-style-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.58);
}

.akai-style-header-right {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.akai-style-saved {
  font-size: 12px;
  color: #2ce890;
  font-weight: 500;
}

.akai-style-auto-wrap {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-style-auto-label {
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.8);
}

.akai-style-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 720px) {
  .akai-style-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.akai-style-tab {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 12px 13px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #141413;
  color: rgba(244, 244, 242, 0.72);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.akai-style-tab:hover {
  border-color: rgba(255, 255, 255, 0.2);
}

.akai-style-tab.is-active {
  border-color: rgba(194, 234, 224, 0.55);
  background: rgba(194, 234, 224, 0.1);
  color: #ffffff;
}

.akai-style-tab-name {
  font-size: 13.5px;
  font-weight: 600;
}

.akai-style-tab-sub {
  font-size: 11.5px;
  color: rgba(244, 244, 242, 0.48);
}

.akai-style-tab.is-active .akai-style-tab-sub {
  color: #c2eae0;
}

.akai-style-card {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-style-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.akai-style-card-title {
  margin: 0;
  font-size: 17px;
  font-weight: 550;
  color: #ffffff;
}

.akai-style-card-desc {
  margin: 3px 0 0;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.56);
}

.akai-style-reset-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: transparent;
  color: rgba(244, 244, 242, 0.6);
  font-size: 12px;
  cursor: pointer;
}

.akai-style-reset-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.25);
}

.akai-style-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.akai-style-label {
  font-size: 11.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: rgba(244, 244, 242, 0.5);
}

.akai-style-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.akai-style-pill {
  height: 32px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #090802;
  color: rgba(244, 244, 242, 0.72);
  font-size: 13px;
  cursor: pointer;
}

.akai-style-pill.is-selected {
  background: #c2eae0;
  border-color: #c2eae0;
  color: #090802;
  font-weight: 600;
}

.akai-style-rules {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 640px) {
  .akai-style-rules {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-style-rule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 13px;
  border-radius: 10px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.07);
  font-size: 13.5px;
}

.akai-style-switch {
  position: relative;
  width: 38px;
  height: 22px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
  flex-shrink: 0;
}

.akai-style-switch.is-on {
  background: #c2eae0;
  border-color: #c2eae0;
}

.akai-style-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.15s ease;
}

.akai-style-switch.is-on .akai-style-switch-thumb {
  transform: translateX(16px);
  background: #090802;
}

.akai-style-preview-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 720px) {
  .akai-style-preview-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-style-preview-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 12px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-style-preview-box.is-after {
  border-color: rgba(194, 234, 224, 0.3);
}

.akai-style-preview-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(244, 244, 242, 0.45);
}

.akai-style-preview-label.is-mint {
  color: #c2eae0;
}

.akai-style-preview-raw {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.5;
  color: rgba(244, 244, 242, 0.65);
}

.akai-style-preview-out {
  margin: 0;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.55;
  color: #ffffff;
  white-space: pre-wrap;
}

.akai-style-advanced {
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-style-advanced summary {
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.52);
  cursor: pointer;
}

.akai-style-adv-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.akai-style-apps-line {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12.5px;
}

.akai-style-apps-text {
  color: rgba(244, 244, 242, 0.78);
}

.akai-style-adv-label {
  font-size: 12px;
  color: rgba(244, 244, 242, 0.6);
}

.akai-style-input {
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #090802;
  color: #ffffff;
  font-size: 13px;
  outline: none;
}

.akai-style-input:focus {
  border-color: #c2eae0;
}
`;

export default StyleView;
