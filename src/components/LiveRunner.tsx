import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type {
  AccessRole,
  EnterpriseScenario,
  KnowledgeDocument,
  RagExecutionResult,
  ScenarioArchitectureConfig,
} from '../types/rag';
import { KnowledgeGraphSvg } from './KnowledgeGraphSvg';

interface LiveRunnerProps {
  scenario: EnterpriseScenario;
  config: ScenarioArchitectureConfig;
  documents: KnowledgeDocument[];
  onChangeRole: (role: AccessRole) => void;
  onJumpToLayers: () => void;
}

export const LiveRunner: React.FC<LiveRunnerProps> = ({
  scenario,
  config,
  documents,
  onChangeRole,
  onJumpToLayers,
}) => {
  const [query, setQuery] = useState<string>(scenario.sampleQueries[0] ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RagExecutionResult | null>(null);
  const [selectedCitation, setSelectedCitation] = useState<string | null>(null);

  // Interactive Read-Only SQL sandbox state (for Scenario 6)
  const [customSql, setCustomSql] = useState<string>('');
  const [sqlRunning, setSqlRunning] = useState(false);
  const [sqlOverrideResult, setSqlOverrideResult] =
    useState<RagExecutionResult['sqlExecution']>(undefined);

  // Keep query synchronized if scenario changes
  React.useEffect(() => {
    setQuery(scenario.sampleQueries[0] ?? '');
    setResult(null);
    setError(null);
    setSelectedCitation(null);
    setCustomSql('');
    setSqlOverrideResult(undefined);
  }, [scenario.id]);

  const handleRunPipeline = async (overrideQuery?: string) => {
    const activeQuery = (overrideQuery ?? query).trim();
    if (!activeQuery) return;
    setLoading(true);
    setError(null);
    setSelectedCitation(null);
    setSqlOverrideResult(undefined);

    try {
      const resp = await fetch('/api/rag/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: activeQuery,
          config,
          documents,
          graphNodes: scenario.graphNodes ?? [],
          graphEdges: scenario.graphEdges ?? [],
          businessGlossary: scenario.businessGlossary ?? [],
          sampleSqlQueries: scenario.sampleSqlQueries ?? [],
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Pipeline failed with HTTP ${resp.status}`);
      }
      const typed = data as RagExecutionResult;
      setResult(typed);
      if (typed.sqlExecution?.generatedSql) {
        setCustomSql(typed.sqlExecution.generatedSql);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute live RAG pipeline.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunCustomSql = async () => {
    if (!customSql.trim()) return;
    setSqlRunning(true);
    try {
      const resp = await fetch('/api/sql/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sql: customSql,
          activeRole: config.security.activeRole,
          enforceRbac: config.security.enforceQueryTimeTrimming,
          readOnlySqlOnly: config.security.readOnlySqlOnly,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'SQL execution failed.');
      }
      setSqlOverrideResult(data);
    } catch (err) {
      setSqlOverrideResult({
        generatedSql: customSql,
        validationStatus: 'EXECUTION_ERROR',
        validationMessage: err instanceof Error ? err.message : 'Failed to run SQL.',
        columns: [],
        rows: [],
        rowCount: 0,
      });
    } finally {
      setSqlRunning(false);
    }
  };

  const activeSqlView = sqlOverrideResult ?? result?.sqlExecution;
  const activeRoleObj = scenario.availableRoles.find((r) => r.id === config.security.activeRole);

  // Render answer text with clickable inline citation buttons
  const renderCitedAnswer = (text: string) => {
    const parts = text.split(/(\[[A-Za-z0-9\-_.]+\])/g);
    return parts.map((part, idx) => {
      const match = part.match(/^\[([A-Za-z0-9\-_.]+)\]$/);
      if (match) {
        const key = match[1];
        const isKnown =
          result?.retrievedChunks.some((c) => c.citationKey === key) || key === 'SQL-RESULT';
        if (isKnown) {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSelectedCitation(key)}
              className={`inline-flex items-center font-mono text-xs font-medium px-1.5 py-0.5 mx-0.5 rounded border transition-colors cursor-pointer ${
                selectedCitation === key
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
              }`}
            >
              [{key}]
            </button>
          );
        }
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-6">
      {/* Query Bar & Active Role Switcher */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500">
              Live Server Execution · gemini-embedding-2 + gemini-4-hydrogen
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              {scenario.index}. {scenario.title} — Pipeline Runner
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <span className="font-medium text-slate-700 whitespace-nowrap">Active RBAC Role:</span>
              <select
                value={config.security.activeRole}
                onChange={(e) => onChangeRole(e.target.value as AccessRole)}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {scenario.availableRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={onJumpToLayers}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              Edit Layers
            </button>
          </div>
        </div>

        {activeRoleObj && (
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-slate-800">{activeRoleObj.label} Scope:</strong>{' '}
              {activeRoleObj.scopeSummary}
            </span>
            <span className="font-mono tabular-nums text-slate-500">
              Mode: {config.retrieval.mode} · Store: {config.retrieval.vectorStore} · Python Model:{' '}
              {config.embedding.modelId}
            </span>
          </div>
        )}

        {/* Query Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRunPipeline();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask an enterprise business question to test your editable RAG layers..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            {loading ? 'Executing Pipeline...' : 'Run Pipeline'}
          </button>
        </form>

        {/* Sample Prompts */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Enterprise Test Prompts</div>
          <div className="flex flex-wrap gap-2">
            {scenario.sampleQueries.map((sample, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setQuery(sample);
                  handleRunPipeline(sample);
                }}
                disabled={loading}
                className="text-left text-xs text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-blue-900 border border-slate-200 hover:border-blue-300 rounded-md px-3 py-1.5 transition-colors cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3 text-sm text-red-900"
        >
          <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Execution Error</div>
            <p className="text-xs text-red-800 mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 animate-pulse">
          <div className="h-4 w-48 bg-slate-200 rounded" />
          <div className="space-y-2">
            <div className="h-3 w-full bg-slate-100 rounded" />
            <div className="h-3 w-5/6 bg-slate-100 rounded" />
            <div className="h-3 w-4/6 bg-slate-100 rounded" />
          </div>
          <div className="grid grid-cols-4 gap-4 pt-3">
            <div className="h-14 bg-slate-100 rounded" />
            <div className="h-14 bg-slate-100 rounded" />
            <div className="h-14 bg-slate-100 rounded" />
            <div className="h-14 bg-slate-100 rounded" />
          </div>
        </div>
      )}

      {/* Empty Ready State */}
      {!loading && !result && !error && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-800">
            Ready to Run Live Enterprise Retrieval
          </div>
          <p className="text-xs text-slate-500 max-w-xl mx-auto leading-relaxed">
            Click any enterprise test prompt above or submit your own question. The server embeds your live editable records with{' '}
            <span className="font-mono">gemini-embedding-2</span>, applies your configured RBAC security trimming, hybrid/graph/SQL layers, and synthesizes a cited answer via{' '}
            <span className="font-mono">gemini-4-hydrogen</span>.
          </p>
        </div>
      )}

      {/* Populated Live Execution Results */}
      {!loading && result && (
        <div className="space-y-6">
          {/* Real Measured Run Telemetry Strip (Strictly real values from actual execution) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">End-to-End Runtime</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {(result.totalDurationMs / 1000).toFixed(2)}s
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {result.stages.length} pipeline stages executed
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">RBAC Security Trimming</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {result.securityStats.authorizedDocuments}/{result.securityStats.totalDocuments}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {result.securityStats.trimmedDocuments} restricted source(s) trimmed
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Mean Cosine Similarity</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {result.evaluation.avgRetrievedSimilarity.toFixed(3)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Across {result.retrievedChunks.length} retrieved chunks
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Verified Citations</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {result.citationsUsed.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                {result.evaluation.groundingVerdict}
              </div>
            </div>
          </div>

          {/* Grounded Answer */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Grounded Enterprise Synthesis
                </h3>
              </div>
              <div className="text-xs font-mono text-slate-500">
                Role: {result.activeRole} · ~{result.evaluation.contextTokensEstimate} context tokens
              </div>
            </div>

            <div className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
              {renderCitedAnswer(result.answer)}
            </div>

            {result.securityStats.trimmedDocuments > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs text-amber-950 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold">
                    Security Trimming Active ({result.securityStats.trimmedDocuments} Source
                    {result.securityStats.trimmedDocuments > 1 ? 's' : ''} Blocked Pre-LLM):
                  </strong>{' '}
                  {result.securityStats.trimmedTitles.join(', ')}. Switch RBAC role above to compare authorized access.
                </div>
              </div>
            )}
          </section>

          {/* Detected Evidentiary Conflicts (Insurance / Pharma) */}
          {result.conflicts && result.conflicts.length > 0 && (
            <section className="bg-white border border-amber-300 rounded-lg p-6 space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Surfaced Evidentiary Conflicts ({result.conflicts.length})
                </h3>
              </div>
              <p className="text-xs text-slate-600">
                Conflict detection preserved contradictory claims side-by-side for human review instead of silently collapsing them.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Topic</th>
                      <th className="py-2 pr-3 font-medium">Source A Claim</th>
                      <th className="py-2 pr-3 font-medium">Source B Contradiction</th>
                      <th className="py-2 font-medium">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.conflicts.map((c, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 align-top">
                          {c.topic}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700 align-top">
                          <div className="font-mono text-[11px] text-slate-500">{c.sourceA}</div>
                          <div>{c.claimA}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700 align-top">
                          <div className="font-mono text-[11px] text-slate-500">{c.sourceB}</div>
                          <div>{c.claimB}</div>
                        </td>
                        <td className="py-2.5 align-top font-semibold text-red-700">
                          {c.severity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Level 5 Agentic Plan & Traversed Knowledge Graph */}
          {(result.agenticPlan?.length || result.graphTraversal) && (
            <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Agentic Query Plan &amp; Knowledge Graph Traversal
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Multi-step decomposition and highlighted entity neighborhood traversed within {config.retrieval.graphMaxHops} hop(s).
                </p>
              </div>

              {result.agenticPlan && result.agenticPlan.length > 0 && (
                <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {result.agenticPlan.map((step, idx) => (
                    <li
                      key={idx}
                      className="p-3 rounded-md bg-slate-50 border border-slate-200 text-slate-700"
                    >
                      <span className="font-mono text-blue-700 font-semibold block mb-1">
                        Step 0{idx + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
              )}

              {scenario.graphNodes && scenario.graphEdges && (
                <KnowledgeGraphSvg
                  nodes={scenario.graphNodes}
                  edges={scenario.graphEdges}
                  highlightedNodeIds={
                    result.graphTraversal
                      ? new Set(result.graphTraversal.matchedNodes.map((n) => n.id))
                      : undefined
                  }
                />
              )}
            </section>
          )}

          {/* Level 6 Text-to-SQL Execution & Interactive Sandbox */}
          {activeSqlView && (
            <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Generated Read-Only SQL &amp; Live Database Result
                  </h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    activeSqlView.validationStatus === 'VALID_READ_ONLY'
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {activeSqlView.validationStatus === 'VALID_READ_ONLY' ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <ShieldAlert className="w-4 h-4" />
                  )}
                  {activeSqlView.validationStatus}
                </span>
              </div>

              <div className="space-y-2">
                <textarea
                  rows={5}
                  value={customSql}
                  onChange={(e) => setCustomSql(e.target.value)}
                  className="w-full p-3 text-xs font-mono bg-slate-950 text-slate-100 rounded-md border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-600">{activeSqlView.validationMessage}</span>
                  <button
                    type="button"
                    onClick={handleRunCustomSql}
                    disabled={sqlRunning}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    {sqlRunning ? 'Validating...' : 'Re-Run Edited SQL'}
                  </button>
                </div>
              </div>

              {activeSqlView.columns.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        {activeSqlView.columns.map((col) => (
                          <th key={col} className="px-3 py-2 font-mono font-semibold whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeSqlView.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          {activeSqlView.columns.map((col) => {
                            const val = row[col];
                            const isNum = typeof val === 'number';
                            return (
                              <td
                                key={col}
                                className={`px-3 py-2 text-slate-800 whitespace-nowrap ${
                                  isNum ? 'font-mono tabular-nums text-right' : ''
                                }`}
                              >
                                {val === null || val === undefined
                                  ? '—'
                                  : isNum
                                  ? val.toLocaleString()
                                  : String(val)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Retrieved Chunks Audit Table */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Retrieved &amp; Ranked Context Provenance
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any inline citation in the answer above to inspect its exact retrieved passage.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {result.retrievedChunks.length} chunk(s) sent to LLM
              </span>
            </div>

            {result.retrievedChunks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Zero authorized chunks passed RBAC filtering for role{' '}
                <span className="font-mono">{result.activeRole}</span>.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Citation Key</th>
                      <th className="px-4 py-2.5 font-medium">Source &amp; Passage</th>
                      <th className="px-4 py-2.5 font-medium text-right">Dense Cosine</th>
                      <th className="px-4 py-2.5 font-medium text-right">BM25 Lexical</th>
                      <th className="px-4 py-2.5 font-medium text-right">Reliability</th>
                      <th className="px-4 py-2.5 font-medium text-right">Final Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.retrievedChunks.map((chunk) => {
                      const highlighted = selectedCitation === chunk.citationKey;
                      return (
                        <tr
                          key={chunk.docId}
                          className={highlighted ? 'bg-blue-50/70' : 'hover:bg-slate-50/80'}
                        >
                          <td className="px-4 py-3 align-top font-mono font-semibold text-blue-800 whitespace-nowrap">
                            [{chunk.citationKey}]
                          </td>
                          <td className="px-4 py-3 align-top max-w-xl">
                            <div className="font-semibold text-slate-900">{chunk.title}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {chunk.sourceSystem} · {chunk.section} · {chunk.effectiveDate}
                            </div>
                            <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                              {chunk.content}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top text-right font-mono tabular-nums text-slate-700">
                            {chunk.denseScore.toFixed(3)}
                          </td>
                          <td className="px-4 py-3 align-top text-right font-mono tabular-nums text-slate-700">
                            {chunk.sparseScore.toFixed(3)}
                          </td>
                          <td className="px-4 py-3 align-top text-right font-mono tabular-nums text-slate-700">
                            {Math.round(chunk.reliabilityWeight * 100)}%
                          </td>
                          <td className="px-4 py-3 align-top text-right font-mono tabular-nums font-semibold text-slate-900">
                            {chunk.finalRankScore.toFixed(3)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Execution Stage Trace */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Stage-by-Stage Execution Audit</h3>
            <div className="divide-y divide-slate-100">
              {result.stages.map((st, idx) => (
                <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      0{idx + 1}. {st.stage}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">{st.summary}</div>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                    {st.durationMs} ms · {st.status}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
