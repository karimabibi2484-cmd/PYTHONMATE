import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, ExternalLink, MessageSquareText } from 'lucide-react';
import type { DifficultyLevel, KBEntry } from '../types.ts';
import { CodeBlock } from './CodeBlock.tsx';

interface LearnViewProps {
  completedIds: string[];
  onToggleComplete: (topicId: string) => void;
  onAskFollowUp: (question: string) => void;
}

const TIERS: DifficultyLevel[] = ['Beginner', 'Intermediate', 'Advanced'];

export function LearnView({ completedIds, onToggleComplete, onAskFollowUp }: LearnViewProps) {
  const [tier, setTier] = useState<DifficultyLevel>('Beginner');
  const [topics, setTopics] = useState<KBEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [loading, setLoading] = useState(true);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/topics?difficulty=${encodeURIComponent(tier)}`)
      .then((r) => r.json())
      .then((d: { topics?: KBEntry[] }) => {
        const list = d.topics ?? [];
        setTopics(list);
        setSelectedId(list[0]?.id ?? null);
        setShowSolution(false);
      })
      .catch(() => setTopics([]))
      .finally(() => setLoading(false));
  }, [tier]);

  const activeTopic = topics.find((t) => t.id === selectedId) ?? topics[0] ?? null;
  const completedSet = new Set(completedIds);
  const tierCompleted = topics.filter((t) => completedSet.has(t.id)).length;

  return (
    <div className="space-y-6">
      {/* Header banner with editorial illustration */}
      <section className="rounded-2xl overflow-hidden bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 grid md:grid-cols-12 items-stretch">
        <div className="md:col-span-8 p-6 sm:p-8 flex flex-col justify-center gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#101B35] dark:text-white">
              Learn Python
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
              Follow a structured path from variables and loops to decorators, generators, and data structures. Check off lessons as you finish them.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {TIERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTier(t)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    tier === t
                      ? 'bg-[#101B35] text-white dark:bg-[#3776AB] dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#101B35] dark:hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {tierCompleted} of {topics.length} {tier.toLowerCase()} lessons completed
            </span>
          </div>
        </div>

        <div className="md:col-span-4 min-h-[160px] bg-[#F7F9FC] dark:bg-[#0B1429] overflow-hidden">
          {!imgError ? (
            <img
              src="/src/assets/images/pythonmate_learn_desk_1798197243378.jpg"
              alt="Python study desk with technical books and flow notebook"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#3776AB]/15 to-[#FFD43B]/20 flex items-center justify-center p-4 text-xs text-[#101B35] dark:text-slate-200 font-medium">
              Structured Learning Track
            </div>
          )}
        </div>
      </section>

      {/* Curriculum Two-Pane Reader */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
          {loading ? (
            <div className="p-5 text-sm text-slate-500">Loading lessons...</div>
          ) : (
            topics.map((topic) => {
              const isSelected = activeTopic?.id === topic.id;
              const isDone = completedSet.has(topic.id);
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(topic.id);
                    setShowSolution(false);
                  }}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E6F0F8]/70 dark:bg-slate-800/80'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#101B35] dark:text-white leading-snug">
                      {topic.question}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {topic.category}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8">
          {activeTopic && (
            <article className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeTopic.difficultyLevel} · {activeTopic.category}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#101B35] dark:text-white">
                    {activeTopic.question}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleComplete(activeTopic.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    completedSet.has(activeTopic.id)
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#F7F9FC] dark:bg-slate-800 text-[#101B35] dark:text-white border border-slate-200 dark:border-slate-700 hover:border-[#3776AB]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{completedSet.has(activeTopic.id) ? 'Completed' : 'Mark complete'}</span>
                </button>
              </div>

              <div className="space-y-3 text-sm text-[#202938] dark:text-slate-200 leading-relaxed">
                <p>{activeTopic.answer}</p>
                <p className="text-slate-600 dark:text-slate-300">
                  {activeTopic.difficultyLevel === 'Advanced'
                    ? activeTopic.advancedExplanation
                    : activeTopic.beginnerExplanation}
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong className="text-[#101B35] dark:text-slate-200">Analogy: </strong>
                  {activeTopic.analogy}
                </p>
              </div>

              <CodeBlock code={activeTopic.codeExample} title="Practical example" />

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Expected output</p>
                <pre className="rounded-lg bg-[#F7F9FC] dark:bg-[#0B1429] border border-slate-200/80 dark:border-slate-800 px-4 py-2.5 text-xs font-mono text-[#101B35] dark:text-emerald-300 overflow-x-auto whitespace-pre">
                  {activeTopic.codeOutput}
                </pre>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Key takeaways</p>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                    {activeTopic.importantPoints.map((pt, i) => <li key={i}>{pt}</li>)}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Common mistakes</p>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                    {activeTopic.commonMistakes.map((pt, i) => <li key={i}>{pt}</li>)}
                  </ul>
                </div>
              </div>

              {/* Practice Question */}
              <div className="rounded-xl bg-[#F7F9FC] dark:bg-[#0B1429] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
                <p className="text-xs font-semibold text-[#3776AB] dark:text-[#FFD43B]">Practice question</p>
                <p className="text-sm text-[#101B35] dark:text-white font-medium">
                  {activeTopic.practiceQuestion.prompt}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hint: {activeTopic.practiceQuestion.hint}
                </p>
                <button
                  type="button"
                  onClick={() => setShowSolution((s) => !s)}
                  className="text-xs font-semibold text-[#3776AB] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {showSolution ? 'Hide solution' : 'Show solution'}
                </button>
                {showSolution && (
                  <CodeBlock code={activeTopic.practiceQuestion.solution} title="Suggested solution" compact showLineNumbers={false} />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <a
                  href={activeTopic.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#3776AB] dark:text-sky-400 hover:underline"
                >
                  <span>{activeTopic.sourceTitle}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => onAskFollowUp(`Explain ${activeTopic.question} with another example`)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#101B35] dark:text-[#FFD43B] hover:underline cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  <span>Ask follow-up in chat</span>
                </button>
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
