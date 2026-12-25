/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { AskView } from './components/AskView.tsx';
import { DebugView } from './components/DebugView.tsx';
import { ExplainView } from './components/ExplainView.tsx';
import { ExploreView } from './components/ExploreView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { HomeView } from './components/HomeView.tsx';
import { LearnView } from './components/LearnView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { BrandLogo, Sidebar } from './components/Sidebar.tsx';
import type { AppSettings, NavSection, StoredChatMessage } from './types.ts';

const SETTINGS_KEY = 'pythonmate_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  defaultMode: 'beginner',
  confidenceThreshold: 0.28,
  useExternalApis: true,
  useDeepSynthesis: false,
};

function makeConvId() {
  return `conv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [exploreCategory, setExploreCategory] = useState<string | undefined>(undefined);

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });

  // Live backend overview state
  const [health, setHealth] = useState({
    knowledgeBaseCount: 102,
    categoriesCount: 21,
    activeModel: 'Naive Bayes',
    geminiAvailable: false,
  });
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [recentSearches, setRecentSearches] = useState<
    Array<{ id: string; query: string; category: string; confidence: number; createdAt: string }>
  >([]);

  // Chat workspace state
  const [conversationId, setConversationId] = useState<string>(() => makeConvId());
  const [messages, setMessages] = useState<StoredChatMessage[]>([]);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  const refreshMeta = async () => {
    try {
      const [hRes, pRes, sRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/progress'),
        fetch('/api/search'),
      ]);
      if (hRes.ok) {
        const h = await hRes.json();
        setHealth({
          knowledgeBaseCount: h.knowledgeBaseCount ?? 102,
          categoriesCount: h.categoriesCount ?? 21,
          activeModel: h.activeModel ?? 'Naive Bayes',
          geminiAvailable: Boolean(h.geminiAvailable),
        });
      }
      if (pRes.ok) {
        const p = await pRes.json();
        setCompletedIds(p.completedTopicIds ?? []);
      }
      if (sRes.ok) {
        const s = await sRes.json();
        setRecentSearches(s.recentSearches ?? []);
      }
    } catch {
      // Backend warming up
    }
  };

  useEffect(() => {
    void refreshMeta();
  }, []);

  const handleToggleTheme = () => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  };

  const handleAskQuestion = (question: string) => {
    setPendingPrompt(question);
    setActiveNav('ask');
  };

  const handleNavigate = (section: NavSection, category?: string) => {
    if (section === 'explore') setExploreCategory(category);
    setActiveNav(section);
    if (section === 'home') void refreshMeta();
  };

  const handleToggleComplete = async (topicId: string) => {
    try {
      const res = await fetch('/api/progress/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topicId }),
      });
      if (res.ok) {
        const d = await res.json();
        setCompletedIds(d.completedTopicIds ?? []);
      }
    } catch {
      // Non-fatal
    }
  };

  const handleResumeConversation = async (id: string) => {
    try {
      const res = await fetch(`/api/history/${encodeURIComponent(id)}`);
      if (res.ok) {
        const d = (await res.json()) as { messages?: StoredChatMessage[] };
        setConversationId(id);
        setMessages(d.messages ?? []);
        setActiveNav('ask');
      }
    } catch {
      // Non-fatal
    }
  };

  const handleNewConversation = () => {
    setConversationId(makeConvId());
    setMessages([]);
    setPendingPrompt(null);
  };

  return (
    <div className="min-h-screen flex bg-[#F7F9FC] dark:bg-[#0B1221] text-[#202938] dark:text-[#EDF2F9] transition-colors">
      <Sidebar
        active={activeNav}
        onSelect={(sec) => handleNavigate(sec)}
        theme={settings.theme}
        onToggleTheme={handleToggleTheme}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        completedCount={completedIds.length}
        totalTopics={health.knowledgeBaseCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact mobile top bar (hidden on desktop) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-white/95 dark:bg-[#101B35]/95 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="cursor-pointer"
          >
            <BrandLogo />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-[#101B35] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {activeNav === 'home' && (
            <HomeView
              onAskQuestion={handleAskQuestion}
              onNavigate={handleNavigate}
              totalKnowledgeEntries={health.knowledgeBaseCount}
              totalCategories={health.categoriesCount}
              completedCount={completedIds.length}
              activeModel={health.activeModel}
              recentSearches={recentSearches}
            />
          )}

          {activeNav === 'ask' && (
            <AskView
              settings={settings}
              messages={messages}
              conversationId={conversationId}
              initialPrompt={pendingPrompt}
              onClearInitialPrompt={() => setPendingPrompt(null)}
              onMessagesChange={(msgs, cid) => {
                setMessages(msgs);
                setConversationId(cid);
                void refreshMeta();
              }}
              onNewConversation={handleNewConversation}
            />
          )}

          {activeNav === 'debug' && <DebugView geminiAvailable={health.geminiAvailable} />}

          {activeNav === 'explain' && <ExplainView geminiAvailable={health.geminiAvailable} />}

          {activeNav === 'learn' && (
            <LearnView
              completedIds={completedIds}
              onToggleComplete={(id) => void handleToggleComplete(id)}
              onAskFollowUp={handleAskQuestion}
            />
          )}

          {activeNav === 'explore' && (
            <ExploreView
              initialCategory={exploreCategory}
              onAskQuestion={handleAskQuestion}
            />
          )}

          {activeNav === 'history' && (
            <HistoryView
              onResumeConversation={(id) => void handleResumeConversation(id)}
              onAskQuestion={handleAskQuestion}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsView settings={settings} onUpdateSettings={setSettings} />
          )}
        </main>
      </div>
    </div>
  );
}
