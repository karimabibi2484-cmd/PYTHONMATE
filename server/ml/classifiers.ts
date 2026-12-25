import type {
  ClusterSummary,
  FeedbackRecord,
  KBEntry,
  ModelMetricRow,
  PcaPoint,
  PythonCategory,
} from '../../src/types.ts';
import {
  TfidfVectorizer,
  computePca2D,
  cosineSimilaritySparse,
  extractNumericFeatures,
  processNlp,
} from './nlp.ts';

interface LabeledExample {
  text: string;
  tokens: string[];
  numeric: number[];
  label: string;
}

interface TextClassifier {
  name: string;
  fit(X: Map<number, number>[], y: number[], vocabSize: number, numClasses: number): void;
  predict(x: Map<number, number>): number;
  predictProba(x: Map<number, number>): number[];
}

/** Deterministic PRNG (Mulberry32) so splits and forests are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 1. Multinomial Naive Bayes */
class NaiveBayesClassifier implements TextClassifier {
  name = 'Naive Bayes';
  private logPrior: number[] = [];
  private logLikelihood: number[][] = [];
  private defaultLogLik: number[] = [];
  private numClasses = 0;

  fit(X: Map<number, number>[], y: number[], vocabSize: number, numClasses: number): void {
    this.numClasses = numClasses;
    const classDocs = new Array<number>(numClasses).fill(0);
    const classTotalWeight = new Array<number>(numClasses).fill(0);
    const counts: number[][] = Array.from({ length: numClasses }, () =>
      new Array<number>(vocabSize).fill(0)
    );

    for (let i = 0; i < X.length; i++) {
      const c = y[i];
      classDocs[c]++;
      for (const [col, w] of X[i].entries()) {
        counts[c][col] += w;
        classTotalWeight[c] += w;
      }
    }

    const alpha = 0.5;
    const totalDocs = X.length || 1;
    this.logPrior = classDocs.map((cnt) => Math.log((cnt + 1) / (totalDocs + numClasses)));
    this.logLikelihood = Array.from({ length: numClasses }, () => new Array<number>(vocabSize));
    this.defaultLogLik = new Array<number>(numClasses);

    for (let c = 0; c < numClasses; c++) {
      const denom = classTotalWeight[c] + alpha * vocabSize;
      this.defaultLogLik[c] = Math.log(alpha / denom);
      for (let col = 0; col < vocabSize; col++) {
        this.logLikelihood[c][col] = Math.log((counts[c][col] + alpha) / denom);
      }
    }
  }

  predictProba(x: Map<number, number>): number[] {
    const scores = new Array<number>(this.numClasses);
    let maxScore = -Infinity;
    for (let c = 0; c < this.numClasses; c++) {
      let s = this.logPrior[c];
      for (const [col, w] of x.entries()) {
        s += w * (this.logLikelihood[c][col] ?? this.defaultLogLik[c]);
      }
      scores[c] = s;
      if (s > maxScore) maxScore = s;
    }
    const exps = scores.map((s) => Math.exp(s - maxScore));
    const sum = exps.reduce((a, b) => a + b, 0) || 1;
    return exps.map((e) => e / sum);
  }

  predict(x: Map<number, number>): number {
    const p = this.predictProba(x);
    let best = 0;
    for (let i = 1; i < p.length; i++) if (p[i] > p[best]) best = i;
    return best;
  }
}

/** 2. Multinomial Logistic Regression (SGD with L2 regularization) */
class LogisticRegressionClassifier implements TextClassifier {
  name = 'Logistic Regression';
  private weights: number[][] = [];
  private bias: number[] = [];
  private numClasses = 0;

  fit(X: Map<number, number>[], y: number[], vocabSize: number, numClasses: number): void {
    this.numClasses = numClasses;
    this.weights = Array.from({ length: numClasses }, () => new Array<number>(vocabSize).fill(0));
    this.bias = new Array<number>(numClasses).fill(0);

    const epochs = 18;
    const lr = 0.85;
    const reg = 0.002;
    const rand = mulberry32(42);
    const indices = Array.from({ length: X.length }, (_, i) => i);

    for (let ep = 0; ep < epochs; ep++) {
      // Shuffle
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      const stepLr = lr / (1 + ep * 0.08);
      for (const i of indices) {
        const xi = X[i];
        const target = y[i];
        const probs = this.predictProba(xi);
        for (let c = 0; c < numClasses; c++) {
          const grad = probs[c] - (c === target ? 1 : 0);
          if (Math.abs(grad) < 1e-6) continue;
          this.bias[c] -= stepLr * grad;
          for (const [col, v] of xi.entries()) {
            this.weights[c][col] -= stepLr * (grad * v + reg * this.weights[c][col]);
          }
        }
      }
    }
  }

