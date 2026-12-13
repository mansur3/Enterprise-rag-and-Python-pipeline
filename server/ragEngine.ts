import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import type {
  DetectedConflict,
  ExecutionStageTrace,
  GraphEdge,
  GraphNode,
  KnowledgeDocument,
  RagExecutionResult,
  RetrievedChunkResult,
  ScenarioArchitectureConfig,
} from '../src/types/rag';
import { validateAndRunReadOnlySql } from './sqlEngine';

const embeddingCache = new Map<string, number[]>();

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\-_.]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function computeBm25Scores(query: string, docs: KnowledgeDocument[]): Map<string, number> {
  const qTokens = tokenize(query);
  const docTokensList = docs.map((d) =>
    tokenize(`${d.id} ${d.title} ${d.section} ${d.sourceSystem} ${d.content} ${Object.values(d.metadata).join(' ')}`)
  );
  const avgLen =
    docTokensList.reduce((acc, toks) => acc + toks.length, 0) / Math.max(1, docTokensList.length);
  const df = new Map<string, number>();

  for (const toks of docTokensList) {
    const unique = new Set(toks);
    for (const t of unique) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }

  const k1 = 1.5;
  const b = 0.75;
  const N = docs.length;
  const rawScores = new Map<string, number>();
  let maxScore = 0;

  docs.forEach((doc, idx) => {
    const toks = docTokensList[idx];
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);

    let score = 0;
    for (const qt of qTokens) {
      const freq = tf.get(qt) ?? 0;
      if (freq === 0) continue;
      const docFreq = df.get(qt) ?? 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const num = freq * (k1 + 1);
      const den = freq + k1 * (1 - b + b * (toks.length / Math.max(1, avgLen)));
      score += idf * (num / den);
    }
    rawScores.set(doc.id, score);
    if (score > maxScore) maxScore = score;
  });

  // Normalize to 0..1 for clean inspection alongside cosine scores
  const normalized = new Map<string, number>();
  rawScores.forEach((val, key) => {
    normalized.set(key, maxScore > 0 ? val / maxScore : 0);
  });
  return normalized;
}

function redactPii(text: string): string {
  return text
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]');
}

async function embedBatchWithGemini(ai: GoogleGenAI, texts: string[]): Promise<number[][]> {
  const results: (number[] | null)[] = new Array(texts.length).fill(null);
  const missingTexts: string[] = [];
  const missingIndices: number[] = [];

  texts.forEach((t, i) => {
    const key = hashText(t);
    const cached = embeddingCache.get(key);
    if (cached) {
      results[i] = cached;
    } else {
      missingTexts.push(t);
      missingIndices.push(i);
    }
  });

  if (missingTexts.length > 0) {
    const resp = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: missingTexts,
    });
    const embeddings = resp.embeddings ?? [];
    missingIndices.forEach((origIdx, j) => {
      const vals = embeddings[j]?.values ?? [];
      results[origIdx] = vals;
      if (vals.length > 0) {
        embeddingCache.set(hashText(texts[origIdx]), vals);
      }
    });
  }

  return results.map((r) => r ?? []);
}

export interface RunRagPayload {
  query: string;
  config: ScenarioArchitectureConfig;
  documents: KnowledgeDocument[];
  graphNodes?: GraphNode[];
  graphEdges?: GraphEdge[];
  businessGlossary?: { term: string; definition: string; sqlFormula: string }[];
  sampleSqlQueries?: { question: string; sql: string }[];
}

