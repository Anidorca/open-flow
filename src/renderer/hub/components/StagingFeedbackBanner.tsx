import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { HubTabId, ResolvedTheme } from '../HubApp';

export type FeedbackCategory = 'bug' | 'feature' | 'ux' | 'general';
export type FeedbackSentiment = 'positive' | 'neutral' | 'negative';

export interface StagingFeedbackEntry {
  id: string;
  category: FeedbackCategory;
  sentiment?: FeedbackSentiment;
  message: string;
  contact?: string;
  tab: HubTabId;
  theme: ResolvedTheme;
  appVersion?: string;
  createdAt: string;
}

export interface StagingFeedbackBannerProps {
  currentTab: HubTabId;
  resolvedTheme: ResolvedTheme;
  appVersion?: string;
  onFeedbackSubmit?: (entry: StagingFeedbackEntry) => Promise<void> | void;
}

export const STAGING_FEEDBACK_STORAGE_KEY = 'open-flow:staging-feedback:v1';
export const STAGING_BANNER_DISMISSED_KEY = 'open-flow:staging-banner-dismissed:v1';

const MAX_MESSAGE_LENGTH = 2000;
const MAX_CONTACT_LENGTH = 160;
const MAX_STORED_ENTRIES = 50;

const CATEGORY_OPTIONS: ReadonlyArray<{ id: FeedbackCategory; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'bug', label: 'Bug' },
  { id: 'feature', label: 'Feature' },
  { id: 'ux', label: 'UX / Design' },
];

const SENTIMENT_OPTIONS: ReadonlyArray<{ id: FeedbackSentiment; label: string }> = [
  { id: 'positive', label: 'Great' },
  { id: 'neutral', label: 'Okay' },
  { id: 'negative', label: 'Needs work' },
];

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  general: 'General',
  bug: 'Bug',
  feature: 'Feature',
  ux: 'UX / Design',
};

const SENTIMENT_LABELS: Record<FeedbackSentiment, string> = {
  positive: 'Great',
  neutral: 'Okay',
  negative: 'Needs work',
};

interface OptionalBridgeWindow {
  openflow?: unknown;
  openFlow?: unknown;
  electronAPI?: unknown;
  electron?: unknown;
  api?: unknown;
}

/**
 * Returns true when the Hub is running as a standalone Web preview
 * rather than inside the Electron desktop shell.
 */
export function isWebMode(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/\bElectron\//i.test(ua)) {
    return false;
  }
  const win = window as unknown as OptionalBridgeWindow;
  const openflowBridge = win.openflow as { isWebShim?: unknown } | undefined;
  if (openflowBridge) {
    return openflowBridge.isWebShim === true;
  }
  if (win.openFlow || win.electronAPI || win.electron || win.api) {
    return false;
  }
  return true;
}

function isValidCategory(value: unknown): value is FeedbackCategory {
  return value === 'bug' || value === 'feature' || value === 'ux' || value === 'general';
}

function isValidSentiment(value: unknown): value is FeedbackSentiment {
  return value === 'positive' || value === 'neutral' || value === 'negative';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const VALID_TABS = new Set<HubTabId>([
  'home',
  'calls',
  'transform',
  'dictionary',
  'style',
  'snippets',
  'history',
  'settings',
]);

function sanitizeStoredEntry(raw: unknown): StagingFeedbackEntry | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.message !== 'string' || !raw.message.trim()) return null;
  if (typeof raw.createdAt !== 'string' || !raw.createdAt.trim()) return null;

  const category: FeedbackCategory = isValidCategory(raw.category) ? raw.category : 'general';
  const sentiment: FeedbackSentiment | undefined = isValidSentiment(raw.sentiment)
    ? raw.sentiment
    : undefined;
  const tab: HubTabId =
    typeof raw.tab === 'string' && VALID_TABS.has(raw.tab as HubTabId)
      ? (raw.tab as HubTabId)
      : 'home';
  const theme: ResolvedTheme = raw.theme === 'dark' ? 'dark' : 'light';
  const contact =
    typeof raw.contact === 'string' && raw.contact.trim()
      ? raw.contact.trim().slice(0, MAX_CONTACT_LENGTH)
      : undefined;
  const appVersion =
    typeof raw.appVersion === 'string' && raw.appVersion.trim()
      ? raw.appVersion.trim()
      : undefined;

  return {
    id: raw.id.trim(),
    category,
    ...(sentiment ? { sentiment } : {}),
    message: raw.message.trim().slice(0, MAX_MESSAGE_LENGTH),
    ...(contact ? { contact } : {}),
    tab,
    theme,
    ...(appVersion ? { appVersion } : {}),
    createdAt: raw.createdAt.trim(),
  };
}

