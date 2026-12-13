export type ScenarioId =
  | 'hr-policy'
  | 'manufacturing-copilot'
  | 'insurance-claims'
  | 'pharma-research'
  | 'digital-twin'
  | 'project-analytics';

export type LayerType =
  | 'sources'
  | 'chunking'
  | 'embedding'
  | 'retrieval'
  | 'reranking'
  | 'security'
  | 'synthesis';

export type ChunkingStrategy =
  | 'clause_semantic'
  | 'recursive_character'
  | 'markdown_structure'
  | 'late_chunking'
  | 'schema_metadata';

export type EmbeddingModelId =
  | 'gemini-embedding-2'
  | 'BAAI/bge-m3'
  | 'intfloat/e5-large-v2'
  | 'sentence-transformers/all-mpnet-base-v2'
  | 'text-embedding-3-large'
  | 'embed-english-v3.0'
  | 'nomic-ai/nomic-embed-text-v1.5'
  | 'pritamdeka/S-PubMedBert-MS-MARCO'
  | 'vidore/colpali-v1.2';

export type VectorStoreId =
  | 'pgvector'
  | 'qdrant'
  | 'pinecone'
  | 'weaviate'
  | 'milvus'
  | 'faiss';

export type RetrievalMode =
  | 'dense_vector'
  | 'hybrid_rrf'
  | 'multi_source_federated'
  | 'agentic_graph'
  | 'multimodal_federated_graph'
  | 'text_to_sql';

export type RerankerModelId =
  | 'none'
  | 'BAAI/bge-reranker-v2-m3'
  | 'cross-encoder/ms-marco-MiniLM-L-12-v2'
  | 'rerank-v3.5'
  | 'llm-evidence-ranker';

export type AccessRole =
  | 'employee'
  | 'hr_manager'
  | 'plant_technician'
  | 'claims_investigator'
  | 'senior_auditor'
  | 'clinical_researcher'
  | 'aerospace_engineer'
  | 'vp_delivery'
  | 'project_manager'
  | 'external_contractor';

export interface KnowledgeDocument {
  id: string;
  title: string;
  sourceSystem: string;
  section: string;
  modality: 'text' | 'structured_log' | 'transcript' | 'cad_blueprint' | 'iot_telemetry' | 'schema_table' | 'clinical_trial';
  effectiveDate: string;
  allowedRoles: AccessRole[];
  reliabilityWeight: number; // 0.1 - 1.0 (used in Pharma/Evidence ranking)
  content: string;
  metadata: Record<string, string>;
}

export interface GraphNode {
  id: string;
  label: string;
  type: 'Compound' | 'Trial' | 'Publication' | 'Patent' | 'Asset' | 'Component' | 'Supplier' | 'Incident' | 'Regulation';
  properties: Record<string, string>;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: string;
  weight?: number;
}

export interface SqlTableMeta {
  tableName: string;
  description: string;
  columns: { name: string; type: string; description: string }[];
  foreignKeys: string[];
  sampleValues?: string;
}

export interface LayerConfig {
  id: LayerType;
  name: string;
  enabled: boolean;
  description: string;
}