export async function executeLiveRagPipeline(payload: RunRagPayload): Promise<RagExecutionResult> {
  const totalStart = Date.now();
  const ai = getGeminiClient();
  const { query, config, documents, graphNodes = [], graphEdges = [], businessGlossary = [], sampleSqlQueries = [] } = payload;

  const stages: ExecutionStageTrace[] = [];
  const isLayerEnabled = (id: string) =>
    config.layersOrder.find((l) => l.id === id)?.enabled ?? true;

  // --- STAGE 1: Security Trimming (Query-Time RBAC) ---
  const secStart = Date.now();
  const enforceTrim = isLayerEnabled('security') && config.security.enforceQueryTimeTrimming;
  const authorizedDocs: KnowledgeDocument[] = [];
  const trimmedDocs: KnowledgeDocument[] = [];

  for (const doc of documents) {
    if (!enforceTrim || doc.allowedRoles.includes(config.security.activeRole)) {
      authorizedDocs.push(doc);
    } else {
      trimmedDocs.push(doc);
    }
  }

  stages.push({
    stage: 'Security Trimming & RBAC',
    durationMs: Date.now() - secStart,
    status: isLayerEnabled('security') ? 'completed' : 'skipped',
    summary: enforceTrim
      ? `Authorized ${authorizedDocs.length}/${documents.length} sources for role "${config.security.activeRole}" (${trimmedDocs.length} restricted sources trimmed pre-retrieval).`
      : `Security trimming bypassed — all ${documents.length} documents exposed.`,
    details: trimmedDocs.length
      ? trimmedDocs.map((d) => `Trimmed: [${d.id}] ${d.title}`)
      : ['All available documents authorized for active role.'],
  });

  // --- STAGE 2: Agentic Planning & Graph Traversal (if applicable) ---
  let agenticPlan: string[] | undefined;
  let graphTraversal: { matchedNodes: GraphNode[]; traversedEdges: GraphEdge[] } | undefined;

  if (
    isLayerEnabled('retrieval') &&
    (config.retrieval.mode === 'agentic_graph' ||
      config.retrieval.mode === 'multimodal_federated_graph')
  ) {
    const planStart = Date.now();
    const planResp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Decompose this enterprise query into 3 concise, concrete retrieval sub-tasks for a ${config.retrieval.mode} pipeline (graph traversal, multimodal/vector fetch, verification). Query: "${query}"`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            steps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    });
    try {
      const parsed = JSON.parse(planResp.text ?? '{}') as { steps?: string[] };
      agenticPlan = parsed.steps?.slice(0, 4) ?? [];
    } catch {
      agenticPlan = ['Identify seed entities in knowledge graph', 'Traverse multi-hop neighborhood', 'Fuse retrieved multimodal/vector evidence'];
    }

    // Multi-hop graph traversal over scenario graph nodes/edges
    if (graphNodes.length > 0) {
      const qLower = query.toLowerCase();
      const seedIds = new Set<string>();
      for (const node of graphNodes) {
        if (
          qLower.includes(node.label.toLowerCase()) ||
          qLower.includes(node.id.toLowerCase()) ||
          node.label
            .toLowerCase()
            .split(/[\s\-()]+/)
            .some((part) => part.length > 3 && qLower.includes(part))
        ) {
          seedIds.add(node.id);
        }
      }
      if (seedIds.size === 0 && graphNodes[0]) {
        seedIds.add(graphNodes[0].id);
      }

      const visited = new Set<string>(seedIds);
      const traversedEdges: GraphEdge[] = [];
      let frontier = Array.from(seedIds);

      for (let hop = 0; hop < Math.min(config.retrieval.graphMaxHops, 3); hop++) {
        const nextFrontier: string[] = [];
        for (const edge of graphEdges) {
          if (frontier.includes(edge.from) || frontier.includes(edge.to)) {
            if (!traversedEdges.includes(edge)) traversedEdges.push(edge);
            if (!visited.has(edge.to)) {
              visited.add(edge.to);
              nextFrontier.push(edge.to);
            }
            if (!visited.has(edge.from)) {
              visited.add(edge.from);
              nextFrontier.push(edge.from);
            }
          }
        }
        frontier = nextFrontier;
      }

      const matchedNodes = graphNodes.filter((n) => visited.has(n.id));
      graphTraversal = { matchedNodes, traversedEdges };
    }

    stages.push({
      stage: 'Agentic Planner & Knowledge Graph Traversal',
      durationMs: Date.now() - planStart,
      status: 'completed',
      summary: `Generated ${agenticPlan.length} sub-tasks and traversed ${graphTraversal?.matchedNodes.length ?? 0} graph entities across ${graphTraversal?.traversedEdges.length ?? 0} relationships (max ${config.retrieval.graphMaxHops} hops).`,
      details: agenticPlan,
    });
  }

  // --- STAGE 3: Live Embedding & Hybrid / Vector / Schema Retrieval ---
  const retStart = Date.now();
  let retrievedChunks: RetrievedChunkResult[] = [];

  if (authorizedDocs.length > 0 && isLayerEnabled('retrieval')) {
    const textsToEmbed = [
      query,
      ...authorizedDocs.map(
        (d) => `${d.title} | ${d.section} | ${d.sourceSystem} | ${d.content}`
      ),
    ];
    const vectors = await embedBatchWithGemini(ai, textsToEmbed);
    const queryVec = vectors[0];
    const docVecs = vectors.slice(1);

    const bm25Scores = computeBm25Scores(query, authorizedDocs);

    const densePairs = authorizedDocs.map((doc, idx) => ({
      doc,
      denseScore: Math.max(0, cosineSimilarity(queryVec, docVecs[idx])),
      sparseScore: bm25Scores.get(doc.id) ?? 0,
    }));

    // Rank lists for RRF
    const denseOrder = [...densePairs].sort((a, b) => b.denseScore - a.denseScore);
    const sparseOrder = [...densePairs].sort((a, b) => b.sparseScore - a.sparseScore);

    const denseRankMap = new Map<string, number>();
    denseOrder.forEach((item, idx) => denseRankMap.set(item.doc.id, idx + 1));
    const sparseRankMap = new Map<string, number>();
    sparseOrder.forEach((item, idx) => sparseRankMap.set(item.doc.id, idx + 1));

    const alpha =
      config.retrieval.mode === 'dense_vector' ? 1.0 : config.retrieval.denseWeight;
    const rrfK = config.retrieval.rrfK;

    const scored: RetrievedChunkResult[] = densePairs.map(({ doc, denseScore, sparseScore }) => {
      const dRank = denseRankMap.get(doc.id) ?? authorizedDocs.length;
      const sRank = sparseRankMap.get(doc.id) ?? authorizedDocs.length;

      // RRF or pure cosine
      const fusedScore =
        config.retrieval.mode === 'dense_vector'
          ? denseScore
          : alpha * (1 / (rrfK + dRank)) * (rrfK + 1) * 0.5 +
            (1 - alpha) * (1 / (rrfK + sRank)) * (rrfK + 1) * 0.5 +
            0.5 * (alpha * denseScore + (1 - alpha) * sparseScore);

      // Evidence reliability weighting & recency boost
      let finalRankScore = fusedScore;
      if (isLayerEnabled('reranking') && config.reranking.enableEvidenceWeighting) {
        finalRankScore = 0.72 * finalRankScore + 0.28 * doc.reliabilityWeight;
      }
      if (config.retrieval.enableRecencyBoost && doc.effectiveDate >= '2026-06-01') {
        finalRankScore += 0.03;
      }

      const contentText =
        isLayerEnabled('security') && config.security.piiRedaction
          ? redactPii(doc.content)
          : doc.content;

      return {
        docId: doc.id,
        title: doc.title,
        sourceSystem: doc.sourceSystem,
        section: doc.section,
        modality: doc.modality,
        effectiveDate: doc.effectiveDate,
        content: contentText,
        denseScore: Number(denseScore.toFixed(4)),
        sparseScore: Number(sparseScore.toFixed(4)),
        fusedScore: Number(fusedScore.toFixed(4)),
        reliabilityWeight: doc.reliabilityWeight,
        finalRankScore: Number(finalRankScore.toFixed(4)),
        citationKey: doc.id,
      };
    });

    scored.sort((a, b) => b.finalRankScore - a.finalRankScore);
    const limit = isLayerEnabled('reranking')
      ? Math.min(config.retrieval.topK, config.reranking.topN)
      : config.retrieval.topK;
    retrievedChunks = scored.slice(0, limit);
  }

  stages.push({
    stage: `Embedding & Retrieval (${config.retrieval.mode})`,
    durationMs: Date.now() - retStart,
    status: isLayerEnabled('retrieval') ? 'completed' : 'skipped',
    summary: `Embedded query via live gemini-embedding-2 (configured Python export: ${config.embedding.modelId}) and selected top ${retrievedChunks.length} chunks using ${config.retrieval.vectorStore} strategy.`,
    details: retrievedChunks.map(
      (c) => `[${c.citationKey}] ${c.sourceSystem} — Dense ${c.denseScore.toFixed(3)} · BM25 ${c.sparseScore.toFixed(3)} · Final ${c.finalRankScore.toFixed(3)}`
    ),
  });

  // --- STAGE 4: Conflict Detection (for Multi-Source / Insurance / Pharma) ---
  let conflicts: DetectedConflict[] | undefined;
  if (
    isLayerEnabled('reranking') &&
    config.reranking.enableConflictDetection &&
    retrievedChunks.length >= 2
  ) {
    const confStart = Date.now();
    const evidenceText = retrievedChunks
      .map((c) => `[${c.citationKey} | ${c.sourceSystem}]: ${c.content}`)
      .join('\n\n');

    const confResp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze these retrieved enterprise sources for factual contradictions, timeline discrepancies, or conflicting claims. Return an empty array if no genuine conflicts exist.\n\n${evidenceText}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            conflicts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  sourceA: { type: Type.STRING },
                  claimA: { type: Type.STRING },
                  sourceB: { type: Type.STRING },
                  claimB: { type: Type.STRING },
                  severity: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });
    try {
      const parsed = JSON.parse(confResp.text ?? '{}') as { conflicts?: DetectedConflict[] };
      conflicts = (parsed.conflicts ?? []).map((c) => ({
        ...c,
        severity: c.severity === 'Medium' ? 'Medium' : 'High',
      }));
    } catch {
      conflicts = [];
    }

    stages.push({
      stage: 'Evidentiary Conflict Detection',
      durationMs: Date.now() - confStart,
      status: 'completed',
      summary: conflicts.length
        ? `Detected ${conflicts.length} evidentiary contradiction(s) across retrieved source systems.`
        : 'Cross-source consistency check completed; no material contradictions detected.',
      details: conflicts.map((c) => `${c.topic}: ${c.sourceA} vs. ${c.sourceB}`),
    });
  }

  // --- STAGE 5: Level 6 Text-to-SQL Generation & Safe Read-Only Execution ---
  let sqlExecution: RagExecutionResult['sqlExecution'];
  if (config.retrieval.mode === 'text_to_sql') {
    const sqlStart = Date.now();
    const schemaContext = retrievedChunks
      .map((c) => `[${c.citationKey}] ${c.title}: ${c.content}`)
      .join('\n\n');
    const glossaryContext = businessGlossary
      .map((g) => `- ${g.term}: ${g.definition} | SQL: ${g.sqlFormula}`)
      .join('\n');
    const sampleContext = sampleSqlQueries
      .map((s) => `Q: ${s.question}\nSQL: ${s.sql}`)
      .join('\n\n');

    const sqlGenResp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `You are an Enterprise Text-to-SQL generator for SQLite.
Using ONLY the authorized schema metadata, KPI glossary, and sample SQL below, generate ONE single read-only SQLite SELECT statement answering the user's question.
Never reference tables that are not present in the authorized schema metadata.
Return ONLY raw SQL with no explanation.

AUTHORIZED SCHEMA METADATA:
${schemaContext}

BUSINESS KPI GLOSSARY:
${glossaryContext}

SAMPLE QUERIES:
${sampleContext}

USER QUESTION:
${query}`,
    });

    const rawSql = (sqlGenResp.text ?? '').trim();
    sqlExecution = await validateAndRunReadOnlySql(
      rawSql,
      config.security.activeRole,
      enforceTrim,
      config.security.readOnlySqlOnly
    );

    stages.push({
      stage: 'Text-to-SQL Generation & Read-Only Execution',
      durationMs: Date.now() - sqlStart,
      status: sqlExecution.validationStatus === 'VALID_READ_ONLY' ? 'completed' : 'degraded',
      summary: sqlExecution.validationMessage,
      details: [sqlExecution.generatedSql],
    });
  }

  // --- STAGE 6: Grounded LLM Synthesis & Structural Citations ---
  const synStart = Date.now();
  const contextParts: string[] = [];

  if (retrievedChunks.length > 0) {
    contextParts.push(
      'RETRIEVED AUTHORIZED CHUNKS:\n' +
        retrievedChunks
          .map(
            (c) =>
              `[${c.citationKey}] Source: ${c.sourceSystem} | Section: ${c.section} | Date: ${c.effectiveDate} | Modality: ${c.modality} | Reliability: ${Math.round(c.reliabilityWeight * 100)}%\n${c.content}`
          )
          .join('\n\n')
    );
  } else {
    contextParts.push(
      'RETRIEVED AUTHORIZED CHUNKS: NONE (All matching documents were trimmed by RBAC security rules for the active user role).'
    );
  }

  if (graphTraversal && graphTraversal.traversedEdges.length > 0) {
    contextParts.push(
      'KNOWLEDGE GRAPH RELATIONSHIPS TRAVERSED:\n' +
        graphTraversal.traversedEdges
          .map((e) => `${e.from} --[${e.relation}]--> ${e.to}`)
          .join('\n')
    );
  }

  if (conflicts && conflicts.length > 0) {
    contextParts.push(
      'DETECTED EVIDENTIARY CONFLICTS:\n' +
        conflicts
          .map((c) => `- ${c.topic}: ${c.sourceA} states "${c.claimA}" WHEREAS ${c.sourceB} states "${c.claimB}"`)
          .join('\n')
    );
  }

  if (sqlExecution) {
    contextParts.push(
      `[SQL-RESULT] Status: ${sqlExecution.validationStatus}\nMessage: ${sqlExecution.validationMessage}\nSQL:\n${sqlExecution.generatedSql}\nRows (${sqlExecution.rowCount}):\n${JSON.stringify(sqlExecution.rows.slice(0, 15), null, 2)}`
    );
  }

  const groundingRules = config.synthesis.strictGrounding
    ? 'STRICT GROUNDING RULE: Answer ONLY using the authorized context above. Cite every factual claim inline using exact square-bracket keys like [HR-LEAVE-4.2] or [SQL-RESULT]. If the required information was security-trimmed or is missing, state that explicitly without inventing facts.'
    : 'Use the provided enterprise context and cite relevant sources using square brackets.';

  const synthesisResp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${contextParts.join('\n\n---\n\n')}\n\nUSER QUESTION:\n${query}`,
    config: {
      systemInstruction: `${config.synthesis.systemPrompt}\n\n${groundingRules}\nKeep the response clear, structured, executive-ready, and concise (under 320 words).`,
    },
  });

  const answer = (synthesisResp.text ?? '').trim();

  // Extract actual citations referenced in answer
  const knownKeys = new Set([
    ...retrievedChunks.map((c) => c.citationKey),
    ...(sqlExecution ? ['SQL-RESULT'] : []),
  ]);
  const bracketMatches = Array.from(answer.matchAll(/\[([A-Za-z0-9\-_.]+)\]/g)).map((m) => m[1]);
  const citationsUsed = Array.from(new Set(bracketMatches.filter((k) => knownKeys.has(k))));

  stages.push({
    stage: 'Grounded LLM Synthesis & Citation Audit',
    durationMs: Date.now() - synStart,
    status: 'completed',
    summary: `Synthesized grounded response via gemini-4-hydrogen with ${citationsUsed.length} verified structural citations.`,
    details: citationsUsed.length
      ? [`Verified citations: ${citationsUsed.map((c) => `[${c}]`).join(', ')}`]
      : ['No source citations referenced (context restricted or empty).'],
  });

  const avgSim =
    retrievedChunks.length > 0
      ? retrievedChunks.reduce((acc, c) => acc + c.denseScore, 0) / retrievedChunks.length
      : 0;
  const coverageDenom = Math.max(1, retrievedChunks.length);
  const citationCoveragePct = Math.min(100, Math.round((citationsUsed.length / coverageDenom) * 100));
  const contextTokensEstimate = Math.round(contextParts.join(' ').length / 4);

  const groundingVerdict =
    retrievedChunks.length === 0
      ? 'Access Restricted (0 Authorized Chunks)'
      : citationsUsed.length > 0
      ? 'Grounded with Verified Structural Citations'
      : 'Review Recommended (Low Citation Density)';

  return {
    query,
    scenarioId: config.scenarioId,
    activeRole: config.security.activeRole,
    embeddingEngineUsed: `gemini-embedding-2 (live) · Python target: ${config.embedding.modelId}`,
    generationModelUsed: 'gemini-4-hydrogen',
    totalDurationMs: Date.now() - totalStart,
    stages,
    securityStats: {
      totalDocuments: documents.length,
      authorizedDocuments: authorizedDocs.length,
      trimmedDocuments: trimmedDocs.length,
      trimmedTitles: trimmedDocs.map((d) => `[${d.id}] ${d.title}`),
    },
    agenticPlan,
    graphTraversal,
    retrievedChunks,
    conflicts,
    sqlExecution,
    answer,
    citationsUsed,
    evaluation: {
      citationCoveragePct,
      avgRetrievedSimilarity: Number(avgSim.toFixed(3)),
      groundingVerdict,
      contextTokensEstimate,
    },
  };
}
