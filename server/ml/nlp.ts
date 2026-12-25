const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall',
  'should', 'can', 'could', 'may', 'might', 'must', 'i', 'me', 'my',
  'we', 'our', 'you', 'your', 'he', 'she', 'it', 'its', 'they', 'their',
  'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those',
  'am', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'about',
  'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'from', 'up', 'down', 'out', 'off', 'over', 'under', 'again',
  'further', 'then', 'once', 'here', 'there', 'when', 'where', 'why',
  'how', 'all', 'both', 'each', 'few', 'more', 'most', 'other', 'some',
  'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than',
  'too', 'very', 'just', 'give', 'tell', 'explain', 'example', 'simple',
  'work', 'works', 'use', 'used', 'using', 'python', 'please', 'help',
]);

const LEMMA_MAP: Record<string, string> = {
  lists: 'list',
  tuples: 'tuple',
  dictionaries: 'dictionary',
  dicts: 'dict',
  dictionary: 'dict',
  sets: 'set',
  strings: 'string',
  str: 'string',
  loops: 'loop',
  looping: 'loop',
  iterating: 'iterate',
  iterators: 'iterator',
  generators: 'generator',
  decorators: 'decorator',
  functions: 'function',
  func: 'function',
  defs: 'def',
  methods: 'method',
  classes: 'class',
  objects: 'object',
  variables: 'variable',
  vars: 'variable',
  operators: 'operator',
  conditionals: 'condition',
  conditions: 'condition',
  statements: 'statement',
  errors: 'error',
  exceptions: 'exception',
  files: 'file',
  modules: 'module',
  packages: 'package',
  libraries: 'library',
  algorithms: 'algorithm',
  sorting: 'sort',
  sorted: 'sort',
  searching: 'search',
  largest: 'max',
  biggest: 'max',
  maximum: 'max',
  smallest: 'min',
  minimum: 'min',
  reversing: 'reverse',
  reversed: 'reverse',
  flipped: 'reverse',
  flip: 'reverse',
  debugging: 'debug',
  fixing: 'fix',
  fixed: 'fix',
  installing: 'install',
  installation: 'install',
  setup: 'install',
  inheriting: 'inherit',
  inheritance: 'inherit',
  polymorphic: 'polymorphism',
  encapsulated: 'encapsulation',
  abstract: 'abstraction',
  comprehending: 'comprehension',
  comprehensions: 'comprehension',
  differences: 'difference',
  difference: 'diff',
  compare: 'diff',
  comparison: 'diff',
  vs: 'diff',
  versus: 'diff',
  duplicates: 'duplicate',
  deduplicate: 'duplicate',
  unique: 'unique',
  keys: 'key',
  values: 'value',
  items: 'item',
  elements: 'item',
  numbers: 'number',
  integers: 'int',
  floats: 'float',
  booleans: 'bool',
  bools: 'bool',
  getting: 'get',
  finding: 'find',
  running: 'run',
  creating: 'create',
  defining: 'define',
  merging: 'merge',
  combining: 'merge',
  combine: 'merge',
  converting: 'convert',
  conversion: 'convert',
  casting: 'cast',
  unpacking: 'unpack',
  slicing: 'slice',
  slices: 'slice',
  recursive: 'recursion',
  threads: 'thread',
  threading: 'multithreading',
  processes: 'multiprocessing',
  async: 'asyncio',
  await: 'asyncio',
  coroutines: 'asyncio',
  regex: 're',
  regexp: 're',
  venv: 'virtualenv',
  environments: 'virtualenv',
  environment: 'virtualenv',
  testing: 'test',
  tests: 'test',
  arrays: 'list',
  indexerror: 'indexerror',
  keyerror: 'keyerror',
  nameerror: 'nameerror',
  typeerror: 'typeerror',
  valueerror: 'valueerror',
  syntaxerror: 'syntaxerror',
  indentationerror: 'indentationerror',
  attributeerror: 'attributeerror',
  zerodivisionerror: 'zerodivisionerror',
  modulenotfounderror: 'modulenotfounderror',
  importerror: 'importerror',
  recursionerror: 'recursionerror',
  lambda: 'lambda',
  lambdas: 'lambda',
  anonymous: 'lambda',
  oop: 'oop',
  kwargs: 'kwargs',
  args: 'args',
  dataclass: 'dataclass',
  dataclasses: 'dataclass',
};

const ERROR_KEYWORDS = new Set([
  'error', 'exception', 'indexerror', 'keyerror', 'nameerror', 'typeerror',
  'valueerror', 'syntaxerror', 'indentationerror', 'attributeerror',
  'zerodivisionerror', 'modulenotfounderror', 'importerror', 'recursionerror',
  'traceback', 'bug', 'crash', 'fail', 'broken', 'fix', 'debug', 'issue',
]);