  predictProba(x: Map<number, number>): number[] {
    const logits = new Array<number>(this.numClasses);
    let maxL = -Infinity;
    for (let c = 0; c < this.numClasses; c++) {
      let s = this.bias[c];
      for (const [col, v] of x.entries()) s += this.weights[c][col] * v;
      logits[c] = s;
      if (s > maxL) maxL = s;
    }
    const exps = logits.map((l) => Math.exp(l - maxL));
    const sum = exps.reduce((a, b) => a + b, 0) || 1;
    return exps.map((e) => e / sum);
  }

  predict(x: Map<number, number>): number {
    const p = this.predictProba(x);
    let best = 0;
    for (let i = 1; i < p.length; i++) if (p[i] > p[best]) best = i;
    return best;
  }
}

/** 3. K-Nearest Neighbors (distance-weighted cosine KNN) */
class KnnClassifier implements TextClassifier {
  name = 'K-Nearest Neighbors';
  private X: Map<number, number>[] = [];
  private y: number[] = [];
  private numClasses = 0;
  private k = 5;

  fit(X: Map<number, number>[], y: number[], _vocabSize: number, numClasses: number): void {
    this.X = X;
    this.y = y;
    this.numClasses = numClasses;
  }

  predictProba(x: Map<number, number>): number[] {
    const sims: Array<{ sim: number; label: number }> = [];
    for (let i = 0; i < this.X.length; i++) {
      sims.push({ sim: cosineSimilaritySparse(x, this.X[i]), label: this.y[i] });
    }
    sims.sort((a, b) => b.sim - a.sim);
    const votes = new Array<number>(this.numClasses).fill(0);
    for (const s of sims.slice(0, this.k)) {
      votes[s.label] += Math.max(s.sim, 0.01);
    }
    const total = votes.reduce((a, b) => a + b, 0) || 1;
    return votes.map((v) => v / total);
  }

  predict(x: Map<number, number>): number {
    const p = this.predictProba(x);
    let best = 0;
    for (let i = 1; i < p.length; i++) if (p[i] > p[best]) best = i;
    return best;
  }
}

/** Lightweight binary Decision Tree over discriminative TF-IDF terms */
interface DtNode {
  feature?: number;
  threshold?: number;
  left?: DtNode;
  right?: DtNode;
  probs?: number[];
}

class DecisionTreeClassifier implements TextClassifier {
  name = 'Decision Tree';
  private root: DtNode = { probs: [] };
  private numClasses = 0;

  constructor(private maxDepth = 10, private featureSubset?: number[], private seed = 11) {}

  fit(X: Map<number, number>[], y: number[], vocabSize: number, numClasses: number): void {
    this.numClasses = numClasses;
    const allIdx = Array.from({ length: X.length }, (_, i) => i);
    const candidateFeatures =
      this.featureSubset ?? Array.from({ length: vocabSize }, (_, i) => i);
    this.root = this.build(X, y, allIdx, candidateFeatures, 0);
  }

  private distribution(y: number[], idxs: number[]): number[] {
    const probs = new Array<number>(this.numClasses).fill(0);
    if (idxs.length === 0) return probs;
    for (const i of idxs) probs[y[i]]++;
    for (let c = 0; c < this.numClasses; c++) probs[c] /= idxs.length;
    return probs;
  }

  private gini(y: number[], idxs: number[]): number {
    if (idxs.length === 0) return 0;
    const counts = new Map<number, number>();
    for (const i of idxs) counts.set(y[i], (counts.get(y[i]) ?? 0) + 1);
    let sumSq = 0;
    for (const cnt of counts.values()) {
      const p = cnt / idxs.length;
      sumSq += p * p;
    }
    return 1 - sumSq;
  }

