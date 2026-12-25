import type { DebugAnalysisResult, DebugIssue } from '../../src/types.ts';

const DOC_MAP: Record<string, { title: string; url: string }> = {
  SyntaxError: { title: 'Built-in Exceptions — SyntaxError', url: 'https://docs.python.org/3/library/exceptions.html#SyntaxError' },
  IndentationError: { title: 'Built-in Exceptions — IndentationError', url: 'https://docs.python.org/3/library/exceptions.html#IndentationError' },
  NameError: { title: 'Built-in Exceptions — NameError', url: 'https://docs.python.org/3/library/exceptions.html#NameError' },
  TypeError: { title: 'Built-in Exceptions — TypeError', url: 'https://docs.python.org/3/library/exceptions.html#TypeError' },
  ValueError: { title: 'Built-in Exceptions — ValueError', url: 'https://docs.python.org/3/library/exceptions.html#ValueError' },
  IndexError: { title: 'Built-in Exceptions — IndexError', url: 'https://docs.python.org/3/library/exceptions.html#IndexError' },
  KeyError: { title: 'Built-in Exceptions — KeyError', url: 'https://docs.python.org/3/library/exceptions.html#KeyError' },
  AttributeError: { title: 'Built-in Exceptions — AttributeError', url: 'https://docs.python.org/3/library/exceptions.html#AttributeError' },
  ZeroDivisionError: { title: 'Built-in Exceptions — ZeroDivisionError', url: 'https://docs.python.org/3/library/exceptions.html#ZeroDivisionError' },
  ModuleNotFoundError: { title: 'Built-in Exceptions — ModuleNotFoundError', url: 'https://docs.python.org/3/library/exceptions.html#ModuleNotFoundError' },
  ImportError: { title: 'Built-in Exceptions — ImportError', url: 'https://docs.python.org/3/library/exceptions.html#ImportError' },
};

const KNOWN_BUILTINS = new Set([
  'print', 'input', 'len', 'range', 'int', 'float', 'str', 'bool', 'list',
  'tuple', 'dict', 'set', 'frozenset', 'type', 'isinstance', 'id', 'sum',
  'min', 'max', 'abs', 'round', 'sorted', 'reversed', 'enumerate', 'zip',
  'map', 'filter', 'any', 'all', 'open', 'super', 'dir', 'help', 'repr',
  'chr', 'ord', 'bin', 'hex', 'oct', 'pow', 'divmod', 'next', 'iter',
  'Exception', 'ValueError', 'TypeError', 'IndexError', 'KeyError',
  'NameError', 'ZeroDivisionError', 'AttributeError', 'True', 'False', 'None',
  '__name__', '__file__', 'object', 'property', 'classmethod', 'staticmethod',
]);

const PACKAGE_FIXES: Record<string, string> = {
  sklearn: 'scikit-learn',
  cv2: 'opencv-python',
  PIL: 'Pillow',
  yaml: 'PyYAML',
  bs4: 'beautifulsoup4',
  dotenv: 'python-dotenv',
};

/**
 * Safe static Python code & traceback analyzer.
 * Never executes untrusted user code on the host server.
 */
