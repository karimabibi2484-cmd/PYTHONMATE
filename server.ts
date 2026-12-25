import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { ALL_CATEGORIES, KNOWLEDGE_BASE } from './server/data/knowledgeBase.ts';
import { PythonMateStore } from './server/db/store.ts';
import { HybridRetrievalEngine } from './server/retrieval/engine.ts';
import { analyzePythonCode } from './server/services/debugger.ts';
import { explainPythonCode } from './server/services/explainer.ts';
import {
  fetchPyPiPackage,
  isGeminiConfigured,
  lookupOfficialDocs,
  searchStackExchange,
  synthesizeWithTutorModel,
} from './server/services/externalApis.ts';
import type {
  ChatResponsePayload,
  ExplanationMode,
  FeedbackType,
  PythonCategory,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT ?? 3000);
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

// Lightweight in-memory per-IP rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  const ip = req.ip || 'local';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  bucket.count++;
  if (bucket.count > 120) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }
  next();
});

// Initialize store & train NLP/ML/DSA retrieval engine at boot
const store = new PythonMateStore();
const retrieval = new HybridRetrievalEngine(KNOWLEDGE_BASE);
if (store.getApprovedFeedback().length > 0) {
  retrieval.rebuild(KNOWLEDGE_BASE, store.getApprovedFeedback());
}

const topMetric = retrieval.mlEngine.modelMetrics.find((m) => m.isSelected);
store.saveMlModelInfo({
  version: retrieval.mlEngine.version,
  activeModel: retrieval.mlEngine.activeModelName,
  trainedAt: retrieval.mlEngine.trainedAt,
  datasetSize: retrieval.mlEngine.datasetSize,
  f1Score: topMetric?.f1Score ?? 0,
});

// ---------------- API ROUTES ----------------

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    knowledgeBaseCount: KNOWLEDGE_BASE.length,
    categoriesCount: ALL_CATEGORIES.length,
    activeModel: retrieval.mlEngine.activeModelName,
    cacheStats: retrieval.cacheStats(),
    geminiAvailable: isGeminiConfigured(),
  });
});

app.get('/api/search', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const autocomplete = req.query.autocomplete === 'true';

  if (autocomplete) {
    const suggestions = retrieval.autocomplete(q, 8);
    res.json({ query: q, suggestions });
    return;
  }

  if (!q) {
    res.json({ query: '', results: [], recentSearches: store.getRecentSearches(8) });
    return;
  }

  const out = retrieval.search(q, 0.15);
  res.json({
    query: q,
    results: out.rankedMatches,
    pipeline: out.pipeline,
  });
});