  private build(
    X: Map<number, number>[],
    y: number[],
    idxs: number[],
    features: number[],
    depth: number
  ): DtNode {
    const probs = this.distribution(y, idxs);
    const parentGini = this.gini(y, idxs);
    if (depth >= this.maxDepth || idxs.length <= 3 || parentGini < 0.02) {
      return { probs };
    }

    // Score only features present in current node for speed
    const present = new Set<number>();
    for (const i of idxs) {
      for (const col of X[i].keys()) present.add(col);
    }

    const activeFeats = features.filter((f) => present.has(f));
    const rand = mulberry32(this.seed + depth * 97 + idxs.length);
    // Limit per-split scan for fast training on high-dim text
    const maxScan = Math.min(activeFeats.length, 48);
    const scanned: number[] = [];
    if (activeFeats.length <= maxScan) {
      scanned.push(...activeFeats);
    } else {
      for (let k = 0; k < maxScan; k++) {
        scanned.push(activeFeats[Math.floor(rand() * activeFeats.length)]);
      }
    }

    let bestGain = 0;
    let bestFeat = -1;
    let bestLeft: number[] = [];
    let bestRight: number[] = [];
    const threshold = 0.08;

    for (const f of scanned) {
      const left: number[] = [];
      const right: number[] = [];
      for (const i of idxs) {
        if ((X[i].get(f) ?? 0) >= threshold) right.push(i);
        else left.push(i);
      }
      if (left.length === 0 || right.length === 0) continue;
      const weighted =
        (left.length / idxs.length) * this.gini(y, left) +
        (right.length / idxs.length) * this.gini(y, right);
      const gain = parentGini - weighted;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeat = f;
        bestLeft = left;
        bestRight = right;
      }
    }

    if (bestFeat === -1 || bestGain < 0.005) return { probs };
    return {
      feature: bestFeat,
      threshold,
      left: this.build(X, y, bestLeft, features, depth + 1),
      right: this.build(X, y, bestRight, features, depth + 1),
    };
  }

  predictProba(x: Map<number, number>): number[] {
    let node = this.root;
    while (node.feature !== undefined && node.left && node.right) {
      node = (x.get(node.feature) ?? 0) >= (node.threshold ?? 0.08) ? node.right : node.left;
    }
    return node.probs ?? new Array<number>(this.numClasses).fill(0);
  }

  predict(x: Map<number, number>): number {
    const p = this.predictProba(x);
    let best = 0;
    for (let i = 1; i < p.length; i++) if (p[i] > p[best]) best = i;
    return best;
  }
}

/** 5. Random Forest (bagged ensemble of Decision Trees) */
class RandomForestClassifier implements TextClassifier {
  name = 'Random Forest';
  private trees: DecisionTreeClassifier[] = [];
  private numClasses = 0;

  constructor(private numTrees = 11) {}

  fit(X: Map<number, number>[], y: number[], vocabSize: number, numClasses: number): void {
    this.numClasses = numClasses;
    this.trees = [];
    const rand = mulberry32(1337);
    const featSampleSize = Math.max(20, Math.floor(vocabSize * 0.45));

    for (let t = 0; t < this.numTrees; t++) {
      // Bootstrap sample rows
      const bootX: Map<number, number>[] = [];
      const bootY: number[] = [];
      for (let i = 0; i < X.length; i++) {
        const idx = Math.floor(rand() * X.length);
        bootX.push(X[idx]);
        bootY.push(y[idx]);
      }
      // Random feature subset
      const featSet = new Set<number>();
      while (featSet.size < Math.min(featSampleSize, vocabSize)) {
        featSet.add(Math.floor(rand() * vocabSize));
      }
      const tree = new DecisionTreeClassifier(12, Array.from(featSet), 100 + t * 31);
      tree.fit(bootX, bootY, vocabSize, numClasses);
      this.trees.push(tree);
    }
  }

  predictProba(x: Map<number, number>): number[] {
    const agg = new Array<number>(this.numClasses).fill(0);
    for (const tree of this.trees) {
      const p = tree.predictProba(x);
      for (let c = 0; c < this.numClasses; c++) agg[c] += p[c];
    }
    const n = this.trees.length || 1;
    return agg.map((v) => v / n);
  }

  predict(x: Map<number, number>): number {
    const p = this.predictProba(x);
    let best = 0;
    for (let i = 1; i < p.length; i++) if (p[i] > p[best]) best = i;
    return best;
  }
}

/**
 * Stratified 80/20 Train-Test Split preserving class ratios.
 */
