let prisma: any;
let initPromise: Promise<void> | null = null;

function getDatabaseUrl(): string {
  const raw = (process.env.DATABASE_URL || '').trim();
  if (!raw) return raw;

  try {
    const parsed = new URL(raw);
    const isPooler = parsed.hostname.includes('pooler.supabase.com') || parsed.port === '6543';
    if (isPooler) {
      if (!parsed.searchParams.has('pgbouncer')) {
        parsed.searchParams.set('pgbouncer', 'true');
      }
      if (!parsed.searchParams.has('connection_limit')) {
        parsed.searchParams.set('connection_limit', '1');
      }
    }
    return parsed.toString();
  } catch {
    if (raw.includes('pooler.supabase.com') && !raw.includes('pgbouncer=true')) {
      const separator = raw.includes('?') ? '&' : '?';
      return `${raw}${separator}pgbouncer=true&connection_limit=1`;
    }
    return raw;
  }
}

async function initPrisma() {
  const { PrismaClient } = await import('@prisma/client') as any;
  prisma = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
    datasources: {
      db: { url: getDatabaseUrl() },
    },
  });
}

export async function getPrisma() {
  if (!prisma) {
    if (!initPromise) {
      initPromise = initPrisma();
    }
    await initPromise;
  }
  return prisma;
}