app.post('/api/chat/ask', async (req, res) => {
  try {
    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const mode: ExplanationMode = req.body?.mode === 'advanced' ? 'advanced' : 'beginner';
    const conversationId =
      typeof req.body?.conversationId === 'string' && req.body.conversationId.trim()
        ? req.body.conversationId.trim().slice(0, 80)
        : `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const threshold = Math.min(
      0.75,
      Math.max(0.1, Number(req.body?.confidenceThreshold ?? 0.28) || 0.28)
    );
    const useExternalApis = req.body?.useExternalApis !== false;
    const useDeepSynthesis = Boolean(req.body?.useDeepSynthesis);
    const previousContext =
      req.body?.previousContext && typeof req.body.previousContext === 'object'
        ? {
            lastCategory:
              typeof req.body.previousContext.lastCategory === 'string'
                ? req.body.previousContext.lastCategory
                : undefined,
            lastQuestion:
              typeof req.body.previousContext.lastQuestion === 'string'
                ? req.body.previousContext.lastQuestion
                : undefined,
          }
        : undefined;

    if (!rawQuestion || rawQuestion.length > 2000) {
      res.status(400).json({ error: 'Please enter a Python question between 1 and 2,000 characters.' });
      return;
    }

    const result = retrieval.search(rawQuestion, threshold, previousContext);
    const externalReferences = lookupOfficialDocs(
      `${rawQuestion} ${result.primaryMatch?.category ?? ''}`
    );

    // Fetch Stack Exchange references when local confidence is low or user wants live refs
    if (useExternalApis && (result.pipeline.isLowConfidence || req.body?.fetchLiveRefs)) {
      const seRefs = await searchStackExchange(rawQuestion);
      externalReferences.push(...seRefs);
    }

    // Optional PyPI quick card if query asks about installing/info for a package
    const pkgMatch = rawQuestion.match(/(?:about|install|version of|package|library)\s+([a-zA-Z0-9_-]{2,30})/i);
    if (useExternalApis && pkgMatch) {
      const candidate = pkgMatch[1].toLowerCase();
      if (!['python', 'module', 'package', 'library', 'virtual', 'environment', 'code'].includes(candidate)) {
        const pypi = await fetchPyPiPackage(candidate);
        if (pypi) {
          externalReferences.push({
            source: 'PyPI',
            title: `${pypi.name} ${pypi.version}`,
            summary: pypi.summary,
            url: pypi.projectUrl,
            version: pypi.version,
          });
        }
      }
    }

    // Optional server-side Gemini synthesis when explicitly enabled OR low-confidence fallback
    let synthesizedAnswer: string | undefined;
    let responseSource: ChatResponsePayload['responseSource'] = result.primaryMatch
      ? result.pipeline.isLowConfidence
        ? 'Low Confidence – Clarification Requested'
        : externalReferences.some((r) => r.source === 'Stack Exchange')
          ? 'Hybrid KB + Official Docs'
          : 'Local Knowledge Base'
      : 'Low Confidence – Clarification Requested';

    if ((useDeepSynthesis || result.pipeline.isLowConfidence) && isGeminiConfigured()) {
      const systemInstruction =
        mode === 'beginner'
          ? 'You are PYTHONMATE, a friendly Python tutor. Explain in simple English with a quick analogy, a minimal Python code snippet, expected output, and 2 concise bullet points. Keep answers accurate and compact.'
          : 'You are PYTHONMATE, a senior Python engineer tutor. Provide technical internals, Big-O complexity where relevant, clean idiomatic Python 3 code, and best practices. Be accurate and concise.';
      const prompt = result.primaryMatch
        ? `User question: ${rawQuestion}\nReference KB topic: ${result.primaryMatch.question}\nProvide a tailored explanation for this exact question.`
        : `User question: ${rawQuestion}\nAnswer clearly if it is Python-related. If ambiguous or non-Python, politely ask for clarification instead of guessing.`;
      const aiText = await synthesizeWithTutorModel(prompt, systemInstruction);
      if (aiText) {
        synthesizedAnswer = aiText;
        responseSource = 'Deep Tutor Synthesis';
      }
    }

    const now = new Date().toISOString();
    const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const payload: ChatResponsePayload = {
      messageId,
      conversationId,
      query: rawQuestion,
      mode,
      primaryMatch: result.primaryMatch,
      synthesizedAnswer,
      responseSource,
      confidenceScore: result.confidenceScore,
      rankedMatches: result.rankedMatches,
      relatedConcepts: result.relatedConcepts,
      externalReferences,
      pipeline: result.pipeline,
      timestamp: now,
    };

    // Persist conversation, messages, and search history
    store.addMessage({
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      conversationId,
      role: 'user',
      content: rawQuestion,
      mode,
      createdAt: now,
    });
    store.addMessage({
      id: messageId,
      conversationId,
      role: 'assistant',
      content:
        synthesizedAnswer ||
        result.primaryMatch?.answer ||
        'I could not find a high-confidence match in the local Python knowledge base yet. Please try rephrasing or explore the suggested topics and references below.',
      mode,
      payload,
      createdAt: now,
    });
    store.upsertConversation(
      conversationId,
      rawQuestion,
      result.primaryMatch?.question ?? rawQuestion,
      result.pipeline.predictedCategory
    );
    store.addSearchLog(
      rawQuestion,
      result.pipeline.predictedCategory,
      result.confidenceScore
    );

    res.json(payload);
  } catch (err) {
    console.error('Chat ask error:', err);
    res.status(500).json({ error: 'Unable to process your question right now.' });
  }
});

app.post('/api/chat/feedback', (req, res) => {
  const allowed: FeedbackType[] = [
    'helpful',
    'not_helpful',
    'incorrect_answer',
    'needs_more_explanation',
  ];
  const feedback = req.body?.feedback as FeedbackType;
  if (!allowed.includes(feedback)) {
    res.status(400).json({ error: 'Invalid feedback option.' });
    return;
  }

  const record = {
    id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    messageId: typeof req.body?.messageId === 'string' ? req.body.messageId.slice(0, 80) : '',
    query: typeof req.body?.query === 'string' ? req.body.query.slice(0, 300) : '',
    predictedCategory:
      typeof req.body?.predictedCategory === 'string'
        ? req.body.predictedCategory.slice(0, 80)
        : 'Basic Python',
    matchedEntryId:
      typeof req.body?.matchedEntryId === 'string' ? req.body.matchedEntryId : undefined,
    feedback,
    note: typeof req.body?.note === 'string' ? req.body.note.slice(0, 300) : undefined,
    suggestedCategory: undefined,
    approvedForRetrain: false,
    createdAt: new Date().toISOString(),
  };

  store.addFeedback(record);
  res.json({ saved: true, record });
});

app.get('/api/ml/feedback', (_req, res) => {
  res.json({ items: store.getFeedback() });
});

app.post('/api/ml/feedback/:id/approve', (req, res) => {
  const category = req.body?.suggestedCategory as PythonCategory | undefined;
  if (category && !ALL_CATEGORIES.includes(category)) {
    res.status(400).json({ error: 'Invalid category.' });
    return;
  }
  const updated = store.approveFeedback(req.params.id, category);
  if (!updated) {
    res.status(404).json({ error: 'Feedback record not found.' });
    return;
  }
  res.json({ updated });
});

app.post('/api/ml/retrain', (_req, res) => {
  const approved = store.getApprovedFeedback();
  retrieval.mlEngine.version += 1;
  retrieval.rebuild(KNOWLEDGE_BASE, approved);
  const top = retrieval.mlEngine.modelMetrics.find((m) => m.isSelected);
  store.saveMlModelInfo({
    version: retrieval.mlEngine.version,
    activeModel: retrieval.mlEngine.activeModelName,
    trainedAt: retrieval.mlEngine.trainedAt,
    datasetSize: retrieval.mlEngine.datasetSize,
    f1Score: top?.f1Score ?? 0,
  });
  res.json({
    retrained: true,
    version: retrieval.mlEngine.version,
    activeModel: retrieval.mlEngine.activeModelName,
    datasetSize: retrieval.mlEngine.datasetSize,
  });
});

app.get('/api/ml/metrics', (_req, res) => {
  const feedback = store.getFeedback();
  res.json({
    trainedAt: retrieval.mlEngine.trainedAt,
    version: retrieval.mlEngine.version,
    datasetSize: retrieval.mlEngine.datasetSize,
    trainSize: retrieval.mlEngine.trainSize,
    testSize: retrieval.mlEngine.testSize,
    categoryCount: ALL_CATEGORIES.length,
    activeModel: retrieval.mlEngine.activeModelName,
    splitStrategy: 'Stratified 80/20 Train-Test Split',
    crossValidation: '5-Fold Stratified Cross-Validation',
    leakagePrevention: 'TF-IDF fit strictly on training split & inside each CV fold',
    models: retrieval.mlEngine.modelMetrics,
    confusionMatrix: {
      labels: retrieval.mlEngine.labels,
      matrix: retrieval.mlEngine.confusionMatrix,
    },
    clusters: retrieval.mlEngine.clusters,
    pcaVarianceExplained: retrieval.mlEngine.pcaVarianceExplained,
    pcaPoints: retrieval.mlEngine.pcaPoints,
    cacheStats: retrieval.cacheStats(),
    pendingFeedbackCount: feedback.filter((f) => !f.approvedForRetrain).length,
    approvedFeedbackCount: feedback.filter((f) => f.approvedForRetrain).length,
    geminiAvailable: isGeminiConfigured(),
  });
});

app.post('/api/debug/analyze', async (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const errorMessage = typeof req.body?.errorMessage === 'string' ? req.body.errorMessage : '';
  const useDeepAnalysis = Boolean(req.body?.useDeepAnalysis);

  if (!code.trim() && !errorMessage.trim()) {
    res.status(400).json({ error: 'Paste Python code or an error message to analyze.' });
    return;
  }
  if (code.length > 15_000 || errorMessage.length > 5_000) {
    res.status(400).json({ error: 'Input is too large (max 15,000 characters).' });
    return;
  }

  const analysis = analyzePythonCode(code, errorMessage);
  if (useDeepAnalysis && isGeminiConfigured()) {
    const deep = await synthesizeWithTutorModel(
      `Analyze this Python snippet and optional error message. Identify bugs, give the corrected code, explain why it failed, and offer one prevention tip.\n\nCode:\n\`\`\`python\n${code}\n\`\`\`\n\nError:\n${errorMessage || 'None'}`,
      'You are PYTHONMATE, a careful Python debugging mentor. Do not execute code. Explain clearly and concisely for learners.'
    );
    if (deep) {
      analysis.deepExplanation = deep;
      analysis.mode = 'hybrid-ai';
    }
  }
  res.json(analysis);
});

