import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { executeLiveRagPipeline, type RunRagPayload } from './server/ragEngine';
import { getEnterpriseDb, validateAndRunReadOnlySql } from './server/sqlEngine';
import type { AccessRole } from './src/types/rag';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  // Live RAG Pipeline execution route
  app.post('/api/rag/run', async (req, res) => {
    try {
      const body = req.body as Partial<RunRagPayload>;
      if (!body || typeof body.query !== 'string' || body.query.trim().length === 0) {
        return res.status(400).json({ error: 'A non-empty query string is required.' });
      }
      if (body.query.length > 2000) {
        return res.status(400).json({ error: 'Query exceeds maximum length of 2,000 characters.' });
      }
      if (!body.config || !Array.isArray(body.documents)) {
        return res.status(400).json({ error: 'Valid pipeline config and documents array are required.' });
      }
      if (body.documents.length > 50) {
        return res.status(400).json({ error: 'Document batch limit is 50 items per execution.' });
      }

      const result = await executeLiveRagPipeline({
        query: body.query.trim(),
        config: body.config,
        documents: body.documents,
        graphNodes: Array.isArray(body.graphNodes) ? body.graphNodes : [],
        graphEdges: Array.isArray(body.graphEdges) ? body.graphEdges : [],
        businessGlossary: Array.isArray(body.businessGlossary) ? body.businessGlossary : [],
        sampleSqlQueries: Array.isArray(body.sampleSqlQueries) ? body.sampleSqlQueries : [],
      });

      return res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error executing RAG pipeline.';
      const status =
        message.includes('API_KEY') || message.includes('403')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
      return res.status(status).json({ error: message });
    }
  });

  // Direct read-only SQL sandbox runner for Scenario 6 exploration
  app.post('/api/sql/execute', async (req, res) => {
    try {
      const { sql, activeRole, enforceRbac, readOnlySqlOnly } = req.body as {
        sql?: string;
        activeRole?: AccessRole;
        enforceRbac?: boolean;
        readOnlySqlOnly?: boolean;
      };
      if (typeof sql !== 'string' || !sql.trim()) {
        return res.status(400).json({ error: 'SQL query string is required.' });
      }
      if (sql.length > 2500) {
        return res.status(400).json({ error: 'SQL query exceeds length limit.' });
      }

      const outcome = await validateAndRunReadOnlySql(
        sql,
        activeRole ?? 'vp_delivery',
        enforceRbac ?? true,
        readOnlySqlOnly ?? true
      );
      return res.json(outcome);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'SQL execution failed.',
      });
    }
  });

  // Read-only preview of seeded enterprise tables
  app.get('/api/sql/tables', async (_req, res) => {
    try {
      const db = await getEnterpriseDb();
      const tableNames = ['projects', 'customers', 'budgets', 'resource_allocation', 'defects', 'milestones'];
      const preview: Record<string, { columns: string[]; rows: unknown[][] }> = {};
      for (const tbl of tableNames) {
        const result = db.exec(`SELECT * FROM ${tbl} LIMIT 10;`);
        preview[tbl] = result[0]
          ? { columns: result[0].columns, rows: result[0].values }
          : { columns: [], rows: [] };
      }
      return res.json(preview);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read enterprise SQL preview.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RAG Foundry server listening on http://localhost:${PORT}`);
  });
}

startServer();
