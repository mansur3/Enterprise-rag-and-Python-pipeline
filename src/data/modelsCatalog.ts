import {
  ChunkingStrategy,
  EmbeddingModelId,
  RerankerModelId,
  VectorStoreId,
} from '../types/rag';

export interface EmbeddingModelSpec {
  id: EmbeddingModelId;
  provider: string;
  pythonPackage: string;
  dimensions: number;
  maxTokens: number;
  supportsSparse: boolean;
  supportsMultimodal: boolean;
  domainFit: string;
  description: string;
}

export const EMBEDDING_MODELS: EmbeddingModelSpec[] = [
  {
    id: 'gemini-embedding-2',
    provider: 'Google GenAI',
    pythonPackage: 'google-genai>=1.14.0',
    dimensions: 1536,
    maxTokens: 8192,
    supportsSparse: false,
    supportsMultimodal: true,
    domainFit: 'Multimodal Enterprise, Cross-Modal CAD/Docs/Audio',
    description: 'Unified multimodal embedding space supporting text, engineering diagrams, and audio transcripts with Matryoshka dimension scaling.',
  },
  {
    id: 'BAAI/bge-m3',
    provider: 'BAAI (FlagEmbedding)',
    pythonPackage: 'FlagEmbedding>=1.3.2',
    dimensions: 1024,
    maxTokens: 8192,
    supportsSparse: true,
    supportsMultimodal: false,
    domainFit: 'Hybrid Enterprise Search, Multilingual Policies & SAP Logs',
    description: 'Multi-functionality model producing dense, lexical sparse (SPLADE-like), and ColBERT multi-vector representations in a single pass.',
  },
  {
    id: 'intfloat/e5-large-v2',
    provider: 'Microsoft / HuggingFace',
    pythonPackage: 'sentence-transformers>=3.3.0',
    dimensions: 1024,
    maxTokens: 512,
    supportsSparse: false,
    supportsMultimodal: false,
    domainFit: 'High-Precision Enterprise HR & Legal Clauses',
    description: 'Asymmetric query/passage dense retriever using explicit query: and passage: prefixes for strong zero-shot recall.',
  },
  {
    id: 'sentence-transformers/all-mpnet-base-v2',
    provider: 'Sentence-Transformers',
    pythonPackage: 'sentence-transformers>=3.3.0',
    dimensions: 768,
    maxTokens: 384,
    supportsSparse: false,
    supportsMultimodal: false,
    domainFit: 'Low-Latency On-Premises CPU / Edge Deployment',
    description: 'Lightweight open-weights semantic encoder ideal for Level 1 bounded policy corpora with strict data residency.',
  },
  {
    id: 'text-embedding-3-large',
    provider: 'OpenAI',
    pythonPackage: 'openai>=1.58.0',
    dimensions: 3072,
    maxTokens: 8191,
    supportsSparse: false,
    supportsMultimodal: false,
    domainFit: 'Cross-System Federated Text & Schema Metadata',
    description: 'High-dimensional Matryoshka text embedding with strong semantic separation for SQL schema catalogs and multi-source claims.',
  },
  {
    id: 'embed-english-v3.0',
    provider: 'Cohere',
    pythonPackage: 'cohere>=5.13.0',
    dimensions: 1024,
    maxTokens: 512,
    supportsSparse: false,
    supportsMultimodal: false,
    domainFit: 'Enterprise Search with Input-Type Compression',
    description: 'Supports explicit search_document / search_query asymmetric modes and int8/binary quantization for large indices.',
  },
  {
    id: 'nomic-ai/nomic-embed-text-v1.5',
    provider: 'Nomic AI',
    pythonPackage: 'sentence-transformers>=3.3.0',
    dimensions: 768,
    maxTokens: 8192,
    supportsSparse: false,
    supportsMultimodal: false,
    domainFit: 'Long-Context SOPs & Full Clause Windows',
    description: 'Open-weights long-context Matryoshka encoder capable of indexing long regulatory sections without aggressive truncation.',
  },
  {
    id: 'pritamdeka/S-PubMedBert-MS-MARCO',
    provider: 'Biomedical NLP (HuggingFace)',
    pythonPackage: 'sentence-transformers>=3.3.0',
    dimensions: 768,
    maxTokens: 512,
    supportsSparse: false,
    supportsMultimodal: false,
    domainFit: 'Life Sciences, Clinical Trials & Pharmacology',
    description: 'Domain-adapted PubMedBERT fine-tuned on MS-MARCO for high recall on chemical compounds, endpoints, and adverse event terminology.',
  },
  {
    id: 'vidore/colpali-v1.2',
    provider: 'Illuin / HuggingFace Vision',
    pythonPackage: 'colpali-engine>=0.3.5',
    dimensions: 128,
    maxTokens: 2048,
    supportsSparse: false,
    supportsMultimodal: true,
    domainFit: 'CAD Blueprints, Schematics & Dense PDF Diagrams',
    description: 'Late-interaction Vision-Language patch retriever indexing raw CAD drawings and engineering diagrams without brittle OCR.',
  },
];

