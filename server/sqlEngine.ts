import initSqlJs, { Database } from 'sql.js';
import type { AccessRole } from '../src/types/rag';

let dbPromise: Promise<Database> | null = null;

const FORBIDDEN_SQL_PATTERN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|ATTACH|DETACH|PRAGMA|CREATE|REPLACE|VACUUM|REINDEX|BEGIN|COMMIT|ROLLBACK)\b/i;

async function buildSeededDatabase(): Promise<Database> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();

  db.run(`
    CREATE TABLE customers (
      customer_id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      sector TEXT NOT NULL,
      account_tier TEXT NOT NULL
    );

    CREATE TABLE projects (
      project_id TEXT PRIMARY KEY,
      project_name TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      sector TEXT NOT NULL,
      status TEXT NOT NULL,
      planned_hours INTEGER NOT NULL,
      actual_hours INTEGER NOT NULL,
      target_delivery_date TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
    );

    CREATE TABLE budgets (
      budget_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      approved_budget_usd REAL NOT NULL,
      actual_spend_usd REAL NOT NULL,
      billed_revenue_usd REAL NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(project_id)
    );

    CREATE TABLE resource_allocation (
      allocation_id TEXT PRIMARY KEY,
      employee_name TEXT NOT NULL,
      team_name TEXT NOT NULL,
      project_id TEXT NOT NULL,
      allocation_pct INTEGER NOT NULL,
      month TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(project_id)
    );

    CREATE TABLE defects (
      defect_record_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      qa_defects INTEGER NOT NULL,
      prod_defects INTEGER NOT NULL,
      critical_open INTEGER NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(project_id)
    );

    CREATE TABLE milestones (
      milestone_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      milestone_name TEXT NOT NULL,
      due_date TEXT NOT NULL,
      slip_risk_pct INTEGER NOT NULL,
      status TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(project_id)
    );

    INSERT INTO customers VALUES
      ('CUST-01', 'Meridian National Bank', 'Banking', 'Strategic'),
      ('CUST-02', 'Nordic Trust Financial', 'Banking', 'Strategic'),
      ('CUST-03', 'Helios Health Systems', 'Healthcare', 'Enterprise'),
      ('CUST-04', 'Vanguard Retail Group', 'Retail', 'Enterprise'),
      ('CUST-05', 'Aether Telecom Global', 'Telecom', 'Strategic');

    INSERT INTO projects VALUES
      ('PRJ-101', 'Core Payments Modernization', 'CUST-01', 'Banking', 'At Risk', 12000, 14650, '2027-01-20'),
      ('PRJ-102', 'Basel IV Risk Engine', 'CUST-02', 'Banking', 'Delayed', 9500, 11400, '2027-01-12'),
      ('PRJ-103', 'EHR Interoperability Hub', 'CUST-03', 'Healthcare', 'On Track', 8000, 7420, '2027-03-15'),
      ('PRJ-104', 'Omnichannel POS Cloud', 'CUST-04', 'Retail', 'At Risk', 6500, 7950, '2027-01-28'),
      ('PRJ-105', '5G Billing Mediation Rewrite', 'CUST-05', 'Telecom', 'On Track', 11000, 10200, '2027-02-25'),
      ('PRJ-106', 'Treasury Liquidity Portal', 'CUST-01', 'Banking', 'On Track', 5200, 4980, '2027-02-18');

    INSERT INTO budgets VALUES
      ('BUD-101', 'PRJ-101', 1800000, 2142000, 2350000),
      ('BUD-102', 'PRJ-102', 1400000, 1652000, 1780000),
      ('BUD-103', 'PRJ-103', 1150000, 1085000, 1490000),
      ('BUD-104', 'PRJ-104', 920000, 1067200, 1180000),
      ('BUD-105', 'PRJ-105', 1600000, 1510000, 2120000),
      ('BUD-106', 'PRJ-106', 780000, 755000, 1040000);

    INSERT INTO resource_allocation VALUES
      ('AL-01', 'Priya Nair', 'FinCore Squad A', 'PRJ-101', 80, '2026-12'),
      ('AL-02', 'Priya Nair', 'FinCore Squad A', 'PRJ-102', 50, '2026-12'),
      ('AL-03', 'Marcus Chen', 'FinCore Squad A', 'PRJ-101', 70, '2026-12'),
      ('AL-04', 'Marcus Chen', 'FinCore Squad A', 'PRJ-106', 45, '2026-12'),
      ('AL-05', 'Elena Rostova', 'Cloud Retail Pod', 'PRJ-104', 100, '2026-12'),
      ('AL-06', 'Elena Rostova', 'Cloud Retail Pod', 'PRJ-105', 25, '2026-12'),
      ('AL-07', 'David Okafor', 'HealthData Pod', 'PRJ-103', 85, '2026-12'),
      ('AL-08', 'Sofia Alvarez', 'Telco Core Team', 'PRJ-105', 90, '2026-12');

    INSERT INTO defects VALUES
      ('DEF-101', 'PRJ-101', 82, 24, 5),
      ('DEF-102', 'PRJ-102', 64, 15, 3),
      ('DEF-103', 'PRJ-103', 55, 4, 0),
      ('DEF-104', 'PRJ-104', 49, 11, 2),
      ('DEF-105', 'PRJ-105', 73, 5, 0),
      ('DEF-106', 'PRJ-106', 41, 3, 0);

    INSERT INTO milestones VALUES
      ('MS-101', 'PRJ-101', 'ISO-20022 Clearing Go-Live', '2027-01-20', 82, 'At Risk'),
      ('MS-102', 'PRJ-102', 'PRA Regulatory Dry-Run', '2027-01-12', 76, 'Delayed'),
      ('MS-103', 'PRJ-103', 'FHIR R4 Sandbox Certification', '2027-03-15', 18, 'On Track'),
      ('MS-104', 'PRJ-104', 'EU Flagship Store Cutover', '2027-01-28', 68, 'At Risk'),
      ('MS-105', 'PRJ-105', 'Roaming Mediation Load Test', '2027-02-25', 22, 'On Track'),
      ('MS-106', 'PRJ-106', 'Treasury UAT Sign-off', '2027-02-18', 25, 'On Track');
  `);

  db.run('PRAGMA query_only = ON;');
  return db;
}

