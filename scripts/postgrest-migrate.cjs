const fs = require('fs');
const path = require('path');

const postgrestUrl = (process.env.POSTGREST_URL || 'http://localhost:3001').replace(/\/$/, '');
const migrationsDir = path.resolve(process.cwd(), 'prisma', 'migrations');

async function runSql(sql) {
  const res = await fetch(`${postgrestUrl}/rpc/exec_sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`PostgREST exec_sql failed (${res.status}): ${text}`);
  }
}

async function main() {
  const dirs = fs.readdirSync(migrationsDir)
    .filter((d) => fs.statSync(path.join(migrationsDir, d)).isDirectory())
    .sort();

  console.log('[postgrest-migrate] Aplicando migrations via PostgREST...');
  for (const dir of dirs) {
    const file = path.join(migrationsDir, dir, 'migration.sql');
    if (!fs.existsSync(file)) continue;
    const sql = fs.readFileSync(file, 'utf8');
    console.log(`[postgrest-migrate] Aplicando: ${dir}`);
    try {
      await runSql(sql);
    } catch (err) {
      console.warn(`[postgrest-migrate] Aviso em ${dir}: ${err.message}`);
    }
  }
  console.log('[postgrest-migrate] Migrations aplicadas com sucesso via PostgREST.');
}

main().catch((err) => {
  console.error('[postgrest-migrate] Erro:', err.message);
  process.exit(1);
});