function stratifiedSplit(examples: LabeledExample[], testRatio = 0.2, seed = 2026) {
  const byLabel = new Map<string, LabeledExample[]>();
  for (const ex of examples) {
    const list = byLabel.get(ex.label) ?? [];
    list.push(ex);
    byLabel.set(ex.label, list);
  }
  const rand = mulberry32(seed);
  const train: LabeledExample[] = [];
  const test: LabeledExample[] = [];

  for (const list of byLabel.values()) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    const nTest = Math.max(1, Math.round(copy.length * testRatio));
    test.push(...copy.slice(0, nTest));
    train.push(...copy.slice(nTest));
  }
  return { train, test };
}

function createStratifiedFolds(examples: LabeledExample[], k = 5, seed = 99): LabeledExample[][] {
  const folds: LabeledExample[][] = Array.from({ length: k }, () => []);
  const byLabel = new Map<string, LabeledExample[]>();
  for (const ex of examples) {
    const list = byLabel.get(ex.label) ?? [];
    list.push(ex);
    byLabel.set(ex.label, list);
  }
  const rand = mulberry32(seed);
  let cursor = 0;
  for (const list of byLabel.values()) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    for (const item of copy) {
      folds[cursor % k].push(item);
      cursor++;
    }
  }
  return folds;
}

function computeClassificationMetrics(yTrue: number[], yPred: number[], numClasses: number) {
  let correct = 0;
  const cm: number[][] = Array.from({ length: numClasses }, () =>
    new Array<number>(numClasses).fill(0)
  );
  for (let i = 0; i < yTrue.length; i++) {
    if (yTrue[i] === yPred[i]) correct++;
    cm[yTrue[i]][yPred[i]]++;
  }
  const accuracy = yTrue.length === 0 ? 0 : correct / yTrue.length;

  let precisionSum = 0;
  let recallSum = 0;
  let f1Sum = 0;
  let active = 0;

  for (let c = 0; c < numClasses; c++) {
    const tp = cm[c][c];
    const rowSum = cm[c].reduce((a, b) => a + b, 0);
    let colSum = 0;
    for (let r = 0; r < numClasses; r++) colSum += cm[r][c];
    if (rowSum === 0 && colSum === 0) continue;
    active++;
    const p = colSum === 0 ? 0 : tp / colSum;
    const r = rowSum === 0 ? 0 : tp / rowSum;
    const f1 = p + r === 0 ? 0 : (2 * p * r) / (p + r);
    precisionSum += p;
    recallSum += r;
    f1Sum += f1;
  }

  return {
    accuracy,
    precision: active === 0 ? 0 : precisionSum / active,
    recall: active === 0 ? 0 : recallSum / active,
    f1Score: active === 0 ? 0 : f1Sum / active,
    confusionMatrix: cm,
  };
}

/**
 * Unsupervised K-Means Clustering (k=6) over KB questions using cosine distance.
 */
