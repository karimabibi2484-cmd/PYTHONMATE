import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bug,
  FileCode2,
  Search,
} from 'lucide-react';
import type { AutocompleteSuggestion, NavSection } from '../types.ts';

interface HomeViewProps {
  onAskQuestion: (question: string) => void;
  onNavigate: (section: NavSection, category?: string) => void;
  totalKnowledgeEntries: number;
  totalCategories: number;
  completedCount: number;
  activeModel: string;
  recentSearches: Array<{ id: string; query: string; category: string; confidence: number; createdAt: string }>;
}

const SUGGESTED_PROMPTS = [
  'Explain Python functions.',
  'How do Python dictionaries work?',
  'Find the error in my code.',
  'Explain object-oriented programming.',
  'What is list comprehension?',
  'Why am I getting an IndexError?',
];

const POPULAR_TOPICS: Array<{ title: string; category: string; summary: string }> = [
  { title: 'Lists & Tuples', category: 'Lists', summary: 'Ordered collections, slicing, mutability, and comprehensions.' },
  { title: 'Dictionaries & Sets', category: 'Dictionaries', summary: 'Fast O(1) key-value lookup, counting, and deduplication.' },
  { title: 'Functions & Lambdas', category: 'Functions', summary: 'Reusable blocks, *args/**kwargs, recursion, and closures.' },
  { title: 'Debugging Errors', category: 'Debugging', summary: 'Understand IndexError, KeyError, TypeError, and NameError.' },
  { title: 'OOP & Inheritance', category: 'Object-Oriented Programming', summary: 'Classes, __init__, polymorphism, encapsulation, and ABCs.' },
  { title: 'Algorithms & DSA', category: 'Algorithms', summary: 'Binary search, Timsort, Big-O complexity, and BFS graphs.' },
];

