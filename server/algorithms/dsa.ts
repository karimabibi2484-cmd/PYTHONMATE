import type { AutocompleteSuggestion, TopicGraphEdge, TopicGraphNode } from '../../src/types.ts';

/**
 * Trie (Prefix Tree) for O(L) prefix autocomplete on Python keywords,
 * topic titles, and knowledge-base questions.
 */
interface TrieNode {
  children: Map<string, TrieNode>;
  items: AutocompleteSuggestion[];
}

export class AutocompleteTrie {
  private root: TrieNode = { children: new Map(), items: [] };

  insert(text: string, meta: AutocompleteSuggestion): void {
    const key = text.trim().toLowerCase();
    if (!key) return;
    let node = this.root;
    for (const ch of key) {
      let next = node.children.get(ch);
      if (!next) {
        next = { children: new Map(), items: [] };
        node.children.set(ch, next);
      }
      node = next;
      if (node.items.length < 18 && !node.items.some((i) => i.term.toLowerCase() === meta.term.toLowerCase())) {
        node.items.push(meta);
      }
    }
  }

  searchPrefix(prefix: string, limit = 8): AutocompleteSuggestion[] {
    const key = prefix.trim().toLowerCase();
    if (!key) return [];
    let node = this.root;
    for (const ch of key) {
      const next = node.children.get(ch);
      if (!next) return [];
      node = next;
    }
    return node.items.slice(0, limit);
  }
}

/**
 * Inverted Index mapping normalized tokens to posting lists of document IDs
 * for fast candidate filtering before TF-IDF cosine ranking.
 */
export class InvertedIndex {
  private postings = new Map<string, Set<string>>();

  add(docId: string, tokens: string[]): void {
    for (const token of tokens) {
      let set = this.postings.get(token);
      if (!set) {
        set = new Set();
        this.postings.set(token, set);
      }
      set.add(docId);
    }
  }

  query(tokens: string[]): Map<string, number> {
    const hitCounts = new Map<string, number>();
    for (const token of new Set(tokens)) {
      const docs = this.postings.get(token);
      if (!docs) continue;
      for (const id of docs) {
        hitCounts.set(id, (hitCounts.get(id) ?? 0) + 1);
      }
    }
    return hitCounts;
  }

  vocabularySize(): number {
    return this.postings.size;
  }
}

/**
 * Binary Search on a sorted array of keyed records.
 */
export function binarySearchSorted<T>(
  sorted: T[],
  targetKey: string,
  getKey: (item: T) => string
): T | null {
  let lo = 0;
  let hi = sorted.length - 1;
  const target = targetKey.toLowerCase();
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const midKey = getKey(sorted[mid]).toLowerCase();
    if (midKey === target) return sorted[mid];
    if (midKey < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return null;
}

/**
 * Binary Max-Heap Priority Queue for ranking top-K matching answers.
 */
export class MaxHeapPriorityQueue<T extends { score: number }> {
  private heap: T[] = [];

  push(item: T): void {
    this.heap.push(item);
    this.siftUp(this.heap.length - 1);
  }

  pop(): T | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  topK(k: number): T[] {
    const result: T[] = [];
    for (let i = 0; i < k && this.heap.length > 0; i++) {
      const item = this.pop();
      if (item) result.push(item);
    }
    return result;
  }

  private siftUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >>> 1;
      if (this.heap[parent].score >= this.heap[idx].score) break;
      [this.heap[parent], this.heap[idx]] = [this.heap[idx], this.heap[parent]];
      idx = parent;
    }
  }

  private siftDown(idx: number): void {
    const n = this.heap.length;
    while (true) {
      let largest = idx;
      const left = idx * 2 + 1;
      const right = idx * 2 + 2;
      if (left < n && this.heap[left].score > this.heap[largest].score) largest = left;
      if (right < n && this.heap[right].score > this.heap[largest].score) largest = right;
      if (largest === idx) break;
      [this.heap[idx], this.heap[largest]] = [this.heap[largest], this.heap[idx]];
      idx = largest;
    }
  }
}

/**
 * O(1) LRU Cache using JS Map insertion-order semantics, tracking hits/misses.
 */
export class LRUCache<K, V> {
  private map = new Map<K, V>();
  public hits = 0;
  public misses = 0;

  constructor(private readonly capacity = 128) {}

  get(key: K): V | undefined {
    const val = this.map.get(key);
    if (val === undefined) {
      this.misses++;
      return undefined;
    }
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, val);
    this.hits++;
    return val;
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.capacity) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, value);
  }

  clear(): void {
    this.map.clear();
  }

  stats() {
    const total = this.hits + this.misses;
    return {
      size: this.map.size,
      capacity: this.capacity,
      hits: this.hits,
      misses: this.misses,
      hitRate: total === 0 ? 0 : Number(((this.hits / total) * 100).toFixed(1)),
    };
  }
}