export const VECTOR_STORES: {
  id: VectorStoreId;
  name: string;
  pythonPackage: string;
  hybridNative: boolean;
  notes: string;
}[] = [
  {
    id: 'pgvector',
    name: 'PostgreSQL + pgvector',
    pythonPackage: 'psycopg[binary]>=3.2.0\npgvector>=0.3.6',
    hybridNative: true,
    notes: 'Combines HNSW dense vectors with PostgreSQL tsvector BM25 and native row-level security (RLS).',
  },
  {
    id: 'qdrant',
    name: 'Qdrant',
    pythonPackage: 'qdrant-client>=1.12.0',
    hybridNative: true,
    notes: 'High-throughput Rust vector engine with native dense + sparse vectors, RRF fusion, and fast payload RBAC filtering.',
  },
  {
    id: 'pinecone',
    name: 'Pinecone Serverless',
    pythonPackage: 'pinecone>=5.4.0',
    hybridNative: true,
    notes: 'Managed serverless vector index with namespace isolation and dot-product sparse-dense hybrid search.',
  },
  {
    id: 'weaviate',
    name: 'Weaviate',
    pythonPackage: 'weaviate-client>=4.9.0',
    hybridNative: true,
    notes: 'Built-in BM25 + HNSW hybrid alpha blending with rich schema metadata and multi-tenancy.',
  },
  {
    id: 'milvus',
    name: 'Milvus',
    pythonPackage: 'pymilvus>=2.5.0',
    hybridNative: true,
    notes: 'Distributed billion-scale vector store suited for fleet-wide engineering digital twins and multimodal embeddings.',
  },
  {
    id: 'faiss',
    name: 'FAISS (In-Process)',
    pythonPackage: 'faiss-cpu>=1.9.0\nrank-bm25>=0.2.2',
    hybridNative: false,
    notes: 'Zero-infrastructure local index paired with rank_bm25 for rapid air-gapped prototyping and evaluation.',
  },
];

export const RERANKER_MODELS: {
  id: RerankerModelId;
  name: string;
  pythonPackage: string;
  notes: string;
}[] = [
  {
    id: 'none',
    name: 'None (First-Stage Score Only)',
    pythonPackage: '',
    notes: 'Lowest latency; relies purely on vector or RRF hybrid ranking.',
  },
  {
    id: 'BAAI/bge-reranker-v2-m3',
    name: 'BAAI/bge-reranker-v2-m3 (Cross-Encoder)',
    pythonPackage: 'FlagEmbedding>=1.3.2',
    notes: 'Strong multilingual cross-encoder for re-scoring hybrid and multi-source candidates.',
  },
  {
    id: 'cross-encoder/ms-marco-MiniLM-L-12-v2',
    name: 'MS-MARCO MiniLM-L-12-v2',
    pythonPackage: 'sentence-transformers>=3.3.0',
    notes: 'Fast CPU-friendly cross-encoder for sub-40ms precision refinement.',
  },
  {
    id: 'rerank-v3.5',
    name: 'Cohere Rerank 3.5',
    pythonPackage: 'cohere>=5.13.0',
    notes: 'API cross-encoder supporting semi-structured JSON logs, emails, and SQL schemas.',
  },
  {
    id: 'llm-evidence-ranker',
    name: 'Evidence Provenance & Reliability Ranker',
    pythonPackage: 'google-genai>=1.14.0',
    notes: 'Weights source provenance tier (RCT > Peer-Reviewed > Regulatory > Internal Notes) alongside semantic relevance.',
  },
];

export const CHUNKING_STRATEGIES: {
  id: ChunkingStrategy;
  label: string;
  description: string;
}[] = [
  {
    id: 'clause_semantic',
    label: 'Clause & Sub-Section Semantic',
    description: 'Splits along legal/policy clauses and headings so entitlements and exceptions stay intact.',
  },
  {
    id: 'recursive_character',
    label: 'Recursive Character Splitter',
    description: 'Hierarchical separator fallback (\\n\\n, \\n, sentence) with configurable overlap.',
  },
  {
    id: 'markdown_structure',
    label: 'Document Structure (Headers & Tables)',
    description: 'Preserves maintenance procedure steps, tables, and asset specs as atomic chunks.',
  },
  {
    id: 'late_chunking',
    label: 'Long-Context Late Chunking',
    description: 'Embeds full document tokens before pooling per chunk to preserve anaphoric references.',
  },
  {
    id: 'schema_metadata',
    label: 'Schema & Glossary Object Indexing',
    description: 'Indexes DDL table definitions, FK join paths, and KPI business glossary entries rather than prose.',
  },
];

export function getEmbeddingSpec(id: EmbeddingModelId): EmbeddingModelSpec {
  return EMBEDDING_MODELS.find((m) => m.id === id) ?? EMBEDDING_MODELS[0];
}
