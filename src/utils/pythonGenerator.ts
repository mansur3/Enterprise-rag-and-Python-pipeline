import { EnterpriseScenario, ScenarioArchitectureConfig } from '../types/rag';
import { getEmbeddingSpec, RERANKER_MODELS, VECTOR_STORES } from '../data/modelsCatalog';

export interface GeneratedPythonFile {
  filename: string;
  purpose: string;
  code: string;
}

function getEmbeddingInitSnippet(cfg: ScenarioArchitectureConfig): {
  imports: string;
  classBody: string;
} {
  const model = cfg.embedding.modelId;

  if (model === 'gemini-embedding-2') {
    return {
      imports: `import os\nfrom google import genai\nfrom google.genai import types\nimport numpy as np`,
      classBody: `class EnterpriseEmbedder:
    """Google GenAI Multimodal Embedder (${model}, dim=${cfg.embedding.dimensions})."""
    def __init__(self) -> None:
        self.client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
        self.model = "${model}"
        self.dim = ${cfg.embedding.dimensions}

    def embed_texts(self, texts: list[str], task_type: str = "RETRIEVAL_DOCUMENT") -> np.ndarray:
        resp = self.client.models.embed_content(
            model=self.model,
            contents=texts,
            config=types.EmbedContentConfig(
                task_type=task_type,
                output_dimensionality=self.dim,
            ),
        )
        vecs = np.array([e.values for e in resp.embeddings], dtype=np.float32)
        ${cfg.embedding.normalizeL2 ? 'vecs /= np.linalg.norm(vecs, axis=1, keepdims=True) + 1e-12' : '# L2 normalization disabled'}
        return vecs`,
    };
  }

  if (model === 'BAAI/bge-m3') {
    return {
      imports: `from FlagEmbedding import BGEM3FlagModel\nimport numpy as np`,
      classBody: `class EnterpriseEmbedder:
    """BAAI/bge-m3 Dense + Sparse Lexical Hybrid Embedder (dim=${cfg.embedding.dimensions})."""
    def __init__(self) -> None:
        self.model = BGEM3FlagModel(
            "BAAI/bge-m3",
            use_fp16=${cfg.embedding.runtimeDevice === 'cuda' ? 'True' : 'False'},
            device="${cfg.embedding.runtimeDevice === 'api' ? 'cpu' : cfg.embedding.runtimeDevice}",
        )

    def embed_hybrid(self, texts: list[str]) -> dict:
        outputs = self.model.encode(
            texts,
            batch_size=${cfg.embedding.batchSize},
            return_dense=True,
            return_sparse=${cfg.embedding.sparseHybridVectors ? 'True' : 'False'},
            return_colbert_vecs=False,
        )
        dense = np.asarray(outputs["dense_vecs"], dtype=np.float32)
        ${cfg.embedding.normalizeL2 ? 'dense /= np.linalg.norm(dense, axis=1, keepdims=True) + 1e-12' : '# L2 normalization disabled'}
        return {
            "dense": dense,
            "sparse": outputs.get("lexical_weights", []),
        }`,
    };
  }

  if (model === 'text-embedding-3-large') {
    return {
      imports: `import os\nfrom openai import OpenAI\nimport numpy as np`,
      classBody: `class EnterpriseEmbedder:
    """OpenAI Matryoshka Embedder (${model}, dim=${cfg.embedding.dimensions})."""
    def __init__(self) -> None:
        self.client = OpenAI(api_key=os.environ["OPENAI_API_KEY"])
        self.model = "${model}"
        self.dim = ${cfg.embedding.dimensions}

    def embed_texts(self, texts: list[str]) -> np.ndarray:
        resp = self.client.embeddings.create(
            model=self.model,
            input=texts,
            dimensions=self.dim,
        )
        vecs = np.array([d.embedding for d in resp.data], dtype=np.float32)
        ${cfg.embedding.normalizeL2 ? 'vecs /= np.linalg.norm(vecs, axis=1, keepdims=True) + 1e-12' : '# L2 normalization disabled'}
        return vecs`,
    };
  }

  if (model === 'embed-english-v3.0') {
    return {
      imports: `import os\nimport cohere\nimport numpy as np`,
      classBody: `class EnterpriseEmbedder:
    """Cohere Asymmetric Enterprise Embedder (${model}, dim=${cfg.embedding.dimensions})."""
    def __init__(self) -> None:
        self.client = cohere.ClientV2(api_key=os.environ["COHERE_API_KEY"])
        self.model = "${model}"

    def embed_texts(self, texts: list[str], input_type: str = "search_document") -> np.ndarray:
        resp = self.client.embed(
            texts=texts,
            model=self.model,
            input_type=input_type,
            embedding_types=["float"],
        )
        vecs = np.array(resp.embeddings.float_, dtype=np.float32)
        ${cfg.embedding.normalizeL2 ? 'vecs /= np.linalg.norm(vecs, axis=1, keepdims=True) + 1e-12' : '# L2 normalization disabled'}
        return vecs`,
    };
  }

  if (model === 'vidore/colpali-v1.2') {
    return {
      imports: `import torch\nfrom PIL import Image\nfrom colpali_engine.models import ColPali, ColPaliProcessor`,
      classBody: `class EnterpriseEmbedder:
    """ColPali Vision-Language Multimodal Retriever for CAD Blueprints & PDFs."""
    def __init__(self) -> None:
        self.device = "${cfg.embedding.runtimeDevice === 'api' ? 'cuda' : cfg.embedding.runtimeDevice}"
        self.model = ColPali.from_pretrained(
            "vidore/colpali-v1.2",
            torch_dtype=torch.bfloat16 if self.device == "cuda" else torch.float32,
        ).to(self.device).eval()
        self.processor = ColPaliProcessor.from_pretrained("vidore/colpali-v1.2")

    def embed_drawings(self, images: list[Image.Image]) -> torch.Tensor:
        batch = self.processor.process_images(images).to(self.device)
        with torch.no_grad():
            return self.model(**batch)

    def embed_queries(self, queries: list[str]) -> torch.Tensor:
        batch = self.processor.process_queries(queries).to(self.device)
        with torch.no_grad():
            return self.model(**batch)`,
    };
  }

  const needsE5Prefix = model.includes('e5-');
  const trustRemote = model.includes('nomic');

  return {
    imports: `from sentence_transformers import SentenceTransformer\nimport numpy as np`,
    classBody: `class EnterpriseEmbedder:
    """Sentence-Transformers Local/GPU Encoder (${model}, dim=${cfg.embedding.dimensions})."""
    def __init__(self) -> None:
        self.model = SentenceTransformer(
            "${model}",
            device="${cfg.embedding.runtimeDevice === 'api' ? 'cpu' : cfg.embedding.runtimeDevice}",
            ${trustRemote ? 'trust_remote_code=True,' : ''}
        )

    def embed_texts(self, texts: list[str], is_query: bool = False) -> np.ndarray:
        ${
          needsE5Prefix
            ? 'prefix = "query: " if is_query else "passage: "\n        prepared = [prefix + t for t in texts]'
            : 'prepared = texts'
        }
        return self.model.encode(
            prepared,
            batch_size=${cfg.embedding.batchSize},
            normalize_embeddings=${cfg.embedding.normalizeL2 ? 'True' : 'False'},
            convert_to_numpy=True,
        )`,
  };
}

