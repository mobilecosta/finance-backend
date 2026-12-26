import pg from 'pg';

const { Pool } = pg;

// Connection pool for the Fluent (Tupi) PostgreSQL database.
// Configured via FLUENT_DB_* env vars (falls back to FLUENT_DATABASE_URL).
let pool: pg.Pool | null = null;

function buildConfig(): pg.PoolConfig {
  if (process.env.FLUENT_DATABASE_URL) {
    return { connectionString: process.env.FLUENT_DATABASE_URL };
  }
  return {
    host: process.env.FLUENT_DB_HOST || 'localhost',
    port: parseInt(process.env.FLUENT_DB_PORT || '5432', 10),
    database: process.env.FLUENT_DB_NAME || 'fluent',
    user: process.env.FLUENT_DB_USER || 'postgres',
    password: process.env.FLUENT_DB_PASSWORD || 'postgres.',
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  };
}

export function getFluentPool(): pg.Pool {
  if (!pool) {
    pool = new Pool(buildConfig());
  }
  return pool;
}

export async function fluentQuery<T = any>(text: string, params: any[] = []): Promise<T[]> {
  const client = await getFluentPool().connect();
  try {
    const result = await client.query(text, params);
    return result.rows as T[];
  } finally {
    client.release();
  }
}

export async function closeFluentPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