export function HomeView({
  onAskQuestion,
  onNavigate,
  totalKnowledgeEntries,
  totalCategories,
  completedCount,
  activeModel,
  recentSearches,
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [imgError, setImgError] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?autocomplete=true&q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = (await res.json()) as { suggestions?: AutocompleteSuggestion[] };
          setSuggestions(data.suggestions ?? []);
        }
      } catch {
        setSuggestions([]);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = query.trim();
    if (!text) return;
    setShowDropdown(false);
    onAskQuestion(text);
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="rounded-2xl overflow-hidden bg-[#101B35] text-white grid lg:grid-cols-12 items-stretch border border-[#1E2F54]">
        <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center gap-6">
          <div className="space-y-3">
            <h1 className="font-display text-[clamp(2rem,3.4vw,2.9rem)] font-bold leading-[1.12] tracking-tight text-balance">
              Your Personal Python Learning Companion
            </h1>
            <p className="text-slate-300 text-base leading-relaxed max-w-xl">
              Ask questions, understand code, solve errors and become better at Python.
            </p>
          </div>

          {/* Intelligent Natural Language Search Bar with Trie Autocomplete */}
          <div ref={searchWrapRef} className="relative max-w-xl">
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 bg-white dark:bg-[#0B1429] rounded-xl p-1.5 border border-white/10 focus-within:ring-2 focus-within:ring-[#FFD43B]"
            >
              <Search className="w-5 h-5 text-[#3776AB] ml-2.5 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowDropdown(true);
                }}
                onFocus={() => setShowDropdown(true)}
                placeholder="Ask anything in Python, e.g. list vs tuple or fix IndexError"
                className="w-full bg-transparent text-sm text-[#202938] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none py-2"
                aria-label="Ask a Python question"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#FFD43B] hover:bg-[#FFE066] text-[#101B35] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Ask
              </button>
            </form>

            {showDropdown && suggestions.length > 0 && (
              <div className="absolute z-30 left-0 right-0 mt-2 rounded-xl bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 shadow-lg overflow-hidden">
                {suggestions.map((sug, i) => (
                  <button
                    key={`${sug.term}-${i}`}
                    type="button"
                    onClick={() => {
                      setQuery(sug.term);
                      setShowDropdown(false);
                      onAskQuestion(sug.term);
                    }}
                    className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 text-sm text-[#202938] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                  >
                    <span className="truncate">{sug.term}</span>
                    <span className="text-xs text-slate-400 shrink-0 capitalize">
                      {sug.category || sug.kind}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Suggested Prompts */}
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  if (prompt === 'Find the error in my code.') onNavigate('debug');
                  else onAskQuestion(prompt);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/18 text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-[#0C152B] overflow-hidden">
          {!imgError ? (
            <img
              src="/src/assets/images/pythonmate_hero_blueprint_1798197241721.jpg"
              alt="Interconnected Python concept graph illustration"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover opacity-90"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#101B35] via-[#1C3360] to-[#3776AB]/40 flex items-center justify-center p-8">
              <div className="text-center space-y-2">
                <p className="font-display font-bold text-2xl text-[#FFD43B]">PYTHONMATE</p>
                <p className="text-sm text-slate-300">Understand Python. Solve Problems. Learn Smarter.</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Full-width 4-column summary metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Knowledge Base</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {totalKnowledgeEntries}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Verified Python Q&A entries</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Topic Categories</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {totalCategories}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">From basics to async & DSA</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lessons Completed</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-[#3776AB] dark:text-[#FFD43B] tabular-nums">
            {completedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Tracked across study tiers</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Classifier</p>
          <p className="mt-1.5 text-xl font-display font-bold text-[#101B35] dark:text-white truncate">
            {activeModel || 'Naive Bayes'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">TF-IDF + Cosine hybrid engine</p>
        </div>
      </section>

      {/* Quick Access Workbench Row */}
      <section className="grid md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('debug')}
          className="text-left rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-6 hover:border-[#3776AB] dark:hover:border-[#3776AB] transition-colors cursor-pointer group flex items-start justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#101B35] dark:text-white">
              <Bug className="w-4 h-4 text-[#3776AB] dark:text-[#FFD43B]" />
              <span>Debug Python Code</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Paste buggy code or tracebacks to spot SyntaxError, IndentationError, IndexError, KeyError, and TypeError safely.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#3776AB] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('explain')}
          className="text-left rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-6 hover:border-[#3776AB] dark:hover:border-[#3776AB] transition-colors cursor-pointer group flex items-start justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#101B35] dark:text-white">
              <FileCode2 className="w-4 h-4 text-[#3776AB] dark:text-[#FFD43B]" />
              <span>Explain Code Line by Line</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Break down variables, loops, functions, expected output, time/space complexity, and cleaner Pythonic refactors.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#3776AB] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
        </button>
      </section>

      {/* Popular Topics + Recently Asked */}
      <section className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#101B35] dark:text-white">
              Popular Python Topics
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="text-xs font-medium text-[#3776AB] dark:text-sky-400 hover:underline cursor-pointer"
            >
              Explore all {totalCategories}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {POPULAR_TOPICS.map((topic) => (
              <button
                key={topic.title}
                type="button"
                onClick={() => onNavigate('explore', topic.category)}
                className="text-left rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 hover:border-[#3776AB] dark:hover:border-[#3776AB] transition-colors cursor-pointer space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#101B35] dark:text-white">
                    {topic.title}
                  </span>
                  <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {topic.summary}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#101B35] dark:text-white">
              Recently Asked
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-[#3776AB] dark:text-sky-400 hover:underline cursor-pointer"
            >
              View history
            </button>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {recentSearches.length === 0 ? (
              <div className="p-5 text-sm text-slate-500 dark:text-slate-400 space-y-3">
                <p>Your recent Python questions will appear here as you learn.</p>
                <button
                  type="button"
                  onClick={() => onAskQuestion('What is the difference between a list and a tuple?')}
                  className="text-xs font-semibold text-[#3776AB] dark:text-[#FFD43B] hover:underline cursor-pointer"
                >
                  Try: List vs Tuple
                </button>
              </div>
            ) : (
              recentSearches.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onAskQuestion(item.query)}
                  className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer space-y-1"
                >
                  <p className="text-sm font-medium text-[#202938] dark:text-slate-100 truncate">
                    {item.query}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.category} · {Math.round(item.confidence * 100)}% relevance
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
