import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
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
  type StyleSettings,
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
  /** Controlled active style category tab. */
  activeCategory?: StyleCategory;
  /** Initial style category tab when uncontrolled (defaults to 'personal'). */
  initialCategory?: StyleCategory;
  /** Called whenever the selected category tab changes. */
  onCategoryChange?: (category: StyleCategory) => void;
  /** Controlled style profiles keyed by category. */
  profiles?: Partial<Record<StyleCategory, Partial<StyleProfile>>>;
  /** Initial style profiles used in uncontrolled mode. */
  initialProfiles?: Partial<Record<StyleCategory, Partial<StyleProfile>>>;
  /** Controlled auto-switch-by-app setting. */
  autoSwitchByApp?: boolean;
  /** Called when auto-switch-by-app toggles. */
  onAutoSwitchChange?: (enabled: boolean) => void;
  /** Called whenever any profile setting changes. */
  onChange?: (profiles: StyleProfileMap) => void;
  /** Called when changes are persisted. */
  onSave?: (profiles: StyleProfileMap) => Promise<void> | void;
  /** Optional extra CSS class on the root container. */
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
    tagline: 'Texts, DMs & chats',
    description: 'Warm, conversational phrasing that sounds natural in personal chats.',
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
    tagline: 'Team chat & docs',
    description: 'Clear, collaborative updates tailored for Slack, Teams, and workspace docs.',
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
    tagline: 'Inbox & outreach',
    description: 'Polished paragraphs with clear greetings, clean structure, and sign-offs.',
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
    tagline: 'Purchases & delivery',
    description: 'Direct, itemized instructions for food delivery, shopping notes, and support.',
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
    tagline: 'Prompts & coding assistants',
    description: 'Structured, filler-free prompts that preserve code identifiers and specifications.',
    defaultApps: ['ChatGPT', 'Claude', 'Cursor', 'Perplexity', 'Gemini'],
    defaultBundleIds: ['com.openai.chat', 'com.anthropic.claudefordesktop', 'com.todesktop.230313mzl4w4u92'],
    defaultUrlPatterns: ['chatgpt.com', 'claude.ai', 'perplexity.ai', 'gemini.google.com'],
    sampleInput:
      'uh write a typescript function that debounces async search requests cancels stale abort controllers and returns typed results',
  },
] as const;

export const STYLE_TONE_OPTIONS: readonly StyleToneOption[] = [
  {
    id: 'casual',
    label: 'Casual',
    summary: 'Friendly, relaxed phrasing suited for DMs and everyday messages.',
  },
  {
    id: 'natural',
    label: 'Natural',
    summary: 'Cleans up filler words and punctuation while keeping your exact voice.',
  },
  {
    id: 'concise',
    label: 'Concise',
    summary: 'Crisp, direct sentences stripped of unnecessary padding.',
  },
  {
    id: 'formal',
    label: 'Formal',
    summary: 'Polished, structured prose tailored for clients and leadership.',
  },
  {
    id: 'email',
    label: 'Email',
    summary: 'Formats speech with a clear greeting, body flow, and sign-off.',
  },
  {
    id: 'technical',
    label: 'Technical',
    summary: 'Preserves identifiers, CLI flags, APIs, and engineering terms.',
  },
  {
    id: 'code',
    label: 'Code',
    summary: 'Biased toward inline symbols, developer specs, and code comments.',
  },
] as const;

const VALID_CATEGORIES = new Set<StyleCategory>(STYLE_CATEGORIES);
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
      typeof raw.removeFillerWords === 'boolean'
        ? raw.removeFillerWords
        : fallback.removeFillerWords,
    autoPunctuation:
      typeof raw.autoPunctuation === 'boolean'
        ? raw.autoPunctuation
        : fallback.autoPunctuation,
    autoCapitalization:
      typeof raw.autoCapitalization === 'boolean'
        ? raw.autoCapitalization
        : fallback.autoCapitalization,
    smartFormatting:
      typeof raw.smartFormatting === 'boolean'
        ? raw.smartFormatting
        : fallback.smartFormatting,
    preserveTechnicalTerms:
      typeof raw.preserveTechnicalTerms === 'boolean'
        ? raw.preserveTechnicalTerms
        : fallback.preserveTechnicalTerms,
    useBulletPoints:
      typeof raw.useBulletPoints === 'boolean'
        ? raw.useBulletPoints
        : fallback.useBulletPoints,
    includeGreeting:
      typeof raw.includeGreeting === 'boolean'
        ? raw.includeGreeting
        : fallback.includeGreeting,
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
    exampleInput:
      typeof raw.exampleInput === 'string' ? raw.exampleInput : base.exampleInput,
    exampleOutput:
      typeof raw.exampleOutput === 'string' ? raw.exampleOutput : base.exampleOutput,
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
    // Ignore storage quota or private mode failures.
  }
}

function readStoredAutoSwitch(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    const raw = window.localStorage.getItem(STORAGE_AUTO_SWITCH_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function writeStoredAutoSwitch(enabled: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_AUTO_SWITCH_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage failures.
  }
}

function getBridge(): GenericStyleBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as BridgeWindow;
  return win.openflow ?? win.openFlow;
}