function getVectorStoreSnippet(cfg: ScenarioArchitectureConfig): string {
  const vs = cfg.retrieval.vectorStore;
  if (vs === 'qdrant') {
    return `from qdrant_client import QdrantClient, models

def search_vector_store(
    client: QdrantClient,
    collection: str,
    query_vec: list[float],
    user_role: str,
    top_k: int = ${cfg.retrieval.topK},
):
    """Query-time security-trimmed Qdrant search."""
    rbac_filter = models.Filter(
        must=[
            models.FieldCondition(
                key="allowed_roles",
                match=models.MatchAny(any=[user_role]),
            )
        ]
    ) if ${cfg.security.enforceQueryTimeTrimming ? 'True' : 'False'} else None

    return client.query_points(
        collection_name=collection,
        query=query_vec,
        query_filter=rbac_filter,
        limit=top_k,
        with_payload=True,
    ).points`;
  }
  if (vs === 'pgvector') {
    return `import psycopg
from pgvector.psycopg import register_vector

def search_vector_store(conn: psycopg.Connection, query_vec: list[float], user_role: str, top_k: int = ${cfg.retrieval.topK}):
    """PostgreSQL + pgvector HNSW search with parameterized RBAC security trimming."""
    register_vector(conn)
    sql = """
        SELECT doc_id, title, section, source_system, content, effective_date,
               1 - (embedding <=> %s::vector) AS cosine_sim
        FROM enterprise_rag_chunks
        WHERE (%s = FALSE OR %s = ANY(allowed_roles))
        ORDER BY embedding <=> %s::vector
        LIMIT %s;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (query_vec, ${cfg.security.enforceQueryTimeTrimming ? 'True' : 'False'}, user_role, query_vec, top_k))
        return cur.fetchall()`;
  }
  if (vs === 'weaviate') {
    return `import weaviate
from weaviate.classes.query import Filter, MetadataQuery

def search_vector_store(client: weaviate.WeaviateClient, collection_name: str, query_text: str, query_vec: list[float], user_role: str):
    """Weaviate native hybrid BM25 + Vector search with RBAC payload filter."""
    col = client.collections.get(collection_name)
    rbac_filter = Filter.by_property("allowed_roles").contains_any([user_role]) if ${cfg.security.enforceQueryTimeTrimming ? 'True' : 'False'} else None
    return col.query.hybrid(
        query=query_text,
        vector=query_vec,
        alpha=${cfg.retrieval.denseWeight},
        filters=rbac_filter,
        limit=${cfg.retrieval.topK},
        return_metadata=MetadataQuery(score=True),
    ).objects`;
  }
  if (vs === 'milvus') {
    return `from pymilvus import MilvusClient

def search_vector_store(client: MilvusClient, collection: str, query_vec: list[float], user_role: str):
    """Milvus distributed fleet search with scalar RBAC filter expression."""
    filter_expr = f'ARRAY_CONTAINS(allowed_roles, "{user_role}")' if ${cfg.security.enforceQueryTimeTrimming ? 'True' : 'False'} else ""
    return client.search(
        collection_name=collection,
        data=[query_vec],
        filter=filter_expr,
        limit=${cfg.retrieval.topK},
        output_fields=["doc_id", "title", "source_system", "modality", "content"],
    )[0]`;
  }
  if (vs === 'pinecone') {
    return `from pinecone import Pinecone

def search_vector_store(index, query_vec: list[float], user_role: str):
    """Pinecone serverless metadata-filtered query."""
    meta_filter = {"allowed_roles": {"$in": [user_role]}} if ${cfg.security.enforceQueryTimeTrimming ? 'True' : 'False'} else None
    return index.query(
        vector=query_vec,
        top_k=${cfg.retrieval.topK},
        include_metadata=True,
        filter=meta_filter,
    )["matches"]`;
  }
  return `import faiss
import numpy as np
from rank_bm25 import BM25Okapi

def search_vector_store(index: faiss.Index, corpus: list[dict], query_vec: np.ndarray, user_role: str):
    """Air-gapped FAISS search with post-index RBAC trimming."""
    scores, indices = index.search(query_vec.reshape(1, -1), ${cfg.retrieval.topK * 3})
    results = []
    for score, idx in zip(scores[0], indices[0]):
        if idx < 0:
            continue
        doc = corpus[idx]
        if ${cfg.security.enforceQueryTimeTrimming ? 'True' : 'False'} and user_role not in doc["allowed_roles"]:
            continue
        results.append({**doc, "score": float(score)})
        if len(results) >= ${cfg.retrieval.topK}:
            break
    return results`;
}

