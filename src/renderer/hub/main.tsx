import React, { StrictMode, Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/webShim';
import type { OnboardingStepId, Settings } from '../../shared/types';
import { HubApp, type HubTabId } from './HubApp';
import {
  AkaiOnboardingFlow,
  loadOnboardingState,
  resolveRouteOnboardingIntent,
  type OnboardingCompletionPayload,
} from './onboarding/AkaiOnboardingFlow';

const HomeView = lazy(() =>
  import('./views/HomeView').then((mod) => ({ default: mod.HomeView })),
);
const CallsView = lazy(() =>
  import('./views/CallsView').then((mod) => ({ default: mod.CallsView })),
);
const TransformView = lazy(() =>
  import('./views/TransformView').then((mod) => ({ default: mod.TransformView })),
);
const DictionaryView = lazy(() =>
  import('./views/DictionaryView').then((mod) => ({ default: mod.DictionaryView })),
);
const StyleView = lazy(() =>
  import('./views/StyleView').then((mod) => ({ default: mod.StyleView })),
);
const SnippetsView = lazy(() =>
  import('./views/SnippetsView').then((mod) => ({ default: mod.SnippetsView })),
);
const HistoryView = lazy(() =>
  import('./views/HistoryView').then((mod) => ({ default: mod.HistoryView })),
);
const SettingsView = lazy(() =>
  import('./views/SettingsView').then((mod) => ({ default: mod.SettingsView })),
);

function renderTabView(node: React.ReactNode): React.ReactNode {
  return (
    <div className="hub-content-inner hub-content-padded">
      <Suspense
        fallback={
          <div className="hub-empty-state" role="status" aria-live="polite">
            <p className="hub-empty-title">Loading view…</p>
          </div>
        }
      >
        {node}
      </Suspense>
    </div>
  );
}

export interface HubRootProps {
  /** Display name populated from Onboarding / Account signup. */
  userName?: string;
  /** Whether the user has completed the Akai Signup/Onboarding/Installation wizard. */
  setupCompleted?: boolean;
  /** Opens the Akai Signup, Onboarding, or Mac Installation wizard from inside the Hub. */
  onOpenSetup?: (step?: OnboardingStepId) => void;
}

/**
 * Root Hub renderer entry connecting HubApp navigation shell with all workspace views.
 */
export function HubRoot({
  userName,
  setupCompleted,
  onOpenSetup,
}: HubRootProps = {}): React.ReactElement {
  const [activeTab, setActiveTab] = useState<HubTabId>('home');
  const [inlineSetupStep, setInlineSetupStep] = useState<OnboardingStepId | null>(null);
  const [localProfileName, setLocalProfileName] = useState<string | undefined>(
    () => userName ?? loadOnboardingState()?.account?.fullName ?? undefined,
  );
  const [localSetupDone, setLocalSetupDone] = useState<boolean>(
    () => setupCompleted ?? Boolean(loadOnboardingState()?.completed),
  );

  const effectiveUserName = userName ?? localProfileName;
  const effectiveSetupDone = setupCompleted ?? localSetupDone;

  const handleOpenSetup = useCallback(
    (step: OnboardingStepId = 'account') => {
      if (onOpenSetup) {
        onOpenSetup(step);
      } else {
        setInlineSetupStep(step);
      }
    },
    [onOpenSetup],
  );

  const views = useMemo<Record<HubTabId, React.ReactNode>>(
    () => ({
      home: renderTabView(
        <HomeView
          userName={effectiveUserName}
          onOpenHistory={() => setActiveTab('history')}
          onOpenSettings={() => setActiveTab('settings')}
        />,
      ),
      calls: renderTabView(<CallsView />),
      transform: renderTabView(<TransformView />),
      dictionary: renderTabView(<DictionaryView />),
      style: renderTabView(<StyleView />),
      snippets: renderTabView(<SnippetsView />),
      history: renderTabView(<HistoryView />),
      settings: renderTabView(<SettingsView />),
    }),
    [effectiveUserName],
  );

  if (inlineSetupStep !== null) {
    return (
      <AkaiOnboardingFlow
        initialStep={inlineSetupStep}
        onComplete={(payload) => {
          setLocalProfileName(payload.userName);
          setLocalSetupDone(true);
          setInlineSetupStep(null);
        }}
        onSkipToWorkspace={() => setInlineSetupStep(null)}
      />
    );
  }

  const headerActions = (
    <button
      type="button"
      className="hub-setup-trigger-btn"
      onClick={() => handleOpenSetup(effectiveSetupDone ? 'install' : 'account')}
      title={effectiveSetupDone ? 'Open Setup & Mac Installer' : 'Complete Signup, Onboarding & Install'}
    >
      <span
        className={`hub-setup-trigger-dot${effectiveSetupDone ? '' : ' is-pending'}`}
        aria-hidden="true"
      />
      <span>{effectiveSetupDone ? 'Setup & Mac Install' : 'Complete Setup'}</span>
    </button>
  );

  return (
    <HubApp
      activeTab={activeTab}
      onTabChange={setActiveTab}
      views={views}
      userName={effectiveUserName}
      headerActions={headerActions}
    />
  );
}

export interface AppRootProps {
  /** Override web/Electron detection (useful in tests). */
  webMode?: boolean;
}

/**
 * Top-level Open Flow application shell.
 * Launches the Akai-styled Signup, Onboarding & Installation process automatically on first run
 * (or on /signup, /onboarding, /install routes), then hands off seamlessly to the Hub workspace.
 */
export function AppRoot({ webMode }: AppRootProps = {}): React.ReactElement {
  const initialStored = useMemo(() => loadOnboardingState(), []);
  const routeIntent = useMemo(() => {
    if (typeof window === 'undefined' || !window.location) {
      return { forceShow: false, forceHub: false };
    }
    return resolveRouteOnboardingIntent(window.location.pathname, window.location.hash);
  }, []);

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (routeIntent.forceHub) return false;
    if (routeIntent.forceShow) return true;
    return !Boolean(initialStored?.completed);
  });
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStepId | undefined>(
    routeIntent.step ?? initialStored?.lastStep ?? 'account',
  );
  const [userName, setUserName] = useState<string | undefined>(
    initialStored?.account?.fullName || undefined,
  );
  const [setupCompleted, setSetupCompleted] = useState<boolean>(
    Boolean(initialStored?.completed),
  );

  // Synchronize persisted onboarding completion from Electron store (when localStorage is fresh)
  useEffect(() => {
    let cancelled = false;
    const syncFromBridge = async () => {
      try {
        const api = typeof window !== 'undefined' ? window.openflow : undefined;
        const settings = (await api?.settings?.get?.()) as Settings | undefined;
        if (cancelled || !settings?.onboarding) return;
        if (settings.onboarding.account?.fullName) {
          setUserName(settings.onboarding.account.fullName);
        }
        if (settings.onboarding.completed) {
          setSetupCompleted(true);
          if (!routeIntent.forceShow) {
            setShowOnboarding(false);
          }
        }
      } catch {
        // Ignore bridge errors.
      }
    };
    void syncFromBridge();
    return () => {
      cancelled = true;
    };
  }, [routeIntent.forceShow]);

  const cleanBrowserRoute = useCallback(() => {
    try {
      if (
        typeof window !== 'undefined' &&
        window.location &&
        (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
        window.location.pathname !== '/'
      ) {
        window.history.replaceState({}, '', '/');
      }
    } catch {
      // Ignore history API restrictions.
    }
  }, []);

  const handleComplete = useCallback(
    (payload: OnboardingCompletionPayload) => {
      setUserName(payload.userName);
      setSetupCompleted(true);
      setShowOnboarding(false);
      cleanBrowserRoute();
    },
    [cleanBrowserRoute],
  );

  const handleSkipToWorkspace = useCallback(() => {
    setShowOnboarding(false);
    cleanBrowserRoute();
  }, [cleanBrowserRoute]);

  const handleReopenSetup = useCallback((step: OnboardingStepId = 'account') => {
    setOnboardingStep(step);
    setShowOnboarding(true);
  }, []);

  if (showOnboarding) {
    return (
      <AkaiOnboardingFlow
        initialStep={onboardingStep}
        webMode={webMode}
        onComplete={handleComplete}
        onSkipToWorkspace={handleSkipToWorkspace}
      />
    );
  }

  return (
    <HubRoot
      userName={userName}
      setupCompleted={setupCompleted}
      onOpenSetup={handleReopenSetup}
    />
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <AppRoot />
    </StrictMode>,
  );
}