export function loadSavedFeedback(): StagingFeedbackEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(STAGING_FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeStoredEntry)
      .filter((entry): entry is StagingFeedbackEntry => entry !== null)
      .slice(0, MAX_STORED_ENTRIES);
  } catch {
    return [];
  }
}

export function persistSavedFeedback(
  entries: StagingFeedbackEntry[],
): { ok: true } | { ok: false; error: string } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, error: 'Browser storage is unavailable.' };
    }
    window.localStorage.setItem(
      STAGING_FEEDBACK_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_STORED_ENTRIES)),
    );
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Unable to save feedback in browser storage.';
    return { ok: false, error: message };
  }
}

function readBannerDismissed(): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return false;
    }
    return window.sessionStorage.getItem(STAGING_BANNER_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeBannerDismissed(dismissed: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return;
    }
    if (dismissed) {
      window.sessionStorage.setItem(STAGING_BANNER_DISMISSED_KEY, 'true');
    } else {
      window.sessionStorage.removeItem(STAGING_BANNER_DISMISSED_KEY);
    }
  } catch {
    // Ignore sessionStorage errors in restricted browser contexts.
  }
}

function createFeedbackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `fb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function FlaskIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6 2.25h4M6.75 2.25v3.5L3.3 11.9a1.25 1.25 0 001.09 1.85h7.22a1.25 1.25 0 001.09-1.85L9.25 5.75v-3.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M4.6 10.25h6.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function ChatBubbleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.75 3.75h10.5a1.25 1.25 0 011.25 1.25v6a1.25 1.25 0 01-1.25 1.25H6.5L3.25 14.5v-2.25H2.75A1.25 1.25 0 011.5 11V5a1.25 1.25 0 011.25-1.25z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4 4l8 8M12 4l-8 8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function StagingFeedbackBanner({
  currentTab,
  resolvedTheme,
  appVersion,
  onFeedbackSubmit,
}: StagingFeedbackBannerProps): React.ReactElement | null {
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(readBannerDismissed);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [sentiment, setSentiment] = useState<FeedbackSentiment | undefined>(undefined);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');

  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const [savedItems, setSavedItems] = useState<StagingFeedbackEntry[]>(loadSavedFeedback);

  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const titleId = useId();
  const descId = useId();
  const messageId = useId();
  const contactId = useId();

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setValidationError(null);
    setSubmitError(null);
    window.requestAnimationFrame(() => {
      triggerBtnRef.current?.focus();
    });
  }, []);

  const openDrawer = useCallback(() => {
    setSavedNotice(null);
    setValidationError(null);
    setSubmitError(null);
    setSavedItems(loadSavedFeedback());
    setDrawerOpen(true);
  }, []);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    writeBannerDismissed(true);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const focusTimer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(focusTimer);
  }, [drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [closeDrawer, drawerOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      setValidationError('Please enter a short note before saving feedback.');
      textareaRef.current?.focus();
      return;
    }

    setValidationError(null);
    setSubmitError(null);
    setSavedNotice(null);
    setIsSubmitting(true);

    const entry: StagingFeedbackEntry = {
      id: createFeedbackId(),
      category,
      ...(sentiment ? { sentiment } : {}),
      message: trimmedMessage.slice(0, MAX_MESSAGE_LENGTH),
      ...(contact.trim() ? { contact: contact.trim().slice(0, MAX_CONTACT_LENGTH) } : {}),
      tab: currentTab,
      theme: resolvedTheme,
      ...(appVersion ? { appVersion } : {}),
      createdAt: new Date().toISOString(),
    };

    try {
      if (onFeedbackSubmit) {
        await Promise.resolve(onFeedbackSubmit(entry));
      }

      const latestStored = loadSavedFeedback();
      const baseList = latestStored.length > 0 ? latestStored : savedItems;
      const nextEntries = [entry, ...baseList].slice(0, MAX_STORED_ENTRIES);
      const storageResult = persistSavedFeedback(nextEntries);

      if (!onFeedbackSubmit && !storageResult.ok) {
        setSubmitError(storageResult.error);
        return;
      }

      setSavedItems(nextEntries);
      setMessage('');
      setSentiment(undefined);
      setSavedNotice(
        storageResult.ok
          ? 'Feedback saved locally in your browser.'
          : 'Feedback submitted.',
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not save feedback. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEntry = useCallback((id: string) => {
    setSavedItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistSavedFeedback(next);
      return next;
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setSavedItems([]);
    persistSavedFeedback([]);
    setSavedNotice(null);
  }, []);

  const handleCopyJson = useCallback(async () => {
    if (savedItems.length === 0) return;
    const payload = JSON.stringify(savedItems, null, 2);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
        setCopiedJson(true);
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          setCopiedJson(false);
        }, 2000);
      }
    } catch {
      // Clipboard access may be blocked in non-secure contexts; fail silently.
    }
  }, [savedItems]);

  if (bannerDismissed && !drawerOpen) {
    return null;
  }

  return (
    <>
      {!bannerDismissed ? (
        <div
          className="hub-staging-banner"
          role="region"
          aria-label="Staging Preview"
        >
          <div className="hub-staging-banner-info">
            <span className="hub-staging-pill">
              <FlaskIcon />
              <span>Staging Preview</span>
            </span>
            <span className="hub-staging-desc">
              Web preview mode — changes and feedback save locally in this browser.
            </span>
          </div>

          <div className="hub-staging-banner-actions">
            <button
              ref={triggerBtnRef}
              type="button"
              className="hub-staging-feedback-btn"
              onClick={openDrawer}
              aria-haspopup="dialog"
              aria-expanded={drawerOpen}
            >
              <ChatBubbleIcon />
              <span>Send Feedback</span>
              {savedItems.length > 0 ? (
                <span className="hub-staging-count" aria-label={`${savedItems.length} saved`}>
                  {savedItems.length}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              className="hub-staging-dismiss-btn"
              aria-label="Dismiss staging banner"
              title="Dismiss banner"
              onClick={dismissBanner}
            >
              <CloseIcon />
            </button>
          </div>
        </div>
      ) : null}

      {drawerOpen ? (
        <div
          className="hub-feedback-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeDrawer();
            }
          }}
        >
          <section
            className="hub-feedback-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
          >
            <header className="hub-feedback-drawer-header">
              <div>
                <h2 id={titleId} className="hub-feedback-drawer-title">
                  Staging Feedback
                </h2>
                <p id={descId} className="hub-feedback-drawer-subtitle">
                  Share quick notes on this Web preview. Saved locally in your browser.
                </p>
              </div>
              <button
                type="button"
                className="hub-icon-btn"
                aria-label="Close feedback drawer"
                onClick={closeDrawer}
              >
                <CloseIcon />
              </button>
            </header>

            <div className="hub-feedback-drawer-body">
              <form className="hub-feedback-form" onSubmit={handleSubmit} noValidate>
                <div className="hub-feedback-field">
                  <span className="hub-feedback-label">Category</span>
                  <div className="hub-feedback-chips" role="radiogroup" aria-label="Feedback category">
                    {CATEGORY_OPTIONS.map((opt) => {
                      const active = category === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`hub-feedback-chip${active ? ' is-active' : ''}`}
                          onClick={() => setCategory(opt.id)}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="hub-feedback-field">
                  <span className="hub-feedback-label">Experience (optional)</span>
                  <div className="hub-feedback-chips" role="group" aria-label="Experience rating">
                    {SENTIMENT_OPTIONS.map((opt) => {
                      const active = sentiment === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          className={`hub-feedback-chip${active ? ' is-active' : ''}`}
                          onClick={() => setSentiment(active ? undefined : opt.id)}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="hub-feedback-field">
                  <div className="hub-feedback-label-row">
                    <label htmlFor={messageId} className="hub-feedback-label">
                      Your feedback
                    </label>
                    <span className="hub-feedback-counter">
                      {message.length}/{MAX_MESSAGE_LENGTH}
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id={messageId}
                    className={`hub-feedback-textarea${validationError ? ' has-error' : ''}`}
                    rows={4}
                    maxLength={MAX_MESSAGE_LENGTH}
                    placeholder="What worked well, felt confusing, or broke?"
                    value={message}
                    onChange={(event) => {
                      setMessage(event.target.value);
                      if (validationError && event.target.value.trim()) {
                        setValidationError(null);
                      }
                    }}
                  />
                  {validationError ? (
                    <p className="hub-feedback-error" role="alert">
                      {validationError}
                    </p>
                  ) : null}
                </div>

                <div className="hub-feedback-field">
                  <label htmlFor={contactId} className="hub-feedback-label">
                    Name or email (optional)
                  </label>
                  <input
                    id={contactId}
                    type="text"
                    className="hub-input"
                    maxLength={MAX_CONTACT_LENGTH}
                    placeholder="Optional follow-up contact"
                    value={contact}
                    onChange={(event) => setContact(event.target.value)}
                  />
                </div>

                <div className="hub-feedback-context" aria-label="Captured preview context">
                  <span>View: {currentTab}</span>
                  <span>Theme: {resolvedTheme}</span>
                  <span>Mode: Web preview</span>
                </div>

                {submitError ? (
                  <p className="hub-feedback-error" role="alert">
                    {submitError}
                  </p>
                ) : null}

                {savedNotice ? (
                  <p className="hub-feedback-success" role="status" aria-live="polite">
                    {savedNotice}
                  </p>
                ) : null}

                <div className="hub-feedback-actions">
                  <button
                    type="button"
                    className="hub-btn"
                    onClick={closeDrawer}
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    className="hub-btn hub-btn-primary"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'Saving…' : 'Save Feedback'}
                  </button>
                </div>
              </form>

              {savedItems.length > 0 ? (
                <div className="hub-feedback-history" aria-label="Saved feedback">
                  <div className="hub-feedback-history-header">
                    <span className="hub-feedback-label">
                      Saved Feedback ({savedItems.length})
                    </span>
                    <div className="hub-feedback-history-actions">
                      <button
                        type="button"
                        className="hub-feedback-link-btn"
                        onClick={() => void handleCopyJson()}
                      >
                        {copiedJson ? 'Copied JSON' : 'Copy JSON'}
                      </button>
                      <button
                        type="button"
                        className="hub-feedback-link-btn is-danger"
                        onClick={handleClearAll}
                      >
                        Clear all
                      </button>
                    </div>
                  </div>

                  <ul className="hub-feedback-list">
                    {savedItems.map((item) => (
                      <li key={item.id} className="hub-feedback-item">
                        <div className="hub-feedback-item-top">
                          <div className="hub-feedback-item-tags">
                            <span className="hub-feedback-tag">
                              {CATEGORY_LABELS[item.category]}
                            </span>
                            {item.sentiment ? (
                              <span className="hub-feedback-tag is-muted">
                                {SENTIMENT_LABELS[item.sentiment]}
                              </span>
                            ) : null}
                            <span className="hub-feedback-item-meta">
                              {item.tab} · {formatTimestamp(item.createdAt)}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="hub-feedback-item-delete"
                            aria-label="Delete feedback entry"
                            onClick={() => handleDeleteEntry(item.id)}
                          >
                            <CloseIcon />
                          </button>
                        </div>
                        <p className="hub-feedback-item-message">{item.message}</p>
                        {item.contact ? (
                          <span className="hub-feedback-item-contact">
                            From: {item.contact}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
