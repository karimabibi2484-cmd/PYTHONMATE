import type {
  AutocompleteSuggestion,
  KBEntry,
  PipelineTrace,
  PythonCategory,
  RankedMatch,
} from '../../src/types.ts';
import {
  AutocompleteTrie,
  InvertedIndex,
  LRUCache,
  MaxHeapPriorityQueue,
  TopicGraph,
  binarySearchSorted,
  buildPythonTopicGraph,
} from '../algorithms/dsa.ts';
import { PYTHON_KEYWORDS_DICTIONARY } from '../data/knowledgeBase.ts';
import { PythonMateMlEngine } from '../ml/classifiers.ts';
import { TfidfVectorizer, cosineSimilaritySparse, processNlp } from '../ml/nlp.ts';

export interface RetrievalOutput {
  primaryMatch: KBEntry | null;
  rankedMatches: RankedMatch[];
  relatedConcepts: string[];
  pipeline: PipelineTrace;
  confidenceScore: number;
}

export class HybridRetrievalEngine {
  private byId = new Map<string, KBEntry>();
  private byNormalizedQuestion = new Map<string, KBEntry>();
  private sortedById: KBEntry[] = [];
  private invertedIndex = new InvertedIndex();
  private trie = new AutocompleteTrie();
  private tfidf = new TfidfVectorizer();
  private docVectors = new Map<string, Map<number, number>>();
  private docTokens = new Map<string, Set<string>>();
  private lruCache = new LRUCache<string, RetrievalOutput>(150);
  public topicGraph: TopicGraph;
  public mlEngine = new PythonMateMlEngine();

  constructor(private kb: KBEntry[]) {
    this.topicGraph = buildPythonTopicGraph(new Map());
    this.rebuild(kb, []);
  }

  rebuild(kb: KBEntry[], approvedFeedback: Parameters<PythonMateMlEngine['trainAll']>[1] = []): void {
    this.kb = kb;
    this.byId.clear();
    this.byNormalizedQuestion.clear();
    this.invertedIndex = new InvertedIndex();
    this.trie = new AutocompleteTrie();
    this.docVectors.clear();
    this.docTokens.clear();
    this.lruCache.clear();

    const categoryCounts = new Map<string, number>();
    const corpusTokens: string[][] = [];

    for (const entry of kb) {
      this.byId.set(entry.id, entry);
      categoryCounts.set(entry.category, (categoryCounts.get(entry.category) ?? 0) + 1);

      const qNlp = processNlp(entry.question);
      this.byNormalizedQuestion.set(qNlp.normalized, entry);
      for (const alt of entry.alternativePatterns) {
        const aNlp = processNlp(alt);
        if (aNlp.normalized) this.byNormalizedQuestion.set(aNlp.normalized, entry);
      }

      // Weighted document text for TF-IDF (boost question + keywords + category)
      const docText = `${entry.question} ${entry.question} ${entry.alternativePatterns.join(' ')} ${entry.keywords.join(' ')} ${entry.keywords.join(' ')} ${entry.category}`;
      const tokens = processNlp(docText).lemmatized;
      corpusTokens.push(tokens);
      this.docTokens.set(entry.id, new Set(tokens));
      this.invertedIndex.add(entry.id, tokens);

      // Trie autocomplete entries
      this.trie.insert(entry.question, {
        term: entry.question,
        kind: 'question',
        category: entry.category,
        entryId: entry.id,
      });
      for (const kw of entry.keywords.slice(0, 4)) {
        if (kw.length >= 2) {
          this.trie.insert(kw, {
            term: kw,
            kind: 'topic',
            category: entry.category,
            entryId: entry.id,
          });
        }
      }
    }

    for (const kw of PYTHON_KEYWORDS_DICTIONARY) {
      this.trie.insert(kw, { term: kw, kind: 'keyword' });
    }

    this.sortedById = [...kb].sort((a, b) => a.id.localeCompare(b.id));
    this.tfidf = new TfidfVectorizer();
    const vectors = this.tfidf.fitTransform(corpusTokens);
    kb.forEach((entry, i) => {
      this.docVectors.set(entry.id, vectors[i]);
    });

    this.topicGraph = buildPythonTopicGraph(categoryCounts);
    this.mlEngine.trainAll(kb, approvedFeedback);
  }

  getById(id: string): KBEntry | null {
    return this.byId.get(id) ?? binarySearchSorted(this.sortedById, id, (e) => e.id);
  }

  autocomplete(prefix: string, limit = 8): AutocompleteSuggestion[] {
    return this.trie.searchPrefix(prefix, limit);
  }

  cacheStats() {
    return this.lruCache.stats();
  }

