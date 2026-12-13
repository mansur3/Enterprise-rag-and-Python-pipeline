import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Database,
  FileText,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CHUNKING_STRATEGIES,
  EMBEDDING_MODELS,
  RERANKER_MODELS,
  VECTOR_STORES,
} from '../data/modelsCatalog';
import type {
  AccessRole,
  ChunkingStrategy,
  EmbeddingModelId,
  EnterpriseScenario,
  KnowledgeDocument,
  LayerType,
  RerankerModelId,
  RetrievalMode,
  ScenarioArchitectureConfig,
  VectorStoreId,
} from '../types/rag';
import { KnowledgeGraphSvg } from './KnowledgeGraphSvg';

interface LayerStudioProps {
  scenario: EnterpriseScenario;
  config: ScenarioArchitectureConfig;
  documents: KnowledgeDocument[];
  onChangeConfig: (next: ScenarioArchitectureConfig) => void;
  onChangeDocuments: (next: KnowledgeDocument[]) => void;
  onResetDefaults: () => void;
  onJumpToRunner: () => void;
}

const LAYER_ICONS: Record<LayerType, React.ReactNode> = {
  sources: <Database className="w-4 h-4" />,
  chunking: <FileText className="w-4 h-4" />,
  embedding: <Layers className="w-4 h-4" />,
  retrieval: <Search className="w-4 h-4" />,
  reranking: <Sliders className="w-4 h-4" />,
  security: <Lock className="w-4 h-4" />,
  synthesis: <Sparkles className="w-4 h-4" />,
};

const RETRIEVAL_MODES: { id: RetrievalMode; label: string; levelHint: string }[] = [
  { id: 'dense_vector', label: 'Dense Vector Search', levelHint: 'Level 1–2' },
  { id: 'hybrid_rrf', label: 'Hybrid Vector + BM25 + SQL (RRF)', levelHint: 'Level 3' },
  { id: 'multi_source_federated', label: 'Multi-Source Federated Fan-Out', levelHint: 'Level 4' },
  { id: 'agentic_graph', label: 'Agentic Planner + Knowledge Graph', levelHint: 'Level 5' },
  { id: 'multimodal_federated_graph', label: 'Federated + Multimodal + Graph', levelHint: 'Level 5+' },
  { id: 'text_to_sql', label: 'Schema Metadata + Text-to-SQL', levelHint: 'Level 6' },
];