export interface ScenarioArchitectureConfig {
  scenarioId: ScenarioId;
  layersOrder: LayerConfig[];
  chunking: {
    strategy: ChunkingStrategy;
    pythonModule: 'langchain-text-splitters' | 'llama-index' | 'chonkie' | 'unstructured' | 'docling';
    chunkSize: number;
    chunkOverlap: number;
    preserveClauses: boolean;
    metadataFields: string[];
  };
  embedding: {
    modelId: EmbeddingModelId;
    secondaryMultimodalModel?: EmbeddingModelId;
    dimensions: number;
    normalizeL2: boolean;
    sparseHybridVectors: boolean;
    batchSize: number;
    runtimeDevice: 'api' | 'cuda' | 'mps' | 'cpu';
  };
  retrieval: {
    mode: RetrievalMode;
    vectorStore: VectorStoreId;
    topK: number;
    denseWeight: number; // alpha for hybrid search (0.0 - 1.0)
    rrfK: number;
    enableQueryRouter: boolean;
    enableRecencyBoost: boolean;
    graphMaxHops: number;
    federatedTimeoutMs: number;
    gracefulDegradation: boolean;
  };
  reranking: {
    modelId: RerankerModelId;
    topN: number;
    enableConflictDetection: boolean;
    enableEvidenceWeighting: boolean;
    enableMultimodalLateFusion: boolean;
  };
  security: {
    activeRole: AccessRole;
    enforceQueryTimeTrimming: boolean;
    piiRedaction: boolean;
    readOnlySqlOnly: boolean;
    auditLogging: boolean;
  };
  synthesis: {
    systemPrompt: string;
    strictGrounding: boolean;
    citationStyle: 'inline_bracket' | 'footnote_clause' | 'structured_table';
    enableFaithfulnessCheck: boolean;
  };
}

export interface EnterpriseScenario {
  id: ScenarioId;
  index: string;
  title: string;
  industry: string;
  maturityLevel: number;
  maturityLabel: string;
  complexity: 'Low' | 'Medium' | 'High' | 'Very High' | 'Highest' | 'Medium-High';
  businessProblem: string;
  whyExistingFails: string[];
  howRagSolves: string;
  businessImpact: string;
  knowledgeSourcesList: string[];
  techniques: {
    vector: boolean;
    hybrid: boolean;
    graph: boolean;
    agentic: boolean;
    structured: boolean;
    multimodal: boolean;
  };
  availableRoles: { id: AccessRole; label: string; scopeSummary: string }[];
  sampleQueries: string[];
  defaultConfig: ScenarioArchitectureConfig;
  documents: KnowledgeDocument[];
  graphNodes?: GraphNode[];
  graphEdges?: GraphEdge[];
  sqlTables?: SqlTableMeta[];
  businessGlossary?: { term: string; definition: string; sqlFormula: string }[];
  sampleSqlQueries?: { question: string; sql: string }[];
}

export interface RetrievedChunkResult {
  docId: string;
  title: string;
  sourceSystem: string;
  section: string;
  modality: string;
  effectiveDate: string;
  content: string;
  denseScore: number;
  sparseScore: number;
  fusedScore: number;
  reliabilityWeight: number;
  finalRankScore: number;
  citationKey: string;
}

export interface ExecutionStageTrace {
  stage: string;
  durationMs: number;
  status: 'completed' | 'skipped' | 'degraded';
  summary: string;
  details?: string[];
}

export interface DetectedConflict {
  topic: string;
  sourceA: string;
  claimA: string;
  sourceB: string;
  claimB: string;
  severity: 'High' | 'Medium';
}

export interface RagExecutionResult {
  query: string;
  scenarioId: ScenarioId;
  activeRole: AccessRole;
  embeddingEngineUsed: string;
  generationModelUsed: string;
  totalDurationMs: number;
  stages: ExecutionStageTrace[];
  securityStats: {
    totalDocuments: number;
    authorizedDocuments: number;
    trimmedDocuments: number;
    trimmedTitles: string[];
  };
  agenticPlan?: string[];
  graphTraversal?: {
    matchedNodes: GraphNode[];
    traversedEdges: GraphEdge[];
  };
  retrievedChunks: RetrievedChunkResult[];
  conflicts?: DetectedConflict[];
  sqlExecution?: {
    generatedSql: string;
    validationStatus: 'VALID_READ_ONLY' | 'BLOCKED_UNSAFE' | 'EXECUTION_ERROR';
    validationMessage: string;
    columns: string[];
    rows: Record<string, unknown>[];
    rowCount: number;
  };
  answer: string;
  citationsUsed: string[];
  evaluation: {
    citationCoveragePct: number;
    avgRetrievedSimilarity: number;
    groundingVerdict: string;
    contextTokensEstimate: number;
  };
}