function profilesMatchDefaults(profile: StyleProfile): boolean {
  const def = DEFAULT_STYLE_PROFILES[profile.category];
  return (
    profile.enabled === def.enabled &&
    profile.tone === def.tone &&
    profile.formality === def.formality &&
    profile.lengthPreference === def.lengthPreference &&
    profile.systemPrompt === def.systemPrompt &&
    (profile.exampleInput ?? '') === (def.exampleInput ?? '') &&
    profile.formattingRules.removeFillerWords === def.formattingRules.removeFillerWords &&
    profile.formattingRules.autoPunctuation === def.formattingRules.autoPunctuation &&
    profile.formattingRules.autoCapitalization === def.formattingRules.autoCapitalization &&
    profile.formattingRules.smartFormatting === def.formattingRules.smartFormatting &&
    Boolean(profile.formattingRules.preserveTechnicalTerms) ===
      Boolean(def.formattingRules.preserveTechnicalTerms) &&
    Boolean(profile.formattingRules.useBulletPoints) ===
      Boolean(def.formattingRules.useBulletPoints) &&
    Boolean(profile.formattingRules.includeGreeting) ===
      Boolean(def.formattingRules.includeGreeting) &&
    Boolean(profile.formattingRules.includeSignOff) ===
      Boolean(def.formattingRules.includeSignOff) &&
    profile.appNames.length === def.appNames.length &&
    profile.appNames.every((item, index) => item === def.appNames[index]) &&
    profile.appBundleIds.length === def.appBundleIds.length &&
    profile.appBundleIds.every((item, index) => item === def.appBundleIds[index])
  );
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
        parts[0],
        rules.autoCapitalization,
        Boolean(rules.preserveTechnicalTerms),
      );
      const bullets = parts
        .slice(1)
        .map((part) => {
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
      greeting = `${greetingMatch[1].trim()},`;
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

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function CategoryIcon({ category }: { category: StyleCategory }): React.ReactElement {
  switch (category) {
    case 'personal':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case 'work':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
        </svg>
      );
    case 'email':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      );
    case 'orders':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
      );
    case 'ai':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z" />
        </svg>
      );
  }
}

