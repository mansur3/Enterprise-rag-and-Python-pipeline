import React, { useState } from 'react';
import { ArrowRight, CheckSquare, Square } from 'lucide-react';
import type { EnterpriseScenario, ScenarioId } from '../types/rag';

interface MaturityMatrixProps {
  scenarios: EnterpriseScenario[];
  activeScenarioId: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
}

const WHEN_TO_USE_RAG = [
  { problem: 'Employee handbook & HR SOPs', needed: 'Yes', reason: 'Private, enterprise-specific, updated periodically' },
  { problem: 'Product & equipment manuals', needed: 'Yes', reason: 'Long-tail technical tolerances and SKU details' },
  { problem: 'Enterprise SQL databases', needed: 'Yes', reason: 'Live structured transactional data and KPI formulas' },
  { problem: 'Frequently changing regulatory filings', needed: 'Yes', reason: 'Training cutoffs go stale; retrieval stays current' },
  { problem: 'General math or language translation', needed: 'No', reason: 'Core model reasoning/language capability; retrieval only adds latency' },
  { problem: 'Generic boilerplate code generation', needed: 'Usually No', reason: 'Only needed when targeting private internal APIs or libraries' },
];

const PRELAUNCH_CHECKLIST = [
  { id: 'chunking', label: 'Clause-aware semantic chunking with version & date metadata (no blind fixed character splits)' },
  { id: 'hybrid', label: 'Hybrid dense + BM25 lexical search enabled for part numbers, policy codes, and asset IDs' },
  { id: 'rbac', label: 'Query-time RBAC security trimming enforced before chunks enter the LLM context window' },
  { id: 'conflicts', label: 'Multi-source conflict surfacing enabled so contradictory evidence is never silently averaged away' },
  { id: 'sql', label: 'Read-only SELECT SQL guardrail and curated business KPI glossary active for Text-to-SQL' },
  { id: 'eval', label: 'Retrieval quality (recall/precision) and generation faithfulness evaluated independently' },
];

export const MaturityMatrix: React.FC<MaturityMatrixProps> = ({
  scenarios,
  activeScenarioId,
  onSelectScenario,
}) => {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({
    chunking: true,
    rbac: true,
    sql: true,
  });

  const toggleCheck = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      {/* Comparative Analysis Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200">
          <div className="text-xs text-slate-500">
            Enterprise Architecture Reference · Maturity Levels 1 through 6
          </div>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Comparative Enterprise RAG Maturity Matrix
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Match architectural sophistication to the shape of the underlying knowledge. Click any row to load its editable layers and Python modules.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-5 py-3 font-semibold">Scenario</th>
                <th className="px-4 py-3 font-semibold">Industry</th>
                <th className="px-4 py-3 font-semibold">Maturity</th>
                <th className="px-3 py-3 font-semibold text-center" title="Vector Search">V</th>
                <th className="px-3 py-3 font-semibold text-center" title="Hybrid Search">H</th>
                <th className="px-3 py-3 font-semibold text-center" title="Graph RAG">G</th>
                <th className="px-3 py-3 font-semibold text-center" title="Agentic AI">A</th>
                <th className="px-3 py-3 font-semibold text-center" title="Structured Data / SQL">S</th>
                <th className="px-3 py-3 font-semibold text-center" title="Multimodal">M</th>
                <th className="px-4 py-3 font-semibold">Complexity</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scenarios.map((sc) => {
                const isCurrent = sc.id === activeScenarioId;
                return (
                  <tr
                    key={sc.id}
                    className={isCurrent ? 'bg-blue-50/60' : 'hover:bg-slate-50'}
                  >
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      <span className="font-mono text-slate-400 mr-2">{sc.index}</span>
                      {sc.title}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{sc.industry}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-700 whitespace-nowrap">
                      Level {sc.maturityLevel}
                    </td>
                    <td className="px-3 py-3.5 text-center font-mono">
                      {sc.techniques.vector ? '✓' : '–'}
                    </td>
                    <td className="px-3 py-3.5 text-center font-mono">
                      {sc.techniques.hybrid ? '✓' : '–'}
                    </td>
                    <td className="px-3 py-3.5 text-center font-mono">
                      {sc.techniques.graph ? '✓' : '–'}
                    </td>
                    <td className="px-3 py-3.5 text-center font-mono">
                      {sc.techniques.agentic ? '✓' : '–'}
                    </td>
                    <td className="px-3 py-3.5 text-center font-mono">
                      {sc.techniques.structured ? '✓' : '–'}
                    </td>
                    <td className="px-3 py-3.5 text-center font-mono">
                      {sc.techniques.multimodal ? '✓' : '–'}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{sc.complexity}</td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectScenario(sc.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap cursor-pointer"
                      >
                        {isCurrent ? 'Open Layers' : 'Load Use Case'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-[11px] font-mono text-slate-500">
          Legend: V = Vector Search · H = Hybrid Search (BM25 + RRF) · G = Graph RAG · A = Agentic Planning · S = Structured Data / SQL · M = Multimodal Late Fusion
        </div>
      </section>

      {/* Two-Column Architectural Governance Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Decision Rubric: When Should You Use RAG?
          </h3>
          <p className="text-xs text-slate-600">
            RAG closes knowledge gaps (private, current, permissioned data). Avoid adding retrieval latency to pure reasoning or translation tasks.
          </p>
          <div className="divide-y divide-slate-100 text-xs">
            {WHEN_TO_USE_RAG.map((row, idx) => (
              <div key={idx} className="py-2.5 flex items-start justify-between gap-4">
                <div>
                  <div className="font-semibold text-slate-900">{row.problem}</div>
                  <div className="text-slate-600 mt-0.5">{row.reason}</div>
                </div>
                <span
                  className={`font-mono font-semibold shrink-0 ${
                    row.needed === 'Yes' ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {row.needed}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Production Governance Pre-Launch Checklist
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {Object.values(checkedItems).filter(Boolean).length}/{PRELAUNCH_CHECKLIST.length} verified
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Avoid the most common production RAG failures: poor chunking, missing RBAC trimming, unvalidated SQL, and missing structural citations.
          </p>
          <div className="divide-y divide-slate-100">
            {PRELAUNCH_CHECKLIST.map((item) => {
              const checked = !!checkedItems[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleCheck(item.id)}
                  className="w-full py-2.5 text-left flex items-start gap-2.5 text-xs text-slate-700 hover:text-slate-950 cursor-pointer"
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span className={checked ? 'line-through text-slate-400' : ''}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
