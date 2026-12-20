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

const command = useLocalBin ? localPrismaBin : 'npx';
const commandArgs = useLocalBin ? ['migrate', 'deploy'] : ['prisma', 'migrate', 'deploy'];

console.log('[vercel-migrate] Aplicando migrations do Prisma...');
const result = spawnSync(command, commandArgs, {
  env,
  stdio: 'inherit',
});

if (result.status !== 0) {
  process.exit(result.status || 1);
}

console.log('[vercel-migrate] Migrations aplicadas com sucesso.');
