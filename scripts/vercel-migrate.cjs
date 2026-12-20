const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const migrationUrl = (process.env.DIRECT_URL || process.env.DATABASE_URL || '').trim();

if (!migrationUrl) {
  console.warn('[vercel-migrate] DATABASE_URL/DIRECT_URL não definida; pulando sincronização do schema.');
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
const commandArgs = useLocalBin ? ['db', 'push', '--skip-generate'] : ['prisma', 'db', 'push', '--skip-generate'];

console.log('[vercel-migrate] Sincronizando schema do Prisma no banco (db push)...');
const result = spawnSync(command, commandArgs, {
  env,
  stdio: 'inherit',
});

if (result.status !== 0) {
  process.exit(result.status || 1);
}

console.log('[vercel-migrate] Schema sincronizado com sucesso.');
