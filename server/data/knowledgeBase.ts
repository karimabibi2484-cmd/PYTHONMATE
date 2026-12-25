import type { KBEntry, PythonCategory } from '../../src/types.ts';
import { KB_PART_1 } from './kbPart1.ts';
import { KB_PART_2 } from './kbPart2.ts';

export const KNOWLEDGE_BASE: KBEntry[] = [...KB_PART_1, ...KB_PART_2];

export const ALL_CATEGORIES: PythonCategory[] = [
  'Basic Python',
  'Variables and Data Types',
  'Operators',
  'Conditional Statements',
  'Loops',
  'Functions',
  'Lists',
  'Tuples',
  'Dictionaries',
  'Sets',
  'Strings',
  'Object-Oriented Programming',
  'Exception Handling',
  'File Handling',
  'Modules and Packages',
  'Libraries',
  'Data Structures',
  'Algorithms',
  'Debugging',
  'Python Installation',
  'Advanced Python',
];

export const PYTHON_KEYWORDS_DICTIONARY: string[] = [
  'def', 'class', 'return', 'import', 'from', 'as', 'if', 'elif', 'else',
  'for', 'while', 'break', 'continue', 'pass', 'try', 'except', 'finally',
  'raise', 'with', 'yield', 'lambda', 'async', 'await', 'match', 'case',
  'list', 'tuple', 'dict', 'set', 'str', 'int', 'float', 'bool', 'None',
  'len', 'range', 'enumerate', 'zip', 'sorted', 'reversed', 'max', 'min',
  'sum', 'map', 'filter', 'any', 'all', 'isinstance', 'type', 'input',
  'print', 'open', 'super', 'self', 'property', 'dataclass', 'lru_cache',
  'heapq', 'deque', 'Counter', 'defaultdict', 'json', 'csv', 'pathlib',
  'datetime', 'regex', 'IndexError', 'KeyError', 'NameError', 'TypeError',
  'ValueError', 'SyntaxError', 'IndentationError', 'AttributeError',
  'ZeroDivisionError', 'ModuleNotFoundError', 'ImportError', 'RecursionError',
  'virtualenv', 'venv', 'pip', 'numpy', 'pandas', 'scikit-learn', 'matplotlib',
  'binary search', 'timsort', 'big-o', 'recursion', 'inheritance', 'polymorphism',
  'encapsulation', 'abstraction', 'generator', 'iterator', 'decorator', 'trie',
  'inverted index', 'hash map', 'stack', 'queue', 'bfs', 'tfidf', 'kmeans',
];
