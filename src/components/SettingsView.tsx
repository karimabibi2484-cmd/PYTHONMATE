import React, { useEffect, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import type { AppSettings, FeedbackRecord, MlMetricsResponse } from '../types.ts';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

const CLUSTER_COLORS = ['#3776AB', '#6366F1', '#0D9488', '#D97706', '#DC2626', '#7C3AED'];

export function SettingsView({ settings, onUpdateSettings }: SettingsViewProps) {
  const [metrics, setMetrics] = useState<MlMetricsResponse | null>(null);
  const [feedback, setFeedback] = useState<FeedbackRecord[]>([]);
  const [retraining, setRetraining] = useState(false);
  const [notice, setNotice] = useState('');

  const loadMlData = async () => {
    try {
      const [mRes, fRes] = await Promise.all([
        fetch('/api/ml/metrics'),
        fetch('/api/ml/feedback'),
      ]);
      if (mRes.ok) setMetrics((await mRes.json()) as MlMetricsResponse);
      if (fRes.ok) {
        const fd = (await fRes.json()) as { items?: FeedbackRecord[] };
        setFeedback(fd.items ?? []);
      }
    } catch {
      // Non-fatal
    }
  };

  useEffect(() => {
    void loadMlData();
  }, []);

  const handleApproveFeedback = async (id: string) => {
    const res = await fetch(`/api/ml/feedback/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      setNotice('Feedback approved and queued for the next retrain cycle.');
      void loadMlData();
    }
  };

  const handleRetrain = async () => {
    setRetraining(true);
    setNotice('');
    try {
      const res = await fetch('/api/ml/retrain', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setNotice(
          `Retrained all 5 models (v${data.version}). Active lightweight model: ${data.activeModel} on ${data.datasetSize} cleaned samples.`
        );
        await loadMlData();
      }
    } finally {
      setRetraining(false);
    }
  };

  // Normalize PCA coordinates for clean SVG scatter plot
  const pcaPoints = metrics?.pcaPoints ?? [];
  const xs = pcaPoints.map((p) => p.x);
  const ys = pcaPoints.map((p) => p.y);
  const minX = Math.min(...xs, -1);
  const maxX = Math.max(...xs, 1);
  const minY = Math.min(...ys, -1);
  const maxY = Math.max(...ys, 1);
  const mapX = (x: number) => 36 + ((x - minX) / (maxX - minX || 1)) * 308;
  const mapY = (y: number) => 196 - ((y - minY) / (maxY - minY || 1)) * 168;

  const cmMax = metrics
    ? Math.max(1, ...metrics.confusionMatrix.matrix.flat())
    : 1;

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-[#101B35] dark:text-white">
          Settings & ML Performance
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Customize your learning preferences and inspect live machine learning evaluation metrics, clustering, and feedback maintenance.
        </p>
      </header>

      {/* Preferences */}
      <section className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-6 grid md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-[#101B35] dark:text-white">
            Interface & Tutor Preferences
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#202938] dark:text-slate-200">Appearance</p>
              <p className="text-xs text-slate-500">Switch between soft light and deep navy dark themes.</p>
            </div>
            <div className="flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, theme: t })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                    settings.theme === t
                      ? 'bg-white dark:bg-[#101B35] text-[#101B35] dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#202938] dark:text-slate-200">Default explanation mode</p>
              <p className="text-xs text-slate-500">Beginner uses analogies; Advanced covers internals & Big-O.</p>
            </div>
            <div className="flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['beginner', 'advanced'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, defaultMode: m })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                    settings.defaultMode === m
                      ? 'bg-white dark:bg-[#101B35] text-[#101B35] dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-[#101B35] dark:text-white">
            Retrieval & External Sources
          </h2>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#202938] dark:text-slate-200">
                Confidence threshold
              </span>
              <span className="font-mono text-[#3776AB] dark:text-[#FFD43B] tabular-nums">
                {Math.round(settings.confidenceThreshold * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.15}
              max={0.65}
              step={0.05}
              value={settings.confidenceThreshold}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  confidenceThreshold: Number(e.target.value),
                })
              }
              className="w-full accent-[#3776AB]"
            />
            <p className="text-xs text-slate-500">
              Answers scoring below this threshold ask for clarification or pull live external references instead of guessing.
            </p>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#202938] dark:text-slate-200">
                External references (Stack Exchange & PyPI)
              </p>
              <p className="text-xs text-slate-500">
                Query trusted public APIs when local confidence is low.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.useExternalApis}
              onChange={(e) =>
                onUpdateSettings({ ...settings, useExternalApis: e.target.checked })
              }
              className="w-4 h-4 accent-[#3776AB]"
            />
          </label>

          {metrics?.geminiAvailable && (
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[#202938] dark:text-slate-200">
                  Extended answer synthesis
                </p>
                <p className="text-xs text-slate-500">
                  Supplement local knowledge-base matches with tailored wording.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.useDeepSynthesis}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, useDeepSynthesis: e.target.checked })
                }
                className="w-4 h-4 accent-[#3776AB]"
              />
            </label>
          )}
        </div>
      </section>

      {/* ML Performance Dashboard */}
      {metrics && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="font-display text-xl font-bold text-[#101B35] dark:text-white">
                ML Performance & Maintenance Dashboard
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {metrics.splitStrategy} · {metrics.crossValidation} · {metrics.leakagePrevention}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRetrain()}
              disabled={retraining}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#101B35] dark:bg-[#3776AB] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
              <span>{retraining ? 'Retraining...' : 'Retrain models'}</span>
            </button>
          </div>

          {notice && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200">
              {notice}
            </div>
          )}

          {/* KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500">Prepared Samples</p>
              <p className="mt-1 text-xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
                {metrics.datasetSize}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {metrics.trainSize} train / {metrics.testSize} test
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500">Selected Model</p>
              <p className="mt-1 text-lg font-display font-bold text-[#3776AB] dark:text-[#FFD43B] truncate">
                {metrics.activeModel}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">Model rev {metrics.version}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500">LRU Cache Hit Rate</p>
              <p className="mt-1 text-xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
                {metrics.cacheStats.hitRate}%
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {metrics.cacheStats.hits} hits / {metrics.cacheStats.misses} misses
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500">Feedback Queue</p>
              <p className="mt-1 text-xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
                {metrics.pendingFeedbackCount}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {metrics.approvedFeedbackCount} approved for retrain
              </p>
            </div>
          </div>

          {/* Model Comparison Table */}
          <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-[#101B35] dark:text-white">
                Supervised Classifier Comparison (5 Models)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F7F9FC] dark:bg-[#0B1429] text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Algorithm</th>
                    <th className="px-4 py-3 font-medium text-right">5-Fold CV Acc</th>
                    <th className="px-4 py-3 font-medium text-right">Test Acc</th>
                    <th className="px-4 py-3 font-medium text-right">Precision</th>
                    <th className="px-4 py-3 font-medium text-right">Recall</th>
                    <th className="px-4 py-3 font-medium text-right">Macro F1</th>
                    <th className="px-5 py-3 font-medium text-right">Fit Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {metrics.models.map((row) => (
                    <tr
                      key={row.name}
                      className={row.isSelected ? 'bg-[#E6F0F8]/50 dark:bg-[#3776AB]/15' : ''}
                    >
                      <td className="px-5 py-3 font-medium text-[#101B35] dark:text-white whitespace-nowrap">
                        {row.name}
                        {row.isSelected && (
                          <span className="ml-2 text-[11px] font-normal text-[#3776AB] dark:text-[#FFD43B]">
                            Selected
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {row.cvAccuracyMean}% ±{row.cvAccuracyStd}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{row.testAccuracy}%</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{row.precision}%</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{row.recall}%</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        {row.f1Score}%
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-500 tabular-nums">
                        {row.trainTimeMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Confusion Matrix & PCA 2D Projection */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#101B35] dark:text-white">
                  Confusion Matrix ({metrics.activeModel})
                </h3>
                <p className="text-xs text-slate-500">Rows = actual intent · Columns = predicted intent</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[10px] border-separate border-spacing-1">
                  <thead>
                    <tr>
                      <th className="p-1" />
                      {metrics.confusionMatrix.labels.map((lbl) => (
                        <th key={lbl} className="p-1 font-medium text-slate-500 max-w-[60px] truncate" title={lbl}>
                          {lbl.split(' ')[0]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.confusionMatrix.matrix.map((row, ri) => (
                      <tr key={metrics.confusionMatrix.labels[ri]}>
                        <td className="pr-2 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {metrics.confusionMatrix.labels[ri]}
                        </td>
                        {row.map((val, ci) => {
                          const alpha = val === 0 ? 0.05 : 0.18 + (val / cmMax) * 0.78;
                          const isDiag = ri === ci;
                          return (
                            <td
                              key={ci}
                              className="text-center font-mono rounded p-1.5 tabular-nums"
                              style={{
                                backgroundColor: isDiag
                                  ? `rgba(55, 118, 171, ${alpha})`
                                  : `rgba(217, 119, 6, ${val === 0 ? 0.04 : alpha * 0.65})`,
                                color: val > cmMax * 0.55 ? '#FFFFFF' : undefined,
                              }}
                              title={`${metrics.confusionMatrix.labels[ri]} → ${metrics.confusionMatrix.labels[ci]}: ${val}`}
                            >
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#101B35] dark:text-white">
                  PCA 2D Numeric Feature Analysis (K-Means Colored)
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  PC1 ({metrics.pcaVarianceExplained[0]}%) · PC2 ({metrics.pcaVarianceExplained[1]}%) variance explained on engineered features
                </p>
              </div>
              <svg viewBox="0 0 380 220" className="w-full h-auto bg-[#F7F9FC] dark:bg-[#0B1429] rounded-xl">
                <line x1="36" y1="196" x2="352" y2="196" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="1" />
                <line x1="36" y1="24" x2="36" y2="196" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="1" />
                {pcaPoints.map((pt, i) => (
                  <circle
                    key={i}
                    cx={mapX(pt.x)}
                    cy={mapY(pt.y)}
                    r={4}
                    fill={CLUSTER_COLORS[pt.clusterId % CLUSTER_COLORS.length]}
                    fillOpacity={0.8}
                  >
                    <title>{`${pt.question} (${pt.category})`}</title>
                  </circle>
                ))}
                <text x="194" y="212" textAnchor="middle" fontSize="9" className="fill-slate-500">
                  Principal Component 1
                </text>
                <text x="14" y="110" textAnchor="middle" fontSize="9" transform="rotate(-90 14 110)" className="fill-slate-500">
                  PC 2
                </text>
              </svg>
            </div>
          </div>

          {/* Feedback Maintenance Queue */}
          <div className="rounded-2xl bg-white dark:bg-[#101B35] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#101B35] dark:text-white">
              Feedback Review Queue
            </h3>
            {feedback.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No user feedback submitted yet. Rate answers inside Ask Python to monitor weak entries before retraining.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {feedback.slice(0, 8).map((item) => (
                  <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-medium text-[#101B35] dark:text-white truncate">
                        {item.query}
                      </p>
                      <p className="text-slate-500">
                        {item.feedback.replace(/_/g, ' ')} · {item.predictedCategory}
                      </p>
                    </div>
                    {item.approvedForRetrain ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <Check className="w-3.5 h-3.5" />
                        Approved
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleApproveFeedback(item.id)}
                        className="px-3 py-1 rounded-lg bg-[#F7F9FC] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#3776AB] text-xs font-medium cursor-pointer"
                      >
                        Approve for retrain
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
