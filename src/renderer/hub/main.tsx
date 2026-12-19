import React, { StrictMode, Suspense, lazy, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/webShim';
import { HubApp, type HubTabId } from './HubApp';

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

/**
 * Root Hub renderer entry connecting HubApp navigation shell with all workspace views.
 */
export function HubRoot(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<HubTabId>('home');

  const views = useMemo<Record<HubTabId, React.ReactNode>>(
    () => ({
      home: renderTabView(
        <HomeView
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
    [],
  );

  return <HubApp activeTab={activeTab} onTabChange={setActiveTab} views={views} />;
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <HubRoot />
    </StrictMode>,
  );
}