export async function getEnterpriseDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = buildSeededDatabase();
  }
  return dbPromise;
}

export interface SqlExecutionOutcome {
  generatedSql: string;
  validationStatus: 'VALID_READ_ONLY' | 'BLOCKED_UNSAFE' | 'EXECUTION_ERROR';
  validationMessage: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
}

export async function validateAndRunReadOnlySql(
  rawSql: string,
  activeRole: AccessRole,
  enforceRbac: boolean,
  readOnlySqlOnly: boolean
): Promise<SqlExecutionOutcome> {
  const cleaned = rawSql
    .replace(/^```sql\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  // Reject multi-statement injections (semicolon followed by another token)
  const trimmedNoEndSemi = cleaned.replace(/;+\s*$/, '').trim();
  if (trimmedNoEndSemi.includes(';')) {
    return {
      generatedSql: cleaned,
      validationStatus: 'BLOCKED_UNSAFE',
      validationMessage: 'Blocked: Multi-statement SQL execution is prohibited.',
      columns: [],
      rows: [],
      rowCount: 0,
    };
  }

  if (readOnlySqlOnly) {
    if (!/^(SELECT|WITH)\b/i.test(trimmedNoEndSemi)) {
      return {
        generatedSql: cleaned,
        validationStatus: 'BLOCKED_UNSAFE',
        validationMessage: 'Blocked: Read-only SQL guardrail permits only SELECT / CTE queries.',
        columns: [],
        rows: [],
        rowCount: 0,
      };
    }

    if (FORBIDDEN_SQL_PATTERN.test(trimmedNoEndSemi)) {
      return {
        generatedSql: cleaned,
        validationStatus: 'BLOCKED_UNSAFE',
        validationMessage: 'Blocked: Detected forbidden write or schema-altering SQL keyword.',
        columns: [],
        rows: [],
        rowCount: 0,
      };
    }
  }

  // Enforce table-level RBAC trimming on financial budgets table
  if (enforceRbac && activeRole !== 'vp_delivery' && /\bbudgets\b/i.test(trimmedNoEndSemi)) {
    return {
      generatedSql: cleaned,
      validationStatus: 'BLOCKED_UNSAFE',
      validationMessage: `RBAC Security Trim: Role "${activeRole}" is not authorized to query financial table "budgets". Switch to VP of Delivery to inspect margin and budget spend.`,
      columns: [],
      rows: [],
      rowCount: 0,
    };
  }

  if (
    enforceRbac &&
    activeRole === 'external_contractor' &&
    /\b(resource_allocation|defects)\b/i.test(trimmedNoEndSemi)
  ) {
    return {
      generatedSql: cleaned,
      validationStatus: 'BLOCKED_UNSAFE',
      validationMessage: `RBAC Security Trim: Role "${activeRole}" may only query high-level projects, customers, and milestones.`,
      columns: [],
      rows: [],
      rowCount: 0,
    };
  }

  try {
    const db = await getEnterpriseDb();
    const res = db.exec(trimmedNoEndSemi);
    if (!res.length) {
      return {
        generatedSql: trimmedNoEndSemi,
        validationStatus: 'VALID_READ_ONLY',
        validationMessage: 'Validated read-only SELECT query executed cleanly (0 rows returned).',
        columns: [],
        rows: [],
        rowCount: 0,
      };
    }

    const first = res[0];
    const columns = first.columns;
    const rows = first.values.slice(0, 50).map((vals) => {
      const obj: Record<string, unknown> = {};
      columns.forEach((col, i) => {
        obj[col] = vals[i];
      });
      return obj;
    });

    return {
      generatedSql: trimmedNoEndSemi,
      validationStatus: 'VALID_READ_ONLY',
      validationMessage: `Validated read-only SQL executed in memory (${rows.length} rows returned).`,
      columns,
      rows,
      rowCount: rows.length,
    };
  } catch (err) {
    return {
      generatedSql: trimmedNoEndSemi,
      validationStatus: 'EXECUTION_ERROR',
      validationMessage: err instanceof Error ? err.message : 'SQL execution error',
      columns: [],
      rows: [],
      rowCount: 0,
    };
  }
}