const PROGRAMMING_TERMS = new Set([
  'list', 'tuple', 'dict', 'set', 'string', 'int', 'float', 'bool', 'loop',
  'for', 'while', 'if', 'elif', 'else', 'def', 'function', 'class', 'oop',
  'inherit', 'polymorphism', 'encapsulation', 'abstraction', 'lambda', 'yield',
  'generator', 'iterator', 'decorator', 'try', 'except', 'finally', 'open',
  'file', 'json', 'csv', 'import', 'module', 'package', 'pip', 'virtualenv',
  'binary', 'search', 'sort', 'timsort', 'heapq', 'deque', 'trie', 'lru',
  'cache', 'graph', 'bfs', 'tfidf', 'cosine', 'kmeans', 'asyncio', 're',
  'slice', 'comprehension', 'unpack', 'recursion', 'mutable', 'immutable',
  'append', 'extend', 'pop', 'remove', 'zip', 'enumerate', 'max', 'min',
]);

export interface NlpProcessedText {
  normalized: string;
  tokens: string[];
  withoutStopWords: string[];
  lemmatized: string[];
  features: {
    length: number;
    keywordDensity: number;
    hasErrorKeyword: boolean;
    hasCodeSyntax: boolean;
  };
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, ' codeblock ')
    .replace(/\/\/|\/\*|\*\//g, ' ')
    .replace(/[^a-z0-9_:+*/=<>\-.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function lemmatizeToken(token: string): string {
  const clean = token.toLowerCase().replace(/^_+|_+$/g, '');
  if (!clean) return '';
  if (LEMMA_MAP[clean]) return LEMMA_MAP[clean];
  // Simple safe suffix stripping for unseen words
  if (clean.length > 5 && clean.endsWith('ing') && !clean.endsWith('string')) {
    return clean.slice(0, -3);
  }
  if (clean.length > 4 && clean.endsWith('ed') && !clean.endsWith('sorted')) {
    return clean.slice(0, -2);
  }
  if (clean.length > 4 && clean.endsWith('es') && !clean.endsWith('types')) {
    return clean.slice(0, -2);
  }
  if (clean.length > 3 && clean.endsWith('s') && !clean.endsWith('ss') && !clean.endsWith('is') && !clean.endsWith('as')) {
    return clean.slice(0, -1);
  }
  return clean;
}

export function processNlp(raw: string): NlpProcessedText {
  const hasCodeSyntax = /[\[\]{}():=]|def\s+|for\s+|print\(|import\s+/.test(raw);
  const normalized = normalizeText(raw);
  const tokens = normalized
    .split(/[\s.,]+/)
    .map((t) => t.replace(/^[-:]+|[-:]+$/g, ''))
    .filter((t) => t.length > 0);

  // Preserve key Python symbols even if normally stop words in prose
  const withoutStopWords = tokens.filter((t) => {
    if (['is', 'not', 'and', 'or', 'in'].includes(t) && /==|operator|difference/.test(normalized)) {
      return true;
    }
    return !STOP_WORDS.has(t);
  });

  const lemmatized = withoutStopWords
    .map(lemmatizeToken)
    .filter((t) => t.length > 0);

  // Also include a lightweight fallback if all tokens were stop words
  const effective = lemmatized.length > 0 ? lemmatized : tokens.map(lemmatizeToken).filter(Boolean);

  const termHits = effective.filter((t) => PROGRAMMING_TERMS.has(t) || ERROR_KEYWORDS.has(t)).length;
  const hasErrorKeyword = tokens.some((t) => ERROR_KEYWORDS.has(t)) || /error|exception/i.test(raw);

  return {
    normalized,
    tokens,
    withoutStopWords,
    lemmatized: effective,
    features: {
      length: tokens.length,
      keywordDensity: tokens.length === 0 ? 0 : Number((termHits / tokens.length).toFixed(3)),
      hasErrorKeyword,
      hasCodeSyntax,
    },
  };
}

/**
 * Sparse TF-IDF Vectorizer (always fit strictly on training data to avoid leakage).
 */
export class TfidfVectorizer {
  public vocabulary = new Map<string, number>();
  public idf: number[] = [];

  fit(documents: string[][]): this {
    this.vocabulary.clear();
    const dfCounts = new Map<string, number>();
    const n = documents.length;

    for (const tokens of documents) {
      const unique = new Set(tokens);
      for (const t of unique) {
        dfCounts.set(t, (dfCounts.get(t) ?? 0) + 1);
      }
    }

    let idx = 0;
    this.idf = [];
    for (const [term, df] of dfCounts.entries()) {
      this.vocabulary.set(term, idx++);
      // Smooth IDF: log((1 + N) / (1 + df)) + 1
      this.idf.push(Math.log((1 + n) / (1 + df)) + 1);
    }
    return this;
  }

  transform(tokens: string[]): Map<number, number> {
    const tf = new Map<number, number>();
    for (const t of tokens) {
      const col = this.vocabulary.get(t);
      if (col === undefined) continue;
      tf.set(col, (tf.get(col) ?? 0) + 1);
    }
    if (tf.size === 0) return tf;

    let normSq = 0;
    const weighted = new Map<number, number>();
    for (const [col, count] of tf.entries()) {
      const val = (1 + Math.log(count)) * this.idf[col];
      weighted.set(col, val);
      normSq += val * val;
    }

    const norm = Math.sqrt(normSq) || 1;
    for (const [col, val] of weighted.entries()) {
      weighted.set(col, val / norm);
    }
    return weighted;
  }

  fitTransform(documents: string[][]): Map<number, number>[] {
    this.fit(documents);
    return documents.map((d) => this.transform(d));
  }
}

export function cosineSimilaritySparse(a: Map<number, number>, b: Map<number, number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  // Iterate over smaller vector for O(min(|a|,|b|))
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [k, v] of small.entries()) {
    const lv = large.get(k);
    if (lv !== undefined) dot += v * lv;
  }
  return dot;
}

export function cosineSimilarityDense(a: number[], b: number[]): number {
  let dot = 0;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    ma += a[i] * a[i];
    mb += b[i] * b[i];
  }
  const denom = Math.sqrt(ma) * Math.sqrt(mb);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * Extract compact numerical engineered features for offline PCA analysis
 * and tree-based classifiers (never forcing PCA onto sparse TF-IDF).
 */
export function extractNumericFeatures(raw: string, nlp: NlpProcessedText): number[] {
  const charLen = Math.min(raw.length / 100, 2);
  const wordLen = Math.min(nlp.features.length / 20, 2);
  const kwDensity = nlp.features.keywordDensity;
  const errFlag = nlp.features.hasErrorKeyword ? 1 : 0;
  const codeFlag = nlp.features.hasCodeSyntax ? 1 : 0;
  const howFlag = /\bhow\b/.test(nlp.normalized) ? 1 : 0;
  const whatFlag = /\bwhat\b|\bexplain\b/.test(nlp.normalized) ? 1 : 0;
  const whyFlag = /\bwhy\b|\bissue\b|\bfix\b/.test(nlp.normalized) ? 1 : 0;
  const diffFlag = /\bdifference\b|\bvs\b|\bcompare\b/.test(nlp.normalized) ? 1 : 0;
  return [charLen, wordLen, kwDensity, errFlag, codeFlag, howFlag, whatFlag, whyFlag, diffFlag];
}

/**
 * Compute 2D PCA via power iteration on the covariance matrix of centered numeric features.
 */
export function computePca2D(matrix: number[][]): {
  coords: [number, number][];
  varianceExplained: [number, number];
} {
  const n = matrix.length;
  const d = matrix[0]?.length ?? 0;
  if (n < 3 || d < 2) {
    return { coords: matrix.map(() => [0, 0]), varianceExplained: [50, 50] };
  }

  // Standardize columns
  const mean = new Array<number>(d).fill(0);
  for (const row of matrix) for (let j = 0; j < d; j++) mean[j] += row[j];
  for (let j = 0; j < d; j++) mean[j] /= n;

  const centered = matrix.map((row) => row.map((v, j) => v - mean[j]));

  // Covariance matrix (d x d)
  const cov: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  for (const row of centered) {
    for (let i = 0; i < d; i++) {
      for (let j = 0; j < d; j++) {
        cov[i][j] += row[i] * row[j];
      }
    }
  }
  let totalVar = 0;
  for (let i = 0; i < d; i++) {
    for (let j = 0; j < d; j++) cov[i][j] /= n - 1;
    totalVar += cov[i][i];
  }

  const powerIter = (mat: number[][], seed: number): { vec: number[]; eig: number } => {
    let v = Array.from({ length: d }, (_, i) => Math.sin((i + 1) * (seed + 1.3)));
    const normalize = (arr: number[]) => {
      const m = Math.sqrt(arr.reduce((s, x) => s + x * x, 0)) || 1;
      return arr.map((x) => x / m);
    };
    v = normalize(v);
    for (let iter = 0; iter < 40; iter++) {
      const next = new Array<number>(d).fill(0);
      for (let i = 0; i < d; i++) {
        for (let j = 0; j < d; j++) next[i] += mat[i][j] * v[j];
      }
      v = normalize(next);
    }
    const mv = mat.map((row) => row.reduce((s, x, j) => s + x * v[j], 0));
    const eig = Math.max(0, v.reduce((s, x, i) => s + x * mv[i], 0));
    return { vec: v, eig };
  };

  const pc1 = powerIter(cov, 1);
  // Deflate covariance matrix for PC2
  const cov2 = cov.map((row, i) =>
    row.map((val, j) => val - pc1.eig * pc1.vec[i] * pc1.vec[j])
  );
  const pc2 = powerIter(cov2, 7);

  const coords: [number, number][] = centered.map((row) => [
    Number(row.reduce((s, x, j) => s + x * pc1.vec[j], 0).toFixed(3)),
    Number(row.reduce((s, x, j) => s + x * pc2.vec[j], 0).toFixed(3)),
  ]);

  const denom = totalVar || 1;
  const v1 = Number(((pc1.eig / denom) * 100).toFixed(1));
  const v2 = Number(((pc2.eig / denom) * 100).toFixed(1));
  return { coords, varianceExplained: [v1, v2] };
}