export function generatePythonProject(
  scenario: EnterpriseScenario,
  cfg: ScenarioArchitectureConfig
): GeneratedPythonFile[] {
  const embSpec = getEmbeddingSpec(cfg.embedding.modelId);
  const vsSpec = VECTOR_STORES.find((v) => v.id === cfg.retrieval.vectorStore) ?? VECTOR_STORES[0];
  const rrSpec = RERANKER_MODELS.find((r) => r.id === cfg.reranking.modelId) ?? RERANKER_MODELS[0];
  const embSnippet = getEmbeddingInitSnippet(cfg);

  const enabledLayers = cfg.layersOrder.filter((l) => l.enabled).map((l) => l.id);

  // 1. config.py
  const configPy = `"""
Enterprise RAG Configuration — ${scenario.title}
Industry: ${scenario.industry} | Maturity: ${scenario.maturityLabel}
Auto-synced with editable architecture layers.
"""
from pydantic import BaseModel, Field


class RagPipelineConfig(BaseModel):
    scenario_id: str = "${scenario.id}"
    maturity_level: int = ${scenario.maturityLevel}
    active_layers: list[str] = Field(default_factory=lambda: ${JSON.stringify(enabledLayers)})

    # Layer 2: Ingestion & Chunking
    chunking_strategy: str = "${cfg.chunking.strategy}"
    chunking_module: str = "${cfg.chunking.pythonModule}"
    chunk_size: int = ${cfg.chunking.chunkSize}
    chunk_overlap: int = ${cfg.chunking.chunkOverlap}
    metadata_fields: list[str] = Field(default_factory=lambda: ${JSON.stringify(cfg.chunking.metadataFields)})

    # Layer 3: Embedding Model
    embedding_model: str = "${cfg.embedding.modelId}"
    embedding_dimensions: int = ${cfg.embedding.dimensions}
    normalize_l2: bool = ${cfg.embedding.normalizeL2 ? 'True' : 'False'}
    sparse_hybrid_vectors: bool = ${cfg.embedding.sparseHybridVectors ? 'True' : 'False'}
    runtime_device: str = "${cfg.embedding.runtimeDevice}"

    # Layer 4: Retrieval & Routing
    retrieval_mode: str = "${cfg.retrieval.mode}"
    vector_store: str = "${cfg.retrieval.vectorStore}"
    top_k: int = ${cfg.retrieval.topK}
    dense_weight_alpha: float = ${cfg.retrieval.denseWeight}
    rrf_k: int = ${cfg.retrieval.rrfK}
    enable_query_router: bool = ${cfg.retrieval.enableQueryRouter ? 'True' : 'False'}
    enable_recency_boost: bool = ${cfg.retrieval.enableRecencyBoost ? 'True' : 'False'}
    graph_max_hops: int = ${cfg.retrieval.graphMaxHops}
    federated_timeout_ms: int = ${cfg.retrieval.federatedTimeoutMs}
    graceful_degradation: bool = ${cfg.retrieval.gracefulDegradation ? 'True' : 'False'}

    # Layer 5: Reranking & Fusion
    reranker_model: str = "${cfg.reranking.modelId}"
    rerank_top_n: int = ${cfg.reranking.topN}
    enable_conflict_detection: bool = ${cfg.reranking.enableConflictDetection ? 'True' : 'False'}
    enable_evidence_weighting: bool = ${cfg.reranking.enableEvidenceWeighting ? 'True' : 'False'}
    enable_multimodal_late_fusion: bool = ${cfg.reranking.enableMultimodalLateFusion ? 'True' : 'False'}

    # Layer 6: Security & Governance
    default_role: str = "${cfg.security.activeRole}"
    enforce_query_time_trimming: bool = ${cfg.security.enforceQueryTimeTrimming ? 'True' : 'False'}
    pii_redaction: bool = ${cfg.security.piiRedaction ? 'True' : 'False'}
    read_only_sql_only: bool = ${cfg.security.readOnlySqlOnly ? 'True' : 'False'}
    audit_logging: bool = ${cfg.security.auditLogging ? 'True' : 'False'}

    # Layer 7: Synthesis
    llm_model: str = "gemini-4-hydrogen"
    strict_grounding: bool = ${cfg.synthesis.strictGrounding ? 'True' : 'False'}
    citation_style: str = "${cfg.synthesis.citationStyle}"


CONFIG = RagPipelineConfig()
`;

  // 2. chunking_ingestion.py
  const chunkingPy = `"""
Layer 2: Ingestion & Structural Chunking (${cfg.chunking.pythonModule})
Strategy: ${cfg.chunking.strategy} | Chunk Size: ${cfg.chunking.chunkSize} | Overlap: ${cfg.chunking.chunkOverlap}
"""
import re
from dataclasses import dataclass, field
from typing import Any
from config import CONFIG


@dataclass
class EnterpriseChunk:
    chunk_id: str
    doc_id: str
    title: str
    source_system: str
    section: str
    modality: str
    effective_date: str
    allowed_roles: list[str]
    reliability_weight: float
    text: str
    metadata: dict[str, Any] = field(default_factory=dict)


def chunk_enterprise_document(doc: dict[str, Any]) -> list[EnterpriseChunk]:
    """Splits enterprise records preserving semantic clauses and mandatory RBAC/provenance metadata."""
    content: str = doc["content"].strip()
    strategy = CONFIG.chunking_strategy

    if strategy == "schema_metadata":
        # Never arbitrarily chop SQL DDL or KPI glossary definitions
        segments = [content]
    elif strategy == "clause_semantic":
        # Preserve clause and numbered-section boundaries before length fallback
        segments = re.split(r"(?=(?:Section|Clause|EXCLUSION|Procedure|\\(\\d+\\)))", content)
        segments = [s.strip() for s in segments if s.strip()]
    else:
        # Sliding window with overlap
        step = max(1, CONFIG.chunk_size - CONFIG.chunk_overlap)
        segments = [
            content[i : i + CONFIG.chunk_size]
            for i in range(0, len(content), step)
        ] or [content]

    chunks: list[EnterpriseChunk] = []
    for idx, seg in enumerate(segments):
        chunks.append(
            EnterpriseChunk(
                chunk_id=f"{doc['id']}#c{idx}",
                doc_id=doc["id"],
                title=doc["title"],
                source_system=doc["source_system"],
                section=doc["section"],
                modality=doc["modality"],
                effective_date=doc["effective_date"],
                allowed_roles=doc["allowed_roles"],
                reliability_weight=float(doc.get("reliability_weight", 1.0)),
                text=seg,
                metadata={
                    k: doc.get("metadata", {}).get(k)
                    for k in CONFIG.metadata_fields
                    if k in doc.get("metadata", {})
                },
            )
        )
    return chunks
`;

  // 3. embeddings_store.py
  const embeddingsPy = `"""
Layer 3 & 4A: Embedding Model (${cfg.embedding.modelId}) & Vector Store (${vsSpec.name})
Provider: ${embSpec.provider} | Dimensions: ${cfg.embedding.dimensions}
"""
${embSnippet.imports}

${embSnippet.classBody}


# --- Vector Store Connector (${vsSpec.name}) ---
${getVectorStoreSnippet(cfg)}
`;

  // 4. retrieval_pipeline.py — tailored specifically to the scenario & selected retrieval technique!
  let retrievalSpecificCode = '';
  if (cfg.retrieval.mode === 'text_to_sql' || scenario.id === 'project-analytics') {
    retrievalSpecificCode = `import re
import sqlite3
import sqlglot
from sqlglot import exp

FORBIDDEN_SQL = re.compile(r"\\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|ATTACH|DETACH|PRAGMA|CREATE|REPLACE)\\b", re.I)

def validate_read_only_sql(sql: str) -> str:
    """AST + Regex read-only SQL guardrail required for Level 6 Text-to-SQL RAG."""
    cleaned = sql.strip().rstrip(";")
    if FORBIDDEN_SQL.search(cleaned):
        raise ValueError("Blocked non-read-only SQL keyword.")
    parsed = sqlglot.parse_one(cleaned, read="sqlite")
    if not isinstance(parsed, (exp.Select, exp.Union)):
        raise ValueError(f"Only SELECT statements are allowed; got {type(parsed).__name__}")
    return cleaned

def run_text_to_sql_pipeline(question: str, schema_chunks: list[dict], db_conn: sqlite3.Connection, llm_client, user_role: str):
    """Level 6 Text-to-SQL RAG: Retrieve Schema Metadata -> Generate SQL -> Validate -> Execute -> Explain."""
    authorized_schema = [c for c in schema_chunks if not CONFIG.enforce_query_time_trimming or user_role in c["allowed_roles"]]
    schema_context = "\\n\\n".join(f"[{c['doc_id']}] {c['title']}: {c['text']}" for c in authorized_schema)

    sql_prompt = f"""Generate a single read-only SQLite SELECT query for the user question using ONLY this schema & KPI glossary:
{schema_context}

Question: {question}
Return ONLY the SQL query."""
    raw_sql = llm_client.models.generate_content(model=CONFIG.llm_model, contents=sql_prompt).text
    safe_sql = validate_read_only_sql(raw_sql.replace("\`\`\`sql", "").replace("\`\`\`", ""))

    # Enforce read-only SQLite URI / query_only pragma
    db_conn.execute("PRAGMA query_only = ON;")
    cur = db_conn.execute(safe_sql)
    cols = [d[0] for d in cur.description]
    rows = [dict(zip(cols, r)) for r in cur.fetchall()]
    return {"sql": safe_sql, "columns": cols, "rows": rows}`;
  } else if (
    cfg.retrieval.mode === 'agentic_graph' ||
    cfg.retrieval.mode === 'multimodal_federated_graph'
  ) {
    retrievalSpecificCode = `import asyncio
from neo4j import GraphDatabase

class AgenticGraphRetriever:
    """Level 5 Agentic Planner + Neo4j Multi-Hop Traversal + Evidence/Multimodal Late Fusion."""
    def __init__(self, neo4j_uri: str, auth: tuple[str, str]) -> None:
        self.driver = GraphDatabase.driver(neo4j_uri, auth=auth)

    def traverse_neighborhood(self, seed_entity: str, max_hops: int = ${cfg.retrieval.graphMaxHops}) -> list[dict]:
        cypher = f"""
        MATCH path = (n)-[r*1..{max_hops}]-(m)
        WHERE toLower(n.label) CONTAINS toLower($seed) OR toLower(n.id) CONTAINS toLower($seed)
        RETURN [node IN nodes(path) | properties(node)] AS nodes,
               [rel IN relationships(path) | type(rel)] AS rels
        LIMIT 25
        """
        with self.driver.session() as session:
            return [record.data() for record in session.run(cypher, seed=seed_entity)]

    async def federated_multimodal_fetch(self, query: str, connectors: dict, user_role: str) -> list[dict]:
        """Fan out across federated CAD/PLM, IoT, ERP, and literature stores with timeout & graceful degradation."""
        async def _safe_call(name: str, fn):
            try:
                return await asyncio.wait_for(fn(query, user_role), timeout=CONFIG.federated_timeout_ms / 1000.0)
            except Exception as exc:
                if CONFIG.graceful_degradation:
                    return [{"source_system": name, "degraded": True, "error": str(exc)}]
                raise

        batches = await asyncio.gather(*[_safe_call(k, fn) for k, fn in connectors.items()])
        merged = [item for batch in batches for item in batch if not item.get("degraded")]
        # Evidence reliability + semantic late fusion
        if CONFIG.enable_evidence_weighting:
            for item in merged:
                item["final_score"] = 0.7 * item.get("score", 0.5) + 0.3 * item.get("reliability_weight", 0.5)
            merged.sort(key=lambda x: x["final_score"], reverse=True)
        return merged[: CONFIG.rerank_top_n]`;
  } else if (
    cfg.retrieval.mode === 'hybrid_rrf' ||
    cfg.retrieval.mode === 'multi_source_federated'
  ) {
    retrievalSpecificCode = `import asyncio
from collections import defaultdict
from rank_bm25 import BM25Okapi

def reciprocal_rank_fusion(
    dense_hits: list[dict],
    sparse_hits: list[dict],
    k: int = ${cfg.retrieval.rrfK},
    alpha: float = ${cfg.retrieval.denseWeight},
) -> list[dict]:
    """Combines dense semantic hits and BM25/SQL exact-match hits without scale distortion."""
    scores: dict[str, float] = defaultdict(float)
    by_id: dict[str, dict] = {}

    for rank, item in enumerate(dense_hits, start=1):
        scores[item["doc_id"]] += alpha * (1.0 / (k + rank))
        by_id[item["doc_id"]] = item

    for rank, item in enumerate(sparse_hits, start=1):
        scores[item["doc_id"]] += (1.0 - alpha) * (1.0 / (k + rank))
        by_id[item["doc_id"]] = item

    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    return [{**by_id[doc_id], "rrf_score": round(score, 5)} for doc_id, score in ranked]

async def run_hybrid_federated_retrieval(query: str, vector_fn, bm25_or_sql_fn, user_role: str) -> list[dict]:
    """Executes unstructured vector search and structured/keyword lookups in parallel."""
    dense_hits, sparse_hits = await asyncio.gather(
        vector_fn(query, user_role),
        bm25_or_sql_fn(query, user_role),
    )
    fused = reciprocal_rank_fusion(dense_hits, sparse_hits)
    return fused[: CONFIG.rerank_top_n]`;
  } else {
    retrievalSpecificCode = `import numpy as np

def cosine_top_k(query_vec: np.ndarray, doc_vecs: np.ndarray, docs: list[dict], user_role: str) -> list[dict]:
    """Level 1 Linear Single-Source Dense Retrieval with Query-Time RBAC Trimming."""
    authorized = [
        (i, d) for i, d in enumerate(docs)
        if not CONFIG.enforce_query_time_trimming or user_role in d["allowed_roles"]
    ]
    if not authorized:
        return []
    idxs = [i for i, _ in authorized]
    sims = doc_vecs[idxs] @ query_vec
    order = np.argsort(-sims)[: CONFIG.top_k]
    return [{**authorized[pos][1], "score": float(sims[pos])} for pos in order]`;
  }

  const retrievalPy = `"""
Layer 4 & 5: Retrieval Pipeline, Fusion & Reranking (${cfg.retrieval.mode})
Reranker: ${rrSpec.name} | Conflict Detection: ${cfg.reranking.enableConflictDetection ? 'ON' : 'OFF'}
"""
from config import CONFIG

${retrievalSpecificCode}

def rerank_candidates(query: str, candidates: list[dict]) -> list[dict]:
    """Second-stage cross-encoder or provenance reranker (${cfg.reranking.modelId})."""
    if CONFIG.reranker_model == "none" or not candidates:
        return candidates[: CONFIG.top_k]
    # Plug in FlagReranker / CrossEncoder / Cohere Rerank 3.5 here
    return candidates[: CONFIG.rerank_top_n]
`;

  // 5. evaluation_guardrails.py
  const evalPy = `"""
Layer 6 & 7: Security Trimming Middleware, Grounded Synthesis & RAGAS Evaluation
"""
import json
import logging
import re
from datetime import datetime, timezone
from google import genai
from config import CONFIG

logger = logging.getLogger("enterprise_rag_audit")

PII_PATTERN = re.compile(r"\\b(?:\\d{3}-\\d{2}-\\d{4}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,})\\b")


def redact_pii(text: str) -> str:
    return PII_PATTERN.sub("[REDACTED_PII]", text) if CONFIG.pii_redaction else text


def synthesize_grounded_answer(
    client: genai.Client,
    question: str,
    chunks: list[dict],
    user_role: str,
) -> dict:
    context_block = "\\n\\n".join(
        f"[{c['doc_id']}] ({c['source_system']} | {c['section']} | {c['effective_date']})\\n{redact_pii(c['text'])}"
        for c in chunks
    )
    prompt = f"""{ ${JSON.stringify(cfg.synthesis.systemPrompt)} }

--- RETRIEVED AUTHORIZED CONTEXT ---
{context_block}

--- USER QUESTION ---
{question}
"""
    response = client.models.generate_content(
        model=CONFIG.llm_model,
        contents=prompt,
    )
    answer = response.text or ""
    cited = sorted(set(re.findall(r"\\[([A-Z0-9\\-_\\.]+)\\]", answer)))

    if CONFIG.audit_logging:
        logger.info(json.dumps({
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "scenario": CONFIG.scenario_id,
            "role": user_role,
            "retrieved_ids": [c["doc_id"] for c in chunks],
            "citations_used": cited,
        }))

    return {
        "answer": answer,
        "citations_used": cited,
        "citation_coverage_pct": round(100.0 * len(cited) / max(1, len(chunks)), 1),
    }
`;

  // 6. requirements.txt
  const reqSet = new Set<string>([
    'pydantic>=2.10.0',
    'numpy>=2.1.0',
    'google-genai>=1.14.0',
    'ragas>=0.2.8',
    embSpec.pythonPackage,
  ]);
  if (vsSpec.pythonPackage) {
    vsSpec.pythonPackage.split('\n').forEach((line) => line.trim() && reqSet.add(line.trim()));
  }
  if (rrSpec.pythonPackage) {
    reqSet.add(rrSpec.pythonPackage);
  }
  if (cfg.chunking.pythonModule === 'langchain-text-splitters') reqSet.add('langchain-text-splitters>=0.3.4');
  if (cfg.chunking.pythonModule === 'llama-index') reqSet.add('llama-index-core>=0.12.0');
  if (cfg.chunking.pythonModule === 'unstructured') reqSet.add('unstructured[pdf]>=0.16.0');
  if (cfg.chunking.pythonModule === 'docling') reqSet.add('docling>=2.14.0');
  if (cfg.chunking.pythonModule === 'chonkie') reqSet.add('chonkie>=0.4.0');
  if (cfg.retrieval.mode === 'hybrid_rrf' || cfg.retrieval.mode === 'multi_source_federated') {
    reqSet.add('rank-bm25>=0.2.2');
  }
  if (cfg.retrieval.mode === 'agentic_graph' || cfg.retrieval.mode === 'multimodal_federated_graph') {
    reqSet.add('neo4j>=5.27.0');
    reqSet.add('langgraph>=0.2.60');
  }
  if (cfg.retrieval.mode === 'text_to_sql') {
    reqSet.add('sqlglot>=26.0.0');
  }

  const requirementsTxt = `# Python 3.11+ Dependencies for ${scenario.title}\n# Generated dynamically from your active editable layers\n\n${Array.from(reqSet).join('\n')}\n`;

  return [
    {
      filename: 'config.py',
      purpose: 'Pydantic configuration synced to all 7 editable layers',
      code: configPy,
    },
    {
      filename: 'chunking_ingestion.py',
      purpose: 'Structural chunker & mandatory RBAC/provenance metadata extractor',
      code: chunkingPy,
    },
    {
      filename: 'embeddings_store.py',
      purpose: `${embSpec.id} embedder & ${vsSpec.name} security-trimmed search`,
      code: embeddingsPy,
    },
    {
      filename: 'retrieval_pipeline.py',
      purpose: `Core ${cfg.retrieval.mode} retrieval, fusion, and reranking engine`,
      code: retrievalPy,
    },
    {
      filename: 'evaluation_guardrails.py',
      purpose: 'PII redaction, grounded LLM synthesis, citations & audit logging',
      code: evalPy,
    },
    {
      filename: 'requirements.txt',
      purpose: 'Pinned Python packages matching your active modules',
      code: requirementsTxt,
    },
  ];
}
