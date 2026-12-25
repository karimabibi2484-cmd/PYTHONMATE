import React, { useState } from 'react';
import { FileCode2 } from 'lucide-react';
import type { CodeExplanationResult } from '../types.ts';
import { CodeBlock } from './CodeBlock.tsx';

interface ExplainViewProps {
  geminiAvailable: boolean;
}

const SAMPLE_SNIPPETS: Array<{ label: string; code: string }> = [
  {
    label: 'Word Counter',
    code: `def count_words(text):\n    """Count occurrences of each lowercase word."""\n    counts = {}\n    for word in text.lower().split():\n        counts[word] = counts.get(word, 0) + 1\n    return counts\n\nsample = "python learn python code"\nprint(count_words(sample))`,
  },
  {
    label: 'List Comprehension',
    code: `numbers = [1, 2, 3, 4, 5, 6]\neven_squares = [n ** 2 for n in numbers if n % 2 == 0]\nprint(even_squares)`,
  },
  {
    label: 'OOP Student Class',
    code: `class Student:\n    def __init__(self, name, score):\n        self.name = name\n        self.score = score\n\n    def has_passed(self):\n        return self.score >= 40\n\nstudent = Student("Maya", 86)\nprint(student.name)`,
  },
  {
    label: 'Safe Division',
    code: `def divide(a, b):\n    try:\n        return a / b\n    except ZeroDivisionError:\n        return None\n\nprint(divide(10, 2))`,
  },
];

export function ExplainView({ geminiAvailable }: ExplainViewProps) {
  const [code, setCode] = useState(SAMPLE_SNIPPETS[0].code);
  const [useDeep, setUseDeep] = useState(false);
  const [result, setResult] = useState<CodeExplanationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const handleExplain = async () => {
    setErr('');
    if (!code.trim()) {
      setErr('Paste Python code to explain.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/code/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, useDeepAnalysis: useDeep }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || 'Could not explain this snippet.');
        return;
      }
      setResult(data as CodeExplanationResult);
    } catch {
      setErr('Network error reaching the explanation service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-[#101B35] dark:text-white">
          Explain Python Code
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Paste any Python snippet to receive an overall summary, line-by-line breakdown, variable and function tables, complexity estimates, and improvement ideas.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Load example:</span>
        {SAMPLE_SNIPPETS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              setCode(s.code);
              setResult(null);
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 text-[#202938] dark:text-slate-200 hover:border-[#3776AB] transition-colors cursor-pointer"
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <textarea
            rows={12}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            className="w-full rounded-xl bg-[#101B35] text-slate-100 font-mono text-[13px] leading-relaxed p-4 border border-[#1E2F54] focus:outline-none focus:ring-2 focus:ring-[#FFD43B] resize-y"
            placeholder="Paste Python code here..."
            aria-label="Python code to explain"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            {geminiAvailable ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useDeep}
                  onChange={(e) => setUseDeep(e.target.checked)}
                  className="rounded border-slate-300 accent-[#3776AB]"
                />
                <span>Include extended walkthrough</span>
              </label>
            ) : (
              <span className="text-xs text-slate-500">Static line-by-line analyzer</span>
            )}

            <button
              type="button"
              onClick={() => void handleExplain()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3776AB] hover:bg-[#2D6799] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <FileCode2 className="w-4 h-4" />
              <span>{loading ? 'Explaining...' : 'Explain Code'}</span>
            </button>
          </div>
          {err && <p className="text-xs text-rose-600 dark:text-rose-400">{err}</p>}

          {result && (
            <CodeBlock code={code} title="Formatted snippet" compact />
          )}
        </div>

        <div className="lg:col-span-7 space-y-5">
          {!result ? (
            <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-2">
              <p className="font-display font-semibold text-[#101B35] dark:text-white">
                Click Explain Code to trace every line
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Inspects imports, variables, functions, loops, conditionals, comprehensions, exceptions, expected output, and Big-O complexity.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Overall purpose
                </p>
                <p className="text-sm text-[#202938] dark:text-slate-100 leading-relaxed">
                  {result.purpose}
                </p>
                <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-500">Time complexity:</span>{' '}
                    <span className="font-mono text-[#101B35] dark:text-sky-300">{result.timeComplexity}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Space complexity:</span>{' '}
                    <span className="font-mono text-[#101B35] dark:text-sky-300">{result.spaceComplexity}</span>
                  </div>
                </div>
              </div>

              {/* Line-by-line walkthrough */}
              <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-sm font-semibold text-[#101B35] dark:text-white">
                    Line-by-line explanation
                  </h2>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.lines
                    .filter((l) => l.kind !== 'blank')
                    .map((line) => (
                      <div key={line.lineNumber} className="px-5 py-3 grid sm:grid-cols-12 gap-3 items-start">
                        <div className="sm:col-span-5 flex items-start gap-2.5">
                          <span className="font-mono text-xs text-slate-400 w-5 text-right tabular-nums shrink-0 mt-0.5">
                            {line.lineNumber}
                          </span>
                          <code className="text-xs font-mono text-[#101B35] dark:text-[#FFE066] break-all">
                            {line.code.trim()}
                          </code>
                        </div>
                        <div className="sm:col-span-7 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          <span className="text-slate-400 capitalize mr-1.5">{line.kind} ·</span>
                          {line.explanation}
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Variables / Functions / Loops tables */}
              {(result.variables.length > 0 || result.functions.length > 0) && (
                <div className="grid sm:grid-cols-2 gap-4">
                  {result.variables.length > 0 && (
                    <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Variables</p>
                      <div className="space-y-1.5 text-xs">
                        {result.variables.map((v) => (
                          <div key={`${v.name}-${v.line}`} className="flex justify-between gap-2">
                            <span className="font-mono font-medium text-[#101B35] dark:text-white">{v.name}</span>
                            <span className="text-slate-500 tabular-nums">{v.inferredType} · L{v.line}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {result.functions.length > 0 && (
                    <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Functions</p>
                      <div className="space-y-1.5 text-xs">
                        {result.functions.map((f) => (
                          <div key={`${f.name}-${f.line}`} className="space-y-0.5">
                            <p className="font-mono font-medium text-[#101B35] dark:text-white">
                              {f.name}({f.params === 'none' ? '' : f.params})
                            </p>
                            <p className="text-slate-500">{f.role}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Estimated output & Improvements */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Estimated output</p>
                  <pre className="text-xs font-mono text-[#101B35] dark:text-emerald-300 bg-[#F7F9FC] dark:bg-[#0B1429] p-3 rounded-lg overflow-x-auto whitespace-pre">
                    {result.estimatedOutput}
                  </pre>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Suggested improvements</p>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                    {result.improvements.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {result.deepExplanation && (
                <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Extended walkthrough</p>
                  <div className="text-xs text-[#202938] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {result.deepExplanation}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
