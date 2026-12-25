import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Plus,
  Send,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type {
  AppSettings,
  ChatResponsePayload,
  ExplanationMode,
  FeedbackType,
  StoredChatMessage,
} from '../types.ts';
import { CodeBlock } from './CodeBlock.tsx';

interface AskViewProps {
  settings: AppSettings;
  messages: StoredChatMessage[];
  conversationId: string;
  initialPrompt: string | null;
  onClearInitialPrompt: () => void;
  onMessagesChange: (msgs: StoredChatMessage[], convId: string) => void;
  onNewConversation: () => void;
}

const FEEDBACK_OPTIONS: Array<{ id: FeedbackType; label: string; icon?: 'up' | 'down' }> = [
  { id: 'helpful', label: 'Helpful', icon: 'up' },
  { id: 'not_helpful', label: 'Not Helpful', icon: 'down' },
  { id: 'incorrect_answer', label: 'Incorrect Answer' },
  { id: 'needs_more_explanation', label: 'Needs More Explanation' },
];

export function AskView({
  settings,
  messages,
  conversationId,
  initialPrompt,
  onClearInitialPrompt,
  onMessagesChange,
  onNewConversation,
}: AskViewProps) {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<ExplanationMode>(settings.defaultMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedPipeline, setExpandedPipeline] = useState<Record<string, boolean>>({});
  const [expandedMatches, setExpandedMatches] = useState<Record<string, boolean>>({});
  const [feedbackSent, setFeedbackSent] = useState<Record<string, FeedbackType>>({});
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMode(settings.defaultMode);
  }, [settings.defaultMode]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendQuestion = async (rawText: string, overrideMode?: ExplanationMode) => {
    const q = rawText.trim();
    if (!q || loading) return;
    setError('');
    setInput('');

    const activeMode = overrideMode ?? mode;
    const now = new Date().toISOString();
    const tempUser: StoredChatMessage = {
      id: `local_u_${Date.now()}`,
      conversationId,
      role: 'user',
      content: q,
      mode: activeMode,
      createdAt: now,
    };

    const prevAssistant = [...messages].reverse().find((m) => m.role === 'assistant' && m.payload);
    const nextMsgs = [...messages, tempUser];
    onMessagesChange(nextMsgs, conversationId);
    setLoading(true);

    try {
      const res = await fetch('/api/chat/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          mode: activeMode,
          conversationId,
          confidenceThreshold: settings.confidenceThreshold,
          useExternalApis: settings.useExternalApis,
          useDeepSynthesis: settings.useDeepSynthesis,
          previousContext: prevAssistant?.payload
            ? {
                lastCategory: prevAssistant.payload.pipeline.predictedCategory,
                lastQuestion: prevAssistant.payload.query,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not answer your question right now.');
        return;
      }
      const payload = data as ChatResponsePayload;
      const assistantMsg: StoredChatMessage = {
        id: payload.messageId,
        conversationId: payload.conversationId,
        role: 'assistant',
        content: payload.synthesizedAnswer || payload.primaryMatch?.answer || '',
        mode: activeMode,
        payload,
        createdAt: payload.timestamp,
      };
      onMessagesChange([...nextMsgs, assistantMsg], payload.conversationId);
    } catch {
      setError('Network error reaching the PYTHONMATE backend. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt) {
      const p = initialPrompt;
      onClearInitialPrompt();
      void sendQuestion(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  const handleFeedback = async (payload: ChatResponsePayload, feedback: FeedbackType) => {
    setFeedbackSent((prev) => ({ ...prev, [payload.messageId]: feedback }));
    try {
      await fetch('/api/chat/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: payload.messageId,
          query: payload.query,
          predictedCategory: payload.pipeline.predictedCategory,
          matchedEntryId: payload.primaryMatch?.id,
          feedback,
        }),
      });
    } catch {
      // Non-blocking feedback logging
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-7.5rem)] max-h-[960px]">
      {/* Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h1 className="font-display text-xl font-bold text-[#101B35] dark:text-white">
            Ask Python
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Natural-language Q&A backed by NLP preprocessing, ML classification, and ranked knowledge retrieval.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Beginner / Advanced Mode Segmented Control */}
          <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('beginner')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'beginner'
                  ? 'bg-white dark:bg-[#101B35] text-[#101B35] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              Beginner Mode
            </button>
            <button
              type="button"
              onClick={() => setMode('advanced')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'advanced'
                  ? 'bg-white dark:bg-[#101B35] text-[#101B35] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              Advanced Mode
            </button>
          </div>

          <button
            type="button"
            onClick={onNewConversation}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 text-[#202938] dark:text-slate-200 hover:border-[#3776AB] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New chat</span>
          </button>
        </div>
      </div>

      {/* Conversation Thread */}
      <div className="flex-1 overflow-y-auto py-6 space-y-6 pr-1">
        {messages.length === 0 && (
          <div className="max-w-2xl mx-auto text-center py-12 space-y-5">
            <h2 className="font-display text-2xl font-bold text-[#101B35] dark:text-white text-balance">
              What Python concept can we clarify today?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Switch between Beginner analogies and Advanced internals anytime. Follow-up questions remember your previous topic.
            </p>
            <div className="grid sm:grid-cols-2 gap-2.5 text-left">
              {[
                'What is a Python dictionary?',
                'What is the difference between a list and a tuple?',
                'Why am I getting an IndexError?',
                'How do I find the largest number in a list?',
                'Give me a simple example of inheritance.',
                'Explain generators and yield in Python.',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void sendQuestion(sample)}
                  className="px-4 py-3 rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 hover:border-[#3776AB] text-sm text-[#202938] dark:text-slate-100 transition-colors cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-2xl rounded-2xl rounded-tr-sm px-4 py-3 bg-[#101B35] dark:bg-[#3776AB] text-white text-sm leading-relaxed">
                  {msg.content}
                </div>
              </div>
            );
          }

          const payload = msg.payload;
          if (!payload) {
            return (
              <div key={msg.id} className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 text-sm">
                {msg.content}
              </div>
            );
          }

          const entry = payload.primaryMatch;
          const activeFeedback = feedbackSent[payload.messageId] ?? msg.feedback;
          const showPipe = Boolean(expandedPipeline[payload.messageId]);
          const showRank = Boolean(expandedMatches[payload.messageId]);
          const displayMode = msg.mode ?? mode;

          return (
            <article
              key={msg.id}
              className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-6 space-y-5"
            >
              {/* Quiet unboxed metadata header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[#3776AB] dark:text-sky-400">
                    {payload.pipeline.predictedCategory}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{displayMode === 'beginner' ? 'Beginner Mode' : 'Advanced Mode'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Relevance {Math.round(payload.confidenceScore * 100)}%
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{payload.responseSource}</span>
                </div>
                <span className="font-mono tabular-nums">
                  {payload.pipeline.latencyMs} ms{payload.pipeline.cacheHit ? ' · cached' : ''}
                </span>
              </div>

              {/* Low-confidence honest warning */}
              {payload.pipeline.isLowConfidence && !payload.synthesizedAnswer && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-sm text-amber-900 dark:text-amber-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Low confidence match — clarification recommended</p>
                    <p className="text-xs leading-relaxed">
                      The closest knowledge-base entry scored {Math.round(payload.confidenceScore * 100)}% (below your {Math.round(payload.pipeline.confidenceThreshold * 100)}% threshold). Try naming the exact Python concept or error, or check the ranked matches and live references below.
                    </p>
                  </div>
                </div>
              )}

              {/* Primary Answer Section */}
              {entry ? (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-bold text-[#101B35] dark:text-white">
                      {entry.question}
                    </h3>
                    <p className="text-sm text-[#202938] dark:text-slate-200 leading-relaxed">
                      {entry.answer}
                    </p>
                  </div>

                  {payload.synthesizedAnswer && (
                    <div className="p-4 rounded-xl bg-[#F7F9FC] dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-sm text-[#202938] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {payload.synthesizedAnswer}
                    </div>
                  )}

                  {displayMode === 'beginner' ? (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Simple explanation
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {entry.beginnerExplanation}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        <span className="font-semibold text-[#101B35] dark:text-slate-200">Analogy: </span>
                        {entry.analogy}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Technical internals & best practices
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {entry.advancedExplanation}
                      </p>
                      {entry.complexity && (
                        <p className="text-xs font-mono text-[#3776AB] dark:text-[#FFD43B] pt-1">
                          Complexity: {entry.complexity}
                        </p>
                      )}
                    </div>
                  )}

                  <CodeBlock code={entry.codeExample} title="Example code" />

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Expected output
                    </p>
                    <pre className="rounded-lg bg-[#F7F9FC] dark:bg-[#0B1429] border border-slate-200/80 dark:border-slate-800 px-4 py-2.5 text-xs font-mono text-[#101B35] dark:text-emerald-300 overflow-x-auto whitespace-pre">
                      {entry.codeOutput}
                    </pre>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Important points
                      </p>
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                        {entry.importantPoints.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Common mistakes
                      </p>
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                        {entry.commonMistakes.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : (
                payload.synthesizedAnswer && (
                  <div className="text-sm text-[#202938] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {payload.synthesizedAnswer}
                  </div>
                )
              )}

              {/* Related Concepts (from KB + Topic Graph BFS) */}
              {payload.relatedConcepts.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Related topics
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {payload.relatedConcepts.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => void sendQuestion(`Explain ${topic} in Python`)}
                        className="px-3 py-1 rounded-lg text-xs font-medium bg-[#F7F9FC] dark:bg-slate-800 text-[#3776AB] dark:text-sky-300 border border-slate-200/80 dark:border-slate-700 hover:border-[#3776AB] transition-colors cursor-pointer"
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Sources & External References */}
              {payload.externalReferences.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Sources & references
                  </p>
                  <div className="space-y-1.5">
                    {entry && (
                      <a
                        href={entry.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 text-xs text-[#3776AB] dark:text-sky-400 hover:underline"
                      >
                        <span className="truncate">Official Docs · {entry.sourceTitle}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    )}
                    {payload.externalReferences.map((ref, idx) => (
                      <a
                        key={`${ref.url}-${idx}`}
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 hover:text-[#3776AB] dark:hover:text-sky-400"
                      >
                        <span className="truncate">
                          {ref.source} · {ref.title}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Expandable NLP Pipeline & Ranked Matches Inspector */}
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedPipeline((prev) => ({
                      ...prev,
                      [payload.messageId]: !prev[payload.messageId],
                    }))
                  }
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-[#101B35] dark:hover:text-white cursor-pointer"
                >
                  {showPipe ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>NLP pipeline details</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedMatches((prev) => ({
                      ...prev,
                      [payload.messageId]: !prev[payload.messageId],
                    }))
                  }
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-[#101B35] dark:hover:text-white cursor-pointer"
                >
                  {showRank ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>Ranked candidates ({payload.rankedMatches.length})</span>
                </button>
              </div>

              {showPipe && (
                <div className="rounded-xl bg-[#F7F9FC] dark:bg-[#0B1429] border border-slate-200/70 dark:border-slate-800 p-4 text-xs space-y-2 font-mono">
                  <div>
                    <span className="text-slate-500">Tokens:</span>{' '}
                    <span>[{payload.pipeline.tokens.join(', ')}]</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Lemmatized:</span>{' '}
                    <span className="text-[#3776AB] dark:text-sky-400">
                      [{payload.pipeline.lemmatized.join(', ')}]
                    </span>
                  </div>
                  <div className="tabular-nums">
                    <span className="text-slate-500">Classifier:</span>{' '}
                    {payload.pipeline.activeModelName} → {payload.pipeline.predictedCategory} (
                    {Math.round(payload.pipeline.predictedConfidence * 100)}% intent conf)
                  </div>
                  <div className="tabular-nums">
                    <span className="text-slate-500">DSA stats:</span>{' '}
                    {payload.pipeline.invertedIndexCandidates} inverted-index candidates · Exact hit:{' '}
                    {payload.pipeline.exactMatchHit ? 'Yes' : 'No'} · LRU Cache:{' '}
                    {payload.pipeline.cacheHit ? 'Hit' : 'Miss'}
                  </div>
                  {payload.pipeline.followUpResolvedFrom && (
                    <div>
                      <span className="text-slate-500">Context resolved from:</span>{' '}
                      {payload.pipeline.followUpResolvedFrom}
                    </div>
                  )}
                </div>
              )}

              {showRank && (
                <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F7F9FC] dark:bg-[#0B1429] text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">Question</th>
                        <th className="px-3 py-2 font-medium">Category</th>
                        <th className="px-3 py-2 font-medium text-right">TF-IDF</th>
                        <th className="px-3 py-2 font-medium text-right">Keyword</th>
                        <th className="px-3 py-2 font-medium text-right">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {payload.rankedMatches.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={() => void sendQuestion(m.question)}
                              className="text-[#3776AB] dark:text-sky-400 hover:underline text-left cursor-pointer"
                            >
                              {m.question}
                            </button>
                          </td>
                          <td className="px-3 py-2 text-slate-500">{m.category}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{m.tfidfScore.toFixed(2)}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{m.keywordScore.toFixed(2)}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                            {Math.round(m.score * 100)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Feedback Bar */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Was this helpful?</span>
                {FEEDBACK_OPTIONS.map((opt) => {
                  const selected = activeFeedback === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void handleFeedback(payload, opt.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border ${
                        selected
                          ? 'bg-[#101B35] text-white border-[#101B35] dark:bg-[#FFD43B] dark:text-[#101B35] dark:border-[#FFD43B]'
                          : 'bg-transparent text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#3776AB]'
                      }`}
                    >
                      {opt.icon === 'up' && <ThumbsUp className="w-3 h-3" />}
                      {opt.icon === 'down' && <ThumbsDown className="w-3 h-3" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}

        {loading && (
          <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-6 space-y-3 animate-pulse">
            <div className="h-3 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-24 w-full bg-slate-100 dark:bg-slate-900 rounded-xl" />
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a Python question, paste an error message, or ask a follow-up..."
          className="flex-1 rounded-xl bg-white dark:bg-[#101B35] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-[#202938] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3776AB]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#3776AB] hover:bg-[#2D6799] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Send className="w-4 h-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
