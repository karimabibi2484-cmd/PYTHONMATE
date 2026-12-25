export type ExplanationMode = 'beginner' | 'advanced';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type NavSection =
  | 'home'
  | 'ask'
  | 'debug'
  | 'explain'
  | 'learn'
  | 'explore'
  | 'history'
  | 'settings';

export type PythonCategory =
  | 'Basic Python'
  | 'Variables and Data Types'
  | 'Operators'
  | 'Conditional Statements'
  | 'Loops'
  | 'Functions'
  | 'Lists'
  | 'Tuples'
  | 'Dictionaries'
  | 'Sets'
  | 'Strings'
  | 'Object-Oriented Programming'
  | 'Exception Handling'
  | 'File Handling'
  | 'Modules and Packages'
  | 'Libraries'
  | 'Data Structures'
  | 'Algorithms'
  | 'Debugging'
  | 'Python Installation'
  | 'Advanced Python';

export interface KBEntry {
  id: string;
  question: string;
  alternativePatterns: string[];
  keywords: string[];
  category: PythonCategory;
  difficultyLevel: DifficultyLevel;
  answer: string;
  beginnerExplanation: string;
  analogy: string;
  advancedExplanation: string;
  complexity?: string;
  codeExample: string;
  codeOutput: string;
  importantPoints: string[];
  commonMistakes: string[];
  practiceQuestion: {
    prompt: string;
    hint: string;
    solution: string;
  };
  relatedTopics: string[];
  sourceTitle: string;
  sourceUrl: string;
}

export interface PipelineTrace {
  rawQuery: string;
  normalized: string;
  tokens: string[];
  withoutStopWords: string[];
  lemmatized: string[];
  predictedCategory: PythonCategory;
  predictedConfidence: number;
  activeModelName: string;
  exactMatchHit: boolean;
  cacheHit: boolean;
  invertedIndexCandidates: number;
  latencyMs: number;
  confidenceThreshold: number;
  isLowConfidence: boolean;
  followUpResolvedFrom?: string;
  features: {
    length: number;
    keywordDensity: number;
    hasErrorKeyword: boolean;
    hasCodeSyntax: boolean;
  };
}

export interface RankedMatch {
  id: string;
  question: string;
  category: PythonCategory;
  difficultyLevel: DifficultyLevel;
  score: number;
  exactScore: number;
  tfidfScore: number;
  keywordScore: number;
  categoryBoost: number;
  sourceTitle: string;
  sourceUrl: string;
}

export interface ExternalReference {
  source: 'Python Docs' | 'Stack Exchange' | 'PyPI';
  title: string;
  summary: string;
  url: string;
  score?: number;
  version?: string;
  isAccepted?: boolean;
}

export interface ChatResponsePayload {
  messageId: string;
  conversationId: string;
  query: string;
  mode: ExplanationMode;
  primaryMatch: KBEntry | null;
  synthesizedAnswer?: string;
  responseSource:
    | 'Local Knowledge Base'
    | 'Hybrid KB + Official Docs'
    | 'Low Confidence – Clarification Requested'
    | 'Deep Tutor Synthesis';
  confidenceScore: number;
  rankedMatches: RankedMatch[];
  relatedConcepts: string[];
  externalReferences: ExternalReference[];
  pipeline: PipelineTrace;
  timestamp: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  messageCount: number;
  lastMessage: string;
  lastCategory: string;
  updatedAt: string;
}

export interface StoredChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: ExplanationMode;
  payload?: ChatResponsePayload;
  feedback?: FeedbackType;
  createdAt: string;
}

export type FeedbackType =
  | 'helpful'
  | 'not_helpful'
  | 'incorrect_answer'
  | 'needs_more_explanation';

export interface FeedbackRecord {
  id: string;
  messageId: string;
  query: string;
  predictedCategory: string;
  matchedEntryId?: string;
  feedback: FeedbackType;
  note?: string;
  suggestedCategory?: PythonCategory;
  approvedForRetrain: boolean;
  createdAt: string;
}

export interface DebugIssue {
  errorType: string;
  line: number;
  column?: number;
  severity: 'error' | 'warning';
  message: string;
  cause: string;
  whyFixWorks: string;
  preventionTip: string;
}

export interface DebugAnalysisResult {
  hasIssues: boolean;
  issues: DebugIssue[];
  originalCode: string;
  correctedCode: string;
  summary: string;
  mode: 'static' | 'hybrid-ai';
  deepExplanation?: string;
  relatedDocs: { title: string; url: string }[];
  sandboxNotice: string;
}

export interface CodeLineExplanation {
  lineNumber: number;
  code: string;
  kind:
    | 'import'
    | 'comment'
    | 'variable'
    | 'function'
    | 'class'
    | 'loop'
    | 'condition'
    | 'return'
    | 'output'
    | 'exception'
    | 'comprehension'
    | 'blank'
    | 'expression';
  explanation: string;
}

export interface CodeExplanationResult {
  purpose: string;
  lines: CodeLineExplanation[];
  variables: { name: string; inferredType: string; line: number; role: string }[];
  functions: { name: string; params: string; line: number; role: string }[];
  loops: { type: string; line: number; description: string }[];
  estimatedOutput: string;
  timeComplexity: string;
  spaceComplexity: string;
  improvements: string[];
  deepExplanation?: string;
}

export interface ModelMetricRow {
  name: string;
  trainTimeMs: number;
  cvAccuracyMean: number;
  cvAccuracyStd: number;
  testAccuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  isSelected: boolean;
}

export interface ClusterSummary {
  id: number;
  label: string;
  size: number;
  topKeywords: string[];
  sampleQuestions: string[];
  categories: string[];
}

export interface PcaPoint {
  x: number;
  y: number;
  clusterId: number;
  category: string;
  question: string;
}

export interface MlMetricsResponse {
  trainedAt: string;
  version: number;
  datasetSize: number;
  trainSize: number;
  testSize: number;
  categoryCount: number;
  activeModel: string;
  splitStrategy: string;
  crossValidation: string;
  leakagePrevention: string;
  models: ModelMetricRow[];
  confusionMatrix: {
    labels: string[];
    matrix: number[][];
  };
  clusters: ClusterSummary[];
  pcaVarianceExplained: [number, number];
  pcaPoints: PcaPoint[];
  cacheStats: {
    size: number;
    capacity: number;
    hits: number;
    misses: number;
    hitRate: number;
  };
  pendingFeedbackCount: number;
  approvedFeedbackCount: number;
  geminiAvailable: boolean;
}

export interface TopicGraphNode {
  id: string;
  label: string;
  category: string;
  group: number;
  entryCount: number;
}

export interface TopicGraphEdge {
  source: string;
  target: string;
}

export interface PyPiPackageInfo {
  name: string;
  version: string;
  summary: string;
  homePage: string;
  projectUrl: string;
  license: string;
  requiresPython: string;
  author: string;
  documentationUrl?: string;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  defaultMode: ExplanationMode;
  confidenceThreshold: number;
  useExternalApis: boolean;
  useDeepSynthesis: boolean;
}

export interface AutocompleteSuggestion {
  term: string;
  kind: 'keyword' | 'topic' | 'question';
  category?: string;
  entryId?: string;
}
