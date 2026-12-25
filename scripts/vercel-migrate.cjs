const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const migrationUrl = (process.env.DIRECT_URL || process.env.DATABASE_URL || '').trim();

if (!migrationUrl) {
  console.warn('[vercel-migrate] DATABASE_URL/DIRECT_URL não definida; pulando migrations.');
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
    shell: true,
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
  console.log('[vercel-migrate] Banco compartilhado sem _prisma_migrations (P3005). Criando tabelas do Finance Pro com SQL idempotente...');

  const bootstrapSql = path.resolve(
    process.cwd(),
    'prisma',
    'migrations',
    '20260719144500_add_tenant_model',
    'migration.sql'
  );

  const execResult = runPrisma(
    ['db', 'execute', '--schema', 'prisma/schema.prisma', '--file', bootstrapSql],
    { inherit: true }
  );
  if (execResult.status !== 0) {
    process.exit(execResult.status || 1);
  }

  const baselineMigrations = [
    '20260718230235_init',
    '20260719143733_add_tests_table',
    '20260719144500_add_tenant_model',
  ];

  for (const migration of baselineMigrations) {
    console.log(`[vercel-migrate] Registrando migration aplicada: ${migration}`);
    const resolveResult = runPrisma(['migrate', 'resolve', '--applied', migration], { inherit: true });
    if (resolveResult.status !== 0) {
      process.exit(resolveResult.status || 1);
    }
  }

  console.log('[vercel-migrate] Executando prisma migrate deploy para eventuais migrations posteriores...');
  const retryResult = runPrisma(['migrate', 'deploy'], { inherit: true });
  if (retryResult.status !== 0) {
    process.exit(retryResult.status || 1);
  }

  console.log('[vercel-migrate] Tabelas criadas e migrations sincronizadas com sucesso.');
  process.exit(0);
}

process.exit(deployResult.status || 1);