/**
 * Topic Relationship Graph with BFS related-concept discovery.
 */
export class TopicGraph {
  private adjacency = new Map<string, Set<string>>();
  private nodeMeta = new Map<string, TopicGraphNode>();

  addNode(node: TopicGraphNode): void {
    this.nodeMeta.set(node.id, node);
    if (!this.adjacency.has(node.id)) this.adjacency.set(node.id, new Set());
  }

  addEdge(a: string, b: string): void {
    if (!this.adjacency.has(a)) this.adjacency.set(a, new Set());
    if (!this.adjacency.has(b)) this.adjacency.set(b, new Set());
    this.adjacency.get(a)!.add(b);
    this.adjacency.get(b)!.add(a);
  }

  getRelatedBFS(startId: string, limit = 5): string[] {
    if (!this.adjacency.has(startId)) return [];
    const visited = new Set<string>([startId]);
    const queue: string[] = [startId];
    const results: string[] = [];

    while (queue.length > 0 && results.length < limit) {
      const curr = queue.shift()!;
      for (const next of this.adjacency.get(curr) ?? []) {
        if (visited.has(next)) continue;
        visited.add(next);
        results.push(this.nodeMeta.get(next)?.label ?? next);
        queue.push(next);
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  exportGraph(): { nodes: TopicGraphNode[]; edges: TopicGraphEdge[] } {
    const nodes = Array.from(this.nodeMeta.values());
    const edges: TopicGraphEdge[] = [];
    const seen = new Set<string>();
    for (const [source, neighbors] of this.adjacency.entries()) {
      for (const target of neighbors) {
        const key = source < target ? `${source}|${target}` : `${target}|${source}`;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push({ source, target });
        }
      }
    }
    return { nodes, edges };
  }
}

export function buildPythonTopicGraph(categoryCounts: Map<string, number>): TopicGraph {
  const graph = new TopicGraph();
  const defs: Array<[string, string, number]> = [
    ['Basic Python', 'Basic Python', 0],
    ['Python Installation', 'Python Installation', 0],
    ['Variables and Data Types', 'Variables & Types', 0],
    ['Operators', 'Operators', 0],
    ['Conditional Statements', 'Conditionals', 1],
    ['Loops', 'Loops', 1],
    ['Functions', 'Functions', 1],
    ['Lists', 'Lists', 2],
    ['Tuples', 'Tuples', 2],
    ['Dictionaries', 'Dictionaries', 2],
    ['Sets', 'Sets', 2],
    ['Strings', 'Strings', 2],
    ['Object-Oriented Programming', 'OOP', 3],
    ['Exception Handling', 'Exceptions', 4],
    ['Debugging', 'Debugging', 4],
    ['File Handling', 'File Handling', 3],
    ['Modules and Packages', 'Modules', 3],
    ['Libraries', 'Libraries', 5],
    ['Data Structures', 'Data Structures', 5],
    ['Algorithms', 'Algorithms', 5],
    ['Advanced Python', 'Advanced Python', 5],
  ];

  for (const [id, label, group] of defs) {
    graph.addNode({
      id,
      label,
      category: id,
      group,
      entryCount: categoryCounts.get(id) ?? 0,
    });
  }

  const edges: Array<[string, string]> = [
    ['Basic Python', 'Python Installation'],
    ['Basic Python', 'Variables and Data Types'],
    ['Variables and Data Types', 'Operators'],
    ['Variables and Data Types', 'Strings'],
    ['Variables and Data Types', 'Lists'],
    ['Operators', 'Conditional Statements'],
    ['Conditional Statements', 'Loops'],
    ['Loops', 'Functions'],
    ['Loops', 'Lists'],
    ['Lists', 'Tuples'],
    ['Lists', 'Dictionaries'],
    ['Lists', 'Sets'],
    ['Lists', 'Data Structures'],
    ['Dictionaries', 'Sets'],
    ['Dictionaries', 'Data Structures'],
    ['Strings', 'File Handling'],
    ['Functions', 'Object-Oriented Programming'],
    ['Functions', 'Advanced Python'],
    ['Functions', 'Algorithms'],
    ['Object-Oriented Programming', 'Exception Handling'],
    ['Exception Handling', 'Debugging'],
    ['Exception Handling', 'File Handling'],
    ['Python Installation', 'Modules and Packages'],
    ['Modules and Packages', 'Libraries'],
    ['Libraries', 'Algorithms'],
    ['Data Structures', 'Algorithms'],
    ['Algorithms', 'Advanced Python'],
    ['Debugging', 'Variables and Data Types'],
  ];

  for (const [a, b] of edges) graph.addEdge(a, b);
  return graph;
}
