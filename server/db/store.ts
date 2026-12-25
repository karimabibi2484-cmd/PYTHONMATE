import fs from 'fs';
import path from 'path';
import type {
  ConversationSummary,
  FeedbackRecord,
  StoredChatMessage,
} from '../../src/types.ts';

interface SearchLogEntry {
  id: string;
  query: string;
  category: string;
  confidence: number;
  createdAt: string;
}

interface MlModelInfoRecord {
  version: number;
  activeModel: string;
  trainedAt: string;
  datasetSize: number;
  f1Score: number;
}

interface DatabaseSchema {
  conversations: Record<string, ConversationSummary>;
  chatMessages: StoredChatMessage[];
  userFeedback: FeedbackRecord[];
  searchHistory: SearchLogEntry[];
  completedTopics: string[];
  mlModelInfo: MlModelInfoRecord | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_PATH = path.resolve(DATA_DIR, 'pythonmate_db.json');

const EMPTY_DB: DatabaseSchema = {
  conversations: {},
  chatMessages: [],
  userFeedback: [],
  searchHistory: [],
  completedTopics: [],
  mlModelInfo: null,
};

/**
 * Clean JSON-backed repository mirroring the relational schema
 * (conversations, chat_messages, user_feedback, search_history,
 * ml_model_info, completed_topics). Runs identically on Node 20/22+
 * without native compilation dependencies and maps 1:1 to SQLite/PostgreSQL.
 */
export class PythonMateStore {
  private data: DatabaseSchema = structuredClone(EMPTY_DB);

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(DB_PATH)) {
        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
        this.data = {
          conversations: parsed.conversations ?? {},
          chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
          userFeedback: Array.isArray(parsed.userFeedback) ? parsed.userFeedback : [],
          searchHistory: Array.isArray(parsed.searchHistory) ? parsed.searchHistory : [],
          completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
          mlModelInfo: parsed.mlModelInfo ?? null,
        };
      }
    } catch {
      this.data = structuredClone(EMPTY_DB);
    }
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${DB_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmp, DB_PATH);
    } catch (err) {
      console.error('Failed to persist store:', err instanceof Error ? err.message : err);
    }
  }

  upsertConversation(
    id: string,
    title: string,
    lastMessage: string,
    lastCategory: string
  ): ConversationSummary {
    const existing = this.data.conversations[id];
    const now = new Date().toISOString();
    const record: ConversationSummary = {
      id,
      title: existing?.title || title.slice(0, 72),
      messageCount: (existing?.messageCount ?? 0) + 2,
      lastMessage: lastMessage.slice(0, 140),
      lastCategory,
      updatedAt: now,
    };
    this.data.conversations[id] = record;
    this.persist();
    return record;
  }

  addMessage(msg: StoredChatMessage): void {
    this.data.chatMessages.push(msg);
    if (this.data.chatMessages.length > 600) {
      this.data.chatMessages = this.data.chatMessages.slice(-600);
    }
    this.persist();
  }

  addSearchLog(query: string, category: string, confidence: number): void {
    this.data.searchHistory.unshift({
      id: `srch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      query: query.slice(0, 180),
      category,
      confidence,
      createdAt: new Date().toISOString(),
    });
    if (this.data.searchHistory.length > 100) {
      this.data.searchHistory = this.data.searchHistory.slice(0, 100);
    }
    this.persist();
  }

  getConversations(search = '', page = 1, pageSize = 20) {
    const q = search.trim().toLowerCase();
    const all = Object.values(this.data.conversations)
      .filter((c) => !q || c.title.toLowerCase().includes(q) || c.lastMessage.toLowerCase().includes(q) || c.lastCategory.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const start = (page - 1) * pageSize;
    return {
      total: all.length,
      page,
      pageSize,
      items: all.slice(start, start + pageSize),
    };
  }

  getConversationMessages(conversationId: string): StoredChatMessage[] {
    return this.data.chatMessages.filter((m) => m.conversationId === conversationId);
  }

  deleteConversation(conversationId: string): boolean {
    if (!this.data.conversations[conversationId]) return false;
    delete this.data.conversations[conversationId];
    this.data.chatMessages = this.data.chatMessages.filter(
      (m) => m.conversationId !== conversationId
    );
    this.persist();
    return true;
  }

  clearHistory(): void {
    this.data.conversations = {};
    this.data.chatMessages = [];
    this.data.searchHistory = [];
    this.persist();
  }

  getRecentSearches(limit = 8): SearchLogEntry[] {
    return this.data.searchHistory.slice(0, limit);
  }

  addFeedback(record: FeedbackRecord): void {
    // Also tag the message in chat history
    const msg = this.data.chatMessages.find((m) => m.id === record.messageId);
    if (msg) msg.feedback = record.feedback;

    this.data.userFeedback.unshift(record);
    if (this.data.userFeedback.length > 300) {
      this.data.userFeedback = this.data.userFeedback.slice(0, 300);
    }
    this.persist();
  }

  getFeedback(): FeedbackRecord[] {
    return this.data.userFeedback;
  }

  approveFeedback(id: string, suggestedCategory?: FeedbackRecord['suggestedCategory']): FeedbackRecord | null {
    const rec = this.data.userFeedback.find((f) => f.id === id);
    if (!rec) return null;
    rec.approvedForRetrain = true;
    if (suggestedCategory) rec.suggestedCategory = suggestedCategory;
    this.persist();
    return rec;
  }

  getApprovedFeedback(): FeedbackRecord[] {
    return this.data.userFeedback.filter((f) => f.approvedForRetrain);
  }

  getCompletedTopics(): string[] {
    return this.data.completedTopics;
  }

  toggleCompletedTopic(topicId: string): string[] {
    const set = new Set(this.data.completedTopics);
    if (set.has(topicId)) set.delete(topicId);
    else set.add(topicId);
    this.data.completedTopics = Array.from(set);
    this.persist();
    return this.data.completedTopics;
  }

  saveMlModelInfo(info: MlModelInfoRecord): void {
    this.data.mlModelInfo = info;
    this.persist();
  }
}
