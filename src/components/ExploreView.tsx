import React, { useEffect, useState } from 'react';
import { ExternalLink, Package, Search } from 'lucide-react';
import type {
  ClusterSummary,
  KBEntry,
  PyPiPackageInfo,
  TopicGraphEdge,
  TopicGraphNode,
} from '../types.ts';

interface ExploreViewProps {
  initialCategory?: string;
  onAskQuestion: (question: string) => void;
}

const GROUP_COLORS = ['#3776AB', '#6366F1', '#0D9488', '#D97706', '#DC2626', '#7C3AED'];

export function ExploreView({ initialCategory, onAskQuestion }: ExploreViewProps) {
  const [categories, setCategories] = useState<Array<{ name: string; count: number }>>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory ?? '');
  const [searchTerm, setSearchTerm] = useState('');
  const [topics, setTopics] = useState<KBEntry[]>([]);
  const [graphNodes, setGraphNodes] = useState<TopicGraphNode[]>([]);
  const [graphEdges, setGraphEdges] = useState<TopicGraphEdge[]>([]);
  const [clusters, setClusters] = useState<ClusterSummary[]>([]);
  const [activeCluster, setActiveCluster] = useState<number | null>(null);

  // PyPI live package search
  const [pkgQuery, setPkgQuery] = useState('requests');
  const [pkgInfo, setPkgInfo] = useState<PyPiPackageInfo | null>(null);
  const [pkgError, setPkgError] = useState('');
  const [pkgLoading, setPkgLoading] = useState(false);

  useEffect(() => {
    if (initialCategory !== undefined) setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedCategory) params.set('category', selectedCategory);
    if (searchTerm.trim()) params.set('q', searchTerm.trim());
    fetch(`/api/topics?${params.toString()}`)
      .then((r) => r.json())
      .then((d: { categories?: Array<{ name: string; count: number }>; topics?: KBEntry[] }) => {
        setCategories(d.categories ?? []);
        setTopics(d.topics ?? []);
      })
      .catch(() => {});
  }, [selectedCategory, searchTerm]);

  useEffect(() => {
    fetch('/api/graph')
      .then((r) => r.json())
      .then((g: { nodes?: TopicGraphNode[]; edges?: TopicGraphEdge[] }) => {
        setGraphNodes(g.nodes ?? []);
        setGraphEdges(g.edges ?? []);
      })
      .catch(() => {});

    fetch('/api/ml/metrics')
      .then((r) => r.json())
      .then((m: { clusters?: ClusterSummary[] }) => setClusters(m.clusters ?? []))
      .catch(() => {});
  }, []);

  const lookupPackage = async (e?: React.FormEvent, overridePkg?: string) => {
    e?.preventDefault();
    const target = (overridePkg ?? pkgQuery).trim();
    if (!target) return;
    setPkgLoading(true);
    setPkgError('');
    setPkgInfo(null);
    try {
      const res = await fetch(`/api/pypi/${encodeURIComponent(target)}`);
      const data = await res.json();
      if (!res.ok) setPkgError(data.error || 'Package not found on PyPI.');
      else setPkgInfo(data.package as PyPiPackageInfo);
    } catch {
      setPkgError('Could not reach PyPI API right now.');
    } finally {
      setPkgLoading(false);
    }
  };

  // Layout graph nodes deterministically in a clean circle
  const nodePositions = new Map<string, { x: number; y: number }>();
  const cx = 320;
  const cy = 175;
  graphNodes.forEach((node, idx) => {
    const angle = (idx / Math.max(1, graphNodes.length)) * Math.PI * 2 - Math.PI / 2;
    const rx = 250;
    const ry = 132;
    nodePositions.set(node.id, {
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
    });
  });

  const visibleTopics =
    activeCluster !== null
      ? topics.filter((t) => clusters[activeCluster]?.categories.includes(t.category))
      : topics;

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-[#101B35] dark:text-white">
          Explore Topics
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Browse Python categories, inspect K-Means topic clusters, navigate the concept relationship graph, and query live PyPI package metadata.
        </p>
      </header>

      {/* Interactive Topic Graph + Live PyPI Lookup */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#101B35] dark:text-white">
                Python Concept Graph
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any node to filter matching knowledge-base entries below.
              </p>
            </div>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className="text-xs font-medium text-[#3776AB] dark:text-sky-400 hover:underline cursor-pointer"
              >
                Reset filter
              </button>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 640 350" className="w-full min-w-[520px] h-auto">
              {graphEdges.map((edge, idx) => {
                const a = nodePositions.get(edge.source);
                const b = nodePositions.get(edge.target);
                if (!a || !b) return null;
                const active = selectedCategory === edge.source || selectedCategory === edge.target;
                return (
                  <line
                    key={idx}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={active ? '#3776AB' : 'currentColor'}
                    strokeOpacity={active ? 0.85 : 0.16}
                    strokeWidth={active ? 2 : 1}
                    className="text-slate-400 dark:text-slate-600"
                  />
                );
              })}

              {graphNodes.map((node) => {
                const pos = nodePositions.get(node.id);
                if (!pos) return null;
                const isSelected = selectedCategory === node.id;
                const color = GROUP_COLORS[node.group % GROUP_COLORS.length];
                return (
                  <g
                    key={node.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedCategory(isSelected ? '' : node.id)}
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isSelected ? 11 : 7}
                      fill={isSelected ? '#FFD43B' : color}
                      stroke={isSelected ? '#101B35' : '#FFFFFF'}
                      strokeWidth={2}
                    />
                    <text
                      x={pos.x}
                      y={pos.y + (pos.y > cy ? 21 : -13)}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight={isSelected ? '700' : '500'}
                      className="fill-[#202938] dark:fill-slate-200 select-none"
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Live PyPI Package Lookup */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col gap-4">
          <div className="space-y-1">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-[#101B35] dark:text-white">
              <Package className="w-4 h-4 text-[#3776AB] dark:text-[#FFD43B]" />
              <span>PyPI Package Lookup</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live metadata from the official PyPI JSON API.
            </p>
          </div>

          <form onSubmit={(e) => void lookupPackage(e)} className="flex gap-2">
            <input
              type="text"
              value={pkgQuery}
              onChange={(e) => setPkgQuery(e.target.value)}
              placeholder="e.g., numpy, fastapi"
              className="flex-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0B1429] border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-[#202938] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#3776AB]"
            />
            <button
              type="submit"
              disabled={pkgLoading}
              className="px-3.5 py-2 rounded-lg bg-[#3776AB] hover:bg-[#2D6799] text-white text-xs font-semibold cursor-pointer"
            >
              {pkgLoading ? '...' : 'Fetch'}
            </button>
          </form>

          {pkgError && <p className="text-xs text-rose-600 dark:text-rose-400">{pkgError}</p>}

          {pkgInfo ? (
            <div className="rounded-xl bg-[#F7F9FC] dark:bg-[#0B1429] border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5 text-xs flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display font-bold text-base text-[#101B35] dark:text-white">
                  {pkgInfo.name}
                </span>
                <span className="font-mono text-[#3776AB] dark:text-[#FFD43B] tabular-nums">
                  v{pkgInfo.version}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{pkgInfo.summary}</p>
              <div className="text-slate-500 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <p>Requires Python: {pkgInfo.requiresPython}</p>
                <p>License: {pkgInfo.license}</p>
              </div>
              <a
                href={pkgInfo.projectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#3776AB] dark:text-sky-400 font-medium hover:underline pt-1"
              >
                <span>Open on PyPI</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ) : (
            <div className="flex-1 flex flex-wrap content-start gap-2 pt-1">
              {['numpy', 'pandas', 'fastapi', 'pytest', 'scikit-learn'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setPkgQuery(sample);
                    void lookupPackage(undefined, sample);
                  }}
                  className="px-2.5 py-1 rounded-md text-xs bg-[#F7F9FC] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#3776AB] cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* K-Means Discovered Clusters */}
      {clusters.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#101B35] dark:text-white">
              K-Means Topic Clusters
            </h2>
            {activeCluster !== null && (
              <button
                type="button"
                onClick={() => setActiveCluster(null)}
                className="text-xs font-medium text-[#3776AB] dark:text-sky-400 hover:underline cursor-pointer"
              >
                Show all clusters
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {clusters.map((cluster) => {
              const selected = activeCluster === cluster.id;
              return (
                <button
                  key={cluster.id}
                  type="button"
                  onClick={() => setActiveCluster(selected ? null : cluster.id)}
                  className={`text-left rounded-xl p-4 border transition-colors cursor-pointer space-y-2 ${
                    selected
                      ? 'bg-[#E6F0F8]/70 dark:bg-slate-800 border-[#3776AB]'
                      : 'bg-white dark:bg-[#101B35] border-slate-200/80 dark:border-slate-800 hover:border-[#3776AB]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Cluster {cluster.id + 1}</span>
                    <span className="font-mono tabular-nums">{cluster.size} questions</span>
                  </div>
                  <p className="font-semibold text-sm text-[#101B35] dark:text-white">
                    {cluster.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                    {cluster.topKeywords.join(' · ')}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Search + Category Filter + Entries Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-[#101B35] dark:text-white">
            Knowledge Base Directory ({visibleTopics.length})
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter topics or keywords..."
              className="w-full rounded-lg bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-700 pl-9 pr-3 py-2 text-xs text-[#202938] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#3776AB]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              !selectedCategory
                ? 'bg-[#101B35] text-white dark:bg-[#3776AB]'
                : 'bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => setSelectedCategory(selectedCategory === cat.name ? '' : cat.name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                selectedCategory === cat.name
                  ? 'bg-[#101B35] text-white dark:bg-[#3776AB]'
                  : 'bg-white dark:bg-[#101B35] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#3776AB]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleTopics.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onAskQuestion(entry.question)}
              className="text-left rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 hover:border-[#3776AB] transition-colors cursor-pointer space-y-2"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {entry.category} · {entry.difficultyLevel}
              </p>
              <h3 className="font-semibold text-sm text-[#101B35] dark:text-white leading-snug">
                {entry.question}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                {entry.answer}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