app.post('/api/code/explain', async (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const useDeepAnalysis = Boolean(req.body?.useDeepAnalysis);

  if (!code.trim()) {
    res.status(400).json({ error: 'Paste Python code to explain.' });
    return;
  }
  if (code.length > 15_000) {
    res.status(400).json({ error: 'Code input exceeds 15,000 characters.' });
    return;
  }

  const explanation = explainPythonCode(code);
  if (useDeepAnalysis && isGeminiConfigured()) {
    const deep = await synthesizeWithTutorModel(
      `Explain this Python code clearly with overall intent, expected output, exact edge cases, and one idiomatic refactor:\n\n\`\`\`python\n${code}\n\`\`\``,
      'You are PYTHONMATE, a clear Python tutor. Keep the explanation structured and beginner-friendly.'
    );
    if (deep) explanation.deepExplanation = deep;
  }
  res.json(explanation);
});

app.get('/api/topics', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const filtered = KNOWLEDGE_BASE.filter((entry) => {
    if (category && entry.category !== category) return false;
    if (difficulty && entry.difficultyLevel !== difficulty) return false;
    if (
      q &&
      !entry.question.toLowerCase().includes(q) &&
      !entry.keywords.some((k) => k.toLowerCase().includes(q)) &&
      !entry.category.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const categoryCounts = ALL_CATEGORIES.map((cat) => ({
    name: cat,
    count: KNOWLEDGE_BASE.filter((e) => e.category === cat).length,
  }));

  res.json({
    total: filtered.length,
    categories: categoryCounts,
    topics: filtered,
  });
});

app.get('/api/topics/:topicId', (req, res) => {
  const entry = retrieval.getById(req.params.topicId);
  if (!entry) {
    res.status(404).json({ error: 'Topic not found.' });
    return;
  }
  res.json({
    topic: entry,
    relatedGraphConcepts: retrieval.topicGraph.getRelatedBFS(entry.category, 5),
  });
});

app.get('/api/graph', (_req, res) => {
  res.json(retrieval.topicGraph.exportGraph());
});

app.get('/api/pypi/:packageName', async (req, res) => {
  const pkg = await fetchPyPiPackage(req.params.packageName);
  if (!pkg) {
    res.status(404).json({ error: `Could not find package "${req.params.packageName}" on PyPI.` });
    return;
  }
  res.json({ package: pkg });
});

app.get('/api/history', (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q : '';
  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(String(req.query.pageSize ?? '20'), 10) || 20));
  res.json({
    ...store.getConversations(search, page, pageSize),
    recentSearches: store.getRecentSearches(12),
  });
});