export const LayerStudio: React.FC<LayerStudioProps> = ({
  scenario,
  config,
  documents,
  onChangeConfig,
  onChangeDocuments,
  onResetDefaults,
  onJumpToRunner,
}) => {
  const [selectedLayer, setSelectedLayer] = useState<LayerType>('embedding');
  const [editingDocId, setEditingDocId] = useState<string | null>(documents[0]?.id ?? null);

  const toggleLayerEnabled = (layerId: LayerType) => {
    onChangeConfig({
      ...config,
      layersOrder: config.layersOrder.map((l) =>
        l.id === layerId ? { ...l, enabled: !l.enabled } : l
      ),
    });
  };

  const moveLayer = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= config.layersOrder.length) return;
    const next = [...config.layersOrder];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    onChangeConfig({ ...config, layersOrder: next });
  };

  const handleAddDocument = () => {
    const newId = `CUSTOM-${documents.length + 1}`;
    const newDoc: KnowledgeDocument = {
      id: newId,
      title: 'New Custom Enterprise Record',
      sourceSystem: scenario.knowledgeSourcesList[0] ?? 'Enterprise Repository',
      section: 'Custom Section 1.0',
      modality: 'text',
      effectiveDate: '2026-12-13',
      allowedRoles: [config.security.activeRole],
      reliabilityWeight: 0.9,
      content: 'Enter custom policy clause, technical specification, SAP log, or schema rule here...',
      metadata: { custom: 'true' },
    };
    onChangeDocuments([...documents, newDoc]);
    setEditingDocId(newId);
  };

  const handleUpdateDoc = (docId: string, patch: Partial<KnowledgeDocument>) => {
    onChangeDocuments(documents.map((d) => (d.id === docId ? { ...d, ...patch } : d)));
  };

  const handleDeleteDoc = (docId: string) => {
    const next = documents.filter((d) => d.id !== docId);
    onChangeDocuments(next);
    if (editingDocId === docId) {
      setEditingDocId(next[0]?.id ?? null);
    }
  };

  const toggleDocRole = (doc: KnowledgeDocument, role: AccessRole) => {
    const exists = doc.allowedRoles.includes(role);
    const allowedRoles = exists
      ? doc.allowedRoles.filter((r) => r !== role)
      : [...doc.allowedRoles, role];
    handleUpdateDoc(doc.id, { allowedRoles });
  };

  const activeEmbeddingSpec =
    EMBEDDING_MODELS.find((m) => m.id === config.embedding.modelId) ?? EMBEDDING_MODELS[0];
  const activeLayerObj =
    config.layersOrder.find((l) => l.id === selectedLayer) ?? config.layersOrder[0];

  const getLayerSummary = (id: LayerType): string => {
    switch (id) {
      case 'sources':
        return `${documents.length} live records · ${scenario.knowledgeSourcesList.length} systems`;
      case 'chunking':
        return `${config.chunking.pythonModule} · ${config.chunking.chunkSize} tok / ${config.chunking.chunkOverlap} overlap`;
      case 'embedding':
        return `${config.embedding.modelId} · ${config.embedding.dimensions}d`;
      case 'retrieval':
        return `${config.retrieval.vectorStore} · top-${config.retrieval.topK} · ${config.retrieval.mode.replace(/_/g, ' ')}`;
      case 'reranking':
        return config.reranking.modelId === 'none'
          ? 'Disabled (first-stage score)'
          : `${config.reranking.modelId} · top-${config.reranking.topN}`;
      case 'security':
        return `Role: ${config.security.activeRole} · Trim ${config.security.enforceQueryTimeTrimming ? 'On' : 'Off'}`;
      case 'synthesis':
        return `gemini-4-hydrogen · Strict ${config.synthesis.strictGrounding ? 'On' : 'Off'}`;
    }
  };

  const editingDoc = documents.find((d) => d.id === editingDocId) ?? documents[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Scenario Context Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">{scenario.industry}</span>
              <span aria-hidden="true">·</span>
              <span>{scenario.maturityLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Complexity: {scenario.complexity}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {scenario.index}. {scenario.title}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">{scenario.businessProblem}</p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Layers
            </button>
            <button
              type="button"
              onClick={onJumpToRunner}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Test in Live Runner
            </button>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="font-semibold text-slate-800 mb-1">Why Existing Process Fails</div>
            <p className="text-slate-600 leading-relaxed">{scenario.whyExistingFails[0]}</p>
          </div>
          <div>
            <div className="font-semibold text-slate-800 mb-1">RAG Architectural Resolution</div>
            <p className="text-slate-600 leading-relaxed">{scenario.howRagSolves}</p>
          </div>
          <div>
            <div className="font-semibold text-slate-800 mb-1">Measured Business Outcome</div>
            <p className="text-slate-600 leading-relaxed">{scenario.businessImpact}</p>
          </div>
        </div>
      </div>

      {/* Main Editable Layer Stack (Left) + Layer Configuration Inspector (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Editable Layer Stack */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Editable Architecture Layers</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any layer to edit models, parameters, or reorder execution flow.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {config.layersOrder.filter((l) => l.enabled).length}/{config.layersOrder.length} active
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {config.layersOrder.map((layer, index) => {
              const isSelected = layer.id === selectedLayer;
              return (
                <div
                  key={layer.id}
                  className={`px-4 py-3.5 transition-colors flex items-start gap-3 ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedLayer(layer.id)}
                    className="flex-1 text-left flex items-start gap-3 min-w-0 cursor-pointer"
                  >
                    <div
                      className={`mt-0.5 w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? 'bg-blue-700 text-white border-blue-700'
                          : layer.enabled
                          ? 'bg-slate-50 text-slate-700 border-slate-200'
                          : 'bg-slate-100 text-slate-400 border-slate-200'
                      }`}
                    >
                      {LAYER_ICONS[layer.id]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono tabular-nums text-slate-400">
                          0{index + 1}
                        </span>
                        <span
                          className={`text-sm font-semibold truncate ${
                            layer.enabled ? 'text-slate-900' : 'text-slate-400 line-through'
                          }`}
                        >
                          {layer.name}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-slate-500 truncate mt-0.5">
                        {getLayerSummary(layer.id)}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => moveLayer(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move ${layer.name} up`}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(index, 1)}
                      disabled={index === config.layersOrder.length - 1}
                      aria-label={`Move ${layer.name} down`}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLayerEnabled(layer.id)}
                      aria-pressed={layer.enabled}
                      className={`ml-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                        layer.enabled
                          ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {layer.enabled ? 'Enabled' : 'Bypassed'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Deep Layer Inspector */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <div className="text-xs text-slate-500">
                Layer Inspector · Synced to Python Code &amp; Live Engine
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-0.5">{activeLayerObj.name}</h2>
              <p className="text-xs text-slate-600 mt-1">{activeLayerObj.description}</p>
            </div>
            <button
              type="button"
              onClick={() => toggleLayerEnabled(activeLayerObj.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 cursor-pointer ${
                activeLayerObj.enabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-amber-300 bg-amber-50 text-amber-800'
              }`}
            >
              {activeLayerObj.enabled ? 'Active in Pipeline' : 'Bypassed in Pipeline'}
            </button>
          </div>

          <div className="pt-5 space-y-5">
            {/* LAYER 1: KNOWLEDGE SOURCES & EDITABLE CORPUS */}
            {selectedLayer === 'sources' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-600">
                    Edit any enterprise document, SAP record, transcript, or schema definition below. Changes are embedded live when you run queries.
                  </div>
                  <button
                    type="button"
                    onClick={handleAddDocument}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Record
                  </button>
                </div>

                {/* Record selector strip */}
                <div className="flex flex-wrap gap-1.5">
                  {documents.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setEditingDocId(doc.id)}
                      className={`px-2.5 py-1.5 text-xs font-mono rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        editingDoc?.id === doc.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {doc.id}
                    </button>
                  ))}
                </div>

                {editingDoc ? (
                  <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3.5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Document Title</span>
                        <input
                          type="text"
                          value={editingDoc.title}
                          onChange={(e) => handleUpdateDoc(editingDoc.id, { title: e.target.value })}
                          className="mt-1 w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Source System</span>
                        <input
                          type="text"
                          value={editingDoc.sourceSystem}
                          onChange={(e) =>
                            handleUpdateDoc(editingDoc.id, { sourceSystem: e.target.value })
                          }
                          className="mt-1 w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Section / Clause</span>
                        <input
                          type="text"
                          value={editingDoc.section}
                          onChange={(e) => handleUpdateDoc(editingDoc.id, { section: e.target.value })}
                          className="mt-1 w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Effective Date</span>
                        <input
                          type="date"
                          value={editingDoc.effectiveDate}
                          onChange={(e) =>
                            handleUpdateDoc(editingDoc.id, { effectiveDate: e.target.value })
                          }
                          className="mt-1 w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">
                          Reliability Weight ({Math.round(editingDoc.reliabilityWeight * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={editingDoc.reliabilityWeight}
                          onChange={(e) =>
                            handleUpdateDoc(editingDoc.id, {
                              reliabilityWeight: Number(e.target.value),
                            })
                          }
                          className="mt-2.5 w-full accent-blue-700"
                        />
                      </label>
                    </div>

                    <div>
                      <span className="text-xs font-medium text-slate-700 block mb-1.5">
                        Authorized RBAC Roles (Query-Time Security Trimming)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {scenario.availableRoles.map((role) => {
                          const checked = editingDoc.allowedRoles.includes(role.id);
                          return (
                            <button
                              key={role.id}
                              type="button"
                              onClick={() => toggleDocRole(editingDoc, role.id)}
                              className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                                checked
                                  ? 'bg-blue-700 text-white border-blue-700'
                                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {role.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="block">
                      <span className="text-xs font-medium text-slate-700">
                        Record Content (Indexed &amp; Embedded Live)
                      </span>
                      <textarea
                        rows={4}
                        value={editingDoc.content}
                        onChange={(e) => handleUpdateDoc(editingDoc.id, { content: e.target.value })}
                        className="mt-1 w-full px-3 py-2 text-xs leading-relaxed font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </label>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        Modality: {editingDoc.modality} · {editingDoc.content.length} chars
                      </span>
                      {documents.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(editingDoc.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove Record
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-6 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-lg">
                    No records in this knowledge layer. Click Add Record to create one.
                  </div>
                )}

                {scenario.graphNodes && scenario.graphEdges && (
                  <div className="space-y-2 pt-2">
                    <div className="text-xs font-semibold text-slate-800">
                      Connected Knowledge Graph Entities ({scenario.graphNodes.length} Nodes ·{' '}
                      {scenario.graphEdges.length} Relationships)
                    </div>
                    <KnowledgeGraphSvg nodes={scenario.graphNodes} edges={scenario.graphEdges} />
                  </div>
                )}
              </div>
            )}

            {/* LAYER 2: INGESTION & CHUNKING */}
            {selectedLayer === 'chunking' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Chunking Strategy</span>
                    <select
                      value={config.chunking.strategy}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          chunking: {
                            ...config.chunking,
                            strategy: e.target.value as ChunkingStrategy,
                          },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {CHUNKING_STRATEGIES.map((cs) => (
                        <option key={cs.id} value={cs.id}>
                          {cs.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Python Ingestion Module</span>
                    <select
                      value={config.chunking.pythonModule}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          chunking: {
                            ...config.chunking,
                            pythonModule: e.target
                              .value as ScenarioArchitectureConfig['chunking']['pythonModule'],
                          },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="langchain-text-splitters">langchain-text-splitters</option>
                      <option value="llama-index">llama-index-core</option>
                      <option value="docling">docling (IBM Structural PDF)</option>
                      <option value="unstructured">unstructured[pdf]</option>
                      <option value="chonkie">chonkie (Semantic Chunker)</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">
                      Chunk Size:{' '}
                      <strong className="font-mono tabular-nums">
                        {config.chunking.chunkSize} tokens
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={200}
                      max={1500}
                      step={50}
                      value={config.chunking.chunkSize}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          chunking: { ...config.chunking, chunkSize: Number(e.target.value) },
                        })
                      }
                      className="mt-2 w-full accent-blue-700"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">
                      Chunk Overlap:{' '}
                      <strong className="font-mono tabular-nums">
                        {config.chunking.chunkOverlap} tokens
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={250}
                      step={10}
                      value={config.chunking.chunkOverlap}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          chunking: { ...config.chunking, chunkOverlap: Number(e.target.value) },
                        })
                      }
                      className="mt-2 w-full accent-blue-700"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700">
                    Indexed Metadata Fields (comma-separated for pre-filtering &amp; citations)
                  </span>
                  <input
                    type="text"
                    value={config.chunking.metadataFields.join(', ')}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        chunking: {
                          ...config.chunking,
                          metadataFields: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-3">
                  {CHUNKING_STRATEGIES.find((c) => c.id === config.chunking.strategy)?.description}
                </p>
              </div>
            )}

            {/* LAYER 3: EMBEDDING MODEL & VECTORS */}
            {selectedLayer === 'embedding' && (
              <div className="space-y-4">
                <div>
                  <span className="text-xs font-medium text-slate-700 block mb-2">
                    Select Python Embedding Model (Updates generated Python modules &amp; requirements.txt)
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {EMBEDDING_MODELS.map((model) => {
                      const active = model.id === config.embedding.modelId;
                      return (
                        <button
                          key={model.id}
                          type="button"
                          onClick={() =>
                            onChangeConfig({
                              ...config,
                              embedding: {
                                ...config.embedding,
                                modelId: model.id as EmbeddingModelId,
                                dimensions: model.dimensions,
                                sparseHybridVectors: model.supportsSparse,
                              },
                            })
                          }
                          className={`p-3 text-left rounded-md border transition-colors cursor-pointer ${
                            active
                              ? 'border-blue-700 bg-blue-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono font-semibold text-slate-900 truncate">
                              {model.id}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                              {model.dimensions}d
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {model.provider} · {model.domainFit}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 space-y-1">
                  <div className="font-semibold text-slate-900">
                    Active Model Profile: <span className="font-mono">{activeEmbeddingSpec.id}</span>
                  </div>
                  <p className="text-slate-600">{activeEmbeddingSpec.description}</p>
                  <div className="font-mono text-[11px] text-slate-500 pt-1">
                    Package: {activeEmbeddingSpec.pythonPackage} · Max Context:{' '}
                    {activeEmbeddingSpec.maxTokens} tokens · Multimodal:{' '}
                    {activeEmbeddingSpec.supportsMultimodal ? 'Yes' : 'No'} · Sparse Lexical:{' '}
                    {activeEmbeddingSpec.supportsSparse ? 'Native' : 'Paired BM25'}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Output Dimensions</span>
                    <select
                      value={config.embedding.dimensions}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          embedding: { ...config.embedding, dimensions: Number(e.target.value) },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
                    >
                      <option value={128}>128 (ColPali Patch)</option>
                      <option value={384}>384 (Compact)</option>
                      <option value={768}>768 (Balanced)</option>
                      <option value={1024}>1024 (BGE-M3 / E5)</option>
                      <option value={1536}>1536 (Matryoshka)</option>
                      <option value={3072}>3072 (Full Large)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Runtime Target</span>
                    <select
                      value={config.embedding.runtimeDevice}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          embedding: {
                            ...config.embedding,
                            runtimeDevice: e.target
                              .value as ScenarioArchitectureConfig['embedding']['runtimeDevice'],
                          },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
                    >
                      <option value="api">Managed API</option>
                      <option value="cuda">NVIDIA CUDA (FP16)</option>
                      <option value="mps">Apple Silicon (MPS)</option>
                      <option value="cpu">On-Premises CPU</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Batch Size</span>
                    <input
                      type="number"
                      min={1}
                      max={256}
                      value={config.embedding.batchSize}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          embedding: {
                            ...config.embedding,
                            batchSize: Math.max(1, Number(e.target.value)),
                          },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-5 pt-1 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.embedding.normalizeL2}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          embedding: { ...config.embedding, normalizeL2: e.target.checked },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    L2-Normalize Vectors (Cosine Dot-Product)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.embedding.sparseHybridVectors}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          embedding: {
                            ...config.embedding,
                            sparseHybridVectors: e.target.checked,
                          },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    Emit Sparse Lexical Vectors alongside Dense
                  </label>
                </div>
              </div>
            )}

            {/* LAYER 4: RETRIEVAL, ROUTING & VECTOR INDEX */}
            {selectedLayer === 'retrieval' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Retrieval Technique</span>
                    <select
                      value={config.retrieval.mode}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          retrieval: {
                            ...config.retrieval,
                            mode: e.target.value as RetrievalMode,
                          },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                    >
                      {RETRIEVAL_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.levelHint})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Vector Index Engine</span>
                    <select
                      value={config.retrieval.vectorStore}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          retrieval: {
                            ...config.retrieval,
                            vectorStore: e.target.value as VectorStoreId,
                          },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                    >
                      {VECTOR_STORES.map((vs) => (
                        <option key={vs.id} value={vs.id}>
                          {vs.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">
                      Top-K Candidates:{' '}
                      <strong className="font-mono tabular-nums">{config.retrieval.topK}</strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={config.retrieval.topK}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          retrieval: { ...config.retrieval, topK: Number(e.target.value) },
                        })
                      }
                      className="mt-2 w-full accent-blue-700"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">
                      Hybrid Alpha (Dense):{' '}
                      <strong className="font-mono tabular-nums">
                        {Math.round(config.retrieval.denseWeight * 100)}% / BM25{' '}
                        {Math.round((1 - config.retrieval.denseWeight) * 100)}%
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={config.retrieval.denseWeight}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          retrieval: { ...config.retrieval, denseWeight: Number(e.target.value) },
                        })
                      }
                      className="mt-2 w-full accent-blue-700"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">
                      Graph Max Hops:{' '}
                      <strong className="font-mono tabular-nums">
                        {config.retrieval.graphMaxHops}
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      value={config.retrieval.graphMaxHops}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          retrieval: { ...config.retrieval, graphMaxHops: Number(e.target.value) },
                        })
                      }
                      className="mt-2 w-full accent-blue-700"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-5 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.retrieval.enableQueryRouter}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          retrieval: { ...config.retrieval, enableQueryRouter: e.target.checked },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    Parallel Query Router (Unstructured + Structured)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.retrieval.enableRecencyBoost}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          retrieval: { ...config.retrieval, enableRecencyBoost: e.target.checked },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    Weight Recent Maintenance / Policy Dates
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.retrieval.gracefulDegradation}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          retrieval: { ...config.retrieval, gracefulDegradation: e.target.checked },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    Graceful Connector Degradation
                  </label>
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-3">
                  {VECTOR_STORES.find((v) => v.id === config.retrieval.vectorStore)?.notes}
                </p>
              </div>
            )}

            {/* LAYER 5: RERANKING, FUSION & CONFLICT DETECTION */}
            {selectedLayer === 'reranking' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Second-Stage Reranker</span>
                    <select
                      value={config.reranking.modelId}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          reranking: {
                            ...config.reranking,
                            modelId: e.target.value as RerankerModelId,
                          },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                    >
                      {RERANKER_MODELS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">
                      Reranked Top-N Sent to LLM:{' '}
                      <strong className="font-mono tabular-nums">{config.reranking.topN}</strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      value={config.reranking.topN}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          reranking: { ...config.reranking, topN: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-blue-700"
                    />
                  </label>
                </div>

                <div className="space-y-2.5 text-xs text-slate-700">
                  <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={config.reranking.enableConflictDetection}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          reranking: {
                            ...config.reranking,
                            enableConflictDetection: e.target.checked,
                          },
                        })
                      }
                      className="mt-0.5 rounded accent-blue-700"
                    />
                    <span>
                      <strong className="text-slate-900 block">
                        Explicit Evidentiary Conflict Detection
                      </strong>
                      Runs a dedicated contradiction audit across retrieved sources (vital for Level 4 Insurance Claims &amp; Level 5 Pharma) instead of letting ranking silently discard disagreements.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={config.reranking.enableEvidenceWeighting}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          reranking: {
                            ...config.reranking,
                            enableEvidenceWeighting: e.target.checked,
                          },
                        })
                      }
                      className="mt-0.5 rounded accent-blue-700"
                    />
                    <span>
                      <strong className="text-slate-900 block">
                        Source Provenance &amp; Evidence Reliability Weighting
                      </strong>
                      Blends each document&apos;s provenance reliability weight (e.g., Phase IIb RCT 98% vs. Preliminary Lab Note 42%) into final context ranking.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={config.reranking.enableMultimodalLateFusion}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          reranking: {
                            ...config.reranking,
                            enableMultimodalLateFusion: e.target.checked,
                          },
                        })
                      }
                      className="mt-0.5 rounded accent-blue-700"
                    />
                    <span>
                      <strong className="text-slate-900 block">
                        Multimodal Late Fusion (Visual CAD + IoT Telemetry + Text)
                      </strong>
                      Preserves modality-specific retrieval paths and fuses visual drawings, sensor streams, and unstructured manuals at synthesis time.
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* LAYER 6: SECURITY TRIMMING & RBAC */}
            {selectedLayer === 'security' && (
              <div className="space-y-4">
                <div>
                  <span className="text-xs font-medium text-slate-700 block mb-2">
                    Active Requesting User Persona (Live RBAC Simulation)
                  </span>
                  <div className="grid grid-cols-1 gap-2">
                    {scenario.availableRoles.map((role) => {
                      const active = config.security.activeRole === role.id;
                      const permittedCount = documents.filter((d) =>
                        d.allowedRoles.includes(role.id)
                      ).length;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() =>
                            onChangeConfig({
                              ...config,
                              security: { ...config.security, activeRole: role.id },
                            })
                          }
                          className={`p-3 text-left rounded-md border transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                            active
                              ? 'border-blue-700 bg-blue-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900">{role.label}</div>
                            <div className="text-xs text-slate-600 mt-0.5">{role.scopeSummary}</div>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                            {permittedCount}/{documents.length} docs
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-700 pt-1">
                  <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.security.enforceQueryTimeTrimming}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          security: {
                            ...config.security,
                            enforceQueryTimeTrimming: e.target.checked,
                          },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    Query-Time Security Trimming (Pre-LLM)
                  </label>

                  <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.security.piiRedaction}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          security: { ...config.security, piiRedaction: e.target.checked },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    Redact Emails &amp; SSNs Before Synthesis
                  </label>

                  <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.security.readOnlySqlOnly}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          security: { ...config.security, readOnlySqlOnly: e.target.checked },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    Enforce Read-Only SELECT SQL Guardrail
                  </label>

                  <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.security.auditLogging}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          security: { ...config.security, auditLogging: e.target.checked },
                        })
                      }
                      className="rounded accent-blue-700"
                    />
                    Emit Structured Retrieval Audit Trail
                  </label>
                </div>
              </div>
            )}

            {/* LAYER 7: SYNTHESIS & CITATIONS */}
            {selectedLayer === 'synthesis' && (
              <div className="space-y-4">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700">
                    Editable Synthesis System Prompt (Applied live to gemini-4-hydrogen &amp; exported Python)
                  </span>
                  <textarea
                    rows={5}
                    value={config.synthesis.systemPrompt}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        synthesis: { ...config.synthesis, systemPrompt: e.target.value },
                      })
                    }
                    className="mt-1.5 w-full px-3 py-2 text-xs font-mono leading-relaxed bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700">Citation Structure</span>
                    <select
                      value={config.synthesis.citationStyle}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          synthesis: {
                            ...config.synthesis,
                            citationStyle: e.target
                              .value as ScenarioArchitectureConfig['synthesis']['citationStyle'],
                          },
                        })
                      }
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                    >
                      <option value="inline_bracket">Inline Structural Brackets [DOC-ID]</option>
                      <option value="footnote_clause">Clause &amp; Effective Date Footnotes</option>
                      <option value="structured_table">Executive Table + [SQL-RESULT]</option>
                    </select>
                  </label>

                  <div className="flex flex-col justify-end space-y-2 text-xs text-slate-700 pb-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.synthesis.strictGrounding}
                        onChange={(e) =>
                          onChangeConfig({
                            ...config,
                            synthesis: { ...config.synthesis, strictGrounding: e.target.checked },
                          })
                        }
                        className="rounded accent-blue-700"
                      />
                      Strict Context-Only Grounding (Abstain on Missing Data)
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.synthesis.enableFaithfulnessCheck}
                        onChange={(e) =>
                          onChangeConfig({
                            ...config,
                            synthesis: {
                              ...config.synthesis,
                              enableFaithfulnessCheck: e.target.checked,
                            },
                          })
                        }
                        className="rounded accent-blue-700"
                      />
                      Compute Structural Citation Coverage Verification
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
