import React, { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HubApp, type HubTabId } from './HubApp';
import { DictionaryView } from './views/DictionaryView';
import { HistoryView } from './views/HistoryView';
import { HomeView } from './views/HomeView';
import { SettingsView } from './views/SettingsView';
import { SnippetsView } from './views/SnippetsView';

/**
 * Root Hub renderer entry connecting HubApp navigation shell with all workspace views.
 */
export function HubRoot(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<HubTabId>('home');

  const views = useMemo<Record<HubTabId, React.ReactNode>>(
    () => ({
      home: (
        <div className="hub-content-inner hub-content-padded">
          <HomeView
            onOpenHistory={() => setActiveTab('history')}
            onOpenSettings={() => setActiveTab('settings')}
          />
        </div>
      ),
      history: (
        <div className="hub-content-inner hub-content-padded">
          <HistoryView />
        </div>
      ),
      dictionary: (
        <div className="hub-content-inner hub-content-padded">
          <DictionaryView />
        </div>
      ),
      snippets: (
        <div className="hub-content-inner hub-content-padded">
          <SnippetsView />
        </div>
      ),
      settings: (
        <div className="hub-content-inner hub-content-padded">
          <SettingsView />
        </div>
      ),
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
