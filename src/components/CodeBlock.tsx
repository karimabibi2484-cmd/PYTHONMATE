import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  code: string;
  title?: string;
  showLineNumbers?: boolean;
  highlightLines?: number[];
  compact?: boolean;
}

const PY_KEYWORDS = new Set([
  'def', 'class', 'return', 'import', 'from', 'as', 'if', 'elif', 'else',
  'for', 'while', 'in', 'not', 'and', 'or', 'is', 'try', 'except', 'finally',
  'raise', 'with', 'yield', 'lambda', 'pass', 'break', 'continue', 'async',
  'await', 'match', 'case', 'nonlocal', 'global', 'del', 'assert', 'True',
  'False', 'None',
]);

function renderPythonLine(line: string): React.ReactNode {
  if (/^\s*#/.test(line)) {
    return <span className="text-slate-400 italic">{line}</span>;
  }

  const tokens: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < line.length) {
    // Inline comment
    if (line[i] === '#') {
      tokens.push(
        <span key={key++} className="text-slate-400 italic">
          {line.slice(i)}
        </span>
      );
      break;
    }

    // String literals
    if (line[i] === '"' || line[i] === "'" || ((line[i] === 'f' || line[i] === 'r') && (line[i + 1] === '"' || line[i + 1] === "'"))) {
      const start = i;
      if (line[i] === 'f' || line[i] === 'r') i++;
      const quote = line[i];
      const triple = line.slice(i, i + 3) === quote.repeat(3);
      i += triple ? 3 : 1;
      while (i < line.length) {
        if (line[i] === '\\' && i + 1 < line.length) {
          i += 2;
          continue;
        }
        if (triple && line.slice(i, i + 3) === quote.repeat(3)) {
          i += 3;
          break;
        }
        if (!triple && line[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      tokens.push(
        <span key={key++} className="text-emerald-300">
          {line.slice(start, i)}
        </span>
      );
      continue;
    }

    // Decorators
    if (line[i] === '@') {
      const m = line.slice(i).match(/^@[a-zA-Z_][\w.]*/);
      if (m) {
        tokens.push(
          <span key={key++} className="text-[#FFD43B]">
            {m[0]}
          </span>
        );
        i += m[0].length;
        continue;
      }
    }

    // Numbers
    if (/\d/.test(line[i]) && (i === 0 || !/[a-zA-Z_]/.test(line[i - 1]))) {
      const m = line.slice(i).match(/^\d+(?:\.\d+)?/);
      if (m) {
        tokens.push(
          <span key={key++} className="text-amber-300">
            {m[0]}
          </span>
        );
        i += m[0].length;
        continue;
      }
    }

    // Identifiers / keywords
    if (/[a-zA-Z_]/.test(line[i])) {
      const m = line.slice(i).match(/^[a-zA-Z_]\w*/);
      if (m) {
        const word = m[0];
        if (PY_KEYWORDS.has(word)) {
          tokens.push(
            <span key={key++} className="text-sky-300 font-medium">
              {word}
            </span>
          );
        } else if (line[i + word.length] === '(') {
          tokens.push(
            <span key={key++} className="text-[#FFE066]">
              {word}
            </span>
          );
        } else {
          tokens.push(<span key={key++}>{word}</span>);
        }
        i += word.length;
        continue;
      }
    }

    tokens.push(<span key={key++}>{line[i]}</span>);
    i++;
  }

  return tokens;
}

export function CodeBlock({
  code,
  title,
  showLineNumbers = true,
  highlightLines = [],
  compact = false,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lines = code.split('\n');
  const hlSet = new Set(highlightLines);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored silently
    }
  };

  return (
    <div className="rounded-xl overflow-hidden bg-[#101B35] text-slate-100 border border-[#1E2F54]">
      <div className="flex items-center justify-between px-4 py-2 bg-[#0B1429] border-b border-[#1E2F54]">
        <span className="text-xs font-mono text-slate-300 truncate">
          {title || 'Python'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-[#FFD43B] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD43B] rounded px-2 py-1"
          aria-label="Copy code"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <div className={`overflow-x-auto ${compact ? 'p-3 text-xs' : 'p-4 text-[13px]'} leading-relaxed font-mono`}>
        <pre className="m-0">
          <code>
            {lines.map((line, idx) => {
              const lineNo = idx + 1;
              const isHl = hlSet.has(lineNo);
              return (
                <div
                  key={idx}
                  className={`flex gap-4 px-2 -mx-2 rounded ${
                    isHl ? 'bg-rose-500/20 text-rose-100' : ''
                  }`}
                >
                  {showLineNumbers && (
                    <span className="select-none w-6 text-right text-slate-500 tabular-nums shrink-0">
                      {lineNo}
                    </span>
                  )}
                  <span className="whitespace-pre">{line ? renderPythonLine(line) : ' '}</span>
                </div>
              );
            })}
          </code>
        </pre>
      </div>
    </div>
  );
}