function runKMeansClustering(kb: KBEntry[], k = 6): {
  clusters: ClusterSummary[];
  assignments: number[];
} {
  const vecsTokens = kb.map((e) =>
    processNlp(`${e.question} ${e.keywords.join(' ')} ${e.category}`).lemmatized
  );
  const vectorizer = new TfidfVectorizer();
  const X = vectorizer.fitTransform(vecsTokens);
  const vocabSize = vectorizer.vocabulary.size;
  const rand = mulberry32(2025);

  // Pick diverse initial centroids (k-means++ style spread)
  const centroidIdxs: number[] = [Math.floor(rand() * kb.length)];
  while (centroidIdxs.length < k) {
    let bestIdx = 0;
    let bestMinDist = -1;
    for (let i = 0; i < kb.length; i++) {
      if (centroidIdxs.includes(i)) continue;
      let minDist = Infinity;
      for (const ci of centroidIdxs) {
        const d = 1 - cosineSimilaritySparse(X[i], X[ci]);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestIdx = i;
      }
    }
    centroidIdxs.push(bestIdx);
  }

  let centroids: number[][] = centroidIdxs.map((ci) => {
    const arr = new Array<number>(vocabSize).fill(0);
    for (const [col, v] of X[ci].entries()) arr[col] = v;
    return arr;
  });

  const assignments = new Array<number>(kb.length).fill(0);

  for (let iter = 0; iter < 15; iter++) {
    let changed = false;
    for (let i = 0; i < kb.length; i++) {
      let bestC = 0;
      let bestSim = -1;
      for (let c = 0; c < k; c++) {
        let dot = 0;
        for (const [col, v] of X[i].entries()) dot += v * centroids[c][col];
        if (dot > bestSim) {
          bestSim = dot;
          bestC = c;
        }
      }
      if (assignments[i] !== bestC) {
        assignments[i] = bestC;
        changed = true;
      }
    }
    if (!changed) break;

    const newCentroids: number[][] = Array.from({ length: k }, () =>
      new Array<number>(vocabSize).fill(0)
    );
    const counts = new Array<number>(k).fill(0);
    for (let i = 0; i < kb.length; i++) {
      const c = assignments[i];
      counts[c]++;
      for (const [col, v] of X[i].entries()) newCentroids[c][col] += v;
    }
    for (let c = 0; c < k; c++) {
      let normSq = 0;
      for (let col = 0; col < vocabSize; col++) {
        if (counts[c] > 0) newCentroids[c][col] /= counts[c];
        normSq += newCentroids[c][col] ** 2;
      }
      const norm = Math.sqrt(normSq) || 1;
      for (let col = 0; col < vocabSize; col++) newCentroids[c][col] /= norm;
    }
    centroids = newCentroids;
  }

  const invVocab = new Array<string>(vocabSize);
  for (const [term, idx] of vectorizer.vocabulary.entries()) invVocab[idx] = term;

  const clusterLabelsMap = [
    'Basics & Fundamentals',
    'Collections & Data Structures',
    'Functions & Control Flow',
    'OOP & Architecture',
    'Debugging & Errors',
    'Libraries & Advanced Python',
  ];

  const clusters: ClusterSummary[] = [];
  for (let c = 0; c < k; c++) {
    const memberIdxs = assignments
      .map((a, idx) => (a === c ? idx : -1))
      .filter((idx) => idx >= 0);

    // Rank centroid dimensions for top keywords
    const dims = centroids[c]
      .map((weight, col) => ({ weight, term: invVocab[col] }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 6)
      .map((d) => d.term);

    const catCounts = new Map<string, number>();
    for (const idx of memberIdxs) {
      const cat = kb[idx].category;
      catCounts.set(cat, (catCounts.get(cat) ?? 0) + 1);
    }
    const categories = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([cat]) => cat);

    // Human-friendly cluster name anchored by dominant category
    const lead = categories[0] ?? clusterLabelsMap[c % clusterLabelsMap.length];
    clusters.push({
      id: c,
      label: `${lead} Cluster`,
      size: memberIdxs.length,
      topKeywords: dims,
      sampleQuestions: memberIdxs.slice(0, 3).map((idx) => kb[idx].question),
      categories,
    });
  }

  return { clusters, assignments };
}

/**
 * Group the 21 fine-grained categories into 8 macro intent labels for
 * robust supervised classification and a crisp readable 8x8 confusion matrix.
 */
export function mapToMacroIntent(category: PythonCategory): string {
  switch (category) {
    case 'Basic Python':
    case 'Python Installation':
    case 'Variables and Data Types':
    case 'Operators':
      return 'Basics & Types';
    case 'Conditional Statements':
    case 'Loops':
      return 'Control Flow';
    case 'Functions':
      return 'Functions';
    case 'Lists':
    case 'Tuples':
    case 'Dictionaries':
    case 'Sets':
      return 'Collections';
    case 'Strings':
    case 'File Handling':
      return 'Strings & Files';
    case 'Object-Oriented Programming':
      return 'OOP';
    case 'Debugging':
    case 'Exception Handling':
      return 'Errors & Debug';
    case 'Modules and Packages':
    case 'Libraries':
    case 'Data Structures':
    case 'Algorithms':
    case 'Advanced Python':
      return 'DSA & Advanced';
  }
}

export class PythonMateMlEngine {
  public version = 1;
  public trainedAt = new Date().toISOString();
  public labels: string[] = [];
  public modelMetrics: ModelMetricRow[] = [];
  public confusionMatrix: number[][] = [];
  public activeModelName = 'Naive Bayes';
  public clusters: ClusterSummary[] = [];
  public pcaPoints: PcaPoint[] = [];
  public pcaVarianceExplained: [number, number] = [0, 0];
  public datasetSize = 0;
  public trainSize = 0;
  public testSize = 0;