app.get('/api/history/:conversationId', (req, res) => {
  const messages = store.getConversationMessages(req.params.conversationId);
  res.json({ conversationId: req.params.conversationId, messages });
});

app.delete('/api/history/:conversationId', (req, res) => {
  const ok = store.deleteConversation(req.params.conversationId);
  res.json({ deleted: ok });
});

app.delete('/api/history', (_req, res) => {
  store.clearHistory();
  res.json({ cleared: true });
});

app.get('/api/progress', (_req, res) => {
  res.json({
    completedTopicIds: store.getCompletedTopics(),
    totalTopics: KNOWLEDGE_BASE.length,
  });
});

app.post('/api/progress/toggle', (req, res) => {
  const topicId = typeof req.body?.topicId === 'string' ? req.body.topicId.trim() : '';
  if (!topicId) {
    res.status(400).json({ error: 'Missing topicId.' });
    return;
  }
  const completedTopicIds = store.toggleCompletedTopic(topicId);
  res.json({ completedTopicIds, totalTopics: KNOWLEDGE_BASE.length });
});

// ---------------- FRONTEND / VITE ----------------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) res.sendFile(indexFile);
      else res.status(404).send('Build output not found.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PYTHONMATE server running on http://localhost:${PORT}`);
    console.log(`KB loaded: ${KNOWLEDGE_BASE.length} entries | Active ML model: ${retrieval.mlEngine.activeModelName}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