export function analyzePythonCode(code: string, errorMessage = ''): DebugAnalysisResult {
  const issues: DebugIssue[] = [];
  const rawLines = code.replace(/\r\n/g, '\n').split('\n');
  const fixedLines = [...rawLines];
  const definedNames = new Set<string>(KNOWN_BUILTINS);
  const listLengths = new Map<string, number>();
  const dictKeys = new Map<string, Set<string>>();
  const strVars = new Set<string>();
  const intVars = new Set<string>();

  // 1. Check pasted traceback / error message directly
  if (errorMessage.trim()) {
    const errRegex = /(SyntaxError|IndentationError|NameError|TypeError|ValueError|IndexError|KeyError|AttributeError|ImportError|ModuleNotFoundError|ZeroDivisionError)(?::\s*(.+))?/;
    const m = errorMessage.match(errRegex);
    const lineMatch = errorMessage.match(/line\s+(\d+)/i);
    const errLine = lineMatch ? Math.max(1, parseInt(lineMatch[1], 10)) : 1;
    if (m) {
      const et = m[1];
      const detail = m[2]?.trim() || 'Detected from submitted error traceback.';
      issues.push({
        errorType: et,
        line: errLine,
        severity: 'error',
        message: detail,
        cause: buildCauseFromErrorType(et, detail),
        whyFixWorks: buildWhyFixWorks(et),
        preventionTip: buildPrevention(et),
      });
    }
  }

  let expectIndent = false;
  let prevIndent = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const lineNo = i + 1;
    const raw = rawLines[i];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    // Detect mixed tabs & spaces
    const leadingWs = raw.match(/^\s*/)?.[0] ?? '';
    if (leadingWs.includes('\t') && leadingWs.includes(' ')) {
      issues.push({
        errorType: 'IndentationError',
        line: lineNo,
        severity: 'error',
        message: 'Mixed tabs and spaces in indentation.',
        cause: 'Python 3 rejects mixing tab characters and spaces inside the same file or block.',
        whyFixWorks: 'Replacing each tab with 4 spaces ensures consistent block alignment.',
        preventionTip: 'Configure your editor to insert 4 spaces when pressing Tab (PEP 8).',
      });
      fixedLines[i] = raw.replace(/\t/g, '    ');
    }

    const indent = leadingWs.replace(/\t/g, '    ').length;
    if (expectIndent && indent <= prevIndent) {
      issues.push({
        errorType: 'IndentationError',
        line: lineNo,
        severity: 'error',
        message: `Expected an indented block after line ${lineNo - 1}.`,
        cause: 'Statements following a header ending with ":" (if, for, def, class, while, try) must be indented.',
        whyFixWorks: 'Adding 4 spaces tells Python this line belongs inside the preceding block.',
        preventionTip: 'Always indent block bodies consistently by 4 spaces.',
      });
      fixedLines[i] = ' '.repeat(prevIndent + 4) + trimmed;
    }

    // Strip comments and string literals for safer bracket/keyword checks
    const codeOnly = stripStringsAndComments(trimmed);

    // Track imports
    const impMatch = codeOnly.match(/^(?:import|from)\s+([a-zA-Z_]\w*)/);
    if (impMatch) {
      const mod = impMatch[1];
      definedNames.add(mod);
      if (PACKAGE_FIXES[mod] && errorMessage.includes(mod)) {
        issues.push({
          errorType: 'ModuleNotFoundError',
          line: lineNo,
          severity: 'warning',
          message: `Module "${mod}" is installed via pip as "${PACKAGE_FIXES[mod]}".`,
          cause: 'Some Python packages use a different PyPI install name than their import name.',
          whyFixWorks: `Running \`python -m pip install ${PACKAGE_FIXES[mod]}\` installs the package properly.`,
          preventionTip: 'Check the package documentation on PyPI for the exact pip install name.',
        });
      }
      const fromImport = codeOnly.match(/^from\s+\S+\s+import\s+(.+)/);
      if (fromImport) {
        fromImport[1].split(',').forEach((part) => {
          const alias = part.trim().split(/\s+as\s+/);
          definedNames.add((alias[1] ?? alias[0]).trim());
        });
      }
    }

    // Track function / class definitions
    const defMatch = codeOnly.match(/^(def|class)\s+([a-zA-Z_]\w*)/);
    if (defMatch) {
      definedNames.add(defMatch[2]);
      const paramsMatch = codeOnly.match(/^def\s+\w+\s*\(([^)]*)\)/);
      if (paramsMatch) {
        paramsMatch[1].split(',').forEach((p) => {
          const name = p.trim().split('=')[0].split(':')[0].replace(/^\*+/, '').trim();
          if (name) definedNames.add(name);
        });
        // Mutable default argument trap
        if (/=\s*(\[\]|\{\}|set\(\))/.test(paramsMatch[1])) {
          issues.push({
            errorType: 'TypeError',
            line: lineNo,
            severity: 'warning',
            message: 'Mutable default argument detected ([] / {} / set()).',
            cause: 'Default arguments in Python are evaluated once at definition time and shared across every call.',
            whyFixWorks: 'Using None as the default and creating a fresh container inside the function isolates each call.',
            preventionTip: 'Always use param=None and initialize with `if param is None: param = []`.',
          });
        }
      }
    }

    // Track for-loop targets
    const forMatch = codeOnly.match(/^for\s+([a-zA-Z_]\w*(?:\s*,\s*[a-zA-Z_]\w*)*)\s+in\b/);
    if (forMatch) {
      forMatch[1].split(',').forEach((v) => definedNames.add(v.trim()));
    }

    // Track simple assignments (and types/lengths)
    const assignMatch = trimmed.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
    if (assignMatch && !trimmed.startsWith('if ') && !trimmed.startsWith('elif ') && !trimmed.startsWith('while ')) {
      const varName = assignMatch[1];
      const rhs = assignMatch[2].trim();
      definedNames.add(varName);

      // Mutable in-place method assignment trap (x = x.sort() / x.append())
      if (new RegExp(`^${varName}\\.(sort|append|reverse|extend|insert|clear)\\(`).test(rhs)) {
        issues.push({
          errorType: 'AttributeError',
          line: lineNo,
          severity: 'warning',
          message: `Assigning the result of ${rhs} overwrites "${varName}" with None.`,
          cause: 'List methods like sort(), append(), reverse(), and extend() mutate the list in place and return None.',
          whyFixWorks: 'Calling the method on its own line keeps the modified list instead of replacing it with None.',
          preventionTip: 'Use sorted(items) when you need a new sorted list returned, or call items.sort() without assignment.',
        });
        fixedLines[i] = `${leadingWs}${rhs}`;
      }

      if (/^["'].*["']$/.test(rhs)) strVars.add(varName);
      if (/^-?\d+$/.test(rhs)) intVars.add(varName);

      // List literal length tracking
      if (/^\[[^\]]*\]$/.test(rhs)) {
        const inner = rhs.slice(1, -1).trim();
        const len = inner ? inner.split(',').length : 0;
        listLengths.set(varName, len);
      }

      // Dict literal key tracking
      if (/^\{[^}]*\}$/.test(rhs) && rhs.includes(':')) {
        const keys = new Set<string>();
        const keyMatches = rhs.matchAll(/["']([^"']+)["']\s*:/g);
        for (const km of keyMatches) keys.add(km[1]);
        dictKeys.set(varName, keys);
      }
    }

    // Missing colon on compound statements
    if (/^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(codeOnly)) {
      if (!codeOnly.trimEnd().endsWith(':') && !codeOnly.includes(';')) {
        const hasBalancedParen = countChar(codeOnly, '(') === countChar(codeOnly, ')');
        if (hasBalancedParen) {
          issues.push({
            errorType: 'SyntaxError',
            line: lineNo,
            severity: 'error',
            message: `Missing colon (:) at the end of the "${codeOnly.split(/\s+/)[0]}" statement.`,
            cause: 'All compound statement headers in Python must end with a colon to introduce their indented body.',
            whyFixWorks: 'Adding ":" lets the Python parser start the indented block cleanly.',
            preventionTip: 'Remember: if/elif/else/for/while/def/class/try/except/finally/with always end in ":".',
          });
          fixedLines[i] = `${raw.trimEnd()}:`;
        }
      }
    }

    // Using = instead of == in if / elif / while
    if (/^(if|elif|while)\s+[^=]*[^=!<>]=[^=].*/.test(codeOnly)) {
      issues.push({
        errorType: 'SyntaxError',
        line: lineNo,
        severity: 'error',
        message: 'Single "=" (assignment) used inside a condition instead of "==" (equality).',
        cause: 'Python forbids plain assignment "=" inside if/elif/while conditions to prevent accidental bugs.',
        whyFixWorks: 'Changing "=" to "==" compares the two values instead of trying to assign.',
        preventionTip: 'Use "=" to store values and "==" to compare values (or ":=" for Python 3.8+ walrus assignments).',
      });
      fixedLines[i] = fixedLines[i].replace(/([^=!<>])=([^=])/, '$1==$2');
    }

    // Print without parentheses (Python 2 style)
    if (/^print\s+[^(=].*/.test(trimmed)) {
      issues.push({
        errorType: 'SyntaxError',
        line: lineNo,
        severity: 'error',
        message: 'Missing parentheses in call to print().',
        cause: 'In Python 3, print() is a function and requires parentheses around its arguments.',
        whyFixWorks: 'Wrapping the printed expression inside print(...) matches Python 3 syntax.',
        preventionTip: 'Always call print(...) with parentheses.',
      });
      fixedLines[i] = `${leadingWs}print(${trimmed.slice(6).trim()})`;
    }

    // Unbalanced brackets on single line (simple safe check)
    const openP = countChar(codeOnly, '(');
    const closeP = countChar(codeOnly, ')');
    if (openP > closeP && !trimmed.endsWith(',') && !trimmed.endsWith('\\')) {
      issues.push({
        errorType: 'SyntaxError',
        line: lineNo,
        severity: 'error',
        message: `Unclosed parenthesis "(" (${openP} opening vs ${closeP} closing).`,
        cause: 'An opening "(" is missing its matching closing ")".',
        whyFixWorks: 'Closing the missing parenthesis completes the expression.',
        preventionTip: 'Look for nested calls like print(int(input(...)) where one ")" is easy to drop.',
      });
      fixedLines[i] = `${fixedLines[i]}${')'.repeat(openP - closeP)}`;
    } else if (closeP > openP) {
      issues.push({
        errorType: 'SyntaxError',
        line: lineNo,
        severity: 'error',
        message: `Extra closing parenthesis ")" (${closeP} closing vs ${openP} opening).`,
        cause: 'There are more ")" characters than "(" characters on this line.',
        whyFixWorks: 'Removing the unmatched ")" restores valid syntax.',
        preventionTip: 'Use an editor with bracket-pair highlighting.',
      });
    }

    // Division by literal zero
    if (/(\/\/|\/|%)\s*0(\.0+)?(?:\b|$)/.test(codeOnly)) {
      issues.push({
        errorType: 'ZeroDivisionError',
        line: lineNo,
        severity: 'error',
        message: 'Division or modulo by zero detected.',
        cause: 'Mathematically dividing or taking modulo by 0 is undefined and raises ZeroDivisionError.',
        whyFixWorks: 'Guarding the denominator (e.g., if b != 0:) prevents crashing at runtime.',
        preventionTip: 'Always verify denominators and len(items) are non-zero before dividing.',
      });
    }

    // Static IndexError detection on literal lists
    const idxMatches = codeOnly.matchAll(/\b([a-zA-Z_]\w*)\[(-?\d+)\]/g);
    for (const im of idxMatches) {
      const name = im[1];
      const idx = parseInt(im[2], 10);
      if (listLengths.has(name)) {
        const len = listLengths.get(name)!;
        if (idx >= len || idx < -len) {
          issues.push({
            errorType: 'IndexError',
            line: lineNo,
            severity: 'error',
            message: `Index ${idx} is out of range for list "${name}" (length ${len}).`,
            cause: `A list of length ${len} only has valid positive indexes 0 through ${Math.max(0, len - 1)}.`,
            whyFixWorks: `Changing the index to ${Math.max(0, len - 1)} (or checking len(${name}) first) accesses the last valid item.`,
            preventionTip: 'Use items[-1] for the last element or iterate with `for item in items:`.',
          });
          if (len > 0 && idx >= len) {
            fixedLines[i] = fixedLines[i].replace(`${name}[${idx}]`, `${name}[${len - 1}]`);
          }
        }
      }
    }

    // Static KeyError detection on literal dicts
    const keyMatches = trimmed.matchAll(/\b([a-zA-Z_]\w*)\[["']([^"']+)["']\]/g);
    for (const km of keyMatches) {
      const name = km[1];
      const key = km[2];
      if (dictKeys.has(name) && !dictKeys.get(name)!.has(key) && !trimmed.startsWith(`${name}[`)) {
        issues.push({
          errorType: 'KeyError',
          line: lineNo,
          severity: 'error',
          message: `Key "${key}" does not exist in dictionary "${name}".`,
          cause: `Direct lookup ${name}["${key}"] raises KeyError when the key is missing.`,
          whyFixWorks: `Using ${name}.get("${key}", "default") safely returns a fallback value instead of crashing.`,
          preventionTip: 'Always use .get() for optional keys or check `if key in dict:` first.',
        });
        fixedLines[i] = fixedLines[i].replace(
          new RegExp(`${name}\\[["']${key}["']\\]`),
          `${name}.get("${key}", None)`
        );
      }
    }

    // Common TypeError: string + number concatenation
    const concatMatch = trimmed.match(/["'][^"']*["']\s*\+\s*(\d+|[a-zA-Z_]\w*)/);
    if (concatMatch) {
      const rhs = concatMatch[1];
      if (/^\d+$/.test(rhs) || intVars.has(rhs)) {
        issues.push({
          errorType: 'TypeError',
          line: lineNo,
          severity: 'error',
          message: `Cannot concatenate string directly with integer "${rhs}".`,
          cause: 'Python does not implicitly convert numbers to strings during + concatenation.',
          whyFixWorks: `Wrapping "${rhs}" in str(${rhs}) or using an f-string produces valid text output.`,
          preventionTip: 'Prefer f-strings like f"Value: {x}" over + concatenation.',
        });
        fixedLines[i] = fixedLines[i].replace(`+ ${rhs}`, `+ str(${rhs})`);
      }
    }
    const revConcat = trimmed.match(/(\d+|[a-zA-Z_]\w*)\s*\+\s*["'][^"']*["']/);
    if (revConcat && (/^\d+$/.test(revConcat[1]) || intVars.has(revConcat[1]))) {
      issues.push({
        errorType: 'TypeError',
        line: lineNo,
        severity: 'error',
        message: `Cannot add integer "${revConcat[1]}" and a string with "+".`,
        cause: 'Incompatible operand types for + (int and str).',
        whyFixWorks: `Converting with str(${revConcat[1]}) fixes the type mismatch.`,
        preventionTip: 'Use f-strings for clean string interpolation.',
      });
    }

    // ValueError: int("non-digits")
    const badInt = trimmed.match(/int\(\s*["']([^"']+)["']\s*\)/);
    if (badInt && !/^-?\d+$/.test(badInt[1].trim())) {
      issues.push({
        errorType: 'ValueError',
        line: lineNo,
        severity: 'error',
        message: `int("${badInt[1]}") will raise ValueError.`,
        cause: `"${badInt[1]}" is not a valid base-10 integer string.`,
        whyFixWorks: 'For decimal strings use int(float(...)); for untrusted text wrap conversion in try/except ValueError.',
        preventionTip: 'Validate numeric input before calling int().',
      });
      if (/^-?\d+\.\d+$/.test(badInt[1].trim())) {
        fixedLines[i] = fixedLines[i].replace(`int("${badInt[1]}")`, `int(float("${badInt[1]}"))`);
      }
    }

    // AttributeError: JS-style list.push() or str.reverse()
    if (/\.push\(/.test(codeOnly)) {
      issues.push({
        errorType: 'AttributeError',
        line: lineNo,
        severity: 'error',
        message: 'Python lists do not have a .push() method.',
        cause: 'Python uses .append() instead of JavaScript’s .push().',
        whyFixWorks: 'Replacing .push() with .append() adds the element to the end of the list.',
        preventionTip: 'Use .append(x) for lists, .add(x) for sets.',
      });
      fixedLines[i] = fixedLines[i].replace(/\.push\(/g, '.append(');
    }
    if (/\.reverse\(\)/.test(codeOnly)) {
      const m = codeOnly.match(/([a-zA-Z_]\w*)\.reverse\(\)/);
      if (m && strVars.has(m[1])) {
        issues.push({
          errorType: 'AttributeError',
          line: lineNo,
          severity: 'error',
          message: `Strings do not have a .reverse() method ("${m[1]}" is a str).`,
          cause: 'Strings are immutable in Python and do not support in-place .reverse().',
          whyFixWorks: `Using ${m[1]}[::-1] returns a reversed copy of the string.`,
          preventionTip: 'Use slicing [::-1] to reverse strings.',
        });
        fixedLines[i] = fixedLines[i].replace(`${m[1]}.reverse()`, `${m[1]}[::-1]`);
      }
    }

    // Simple NameError check inside print(...)
    const printVar = codeOnly.match(/^\s*print\(\s*([a-zA-Z_]\w*)\s*\)\s*$/);
    if (printVar && !definedNames.has(printVar[1])) {
      issues.push({
        errorType: 'NameError',
        line: lineNo,
        severity: 'error',
        message: `Name "${printVar[1]}" may not be defined before line ${lineNo}.`,
        cause: 'Python raises NameError when referencing a variable or label before assigning it (or forgetting quotes around text).',
        whyFixWorks: `Define "${printVar[1]}" earlier, fix any spelling typo, or wrap it in quotes if it is meant to be text.`,
        preventionTip: 'Check variable spelling, casing, and assignment order.',
      });
    }

    expectIndent = codeOnly.trimEnd().endsWith(':');
    prevIndent = indent;
  }

  // Deduplicate similar issues on same line
  const deduped: DebugIssue[] = [];
  const seen = new Set<string>();
  for (const iss of issues) {
    const k = `${iss.errorType}|${iss.line}|${iss.message}`;
    if (!seen.has(k)) {
      seen.add(k);
      deduped.push(iss);
    }
  }

  const relatedDocsMap = new Map<string, { title: string; url: string }>();
  for (const iss of deduped) {
    const doc = DOC_MAP[iss.errorType];
    if (doc) relatedDocsMap.set(doc.title, doc);
  }
  if (relatedDocsMap.size === 0) {
    relatedDocsMap.set('Python Errors and Exceptions', {
      title: 'Python Errors and Exceptions',
      url: 'https://docs.python.org/3/tutorial/errors.html',
    });
  }

  return {
    hasIssues: deduped.length > 0,
    issues: deduped,
    originalCode: code,
    correctedCode: fixedLines.join('\n'),
    summary:
      deduped.length === 0
        ? 'No common syntax or static runtime errors were detected. Your code looks structurally clean!'
        : `Detected ${deduped.length} potential issue${deduped.length === 1 ? '' : 's'} (${Array.from(
            new Set(deduped.map((i) => i.errorType))
          ).join(', ')}).`,
    mode: 'static',
    relatedDocs: Array.from(relatedDocsMap.values()),
    sandboxNotice:
      'Analyzed safely using static inspection without executing untrusted code on the server.',
  };
}

function stripStringsAndComments(line: string): string {
  return line
    .replace(/#.*$/, '')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");
}

function countChar(str: string, ch: string): number {
  let c = 0;
  for (const x of str) if (x === ch) c++;
  return c;
}

function buildCauseFromErrorType(et: string, detail: string): string {
  switch (et) {
    case 'IndexError': return `Attempted to access an index outside the valid range (0 to len-1). (${detail})`;
    case 'KeyError': return `Looked up a dictionary key that does not exist. (${detail})`;
    case 'NameError': return `Referenced a variable or function that is not defined in this scope. (${detail})`;
    case 'TypeError': return `Combined or called incompatible data types. (${detail})`;
    case 'ValueError': return `Passed the right type but an invalid value. (${detail})`;
    case 'ZeroDivisionError': return `Attempted division or modulo by zero. (${detail})`;
    case 'IndentationError': return `Inconsistent indentation inside a block. (${detail})`;
    case 'AttributeError': return `Accessed a method or property missing from this object type. (${detail})`;
    case 'ModuleNotFoundError':
    case 'ImportError': return `Python could not locate the requested module or symbol. (${detail})`;
    default: return detail;
  }
}

function buildWhyFixWorks(et: string): string {
  switch (et) {
    case 'IndexError': return 'Checking bounds or using direct iteration guarantees every access stays inside the list.';
    case 'KeyError': return 'Using dict.get(key, default) returns a safe fallback when a key is absent.';
    case 'NameError': return 'Defining the name before use (or correcting spelling/imports) lets Python resolve it in LEGB scope.';
    case 'TypeError': return 'Converting types explicitly or using f-strings aligns operand types.';
    case 'ZeroDivisionError': return 'Checking that the denominator is non-zero prevents undefined math operations.';
    default: return 'Correcting the flagged structure aligns the code with Python 3 runtime rules.';
  }
}

function buildPrevention(et: string): string {
  switch (et) {
    case 'IndexError': return 'Prefer `for item in items:` or `enumerate(items)` instead of manual index math.';
    case 'KeyError': return 'Use `.get()` or `collections.defaultdict` for dynamic dictionary keys.';
    case 'NameError': return 'Use descriptive names and keep a linter active in your editor.';
    case 'TypeError': return 'Add lightweight type hints and prefer f-strings over `+` concatenation.';
    case 'IndentationError': return 'Configure your editor to convert tabs to 4 spaces automatically.';
    default: return 'Write small functions with unit tests covering empty and invalid edge cases.';
  }
}
