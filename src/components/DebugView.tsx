import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Wrench } from 'lucide-react';
import type { DebugAnalysisResult } from '../types.ts';
import { CodeBlock } from './CodeBlock.tsx';

interface DebugViewProps {
  geminiAvailable: boolean;
}

const SAMPLE_BUGS: Array<{ label: string; code: string; error: string }> = [
  {
    label: 'IndexError',
    code: `fruits = ["apple", "banana", "cherry"]\nprint(fruits[3])`,
    error: 'IndexError: list index out of range',
  },
  {
    label: 'SyntaxError & Indent',
    code: `score = 85\nif score = 85\nprint("Perfect match")`,
    error: 'SyntaxError: invalid syntax',
  },
  {
    label: 'TypeError',
    code: `age = 21\nprint("Age is: " + age)`,
    error: 'TypeError: can only concatenate str (not "int") to str',
  },
  {
    label: 'KeyError & ZeroDiv',
    code: `user = {"name": "Asha"}\nprint(user["email"])\navg = 100 / 0`,
    error: 'KeyError: \'email\'',
  },
  {
    label: 'AttributeError',
    code: `items = [3, 1, 2]\nitems = items.sort()\nitems.push(4)`,
    error: "AttributeError: 'NoneType' object has no attribute 'push'",
  },
];

export function DebugView({ geminiAvailable }: DebugViewProps) {
  const [code, setCode] = useState(SAMPLE_BUGS[0].code);
  const [errorMessage, setErrorMessage] = useState(SAMPLE_BUGS[0].error);
  const [useDeep, setUseDeep] = useState(false);
  const [result, setResult] = useState<DebugAnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const runDebug = async () => {
    setErr('');
    if (!code.trim() && !errorMessage.trim()) {
      setErr('Paste Python code or an error message to analyze.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/debug/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, errorMessage, useDeepAnalysis: useDeep }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || 'Analysis failed.');
        return;
      }
      setResult(data as DebugAnalysisResult);
    } catch {
      setErr('Could not reach the debugging service.');
    } finally {
      setLoading(false);
    }
  };

  const errorLines = result?.issues.map((i) => i.line) ?? [];

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-[#101B35] dark:text-white">
          Debug Python Code
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Paste code or a Python traceback to diagnose errors, inspect the highlighted line, and get a corrected version safely without executing untrusted code.
        </p>
      </header>

      {/* Quick sample buggy loaders */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Try sample:</span>
        {SAMPLE_BUGS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              setCode(s.code);
              setErrorMessage(s.error);
              setResult(null);
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 text-[#202938] dark:text-slate-200 hover:border-[#3776AB] transition-colors cursor-pointer"
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Two-Zone Debugging Workspace */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="debug-code" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Python Code
            </label>
            <textarea
              id="debug-code"
              rows={10}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="w-full rounded-xl bg-[#101B35] text-slate-100 font-mono text-[13px] leading-relaxed p-4 border border-[#1E2F54] focus:outline-none focus:ring-2 focus:ring-[#FFD43B] resize-y"
              placeholder="Paste your Python code here..."
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="debug-error" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Error Message / Traceback (optional)
            </label>
            <textarea
              id="debug-error"
              rows={3}
              value={errorMessage}
              onChange={(e) => setErrorMessage(e.target.value)}
              spellCheck={false}
              className="w-full rounded-xl bg-white dark:bg-[#101B35] text-[#202938] dark:text-slate-100 font-mono text-xs leading-relaxed p-3 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3776AB] resize-y"
              placeholder="e.g., IndexError: list index out of range"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {geminiAvailable ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useDeep}
                  onChange={(e) => setUseDeep(e.target.checked)}
                  className="rounded border-slate-300 accent-[#3776AB]"
                />
                <span>Include extended tutor explanation</span>
              </label>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Safe static analyzer active
              </span>
            )}

            <button
              type="button"
              onClick={() => void runDebug()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3776AB] hover:bg-[#2D6799] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Wrench className="w-4 h-4" />
              <span>{loading ? 'Analyzing...' : 'Analyze Code'}</span>
            </button>
          </div>

          {err && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{err}</p>
          )}
        </div>

        <div className="lg:col-span-6 space-y-4">
          {!result ? (
            <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-2">
              <p className="font-display font-semibold text-[#101B35] dark:text-white">
                Ready to inspect
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Supports SyntaxError, IndentationError, NameError, TypeError, ValueError, IndexError, KeyError, AttributeError, ImportError, ModuleNotFoundError, and ZeroDivisionError.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`rounded-xl p-4 border flex items-start gap-3 text-sm ${
                  result.hasIssues
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-100'
                    : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-100'
                }`}
              >
                {result.hasIssues ? (
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                )}
                <div className="space-y-1">
                  <p className="font-semibold">{result.summary}</p>
                  <p className="text-xs opacity-80">{result.sandboxNotice}</p>
                </div>
              </div>

              {result.issues.length > 0 && (
                <>
                  <CodeBlock
                    code={result.originalCode}
                    title="Submitted code (flagged lines highlighted)"
                    highlightLines={errorLines}
                    compact
                  />

                  <div className="space-y-3">
                    {result.issues.map((iss, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-rose-700 dark:text-rose-400">
                            {iss.errorType}
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            Line {iss.line}
                          </span>
                        </div>
                        <p className="text-sm text-[#202938] dark:text-slate-100 font-medium">
                          {iss.message}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          <strong className="text-[#101B35] dark:text-white">Cause:</strong> {iss.cause}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          <strong className="text-[#101B35] dark:text-white">Why the fix works:</strong> {iss.whyFixWorks}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          <strong className="text-[#101B35] dark:text-white">Prevention:</strong> {iss.preventionTip}
                        </p>
                      </div>
                    ))}
                  </div>

                  {result.correctedCode !== result.originalCode && (
                    <CodeBlock code={result.correctedCode} title="Suggested corrected code" compact />
                  )}
                </>
              )}

              {result.deepExplanation && (
                <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Extended explanation
                  </p>
                  <div className="text-xs text-[#202938] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {result.deepExplanation}
                  </div>
                </div>
              )}

              {result.relatedDocs.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Official Python references
                  </p>
                  {result.relatedDocs.map((doc) => (
                    <a
                      key={doc.url}
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between text-xs text-[#3776AB] dark:text-sky-400 hover:underline py-1"
                    >
                      <span>{doc.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