function IconCheck(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconPlus(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function IconClose(): React.ReactElement {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconReset(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function IconCopy(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

interface SwitchRowProps {
  id: string;
  checked: boolean;
  label: string;
  description: string;
  onChange: (checked: boolean) => void;
}

function SwitchRow({
  id,
  checked,
  label,
  description,
  onChange,
}: SwitchRowProps): React.ReactElement {
  return (
    <div className="of-style-toggle-row">
      <div className="of-style-toggle-text">
        <label htmlFor={id} className="of-style-toggle-label">
          {label}
        </label>
        <p className="of-style-toggle-desc">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={`of-style-switch${checked ? ' is-checked' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="of-style-switch-thumb" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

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
  const baseId = useId();

  const [uncontrolledCategory, setUncontrolledCategory] = useState<StyleCategory>(() =>
    VALID_CATEGORIES.has(initialCategory) ? initialCategory : 'personal',
  );
  const activeCategory = controlledCategory ?? uncontrolledCategory;

  const [uncontrolledProfiles, setUncontrolledProfiles] = useState<StyleProfileMap>(() => {
    const stored = readStoredProfiles();
    return initialProfiles ? mergeProfileMaps(stored, initialProfiles) : stored;
  });

  const [uncontrolledAutoSwitch, setUncontrolledAutoSwitch] = useState<boolean>(() =>
    readStoredAutoSwitch(),
  );
  const autoSwitchByApp = controlledAutoSwitch ?? uncontrolledAutoSwitch;

  const profiles = useMemo<StyleProfileMap>(() => {
    if (!controlledProfiles) return uncontrolledProfiles;
    return mergeProfileMaps(uncontrolledProfiles, controlledProfiles);
  }, [controlledProfiles, uncontrolledProfiles]);

  const [newAppInput, setNewAppInput] = useState('');
  const [appError, setAppError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedPreview, setCopiedPreview] = useState(false);

  const tabRefs = useRef<Partial<Record<StyleCategory, HTMLButtonElement | null>>>({});
  const statusTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const showTransientStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      statusTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Hydrate from IPC bridge (style:list or settings:get -> styles) when mounted.
  useEffect(() => {
    let cancelled = false;
    const bridge = getBridge();
    if (!bridge || controlledProfiles) return;

    const loadFromBridge = async (): Promise<void> => {
      try {
        if (bridge.styles?.list) {
          const listRes = await bridge.styles.list();
          if (!cancelled && Array.isArray(listRes) && listRes.length > 0) {
            setUncontrolledProfiles((prev) => {
              const next = mergeProfileMaps(prev);
              for (const item of listRes) {
                if (
                  isRecord(item) &&
                  typeof item.category === 'string' &&
                  VALID_CATEGORIES.has(item.category as StyleCategory)
                ) {
                  const cat = item.category as StyleCategory;
                  next[cat] = normalizeProfile(cat, item, next[cat]);
                }
              }
              return next;
            });
            return;
          }
        }

        const getSettings = bridge.settings?.get
          ? () => bridge.settings!.get!()
          : bridge.invoke
            ? () => bridge.invoke!(IPC_CHANNELS.SETTINGS_GET)
            : undefined;

        if (!getSettings) return;
        const settingsRaw = await getSettings();
        if (cancelled || !isRecord(settingsRaw)) return;

        const stylesObj = isRecord(settingsRaw.styles) ? settingsRaw.styles : undefined;
        if (!stylesObj) return;

        if (
          controlledAutoSwitch === undefined &&
          typeof stylesObj.autoSwitchByApp === 'boolean'
        ) {
          setUncontrolledAutoSwitch(stylesObj.autoSwitchByApp);
        }
        if (
          controlledCategory === undefined &&
          typeof stylesObj.activeCategory === 'string' &&
          VALID_CATEGORIES.has(stylesObj.activeCategory as StyleCategory)
        ) {
          setUncontrolledCategory(stylesObj.activeCategory as StyleCategory);
        }

        if (isRecord(stylesObj.profiles)) {
          const rawProfiles = stylesObj.profiles;
          setUncontrolledProfiles((prev) => {
            const next = mergeProfileMaps(prev);
            for (const cat of STYLE_CATEGORIES) {
              if (rawProfiles[cat] !== undefined) {
                next[cat] = normalizeProfile(cat, rawProfiles[cat], next[cat]);
              }
            }
            return next;
          });
        }
      } catch {
        // Ignore bridge errors when running without main IPC handlers.
      }
    };

    void loadFromBridge();
    return () => {
      cancelled = true;
    };
  }, [controlledAutoSwitch, controlledCategory, controlledProfiles]);

  const syncSettingsStyles = useCallback(
    (nextProfiles: StyleProfileMap, nextActive: StyleCategory, nextAutoSwitch: boolean) => {
      const bridge = getBridge();
      if (!bridge) return;

      const stylesPayload: StyleSettings = {
        activeCategory: nextActive,
        autoSwitchByApp: nextAutoSwitch,
        profiles: nextProfiles,
      };

      if (bridge.settings?.update) {
        void Promise.resolve(bridge.settings.update({ styles: stylesPayload })).catch(() => undefined);
      } else if (bridge.invoke) {
        void Promise.resolve(
          bridge.invoke(IPC_CHANNELS.SETTINGS_UPDATE, { styles: stylesPayload } satisfies PartialSettings),
        ).catch(() => undefined);
      }
    },
    [],
  );

  const selectCategory = useCallback(
    (category: StyleCategory) => {
      if (controlledCategory === undefined) {
        setUncontrolledCategory(category);
      }
      setNewAppInput('');
      setAppError(null);
      onCategoryChange?.(category);

      const bridge = getBridge();
      if (bridge?.styles?.setActive) {
        void Promise.resolve(bridge.styles.setActive(category)).catch(() => undefined);
      }
      syncSettingsStyles(profiles, category, autoSwitchByApp);
    },
    [autoSwitchByApp, controlledCategory, onCategoryChange, profiles, syncSettingsStyles],
  );

  const persistProfiles = useCallback(
    (nextProfiles: StyleProfileMap, updatedCategory?: StyleCategory, statusText?: string) => {
      writeStoredProfiles(nextProfiles);
      onChange?.(nextProfiles);

      const bridge = getBridge();
      if (updatedCategory && bridge?.styles?.update) {
        void Promise.resolve(bridge.styles.update(nextProfiles[updatedCategory])).catch(
          () => undefined,
        );
      }
      syncSettingsStyles(nextProfiles, activeCategory, autoSwitchByApp);

      if (onSave) {
        void Promise.resolve(onSave(nextProfiles)).catch(() => undefined);
      }

      if (statusText) {
        showTransientStatus(statusText);
      }
    },
    [activeCategory, autoSwitchByApp, onChange, onSave, showTransientStatus, syncSettingsStyles],
  );

  const updateCategoryProfile = useCallback(
    (
      category: StyleCategory,
      patch: Partial<StyleProfile>,
      statusText = 'Style saved',
    ) => {
      const current = profiles[category];
      const next = mergeProfileMaps(profiles, {
        [category]: {
          ...current,
          ...patch,
          formattingRules: patch.formattingRules
            ? { ...current.formattingRules, ...patch.formattingRules }
            : current.formattingRules,
          updatedAt: Date.now(),
        },
      });
      if (!controlledProfiles) {
        setUncontrolledProfiles(next);
      }
      persistProfiles(next, category, statusText);
    },
    [controlledProfiles, persistProfiles, profiles],
  );

  const updateFormattingRules = useCallback(
    (category: StyleCategory, rulePatch: Partial<StyleFormattingRules>) => {
      const current = profiles[category];
      updateCategoryProfile(category, {
        formattingRules: { ...current.formattingRules, ...rulePatch },
      });
    },
    [profiles, updateCategoryProfile],
  );

  const handleToggleAutoSwitch = useCallback(
    (enabled: boolean) => {
      if (controlledAutoSwitch === undefined) {
        setUncontrolledAutoSwitch(enabled);
      }
      writeStoredAutoSwitch(enabled);
      onAutoSwitchChange?.(enabled);
      syncSettingsStyles(profiles, activeCategory, enabled);
      showTransientStatus(enabled ? 'Auto-switch enabled' : 'Auto-switch paused');
    },
    [
      activeCategory,
      controlledAutoSwitch,
      onAutoSwitchChange,
      profiles,
      showTransientStatus,
      syncSettingsStyles,
    ],
  );

  const activeMeta = useMemo(
    () => STYLE_CATEGORY_META.find((cat) => cat.id === activeCategory) ?? STYLE_CATEGORY_META[0],
    [activeCategory],
  );

  const activeProfile = profiles[activeCategory];

  const activeToneMeta = useMemo(
    () => STYLE_TONE_OPTIONS.find((tone) => tone.id === activeProfile.tone) ?? STYLE_TONE_OPTIONS[1],
    [activeProfile.tone],
  );

  const previewOutput = useMemo(
    () => formatStylePreview(activeProfile),
    [activeProfile],
  );

  const allDefaults = useMemo(
    () => STYLE_CATEGORIES.every((cat) => profilesMatchDefaults(profiles[cat])),
    [profiles],
  );

  const activeIsDefault = useMemo(
    () => profilesMatchDefaults(activeProfile),
    [activeProfile],
  );

  const enabledCount = useMemo(
    () => STYLE_CATEGORIES.filter((cat) => profiles[cat].enabled).length,
    [profiles],
  );

  const handleTabKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
      let nextIndex = -1;
      if (event.key === 'ArrowRight') {
        nextIndex = (index + 1) % STYLE_CATEGORY_META.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (index - 1 + STYLE_CATEGORY_META.length) % STYLE_CATEGORY_META.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = STYLE_CATEGORY_META.length - 1;
      }
      if (nextIndex >= 0) {
        event.preventDefault();
        const nextCat = STYLE_CATEGORY_META[nextIndex].id;
        selectCategory(nextCat);
        tabRefs.current[nextCat]?.focus();
      }
    },
    [selectCategory],
  );

  const handleAddApp = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      const trimmed = newAppInput.trim();
      if (!trimmed) {
        setAppError('Enter an app name or bundle ID.');
        return;
      }
      if (trimmed.length > MAX_APP_NAME_LENGTH) {
        setAppError(`App name must be under ${MAX_APP_NAME_LENGTH} characters.`);
        return;
      }

      const isBundleId = trimmed.includes('.') && !trimmed.includes(' ');
      const targetList = isBundleId ? activeProfile.appBundleIds : activeProfile.appNames;
      const duplicate = targetList.some(
        (existing) => existing.toLowerCase() === trimmed.toLowerCase(),
      );

      if (duplicate) {
        setAppError(`"${trimmed}" is already in ${activeMeta.label}.`);
        return;
      }

      if (isBundleId) {
        updateCategoryProfile(
          activeCategory,
          { appBundleIds: [...activeProfile.appBundleIds, trimmed] },
          `Added ${trimmed}`,
        );
      } else {
        updateCategoryProfile(
          activeCategory,
          { appNames: [...activeProfile.appNames, trimmed] },
          `Added ${trimmed}`,
        );
      }
      setNewAppInput('');
      setAppError(null);
    },
    [
      activeCategory,
      activeMeta.label,
      activeProfile.appBundleIds,
      activeProfile.appNames,
      newAppInput,
      updateCategoryProfile,
    ],
  );

  const handleRemoveAppName = useCallback(
    (appName: string) => {
      updateCategoryProfile(
        activeCategory,
        { appNames: activeProfile.appNames.filter((item) => item !== appName) },
        `Removed ${appName}`,
      );
    },
    [activeCategory, activeProfile.appNames, updateCategoryProfile],
  );

  const handleRemoveBundleId = useCallback(
    (bundleId: string) => {
      updateCategoryProfile(
        activeCategory,
        { appBundleIds: activeProfile.appBundleIds.filter((item) => item !== bundleId) },
        `Removed ${bundleId}`,
      );
    },
    [activeCategory, activeProfile.appBundleIds, updateCategoryProfile],
  );

  const handleResetCategory = useCallback(() => {
    const def = cloneProfile(DEFAULT_STYLE_PROFILES[activeCategory]);
    updateCategoryProfile(activeCategory, def, `${activeMeta.label} reset to defaults`);
  }, [activeCategory, activeMeta.label, updateCategoryProfile]);

  const handleResetAll = useCallback(() => {
    const defaults = cloneDefaultStyleProfiles();
    if (!controlledProfiles) {
      setUncontrolledProfiles(defaults);
    }
    setNewAppInput('');
    setAppError(null);
    persistProfiles(defaults, undefined, 'All styles reset to defaults');
  }, [controlledProfiles, persistProfiles]);

  const handleCopyPreview = useCallback(async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(previewOutput);
      }
      setCopiedPreview(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPreview(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      showTransientStatus('Copy unavailable');
    }
  }, [previewOutput, showTransientStatus]);

  return (
    <div className={['of-style-root', className].filter(Boolean).join(' ')}>
      <style data-openflow-style-styles="true">{STYLE_VIEW_STYLES}</style>

      {/* Header */}
      <header className="of-style-header">
        <div>
          <h2 className="of-style-title">Style</h2>
          <p className="of-style-subtitle">
            Customize tone, formality, and app rules for Personal Message, Work, Email, Orders, and AIs.
          </p>
        </div>

        <div className="of-style-header-actions">
          {statusMessage && (
            <span className="of-style-status-pill" role="status" aria-live="polite">
              {statusMessage}
            </span>
          )}

          <button
            type="button"
            role="switch"
            aria-checked={autoSwitchByApp}
            className={`of-style-autoswitch-pill${autoSwitchByApp ? ' is-active' : ''}`}
            onClick={() => handleToggleAutoSwitch(!autoSwitchByApp)}
          >
            <span className="of-style-autoswitch-dot" aria-hidden="true" />
            <span>Auto-switch by app</span>
          </button>

          <span className="of-style-count-pill">
            {enabledCount} of {STYLE_CATEGORY_META.length} active
          </span>

          <button
            type="button"
            className="hub-btn of-style-btn-compact"
            disabled={allDefaults}
            onClick={handleResetAll}
          >
            <IconReset />
            <span>Reset All</span>
          </button>
        </div>
      </header>

      {/* 5 Style Context Cards */}
      <section aria-label="Style context cards" className="of-style-cards-grid">
        {STYLE_CATEGORY_META.map((category) => {
          const profile = profiles[category.id];
          const toneMeta =
            STYLE_TONE_OPTIONS.find((item) => item.id === profile.tone) ?? STYLE_TONE_OPTIONS[1];
          const isSelected = activeCategory === category.id;
          const visibleApps = profile.appNames.slice(0, 3);
          const extraAppsCount = Math.max(0, profile.appNames.length - visibleApps.length);

          return (
            <article
              key={category.id}
              data-style-card={category.id}
              className={`of-style-context-card${isSelected ? ' is-selected' : ''}${
                !profile.enabled ? ' is-disabled' : ''
              }`}
              onClick={() => selectCategory(category.id)}
            >
              <div className="of-style-card-top">
                <span className="of-style-card-icon">
                  <CategoryIcon category={category.id} />
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.enabled}
                  aria-label={`Enable ${category.label} style`}
                  className={`of-style-switch of-style-switch-sm${
                    profile.enabled ? ' is-checked' : ''
                  }`}
                  onClick={(event) => {
                    event.stopPropagation();
                    updateCategoryProfile(
                      category.id,
                      { enabled: !profile.enabled },
                      `${category.label} ${!profile.enabled ? 'enabled' : 'paused'}`,
                    );
                  }}
                >
                  <span className="of-style-switch-thumb" />
                </button>
              </div>

              <div className="of-style-card-body">
                <div className="of-style-card-heading-row">
                  <h3 className="of-style-card-name">{category.label}</h3>
                  {isSelected && (
                    <span className="of-style-card-active-dot" aria-label="Selected">
                      <IconCheck />
                    </span>
                  )}
                </div>
                <p className="of-style-card-tagline">{category.tagline}</p>
              </div>

              <div className="of-style-card-footer">
                <span className="of-style-tone-badge">
                  {toneMeta.label} · {profile.formality}
                </span>
                <div className="of-style-card-apps" aria-label={`${category.label} apps`}>
                  {visibleApps.map((app) => (
                    <span key={app} className="of-style-mini-chip">
                      {app}
                    </span>
                  ))}
                  {extraAppsCount > 0 && (
                    <span className="of-style-mini-chip is-more">+{extraAppsCount}</span>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Accessible Category Tab Bar */}
      <div className="of-style-tablist" role="tablist" aria-label="Writing style categories">
        {STYLE_CATEGORY_META.map((category, index) => {
          const isSelected = activeCategory === category.id;
          const profile = profiles[category.id];
          const toneMeta =
            STYLE_TONE_OPTIONS.find((item) => item.id === profile.tone) ?? STYLE_TONE_OPTIONS[1];

          return (
            <button
              key={category.id}
              ref={(el) => {
                tabRefs.current[category.id] = el;
              }}
              id={`${baseId}-tab-${category.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${category.id}`}
              tabIndex={isSelected ? 0 : -1}
              className={`of-style-tab${isSelected ? ' is-selected' : ''}`}
              onClick={() => selectCategory(category.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span className="of-style-tab-icon">
                <CategoryIcon category={category.id} />
              </span>
              <span className="of-style-tab-label">{category.label}</span>
              <span className="of-style-tab-tone">{toneMeta.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Category Editor Panel */}
      <section
        id={`${baseId}-panel-${activeCategory}`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeCategory}`}
        className="hub-card of-style-editor-card"
      >
        <div className="hub-card-header of-style-editor-header">
          <div className="of-style-editor-title-wrap">
            <span className="of-style-editor-icon">
              <CategoryIcon category={activeCategory} />
            </span>
            <div>
              <h3 className="hub-card-title">{activeMeta.label}</h3>
              <p className="hub-card-subtitle">{activeMeta.description}</p>
            </div>
          </div>

          <div className="of-style-editor-header-actions">
            <button
              type="button"
              className="hub-btn of-style-btn-compact"
              disabled={activeIsDefault}
              onClick={handleResetCategory}
            >
              <IconReset />
              <span>Reset {activeMeta.shortLabel}</span>
            </button>
          </div>
        </div>

        <div className="of-style-editor-body">
          {!activeProfile.enabled && (
            <div className="of-style-paused-banner" role="status">
              <span>
                <strong>{activeMeta.label}</strong> profile is paused. Dictations in these apps will fall back to your global style.
              </span>
              <button
                type="button"
                className="hub-btn of-style-btn-compact"
                onClick={() =>
                  updateCategoryProfile(
                    activeCategory,
                    { enabled: true },
                    `${activeMeta.label} enabled`,
                  )
                }
              >
                Enable
              </button>
            </div>
          )}

          {/* Tone Preset Grid */}
          <div className="of-style-section">
            <div className="of-style-section-head">
              <h4 className="of-style-section-title">Tone Preset</h4>
              <span className="of-style-section-meta">
                Active: <strong>{activeToneMeta.label}</strong>
              </span>
            </div>

            <div
              className="of-style-tone-grid"
              role="radiogroup"
              aria-label={`${activeMeta.label} tone preset`}
            >
              {STYLE_TONE_OPTIONS.map((tone) => {
                const selected = activeProfile.tone === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`of-style-tone-option${selected ? ' is-selected' : ''}`}
                    onClick={() =>
                      updateCategoryProfile(
                        activeCategory,
                        {
                          tone: tone.id,
                          formattingRules:
                            tone.id === 'email'
                              ? {
                                  ...activeProfile.formattingRules,
                                  includeGreeting: true,
                                  includeSignOff: true,
                                }
                              : activeProfile.formattingRules,
                        },
                        `${activeMeta.label} set to ${tone.label}`,
                      )
                    }
                  >
                    <div className="of-style-tone-option-top">
                      <span className="of-style-tone-option-name">{tone.label}</span>
                      {selected && (
                        <span className="of-style-tone-check">
                          <IconCheck />
                        </span>
                      )}
                    </div>
                    <p className="of-style-tone-option-desc">{tone.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Formality, Length & Formatting Rules */}
          <div className="of-style-section of-style-two-col">
            <div className="of-style-subpanel">
              <h4 className="of-style-section-title">Voice &amp; Structure</h4>

              <div className="of-style-control-group">
                <span className="of-style-control-label">Formality</span>
                <div className="hub-segmented" role="group" aria-label="Formality level">
                  {(
                    [
                      { id: 'casual', label: 'Casual' },
                      { id: 'neutral', label: 'Neutral' },
                      { id: 'formal', label: 'Formal' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`hub-segmented-btn${
                        activeProfile.formality === item.id ? ' is-active' : ''
                      }`}
                      aria-pressed={activeProfile.formality === item.id}
                      onClick={() => updateCategoryProfile(activeCategory, { formality: item.id })}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="of-style-control-group">
                <span className="of-style-control-label">Length</span>
                <div className="hub-segmented" role="group" aria-label="Length preference">
                  {(
                    [
                      { id: 'brief', label: 'Brief' },
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'detailed', label: 'Detailed' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`hub-segmented-btn${
                        activeProfile.lengthPreference === item.id ? ' is-active' : ''
                      }`}
                      aria-pressed={activeProfile.lengthPreference === item.id}
                      onClick={() =>
                        updateCategoryProfile(activeCategory, { lengthPreference: item.id })
                      }
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="of-style-toggle-list">
                <SwitchRow
                  id={`${baseId}-cap-${activeCategory}`}
                  checked={activeProfile.formattingRules.autoCapitalization}
                  label="Auto capitalization"
                  description="Capitalize sentence starts and proper nouns (disable for lowercase texts)."
                  onChange={(checked) =>
                    updateFormattingRules(activeCategory, { autoCapitalization: checked })
                  }
                />
                <SwitchRow
                  id={`${baseId}-punct-${activeCategory}`}
                  checked={activeProfile.formattingRules.autoPunctuation}
                  label="Auto punctuation"
                  description="Insert commas and ending punctuation cleanly."
                  onChange={(checked) =>
                    updateFormattingRules(activeCategory, { autoPunctuation: checked })
                  }
                />
              </div>
            </div>

            <div className="of-style-subpanel">
              <h4 className="of-style-section-title">Cleanup Rules</h4>
              <div className="of-style-toggle-list">
                <SwitchRow
                  id={`${baseId}-fillers-${activeCategory}`}
                  checked={activeProfile.formattingRules.removeFillerWords}
                  label="Remove filler words"
                  description="Strip spoken pauses like “um”, “uh”, and hesitations."
                  onChange={(checked) =>
                    updateFormattingRules(activeCategory, { removeFillerWords: checked })
                  }
                />
                <SwitchRow
                  id={`${baseId}-smart-${activeCategory}`}
                  checked={activeProfile.formattingRules.smartFormatting}
                  label="Smart numbers &amp; dates"
                  description="Convert spoken times, quantities, and weekdays cleanly."
                  onChange={(checked) =>
                    updateFormattingRules(activeCategory, { smartFormatting: checked })
                  }
                />
                <SwitchRow
                  id={`${baseId}-bullets-${activeCategory}`}
                  checked={Boolean(activeProfile.formattingRules.useBulletPoints)}
                  label="Format items as bullet points"
                  description="Break multi-item requests or requirements into clean bullets."
                  onChange={(checked) =>
                    updateFormattingRules(activeCategory, { useBulletPoints: checked })
                  }
                />
                <SwitchRow
                  id={`${baseId}-greeting-${activeCategory}`}
                  checked={Boolean(activeProfile.formattingRules.includeGreeting)}
                  label="Include greeting &amp; sign-off"
                  description="Separate opening salutation and closing signature for messages."
                  onChange={(checked) =>
                    updateFormattingRules(activeCategory, {
                      includeGreeting: checked,
                      includeSignOff: checked,
                    })
                  }
                />
                <SwitchRow
                  id={`${baseId}-tech-${activeCategory}`}
                  checked={Boolean(activeProfile.formattingRules.preserveTechnicalTerms)}
                  label="Preserve technical terms"
                  description="Keep APIs, code casing, and developer terms intact."
                  onChange={(checked) =>
                    updateFormattingRules(activeCategory, { preserveTechnicalTerms: checked })
                  }
                />
              </div>
            </div>
          </div>

          {/* Matched Apps & Custom Instructions */}
          <div className="of-style-section of-style-two-col">
            <div className="of-style-subpanel">
              <div className="of-style-section-head">
                <h4 className="of-style-section-title">Matched Apps &amp; Bundle IDs</h4>
                <span className="of-style-section-meta">
                  {activeProfile.appNames.length + activeProfile.appBundleIds.length} rule
                  {activeProfile.appNames.length + activeProfile.appBundleIds.length === 1
                    ? ''
                    : 's'}
                </span>
              </div>
              <p className="of-style-helper-text">
                Open Flow applies {activeMeta.label} style automatically when dictating into these apps.
              </p>

              <div className="of-style-app-chips">
                {activeProfile.appNames.length === 0 && activeProfile.appBundleIds.length === 0 ? (
                  <span className="of-style-empty-apps">
                    No apps assigned yet. Add an app name or macOS bundle ID below.
                  </span>
                ) : (
                  <>
                    {activeProfile.appNames.map((app) => (
                      <span key={`app-${app}`} className="of-style-app-chip">
                        <span>{app}</span>
                        <button
                          type="button"
                          className="of-style-chip-remove"
                          aria-label={`Remove ${app} from ${activeMeta.label}`}
                          onClick={() => handleRemoveAppName(app)}
                        >
                          <IconClose />
                        </button>
                      </span>
                    ))}
                    {activeProfile.appBundleIds.map((bundleId) => (
                      <span key={`bundle-${bundleId}`} className="of-style-app-chip is-bundle">
                        <span>{bundleId}</span>
                        <button
                          type="button"
                          className="of-style-chip-remove"
                          aria-label={`Remove ${bundleId} from ${activeMeta.label}`}
                          onClick={() => handleRemoveBundleId(bundleId)}
                        >
                          <IconClose />
                        </button>
                      </span>
                    ))}
                  </>
                )}
              </div>

              <form className="of-style-add-app-form" onSubmit={handleAddApp}>
                <input
                  type="text"
                  className="hub-input of-style-app-input"
                  value={newAppInput}
                  maxLength={MAX_APP_NAME_LENGTH}
                  placeholder={`Add app or bundle ID (e.g. Raycast, com.apple.Notes)`}
                  aria-label={`Add app to ${activeMeta.label}`}
                  onChange={(event) => {
                    setNewAppInput(event.target.value);
                    if (appError) setAppError(null);
                  }}
                />
                <button type="submit" className="hub-btn hub-btn-primary of-style-btn-compact">
                  <IconPlus />
                  <span>Add App</span>
                </button>
              </form>
              {appError && (
                <p className="of-style-error-text" role="alert">
                  {appError}
                </p>
              )}
            </div>

            <div className="of-style-subpanel">
              <div className="of-style-section-head">
                <label
                  htmlFor={`${baseId}-instructions-${activeCategory}`}
                  className="of-style-section-title"
                >
                  Custom Style Instructions
                </label>
                <span className="of-style-section-meta">
                  {activeProfile.systemPrompt.length}/{MAX_PROMPT_LENGTH}
                </span>
              </div>
              <p className="of-style-helper-text">
                Extra system prompt guidance appended when formatting {activeMeta.label} dictations.
              </p>
              <textarea
                id={`${baseId}-instructions-${activeCategory}`}
                rows={4}
                maxLength={MAX_PROMPT_LENGTH}
                className="of-style-textarea"
                value={activeProfile.systemPrompt}
                placeholder={`Example: For ${activeMeta.label}, keep sentences brief and use plain ASCII quotes.`}
                onChange={(event) =>
                  updateCategoryProfile(activeCategory, { systemPrompt: event.target.value })
                }
              />
            </div>
          </div>

          {/* Live Before / After Preview */}
          <div className="of-style-preview-panel">
            <div className="of-style-section-head">
              <h4 className="of-style-section-title">Live Style Preview</h4>
              <div className="of-style-preview-actions">
                {(activeProfile.exampleInput ?? '') !== activeMeta.sampleInput && (
                  <button
                    type="button"
                    className="hub-btn of-style-btn-compact"
                    onClick={() =>
                      updateCategoryProfile(activeCategory, {
                        exampleInput: activeMeta.sampleInput,
                      })
                    }
                  >
                    Restore Sample
                  </button>
                )}
                <button
                  type="button"
                  className="hub-btn of-style-btn-compact"
                  onClick={() => void handleCopyPreview()}
                >
                  {copiedPreview ? <IconCheck /> : <IconCopy />}
                  <span>{copiedPreview ? 'Copied' : 'Copy Output'}</span>
                </button>
              </div>
            </div>

            <div className="of-style-preview-grid">
              <div className="of-style-preview-col">
                <label
                  htmlFor={`${baseId}-sample-${activeCategory}`}
                  className="of-style-preview-label"
                >
                  Spoken Dictation (editable)
                </label>
                <textarea
                  id={`${baseId}-sample-${activeCategory}`}
                  rows={3}
                  className="of-style-textarea of-style-preview-input"
                  value={activeProfile.exampleInput ?? ''}
                  onChange={(event) =>
                    updateCategoryProfile(activeCategory, { exampleInput: event.target.value })
                  }
                />
              </div>

              <div className="of-style-preview-col">
                <span className="of-style-preview-label">
                  {activeMeta.label} · {activeToneMeta.label} Output
                </span>
                <div className="of-style-preview-output" data-testid="style-preview-output">
                  {previewOutput}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default StyleView;

// ---------------------------------------------------------------------------
// Scoped Styles (inherits --hub-* tokens from hub.css with safe fallbacks)
// ---------------------------------------------------------------------------

const STYLE_VIEW_STYLES = `
.of-style-root {
  --of-bg: var(--hub-bg-canvas, #ffffff);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-subtle: var(--hub-bg-surface-subtle, #f7f7fa);
  --of-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --of-accent: var(--hub-accent, #007aff);
  --of-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.11));
  --of-danger: var(--hub-danger, #ff3b30);
  --of-warn-bg: rgba(217, 119, 6, 0.11);
  --of-warn: #b45309;

  color: var(--of-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', sans-serif);
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  box-sizing: border-box;
}

@media (prefers-color-scheme: dark) {
  .of-style-root {
    --of-bg: var(--hub-bg-canvas, #131316);
    --of-surface: var(--hub-bg-surface, #1b1b1f);
    --of-surface-subtle: var(--hub-bg-surface-subtle, #222227);
    --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --of-text: var(--hub-text-primary, #f5f5f7);
    --of-text-muted: var(--hub-text-secondary, #a1a1aa);
    --of-text-tertiary: var(--hub-text-tertiary, #71717a);
    --of-accent: var(--hub-accent, #0a84ff);
    --of-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --of-danger: var(--hub-danger, #ff453a);
    --of-warn-bg: rgba(245, 158, 11, 0.14);
    --of-warn: #fbbf24;
  }
}

[data-theme='light'] .of-style-root {
  --of-bg: var(--hub-bg-canvas, #ffffff);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-subtle: var(--hub-bg-surface-subtle, #f7f7fa);
  --of-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --of-accent: var(--hub-accent, #007aff);
  --of-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.11));
  --of-danger: var(--hub-danger, #ff3b30);
  --of-warn-bg: rgba(217, 119, 6, 0.11);
  --of-warn: #b45309;
}

[data-theme='dark'] .of-style-root {
  --of-bg: var(--hub-bg-canvas, #131316);
  --of-surface: var(--hub-bg-surface, #1b1b1f);
  --of-surface-subtle: var(--hub-bg-surface-subtle, #222227);
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --of-text: var(--hub-text-primary, #f5f5f7);
  --of-text-muted: var(--hub-text-secondary, #a1a1aa);
  --of-text-tertiary: var(--hub-text-tertiary, #71717a);
  --of-accent: var(--hub-accent, #0a84ff);
  --of-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --of-danger: var(--hub-danger, #ff453a);
  --of-warn-bg: rgba(245, 158, 11, 0.14);
  --of-warn: #fbbf24;
}

.of-style-root *,
.of-style-root *::before,
.of-style-root *::after {
  box-sizing: border-box;
}

.of-style-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.of-style-title {
  margin: 0;
  font-size: 19px;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.of-style-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--of-text-muted);
  line-height: 1.45;
}

.of-style-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-style-autoswitch-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 550;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  color: var(--of-text-muted);
  cursor: pointer;
}

.of-style-autoswitch-pill.is-active {
  background: var(--of-accent-soft);
  border-color: var(--of-accent);
  color: var(--of-accent);
}

.of-style-autoswitch-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.of-style-count-pill {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 550;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  color: var(--of-text-muted);
}

.of-style-status-pill {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 550;
  background: var(--of-accent-soft);
  border: 1px solid var(--of-accent);
  color: var(--of-accent);
}

.of-style-btn-compact {
  height: 30px;
  padding: 0 11px;
  font-size: 12px;
}

.of-style-btn-compact:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Cards Grid */
.of-style-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 12px;
}

.of-style-context-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  padding: 14px;
  border-radius: 12px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.04));
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, transform 140ms ease;
}

.of-style-context-card:hover {
  border-color: var(--of-border-strong);
  transform: translateY(-1px);
}

.of-style-context-card.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-style-context-card.is-disabled {
  opacity: 0.68;
}

.of-style-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-style-card-icon,
.of-style-editor-icon {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--of-accent-soft);
  color: var(--of-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.of-style-context-card.is-selected .of-style-card-icon {
  background: var(--of-accent);
  color: #ffffff;
}

.of-style-card-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.of-style-card-heading-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.of-style-card-name {
  margin: 0;
  font-size: 13.5px;
  font-weight: 620;
  color: var(--of-text);
}

.of-style-card-active-dot {
  color: var(--of-accent);
  display: inline-flex;
}

.of-style-card-tagline {
  margin: 0;
  font-size: 12px;
  color: var(--of-text-muted);
}

.of-style-card-footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-style-tone-badge {
  align-self: flex-start;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  color: var(--of-text);
  text-transform: capitalize;
}

.of-style-card-apps {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.of-style-mini-chip {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--of-surface-subtle);
  color: var(--of-text-muted);
  border: 1px solid var(--of-border);
}

.of-style-mini-chip.is-more {
  color: var(--of-text-tertiary);
}

/* Tab Strip */
.of-style-tablist {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-style-tab {
  flex: 1 1 auto;
  min-width: 120px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 7px 11px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--of-text-muted);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.of-style-tab:hover {
  color: var(--of-text);
  background: var(--of-surface);
}

.of-style-tab.is-selected {
  background: var(--of-surface);
  color: var(--of-text);
  border-color: var(--of-border);
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.06));
}

.of-style-tab:focus-visible {
  outline: none;
  box-shadow: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.32));
}

.of-style-tab-icon {
  display: inline-flex;
  color: var(--of-accent);
}

.of-style-tab-tone {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--of-surface-subtle);
  color: var(--of-text-tertiary);
}

.of-style-tab.is-selected .of-style-tab-tone {
  background: var(--of-accent-soft);
  color: var(--of-accent);
}

/* Editor Panel */
.of-style-editor-card {
  overflow: visible;
}

.of-style-editor-header {
  flex-wrap: wrap;
}

.of-style-editor-title-wrap {
  display: flex;
  align-items: center;
  gap: 11px;
}

.of-style-editor-body {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.of-style-paused-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 9px;
  background: var(--of-warn-bg);
  color: var(--of-warn);
  font-size: 12.5px;
}

.of-style-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-style-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.of-style-section-title {
  margin: 0;
  font-size: 13px;
  font-weight: 620;
  color: var(--of-text);
}

.of-style-section-meta {
  font-size: 12px;
  color: var(--of-text-muted);
}

.of-style-tone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 9px;
}

.of-style-tone-option {
  text-align: left;
  padding: 11px 12px;
  border-radius: 10px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-subtle);
  color: var(--of-text);
  font-family: inherit;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-style-tone-option:hover {
  border-color: var(--of-border-strong);
}

.of-style-tone-option.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-style-tone-option-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 4px;
}

.of-style-tone-option-name {
  font-size: 13px;
  font-weight: 600;
}

.of-style-tone-check {
  color: var(--of-accent);
  display: inline-flex;
}

.of-style-tone-option-desc {
  margin: 0;
  font-size: 11.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-style-two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 14px;
}

.of-style-subpanel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 10px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-style-control-group {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.of-style-control-label {
  font-size: 12.5px;
  font-weight: 550;
  color: var(--of-text);
}

.of-style-toggle-list {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.of-style-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.of-style-toggle-text {
  min-width: 0;
}

.of-style-toggle-label {
  display: block;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-style-toggle-desc {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--of-text-muted);
  line-height: 1.35;
}

.of-style-switch {
  width: 40px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface);
  padding: 2px;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.of-style-switch-sm {
  width: 34px;
  height: 20px;
}

.of-style-switch.is-checked {
  background: var(--of-accent);
  border-color: var(--of-accent);
}

.of-style-switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transform: translateX(0);
  transition: transform 140ms ease;
}

.of-style-switch-sm .of-style-switch-thumb {
  width: 14px;
  height: 14px;
}

.of-style-switch.is-checked .of-style-switch-thumb {
  transform: translateX(18px);
}

.of-style-switch-sm.is-checked .of-style-switch-thumb {
  transform: translateX(14px);
}

.of-style-helper-text {
  margin: 0;
  font-size: 12px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-style-app-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.of-style-empty-apps {
  font-size: 12px;
  color: var(--of-text-tertiary);
}

.of-style-app-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 7px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  font-size: 12px;
  font-weight: 500;
}

.of-style-app-chip.is-bundle {
  font-family: var(--hub-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11px;
  color: var(--of-text-muted);
}

.of-style-chip-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--of-text-tertiary);
  cursor: pointer;
}

.of-style-chip-remove:hover {
  color: var(--of-danger);
  background: rgba(255, 59, 48, 0.1);
}

.of-style-add-app-form {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-style-app-input {
  height: 30px;
  font-size: 12.5px;
}

.of-style-error-text {
  margin: 0;
  font-size: 11.5px;
  color: var(--of-danger);
}

.of-style-textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface);
  color: var(--of-text);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.45;
  resize: vertical;
  outline: none;
}

.of-style-textarea:focus {
  border-color: var(--of-accent);
  box-shadow: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.28));
}

.of-style-preview-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 10px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-style-preview-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-style-preview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 12px;
}

.of-style-preview-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.of-style-preview-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--of-text-tertiary);
}

.of-style-preview-input {
  min-height: 88px;
}

.of-style-preview-output {
  min-height: 88px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--of-border);
  background: var(--of-surface);
  color: var(--of-text);
  font-size: 12.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  user-select: text;
}

@media (max-width: 640px) {
  .of-style-cards-grid {
    grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
  }

  .of-style-tab {
    min-width: 105px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .of-style-context-card,
  .of-style-tab,
  .of-style-tone-option,
  .of-style-switch,
  .of-style-switch-thumb {
    transition: none !important;
  }
}
`;
