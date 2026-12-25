import { createClient } from '@supabase/supabase-js';
import { getPrisma } from '../lib/prisma.js';

const DEMO_LOGIN = 'demo';
const DEMO_PASSWORD = 'demo';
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

function readServiceRole(): string {
  return (
    readEnv('SUPABASE_SERVICE_ROLE') ||
    readEnv('SUPABASE_SERVICE_ROLE_KEY') ||
    readEnv('SUPABASE_SECRET_KEY') ||
    readEnv('SUPABASE_SERVICE_KEY')
  );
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

type AuthAdminError = { message: string } | null;

type AuthAdminApi = {
  listUsers(params?: { page?: number; perPage?: number }): Promise<{
    data: { users: AuthUserRecord[] };
    error: AuthAdminError;
  }>;
  updateUserById(
    id: string,
    attributes: { password?: string; email_confirm?: boolean },
  ): Promise<{ data: { user: AuthUserRecord | null }; error: AuthAdminError }>;
  createUser(attributes: {
    email: string;
    password: string;
    email_confirm?: boolean;
    user_metadata?: { full_name?: string };
  }): Promise<{ data: { user: AuthUserRecord | null }; error: AuthAdminError }>;
};

function createAdminClient() {
  const url = readEnv('SUPABASE_URL');
  const serviceRole = readServiceRole();
  return createClient(url, serviceRole, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function authAdmin(client: ReturnType<typeof createAdminClient>): AuthAdminApi {
  return (client.auth as unknown as { admin: AuthAdminApi }).admin;
}

async function findAuthUserId(admin: AuthAdminApi, email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const found = data.users.find((user: AuthUserRecord) => (user.email || '').toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureDemoAuthUser(): Promise<{ userId: string; created: boolean }> {
  const admin = authAdmin(createAdminClient());
  const existingId = await findAuthUserId(admin, DEMO_LOGIN);
  if (existingId) {
    const { error } = await admin.updateUserById(existingId, {
      password: DEMO_PASSWORD,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
    return { userId: existingId, created: false };
  }

  const { data, error } = await admin.createUser({
    email: DEMO_LOGIN,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: 'Demo' },
  });
  if (error || !data.user) {
    throw new Error(error?.message || 'Não foi possível criar o usuário demo.');
  }
  return { userId: data.user.id, created: true };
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
      email: DEMO_LOGIN,
      loginMethod: 'email',
    },
    create: {
      openId: authUser.userId,
      tenantId: tenant.tenantId,
      name: 'Demo',
      email: DEMO_LOGIN,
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