  private activeVectorizer = new TfidfVectorizer();
  private activeModel: TextClassifier = new NaiveBayesClassifier();
  private fineVectorizer = new TfidfVectorizer();
  private fineLabels: PythonCategory[] = [];
  private fineClassifier = new NaiveBayesClassifier();

  trainAll(kb: KBEntry[], approvedFeedback: FeedbackRecord[] = []): void {
    // 1. Data preparation & deduplication
    const seenTexts = new Set<string>();
    const examples: LabeledExample[] = [];
    const fineExamples: Array<{ tokens: string[]; label: PythonCategory }> = [];

    const addSample = (text: string, category: PythonCategory) => {
      const nlp = processNlp(text);
      const dedupeKey = nlp.normalized;
      if (!dedupeKey || seenTexts.has(dedupeKey)) return;
      seenTexts.add(dedupeKey);
      examples.push({
        text,
        tokens: nlp.lemmatized,
        numeric: extractNumericFeatures(text, nlp),
        label: mapToMacroIntent(category),
      });
      fineExamples.push({ tokens: nlp.lemmatized, label: category });
    };

    for (const entry of kb) {
      addSample(entry.question, entry.category);
      for (const alt of entry.alternativePatterns) {
        addSample(`${alt} ${entry.keywords.slice(0, 2).join(' ')}`, entry.category);
      }
      addSample(`${entry.question} ${entry.keywords.join(' ')}`, entry.category);
    }

    // Incorporate validated feedback rows during retraining
    for (const fb of approvedFeedback) {
      if (fb.suggestedCategory) {
        addSample(fb.query, fb.suggestedCategory);
      }
    }

    this.datasetSize = examples.length;
    this.labels = Array.from(new Set(examples.map((e) => e.label))).sort();
    const labelToIdx = new Map(this.labels.map((l, i) => [l, i]));

    // 2. Stratified 80/20 Train-Test Split
    const { train, test } = stratifiedSplit(examples, 0.2, 2026);
    this.trainSize = train.length;
    this.testSize = test.length;

    // Fit vectorizer ONLY on training split (zero data leakage)
    const splitVec = new TfidfVectorizer();
    const XTrain = splitVec.fitTransform(train.map((e) => e.tokens));
    const yTrain = train.map((e) => labelToIdx.get(e.label)!);
    const XTest = test.map((e) => splitVec.transform(e.tokens));
    const yTest = test.map((e) => labelToIdx.get(e.label)!);

    const builders: Array<() => TextClassifier> = [
      () => new NaiveBayesClassifier(),
      () => new LogisticRegressionClassifier(),
      () => new KnnClassifier(),
      () => new DecisionTreeClassifier(10),
      () => new RandomForestClassifier(9),
    ];

    const folds = createStratifiedFolds(examples, 5, 99);
    const results: Array<{
      row: ModelMetricRow;
      cm: number[][];
    }> = [];

    for (const make of builders) {
      // 5-fold stratified CV with vectorizer fit inside EACH fold
      const cvScores: number[] = [];
      for (let f = 0; f < folds.length; f++) {
        const valFold = folds[f];
        const trFold = folds.filter((_, idx) => idx !== f).flat();
        const foldVec = new TfidfVectorizer();
        const fxTr = foldVec.fitTransform(trFold.map((e) => e.tokens));
        const fyTr = trFold.map((e) => labelToIdx.get(e.label)!);
        const fxVal = valFold.map((e) => foldVec.transform(e.tokens));
        const fyVal = valFold.map((e) => labelToIdx.get(e.label)!);

        const clf = make();
        clf.fit(fxTr, fyTr, foldVec.vocabulary.size, this.labels.length);
        let hits = 0;
        for (let i = 0; i < fxVal.length; i++) {
          if (clf.predict(fxVal[i]) === fyVal[i]) hits++;
        }
        cvScores.push(hits / (fxVal.length || 1));
      }

      const cvMean = cvScores.reduce((a, b) => a + b, 0) / cvScores.length;
      const cvStd = Math.sqrt(
        cvScores.reduce((a, b) => a + (b - cvMean) ** 2, 0) / cvScores.length
      );

      // Held-out 20% test evaluation
      const t0 = performance.now();
      const testClf = make();
      testClf.fit(XTrain, yTrain, splitVec.vocabulary.size, this.labels.length);
      const trainTimeMs = Number((performance.now() - t0).toFixed(1));
      const yPred = XTest.map((x) => testClf.predict(x));
      const metrics = computeClassificationMetrics(yTest, yPred, this.labels.length);

      results.push({
        row: {
          name: testClf.name,
          trainTimeMs,
          cvAccuracyMean: Number((cvMean * 100).toFixed(1)),
          cvAccuracyStd: Number((cvStd * 100).toFixed(1)),
          testAccuracy: Number((metrics.accuracy * 100).toFixed(1)),
          precision: Number((metrics.precision * 100).toFixed(1)),
          recall: Number((metrics.recall * 100).toFixed(1)),
          f1Score: Number((metrics.f1Score * 100).toFixed(1)),
          isSelected: false,
        },
        cm: metrics.confusionMatrix,
      });
    }

    // Select lightweight top-performing model (preferring Naive Bayes / Logistic Regression on ties)
    results.sort((a, b) => b.row.f1Score - a.row.f1Score || b.row.cvAccuracyMean - a.row.cvAccuracyMean);
    const preferred =
      results.find((r) =>
        ['Naive Bayes', 'Logistic Regression'].includes(r.row.name) &&
        r.row.f1Score >= results[0].row.f1Score - 2.5
      ) ?? results[0];
    preferred.row.isSelected = true;

    this.activeModelName = preferred.row.name;
    this.confusionMatrix = preferred.cm;
    this.modelMetrics = results.map((r) => r.row);

    // Refit selected lightweight model on full prepared dataset for live inference
    this.activeVectorizer = new TfidfVectorizer();
    const XFull = this.activeVectorizer.fitTransform(examples.map((e) => e.tokens));
    const yFull = examples.map((e) => labelToIdx.get(e.label)!);
    this.activeModel =
      this.activeModelName === 'Logistic Regression'
        ? new LogisticRegressionClassifier()
        : new NaiveBayesClassifier();
    this.activeModel.fit(XFull, yFull, this.activeVectorizer.vocabulary.size, this.labels.length);

    // Also train fine-grained 21-category Naive Bayes helper for retrieval boosting
    this.fineLabels = Array.from(new Set(fineExamples.map((e) => e.label))).sort();
    const fineMap = new Map(this.fineLabels.map((l, i) => [l, i]));
    this.fineVectorizer = new TfidfVectorizer();
    const fX = this.fineVectorizer.fitTransform(fineExamples.map((e) => e.tokens));
    const fY = fineExamples.map((e) => fineMap.get(e.label)!);
    this.fineClassifier = new NaiveBayesClassifier();
    this.fineClassifier.fit(fX, fY, this.fineVectorizer.vocabulary.size, this.fineLabels.length);

    // 3. Unsupervised K-Means Clustering (k=6) over KB entries
    const { clusters, assignments } = runKMeansClustering(kb, 6);
    this.clusters = clusters;

    // 4. Offline PCA 2D on numerical engineered features for dashboard visualization
    const numericMatrix = kb.map((e) =>
      extractNumericFeatures(e.question, processNlp(`${e.question} ${e.keywords.join(' ')}`))
    );
    const pca = computePca2D(numericMatrix);
    this.pcaVarianceExplained = pca.varianceExplained;
    this.pcaPoints = kb.map((e, i) => ({
      x: pca.coords[i][0],
      y: pca.coords[i][1],
      clusterId: assignments[i],
      category: e.category,
      question: e.question,
    }));

    this.trainedAt = new Date().toISOString();
  }

  predictCategory(tokens: string[]): {
    category: PythonCategory;
    macroIntent: string;
    confidence: number;
  } {
    const fineVec = this.fineVectorizer.transform(tokens);
    const fineProbs = this.fineClassifier.predictProba(fineVec);
    let bestFine = 0;
    for (let i = 1; i < fineProbs.length; i++) {
      if (fineProbs[i] > fineProbs[bestFine]) bestFine = i;
    }

    const macroVec = this.activeVectorizer.transform(tokens);
    const macroProbs = this.activeModel.predictProba(macroVec);
    let bestMacro = 0;
    for (let i = 1; i < macroProbs.length; i++) {
      if (macroProbs[i] > macroProbs[bestMacro]) bestMacro = i;
    }

    return {
      category: this.fineLabels[bestFine] ?? 'Basic Python',
      macroIntent: this.labels[bestMacro] ?? 'Basics & Types',
      confidence: Number((macroProbs[bestMacro] ?? 0).toFixed(3)),
    };
  }
}