  search(
    rawQuery: string,
    confidenceThreshold = 0.28,
    previousContext?: { lastCategory?: string; lastQuestion?: string }
  ): RetrievalOutput {
    const start = performance.now();
    const cacheKey = `${rawQuery.trim().toLowerCase()}|${confidenceThreshold}|${previousContext?.lastCategory ?? ''}`;
    const cached = this.lruCache.get(cacheKey);
    if (cached) {
      return {
        ...cached,
        pipeline: {
          ...cached.pipeline,
          cacheHit: true,
          latencyMs: Number((performance.now() - start).toFixed(2)),
        },
      };
    }

    // Multi-turn follow-up resolution for short contextual queries
    let effectiveQuery = rawQuery.trim();
    let followUpResolvedFrom: string | undefined;
    const isShortFollowUp =
      effectiveQuery.split(/\s+/).length <= 5 &&
      /\b(it|its|that|those|them|more|another|example|mistake|complexity|difference|why|how else|instead)\b/i.test(
        effectiveQuery
      );

    if (isShortFollowUp && previousContext?.lastCategory) {
      effectiveQuery = `${effectiveQuery} ${previousContext.lastCategory}`;
      followUpResolvedFrom = previousContext.lastCategory;
    }

    const nlp = processNlp(effectiveQuery);
    const exactEntry = this.byNormalizedQuestion.get(nlp.normalized) ?? null;

    // ML Question Classification (selected lightweight model + fine 21-category helper)
    const prediction = this.mlEngine.predictCategory(nlp.lemmatized);

    // Inverted Index candidate retrieval
    const candidateHits = this.invertedIndex.query(nlp.lemmatized);
    const candidateIds =
      candidateHits.size > 0
        ? Array.from(candidateHits.keys())
        : this.kb.map((e) => e.id);

    const queryVec = this.tfidf.transform(nlp.lemmatized);
    const queryTokenSet = new Set(nlp.lemmatized);
    const heap = new MaxHeapPriorityQueue<RankedMatch>();

    for (const id of candidateIds) {
      const entry = this.byId.get(id);
      if (!entry) continue;
      const docVec = this.docVectors.get(id)!;
      const tfidfScore = cosineSimilaritySparse(queryVec, docVec);

      const entryDocTokens = this.docTokens.get(id)!;
      let overlap = 0;
      for (const t of queryTokenSet) {
        if (entryDocTokens.has(t)) overlap++;
      }
      const keywordScore = queryTokenSet.size === 0 ? 0 : overlap / queryTokenSet.size;

      let exactScore = 0;
      if (exactEntry && exactEntry.id === entry.id) exactScore = 1.0;
      else if (entry.question.toLowerCase().includes(nlp.normalized) && nlp.normalized.length >= 4) {
        exactScore = 0.72;
      } else if (
        entry.alternativePatterns.some(
          (p) => nlp.normalized.includes(p.toLowerCase()) || p.toLowerCase().includes(nlp.normalized)
        ) &&
        nlp.normalized.length >= 5
      ) {
        exactScore = 0.65;
      }

      // Direct error-type boost when user mentions a specific Python exception
      const errorMatch =
        /error\b/i.test(rawQuery) &&
        entry.keywords.some((k) => rawQuery.toLowerCase().includes(k.toLowerCase()) && k.includes('error'));

      const categoryBoost = entry.category === prediction.category ? 0.14 : 0;
      const composite = Math.min(
        1,
        exactScore * 0.45 +
          tfidfScore * 0.42 +
          keywordScore * 0.24 +
          categoryBoost +
          (errorMatch ? 0.22 : 0)
      );

      heap.push({
        id: entry.id,
        question: entry.question,
        category: entry.category,
        difficultyLevel: entry.difficultyLevel,
        score: Number(composite.toFixed(3)),
        exactScore: Number(exactScore.toFixed(3)),
        tfidfScore: Number(tfidfScore.toFixed(3)),
        keywordScore: Number(keywordScore.toFixed(3)),
        categoryBoost: Number(categoryBoost.toFixed(3)),
        sourceTitle: entry.sourceTitle,
        sourceUrl: entry.sourceUrl,
      });
    }

    const rankedMatches = heap.topK(5);
    const bestScore = rankedMatches[0]?.score ?? 0;
    const isLowConfidence = bestScore < confidenceThreshold;
    const primaryMatch = isLowConfidence ? null : this.byId.get(rankedMatches[0].id) ?? null;

    // Combine explicit entry relatedTopics + Graph BFS concepts
    const relatedSet = new Set<string>();
    if (primaryMatch) {
      for (const r of primaryMatch.relatedTopics) relatedSet.add(r);
      for (const r of this.topicGraph.getRelatedBFS(primaryMatch.category, 4)) {
        relatedSet.add(r);
      }
    } else {
      for (const r of this.topicGraph.getRelatedBFS(prediction.category, 4)) {
        relatedSet.add(r);
      }
    }

    const output: RetrievalOutput = {
      primaryMatch,
      rankedMatches,
      relatedConcepts: Array.from(relatedSet).slice(0, 6),
      confidenceScore: bestScore,
      pipeline: {
        rawQuery,
        normalized: nlp.normalized,
        tokens: nlp.tokens,
        withoutStopWords: nlp.withoutStopWords,
        lemmatized: nlp.lemmatized,
        predictedCategory: (primaryMatch?.category ?? prediction.category) as PythonCategory,
        predictedConfidence: prediction.confidence,
        activeModelName: this.mlEngine.activeModelName,
        exactMatchHit: Boolean(exactEntry),
        cacheHit: false,
        invertedIndexCandidates: candidateHits.size,
        latencyMs: Number((performance.now() - start).toFixed(2)),
        confidenceThreshold,
        isLowConfidence,
        followUpResolvedFrom,
        features: nlp.features,
      },
    };

    this.lruCache.set(cacheKey, output);
    return output;
  }
}
