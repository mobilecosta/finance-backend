const { execSync } = require('child_process');

const migrationUrl = (process.env.DIRECT_URL || process.env.DATABASE_URL || '').trim();

if (!migrationUrl) {
  console.warn('[vercel-migrate] DATABASE_URL/DIRECT_URL não definida; pulando prisma migrate deploy.');
  process.exit(0);
}

console.log('[vercel-migrate] Aplicando migrations do Prisma...');
execSync('npx prisma migrate deploy', {
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL: migrationUrl,
  },
});
console.log('[vercel-migrate] Migrations aplicadas com sucesso.');
