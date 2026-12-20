const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const migrationUrl = (process.env.DIRECT_URL || process.env.DATABASE_URL || '').trim();

if (!migrationUrl) {
  console.warn('[vercel-migrate] DATABASE_URL/DIRECT_URL não definida; pulando prisma migrate deploy.');
  process.exit(0);
}

const env = {
  ...process.env,
  DATABASE_URL: migrationUrl,
};

function runPrisma(args) {
  return spawnSync('npx', ['prisma', ...args], {
    env,
    encoding: 'utf8',
  });
}

console.log('[vercel-migrate] Aplicando migrations do Prisma...');
const deployResult = runPrisma(['migrate', 'deploy']);

if (deployResult.stdout) process.stdout.write(deployResult.stdout);
if (deployResult.stderr) process.stderr.write(deployResult.stderr);

if (deployResult.status === 0) {
  console.log('[vercel-migrate] Migrations aplicadas com sucesso.');
  process.exit(0);
}

const combinedOutput = `${deployResult.stdout || ''}\n${deployResult.stderr || ''}`;

if (combinedOutput.includes('P3005')) {
  console.log('[vercel-migrate] Banco existente sem histórico de migrations (P3005). Fazendo baseline...');
  const migrationsDir = path.resolve(process.cwd(), 'prisma', 'migrations');
  const migrations = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const migration of migrations) {
    console.log(`[vercel-migrate] Marcando migration como aplicada: ${migration}`);
    execSync(`npx prisma migrate resolve --applied "${migration}"`, {
      stdio: 'inherit',
      env,
    });
  }

  console.log('[vercel-migrate] Reexecutando prisma migrate deploy após baseline...');
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env,
  });
  console.log('[vercel-migrate] Baseline e migrations concluídos com sucesso.');
  process.exit(0);
}

process.exit(deployResult.status || 1);
