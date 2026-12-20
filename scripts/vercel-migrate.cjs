const { spawnSync } = require('child_process');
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

const localPrismaBin = path.resolve(
  process.cwd(),
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'prisma.cmd' : 'prisma'
);
const useLocalBin = fs.existsSync(localPrismaBin);

function runPrisma(args, { inherit = false } = {}) {
  const command = useLocalBin ? localPrismaBin : 'npx';
  const commandArgs = useLocalBin ? args : ['prisma', ...args];
  return spawnSync(command, commandArgs, {
    env,
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : 'pipe',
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
    const resolveResult = runPrisma(['migrate', 'resolve', '--applied', migration], { inherit: true });
    if (resolveResult.status !== 0) {
      process.exit(resolveResult.status || 1);
    }
  }

  console.log('[vercel-migrate] Reexecutando prisma migrate deploy após baseline...');
  const retryResult = runPrisma(['migrate', 'deploy'], { inherit: true });
  if (retryResult.status !== 0) {
    process.exit(retryResult.status || 1);
  }
  console.log('[vercel-migrate] Baseline e migrations concluídos com sucesso.');
  process.exit(0);
}

process.exit(deployResult.status || 1);
