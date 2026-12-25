import React, { useEffect, useState } from 'react';
import { MessageSquareText, Search, Trash2 } from 'lucide-react';
import type { ConversationSummary } from '../types.ts';

interface HistoryViewProps {
  onResumeConversation: (conversationId: string) => void;
  onAskQuestion: (question: string) => void;
}

export function HistoryView({ onResumeConversation, onAskQuestion }: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [recentSearches, setRecentSearches] = useState<
    Array<{ id: string; query: string; category: string; confidence: number; createdAt: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const pageSize = 10;

  const loadHistory = async (q: string, p: number) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/history?q=${encodeURIComponent(q)}&page=${p}&pageSize=${pageSize}`
      );
      if (res.ok) {
        const data = (await res.json()) as {
          items?: ConversationSummary[];
          total?: number;
          recentSearches?: typeof recentSearches;
        };
        setConversations(data.items ?? []);
        setTotal(data.total ?? 0);
        setRecentSearches(data.recentSearches ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory(search, page);
  }, [search, page]);

  const handleDelete = async (id: string) => {
    await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
    void loadHistory(search, page);
  };

  const handleClearAll = async () => {
    await fetch('/api/history', { method: 'DELETE' });
    setPage(1);
    void loadHistory('', 1);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[#101B35] dark:text-white">
            Conversation History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Revisit previous Python Q&A threads or rerun recent searches.
          </p>
        </div>
        {(conversations.length > 0 || recentSearches.length > 0) && (
          <button
            type="button"
            onClick={() => void handleClearAll()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 hover:border-rose-400 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear history</span>
          </button>
        )}
      </header>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search conversations or topics..."
          className="w-full rounded-xl bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 pl-10 pr-4 py-2.5 text-sm text-[#202938] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#3776AB]"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <div className="p-6 text-sm text-slate-500">Loading conversations...</div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-medium text-[#101B35] dark:text-white">
                  No saved conversations yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ask your first Python question to start building your learning log.
                </p>
                <button
                  type="button"
                  onClick={() => onAskQuestion('Explain Python loops.')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3776AB] text-white text-xs font-semibold hover:bg-[#2D6799] cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  <span>Ask Python</span>
                </button>
              </div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onResumeConversation(conv.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer space-y-1"
                  >
                    <p className="text-sm font-semibold text-[#101B35] dark:text-white truncate">
                      {conv.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {conv.lastCategory} · {conv.messageCount} messages ·{' '}
                      {new Date(conv.updatedAt).toLocaleString()}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(conv.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="tabular-nums">
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#101B35] dark:text-white">
            Recent Queries
          </h2>
          {recentSearches.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No recent searches recorded.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentSearches.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onAskQuestion(s.query)}
                  className="w-full text-left py-2.5 hover:text-[#3776AB] dark:hover:text-sky-400 transition-colors cursor-pointer space-y-0.5"
                >
                  <p className="text-xs font-medium text-[#202938] dark:text-slate-200 truncate">
                    {s.query}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {s.category} · {Math.round(s.confidence * 100)}%
                  </p>
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
