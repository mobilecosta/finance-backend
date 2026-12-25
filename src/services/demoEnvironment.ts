import { getPrisma } from '../lib/prisma.js';

const DEMO_LOGIN = 'demo';
const DEMO_AUTH_EMAIL = 'demo@financepro.app';
const DEMO_PASSWORD = 'demo@2027';

export function resolveDemoLoginEmail(login: string): string {
  return login.trim().toLowerCase() === DEMO_LOGIN ? DEMO_AUTH_EMAIL : login.trim();
}
const DEMO_TENANT_NAME = 'Ambiente de testes';
const DEMO_ACCOUNT_NAME = 'Conta Padrao';

const DEMO_CATEGORIES = [
  { name: 'Categoria 1', type: 'income', color: '#0f766e' },
  { name: 'Categoria 2', type: 'expense', color: '#b91c1c' },
  { name: 'Categoria 3', type: 'expense', color: '#576bb9' },
] as const;

export type DemoEnvironmentResult = {
  tenantId: number;
  tenantName: string;
  login: string;
  account: string;
  categories: string[];
  transactions: number;
  months: number[];
  created: {
    tenant: boolean;
    user: boolean;
    account: boolean;
    categories: number;
    transactions: number;
  };
};

function readEnv(name: string): string {
  return (process.env[name] || '').trim().replace(/^["']|["']$/g, '');
}

function normalizeServiceKey(value: string): string {
  const trimmed = value.trim().replace(/^["']|["']$/g, '');
  return trimmed.toLowerCase().startsWith('bearer ') ? trimmed.slice(7).trim() : trimmed;
}

function readDefaultSecretKey(): string {
  const raw = readEnv('SUPABASE_SECRET_KEYS');
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const preferred = parsed.default;
    if (typeof preferred === 'string') return normalizeServiceKey(preferred);
    const first = Object.values(parsed).find((value) => typeof value === 'string');
    return typeof first === 'string' ? normalizeServiceKey(first) : '';
  } catch {
    return '';
  }
}

function configuredServiceKeys(): string[] {
  const keys = [
    readEnv('SUPABASE_SERVICE_ROLE'),
    readEnv('SUPABASE_SERVICE_ROLE_KEY'),
    readEnv('SUPABASE_SECRET_KEY'),
    readEnv('SUPABASE_SERVICE_KEY'),
    readDefaultSecretKey(),
  ]
    .map(normalizeServiceKey)
    .filter(Boolean);
  return [...new Set(keys)];
}

export function isJwtServiceKey(key: string): boolean {
  return /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key);
}

export function readServiceRole(): string {
  const keys = configuredServiceKeys();
  return keys.find(isJwtServiceKey) || keys.find((key) => key.startsWith('sb_secret_')) || keys[0] || '';
}

export function adminRequestHeaders(serviceRole: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: serviceRole,
    'Content-Type': 'application/json',
  };
  // Auth admin only accepts a Bearer JWT. Opaque sb_secret keys belong in apikey;
  // the gateway turns that key into the service-role JWT when Authorization is omitted.
  if (isJwtServiceKey(serviceRole)) {
    headers.Authorization = `Bearer ${serviceRole}`;
  }
  return headers;
}

function jwtRole(key: string): string | null {
  if (!isJwtServiceKey(key)) return null;
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8')) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

function assertUsableServiceRole(serviceRole: string): void {
  if (/\s/.test(serviceRole)) {
    throw new Error('A chave de serviço do Supabase está inválida.');
  }
  if (serviceRole.startsWith('sb_publishable_') || jwtRole(serviceRole) === 'anon') {
    throw new Error('A inicialização precisa da chave secreta do Supabase, não da chave pública.');
  }
}

function missingConfiguration(): string[] {
  const missing: string[] = [];
  if (!readEnv('DATABASE_URL')) missing.push('DATABASE_URL');
  if (!readEnv('SUPABASE_URL')) missing.push('SUPABASE_URL');
  if (!readServiceRole()) missing.push('SUPABASE_SERVICE_ROLE');
  return missing;
}

type AuthUserRecord = {
  id: string;
  email?: string | null;
};

function authErrorMessage(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const record = body as { msg?: unknown; message?: unknown; error_description?: unknown; error?: unknown };
    for (const value of [record.msg, record.message, record.error_description, record.error]) {
      if (typeof value === 'string' && value.trim()) return value;
    }
  }
  return `Falha na API de autenticação (${status}).`;
}

async function adminRequest(path: string, init?: { method?: string; body?: unknown }): Promise<unknown> {
  const baseUrl = readEnv('SUPABASE_URL').replace(/\/$/, '');
  const serviceRole = readServiceRole();
  assertUsableServiceRole(serviceRole);

  const response = await fetch(`${baseUrl}/auth/v1${path}`, {
    method: init?.method || 'GET',
    headers: adminRequestHeaders(serviceRole),
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(authErrorMessage(body, response.status));
  }
  return body;
}

async function findAuthUserId(email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const body = await adminRequest(`/admin/users?page=${page}&per_page=200`);
    const users = body && typeof body === 'object' && Array.isArray((body as { users?: unknown }).users)
      ? ((body as { users: AuthUserRecord[] }).users)
      : [];
    const found = users.find((user) => (user.email || '').toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (users.length < 200) return null;
  }
  return null;
}

export async function ensureDemoAuthUser(): Promise<{ userId: string; created: boolean }> {
  const existingId = await findAuthUserId(DEMO_AUTH_EMAIL);
  if (existingId) {
    await adminRequest(`/admin/users/${existingId}`, {
      method: 'PUT',
      body: { password: DEMO_PASSWORD, email_confirm: true },
    });
    return { userId: existingId, created: false };
  }

  const created = await adminRequest('/admin/users', {
    method: 'POST',
    body: {
      email: DEMO_AUTH_EMAIL,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: 'Demo' },
    },
  });
  const user = created && typeof created === 'object' ? (created as { id?: unknown; user?: { id?: unknown } }) : null;
  const userId = typeof user?.id === 'string' ? user.id : typeof user?.user?.id === 'string' ? user.user.id : '';
  if (!userId) {
    throw new Error('Não foi possível criar o usuário demo.');
  }
  return { userId, created: true };
}

function monthTransactions(month: number) {
  const mm = String(month).padStart(2, '0');
  return [
    {
      day: '05',
      type: 'income',
      amount: 1000 + month * 10,
      description: `Receita de teste ${mm}/2026`,
      category: 'Categoria 1',
    },
    {
      day: '12',
      type: 'expense',
      amount: 100 + month,
      description: `Despesa de teste ${mm}/2026`,
      category: 'Categoria 2',
    },
    {
      day: '20',
      type: 'expense',
      amount: 40 + month,
      description: `Despesa complementar ${mm}/2026`,
      category: 'Categoria 3',
    },
  ];
}

export async function initializeDemoEnvironment(): Promise<DemoEnvironmentResult> {
  const missing = missingConfiguration();
  if (missing.length > 0) {
    throw new Error(`Configuração ausente no backend: ${missing.join(', ')}.`);
  }

  const prisma = await getPrisma();
  const authUser = await ensureDemoAuthUser();

  let tenant = await prisma.tenant.findFirst({ where: { name: DEMO_TENANT_NAME } });
  let tenantCreated = false;
  if (!tenant) {
    tenant = await prisma.tenant.create({ data: { name: DEMO_TENANT_NAME } });
    tenantCreated = true;
  }

  await prisma.user.upsert({
    where: { openId: authUser.userId },
    update: {
      tenantId: tenant.tenantId,
      name: 'Demo',
      email: DEMO_AUTH_EMAIL,
      loginMethod: 'email',
    },
    create: {
      openId: authUser.userId,
      tenantId: tenant.tenantId,
      name: 'Demo',
      email: DEMO_AUTH_EMAIL,
      loginMethod: 'email',
    },
  });

  let account = await prisma.account.findFirst({
    where: { userId: authUser.userId, name: DEMO_ACCOUNT_NAME },
  });
  let accountCreated = false;
  if (!account) {
    account = await prisma.account.create({
      data: {
        tenantId: tenant.tenantId,
        userId: authUser.userId,
        name: DEMO_ACCOUNT_NAME,
        type: 'checking',
        balance: 0,
        color: '#576bb9',
        icon: 'wallet.pass',
        isActive: true,
      },
    });
    accountCreated = true;
  } else if (account.tenantId !== tenant.tenantId) {
    account = await prisma.account.update({
      where: { id: account.id },
      data: { tenantId: tenant.tenantId },
    });
  }

  const categoriesByName = new Map<string, { id: number }>();
  let categoriesCreated = 0;
  for (const category of DEMO_CATEGORIES) {
    let row = await prisma.category.findFirst({
      where: { userId: authUser.userId, name: category.name },
    });
    if (!row) {
      row = await prisma.category.create({
        data: {
          tenantId: tenant.tenantId,
          userId: authUser.userId,
          name: category.name,
          type: category.type,
          color: category.color,
          icon: 'tag.fill',
          isActive: true,
        },
      });
      categoriesCreated += 1;
    }
    categoriesByName.set(category.name, row);
  }

  let transactionsCreated = 0;
  for (let month = 1; month <= 12; month++) {
    for (const item of monthTransactions(month)) {
      const date = `2026-${String(month).padStart(2, '0')}-${item.day}`;
      const existing = await prisma.transaction.findFirst({
        where: {
          userId: authUser.userId,
          date,
          description: item.description,
        },
      });
      if (existing) continue;
      const category = categoriesByName.get(item.category);
      if (!category) throw new Error(`Categoria ${item.category} não encontrada.`);
      await prisma.transaction.create({
        data: {
          tenantId: tenant.tenantId,
          userId: authUser.userId,
          accountId: account.id,
          categoryId: category.id,
          type: item.type,
          amount: item.amount,
          description: item.description,
          date,
          status: 'completed',
        },
      });
      transactionsCreated += 1;
    }
  }

  const demoTransactions = await prisma.transaction.findMany({
    where: { userId: authUser.userId, accountId: account.id },
    select: { type: true, amount: true, date: true },
  });
  const balance = demoTransactions.reduce((total: number, row: { type: string; amount: unknown }) => {
    const amount = Number(row.amount || 0);
    return total + (row.type === 'income' ? amount : -amount);
  }, 0);
  await prisma.account.update({
    where: { id: account.id },
    data: { balance },
  });

  const months = [...new Set<number>(
    demoTransactions
      .map((row: { date: string }) => Number(String(row.date).slice(5, 7)))
      .filter((month: number) => month >= 1 && month <= 12)
  )].sort((a, b) => a - b);

  return {
    tenantId: tenant.tenantId,
    tenantName: tenant.name,
    login: DEMO_LOGIN,
    account: DEMO_ACCOUNT_NAME,
    categories: DEMO_CATEGORIES.map((category) => category.name),
    transactions: demoTransactions.length,
    months,
    created: {
      tenant: tenantCreated,
      user: authUser.created,
      account: accountCreated,
      categories: categoriesCreated,
      transactions: transactionsCreated,
    },
  };
}
