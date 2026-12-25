import type { CodeExplanationResult, CodeLineExplanation } from '../../src/types.ts';

/**
 * Safe static Python code explainer (zero untrusted code execution).
 * Produces line-by-line walkthroughs, symbols tables, estimated output,
 * Big-O complexity estimates, and practical improvement hints.
 */
export function explainPythonCode(code: string): CodeExplanationResult {
  const rawLines = code.replace(/\r\n/g, '\n').split('\n');
  const lines: CodeLineExplanation[] = [];
  const variables: CodeExplanationResult['variables'] = [];
  const functions: CodeExplanationResult['functions'] = [];
  const loops: CodeExplanationResult['loops'] = [];
  const env = new Map<string, string>();
  const outputs: string[] = [];

  let maxLoopDepth = 0;
  let currentIndentStack: number[] = [];
  let hasListAlloc = false;
  let hasDictAlloc = false;
  let usesManualRangeLen = false;
  let usesStringConcatLoop = false;
  let hasDocstring = false;

  for (let i = 0; i < rawLines.length; i++) {
    const lineNumber = i + 1;
    const raw = rawLines[i];
    const trimmed = raw.trim();
    const indent = (raw.match(/^\s*/)?.[0] ?? '').replace(/\t/g, '    ').length;

    if (!trimmed) {
      lines.push({ lineNumber, code: raw, kind: 'blank', explanation: 'Blank line separating logical blocks for readability.' });
      continue;
    }

    while (currentIndentStack.length > 0 && indent <= currentIndentStack[currentIndentStack.length - 1]) {
      currentIndentStack.pop();
    }

    if (trimmed.startsWith('#')) {
      lines.push({ lineNumber, code: raw, kind: 'comment', explanation: `Comment for human readers: "${trimmed.slice(1).trim()}". Ignored by Python at runtime.` });
      continue;
    }

    if (/^["']{3}/.test(trimmed)) {
      hasDocstring = true;
      lines.push({ lineNumber, code: raw, kind: 'comment', explanation: 'Docstring literal documenting the enclosing module, class, or function.' });
      continue;
    }

    // Imports
    if (/^(import|from)\s+/.test(trimmed)) {
      lines.push({ lineNumber, code: raw, kind: 'import', explanation: explainImport(trimmed) });
      continue;
    }

    // Class definition
    const clsMatch = trimmed.match(/^class\s+([a-zA-Z_]\w*)(?:\(([^)]*)\))?:/);
    if (clsMatch) {
      const parent = clsMatch[2] ? ` inheriting from ${clsMatch[2]}` : '';
      lines.push({ lineNumber, code: raw, kind: 'class', explanation: `Defines class "${clsMatch[1]}"${parent}, acting as a blueprint for creating objects.` });
      continue;
    }

    // Function definition
    const defMatch = trimmed.match(/^def\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)/);
    if (defMatch) {
      const name = defMatch[1];
      const params = defMatch[2].trim();
      functions.push({
        name,
        params: params || 'none',
        line: lineNumber,
        role: name === '__init__' ? 'Constructor initializing new object attributes.' : `Reusable function accepting ${params || 'no parameters'}.`,
      });
      lines.push({
        lineNumber,
        code: raw,
        kind: 'function',
        explanation:
          name === '__init__'
            ? `Constructor method that runs automatically when instantiating the class (parameters: ${params}).`
            : `Defines function "${name}" taking (${params || 'no parameters'}).`,
      });
      continue;
    }

    // Loops
    const forMatch = trimmed.match(/^for\s+(.+?)\s+in\s+(.+):$/);
    if (forMatch) {
      currentIndentStack.push(indent);
      maxLoopDepth = Math.max(maxLoopDepth, currentIndentStack.length);
      if (/range\(\s*len\(/.test(forMatch[2])) usesManualRangeLen = true;
      loops.push({
        type: 'for',
        line: lineNumber,
        description: `Iterates "${forMatch[1]}" across every item of ${forMatch[2]}.`,
      });
      lines.push({
        lineNumber,
        code: raw,
        kind: 'loop',
        explanation: `Starts a for-loop assigning each value from ${forMatch[2]} to "${forMatch[1]}".`,
      });
      continue;
    }

    const whileMatch = trimmed.match(/^while\s+(.+):$/);
    if (whileMatch) {
      currentIndentStack.push(indent);
      maxLoopDepth = Math.max(maxLoopDepth, currentIndentStack.length);
      loops.push({
        type: 'while',
        line: lineNumber,
        description: `Repeats while condition (${whileMatch[1]}) remains True.`,
      });
      lines.push({
        lineNumber,
        code: raw,
        kind: 'loop',
        explanation: `Repeats the indented block as long as ${whileMatch[1]} evaluates to True.`,
      });
      continue;
    }

    // Conditionals
    if (/^(if|elif|else)\b/.test(trimmed)) {
      const cond = trimmed.replace(/^(if|elif)\s+/, '').replace(/:$/, '');
      lines.push({
        lineNumber,
        code: raw,
        kind: 'condition',
        explanation: trimmed.startsWith('else:')
          ? 'Fallback branch executed when none of the preceding if/elif conditions matched.'
          : trimmed.startsWith('elif')
            ? `Checks alternative condition "${cond}" only if earlier branches were False.`
            : `Evaluates condition "${cond}"; runs the indented block when True.`,
      });
      continue;
    }

    // Exception blocks
    if (/^(try|except|finally|raise)\b/.test(trimmed)) {
      lines.push({
        lineNumber,
        code: raw,
        kind: 'exception',
        explanation: trimmed.startsWith('try:')
          ? 'Begins a guarded block where runtime errors can be caught gracefully.'
          : trimmed.startsWith('except')
            ? `Catches exceptions matching "${trimmed.replace(/:$/, '')}" so the program avoids crashing.`
            : trimmed.startsWith('finally:')
              ? 'Cleanup block guaranteed to execute regardless of whether an exception occurred.'
              : `Explicitly raises an exception: ${trimmed}.`,
      });
      continue;
    }

    // Return
    if (/^return\b/.test(trimmed)) {
      const val = trimmed.slice(6).trim() || 'None';
      lines.push({ lineNumber, code: raw, kind: 'return', explanation: `Exits the current function and sends "${val}" back to the caller.` });
      continue;
    }

    // Print
    const printMatch = trimmed.match(/^print\((.+)\)$/);
    if (printMatch) {
      const arg = printMatch[1].trim();
      lines.push({ lineNumber, code: raw, kind: 'output', explanation: `Displays the evaluated value of (${arg}) to standard output.` });
      outputs.push(estimatePrintOutput(arg, env));
      continue;
    }

    // List/dict comprehension assignment
    const compMatch = trimmed.match(/^([a-zA-Z_]\w*)\s*=\s*[\[{].+\bfor\b.+\bin\b.+[\]}]$/);
    if (compMatch) {
      hasListAlloc = true;
      const inferred = trimmed.includes('{') ? 'dict / set' : 'list';
      variables.push({ name: compMatch[1], inferredType: inferred, line: lineNumber, role: `Built concisely via ${inferred} comprehension.` });
      lines.push({ lineNumber, code: raw, kind: 'comprehension', explanation: `Builds a new ${inferred} "${compMatch[1]}" in a single readable comprehension expression.` });
      continue;
    }

    // Variable assignment
    const assignMatch = trimmed.match(/^([a-zA-Z_]\w*(?:\.[a-zA-Z_]\w*)?)\s*([+\-*/]?=)\s*(.+)$/);
    if (assignMatch && assignMatch[2] !== '==') {
      const name = assignMatch[1];
      const op = assignMatch[2];
      const rhs = assignMatch[3].trim();
      const inferredType = inferType(rhs);
      if (inferredType === 'list') hasListAlloc = true;
      if (inferredType === 'dict') hasDictAlloc = true;
      if (op === '+=' && currentIndentStack.length > 0 && /["']/.test(rhs)) {
        usesStringConcatLoop = true;
      }
      if (op === '=') env.set(name, rhs.replace(/^["']|["']$/g, ''));

      if (!variables.some((v) => v.name === name)) {
        variables.push({
          name,
          inferredType,
          line: lineNumber,
          role: op === '=' ? `Stores ${rhs}` : `Updates "${name}" using ${op} ${rhs}`,
        });
      }

      lines.push({
        lineNumber,
        code: raw,
        kind: 'variable',
        explanation:
          op === '='
            ? `Assigns ${rhs} (${inferredType}) to "${name}".`
            : `Updates "${name}" in place using compound operator "${op}" with ${rhs}.`,
      });
      continue;
    }

    lines.push({
      lineNumber,
      code: raw,
      kind: 'expression',
      explanation: `Evaluates Python expression/statement: ${trimmed}.`,
    });
  }

  const timeComplexity =
    maxLoopDepth >= 2
      ? 'O(n²) — nested loops detected (scales quadratically with input size)'
      : maxLoopDepth === 1
        ? 'O(n) — single loop pass over input elements'
        : hasListAlloc && code.includes('sorted(')
          ? 'O(n log n) — dominated by Timsort sorting'
          : 'O(1) — constant time execution (no input-scaling loops)';

  const spaceComplexity =
    hasListAlloc || hasDictAlloc
      ? 'O(n) — allocates collection storage proportional to data size'
      : 'O(1) — uses only a small fixed set of variables';

  const improvements: string[] = [];
  if (usesManualRangeLen) {
    improvements.push('Replace `for i in range(len(items)):` with `for i, item in enumerate(items):` for cleaner Pythonic code.');
  }
  if (usesStringConcatLoop) {
    improvements.push('Accumulate strings in a list and join once with `"".join(parts)` to avoid O(n²) string copies.');
  }
  if (functions.length > 0 && !hasDocstring) {
    improvements.push('Add a short docstring (`"""..."""`) inside your function(s) so others understand their purpose immediately.');
  }
  if (code.includes('open(') && !code.includes('with open(')) {
    improvements.push('Wrap file access with a `with open(...) as f:` context manager to guarantee automatic file closure.');
  }
  if (improvements.length === 0) {
    improvements.push('Code structure looks clean and readable. Consider adding type hints on function signatures for larger projects.');
  }

  const purposeParts: string[] = [];
  if (functions.length > 0) purposeParts.push(`defines ${functions.length} function${functions.length > 1 ? 's' : ''} (${functions.map((f) => f.name).join(', ')})`);
  if (loops.length > 0) purposeParts.push(`iterates using ${loops.length} loop${loops.length > 1 ? 's' : ''}`);
  if (outputs.length > 0) purposeParts.push(`prints ${outputs.length} result${outputs.length > 1 ? 's' : ''}`);

  const purpose =
    purposeParts.length > 0
      ? `This Python snippet ${purposeParts.join(', ')}.`
      : 'This Python snippet initializes values and executes straightforward expressions.';

  return {
    purpose,
    lines,
    variables,
    functions,
    loops,
    estimatedOutput:
      outputs.length > 0
        ? outputs.join('\n')
        : 'No print() output detected (verify locally if calling functions or returning values).',
    timeComplexity,
    spaceComplexity,
    improvements,
  };
}

function explainImport(stmt: string): string {
  const fromMatch = stmt.match(/^from\s+(\S+)\s+import\s+(.+)/);
  if (fromMatch) {
    return `Imports specific symbol(s) (${fromMatch[2].trim()}) directly from module "${fromMatch[1]}".`;
  }
  const mod = stmt.replace(/^import\s+/, '').trim();
  return `Imports module "${mod}" into the current namespace.`;
}

function inferType(rhs: string): string {
  if (/^["'].*["']$/.test(rhs) || /^f["']/.test(rhs)) return 'str';
  if (/^-?\d+$/.test(rhs)) return 'int';
  if (/^-?\d+\.\d+$/.test(rhs)) return 'float';
  if (rhs === 'True' || rhs === 'False') return 'bool';
  if (rhs === 'None') return 'NoneType';
  if (rhs.startsWith('[')) return 'list';
  if (rhs.startsWith('{') && rhs.includes(':')) return 'dict';
  if (rhs.startsWith('{')) return 'set';
  if (rhs.startsWith('(')) return 'tuple';
  return 'dynamic';
}

function estimatePrintOutput(arg: string, env: Map<string, string>): string {
  if (/^["'].*["']$/.test(arg)) return arg.slice(1, -1);
  if (env.has(arg)) return env.get(arg)!;
  if (/^f["'].*["']$/.test(arg)) {
    return arg
      .slice(2, -1)
      .replace(/\{([a-zA-Z_]\w*)\}/g, (_, k) => env.get(k) ?? `{${k}}`);
  }
  return `[evaluates: ${arg}]`;
}
