import { postgrest } from '../lib/postgrest.js';
import { getPrisma } from '../lib/prisma.js';
import { resolveDemoLoginEmail } from '../services/demoEnvironment.js';
import crypto from 'node:crypto';
import { hashPassword, verifyPassword, signToken } from '../lib/auth.js';

type Res = {
  status(code: number): Res;
  json(body: any): void;
  setHeader(name: string, value: string): void;
};

type Req = {
  headers: Record<string, any>;
  body?: any;
  query: any;
  params: any;
  user?: any;
};

const postgrestEnabled =
  process.env.POSTGREST_ENABLED === 'true' ||
  (!!process.env.POSTGREST_URL && !!process.env.POSTGREST_ANON_KEY);

const auth = postgrest.auth as any;

function isUpstreamConnectionError(error: any): boolean {
  const msg = String(error?.message || '').toLowerCase();
  return msg.includes('fetch failed') || msg.includes('supabase not configured') || msg.includes('enotfound') || msg.includes('econnrefused');
}

async function ensureDefaultTenant(prisma: any) {
  await prisma.tenant.upsert({
    where: { tenantId: 1 },
    update: {},
    create: { tenantId: 1, name: 'Default' },
  });
}

export class AuthController {
  async signup(req: Req, res: Res) {
    const { email, password, fullName } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ message: 'Email e senha são obrigatórios' });
    }

    if (postgrestEnabled) {
      // Auth local
      try {
        const prisma = await getPrisma();
        await ensureDefaultTenant(prisma);
        const existing = await prisma.user.findFirst({ where: { email } });
        if (existing) {
          return res.status(400).json({ message: 'Usuário já existe' });
        }
        const user = await prisma.user.create({
          data: {
            openId: crypto.randomUUID(),
            tenantId: 1,
            name: fullName,
            email,
            loginMethod: 'email',
            passwordHash: hashPassword(password),
          },
        });
        const token = signToken({ sub: user.openId, email: user.email });
        return res.status(201).json({
          token,
          user: { id: user.openId, email: user.email, name: user.name, createdAt: user.createdAt },
        });
      } catch (error) {
        console.error('Signup error:', error);
        return res.status(500).json({ message: 'Internal server error' });
      }
    }

    // Supabase Auth
    try {
      const { data, error } = await auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });

      if (error) {
        if (isUpstreamConnectionError(error)) {
          return res.status(503).json({ message: 'Serviço de autenticação indisponível. Verifique a configuração do Supabase.' });
        }
        return res.status(400).json({ message: error.message });
      }
      if (!data.user) return res.status(400).json({ message: 'Erro ao criar usuário' });

      const prisma = await getPrisma();
      await ensureDefaultTenant(prisma);

      const user = await prisma.user.upsert({
        where: { openId: data.user.id },
        update: { name: fullName, email, lastSignedIn: new Date() },
        create: { openId: data.user.id, tenantId: 1, name: fullName, email, loginMethod: 'email' },
      });

      res.status(201).json({
        token: data.session?.access_token || null,
        requiresEmailConfirmation: !data.session?.access_token,
        user: { id: user.openId, email: user.email, name: user.name, createdAt: user.createdAt },
      });
    } catch (error) {
      console.error('Signup error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async signin(req: Req, res: Res) {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ message: 'Email e senha são obrigatórios' });
    }

    if (postgrestEnabled) {
      // Auth local
      try {
        const prisma = await getPrisma();
        await ensureDefaultTenant(prisma);
        const user = await prisma.user.findFirst({ where: { email } });
        if (!user || !verifyPassword(password, user.passwordHash)) {
          return res.status(401).json({ message: 'Credenciais inválidas' });
        }
        await prisma.user.update({ where: { openId: user.openId }, data: { lastSignedIn: new Date() } });
        const token = signToken({ sub: user.openId, email: user.email });
        return res.json({ token, user: { id: user.openId, email: user.email, name: user.name, createdAt: user.createdAt } });
      } catch (error) {
        console.error('Signin error:', error);
        return res.status(500).json({ message: 'Internal server error' });
      }
    }

    // Supabase Auth
    try {
      const { data, error } = await auth.signInWithPassword({
        email: resolveDemoLoginEmail(String(email)),
        password,
      });

      if (error) {
        if (isUpstreamConnectionError(error)) {
          return res.status(503).json({ message: 'Serviço de autenticação indisponível. Verifique a configuração do Supabase.' });
        }
        return res.status(401).json({ message: error.message });
      }
      if (!data.user || !data.session?.access_token) {
        return res.status(401).json({ message: 'Credenciais inválidas' });
      }

      const prisma = await getPrisma();
      await ensureDefaultTenant(prisma);

      const user = await prisma.user.upsert({
        where: { openId: data.user.id },
        update: { lastSignedIn: new Date() },
        create: {
          openId: data.user.id,
          tenantId: 1,
          name: data.user.user_metadata?.full_name || null,
          email: data.user.email || null,
          loginMethod: 'email',
        },
      });

      res.json({
        token: data.session.access_token,
        user: { id: user.openId, email: user.email, name: user.name, createdAt: user.createdAt },
      });
    } catch (error) {
      console.error('Signin error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async signout(req: Req, res: Res) {
    if (postgrestEnabled) {
      return res.json({ message: 'Logout realizado com sucesso' });
    }
    try {
      const { error } = await auth.signOut();
      if (error) return res.status(400).json({ message: error.message });
      res.json({ message: 'Logout realizado com sucesso' });
    } catch (error) {
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async callback(req: Req, res: any) {
    if (postgrestEnabled) {
      return res.status(400).json({ message: 'Callback não suportado no modo local' });
    }
    const { code, next } = req.query;
    if (!code) return res.status(400).json({ message: 'Código de autenticação não fornecido' });

    try {
      const { data, error } = await auth.exchangeCodeForSession(code);
      if (error) return res.status(400).json({ message: error.message });
      if (!data.session) return res.status(400).json({ message: 'Erro ao criar sessão' });

      const token = data.session.access_token;
      const redirectTo = next || process.env.FRONTEND_URL || '/';

      if (req.headers.accept?.includes('text/html')) {
        return res.redirect(`${redirectTo}?token=${token}`);
      }
      res.json({ token, user: { id: data.user?.id, email: data.user?.email } });
    } catch (error) {
      console.error('Callback error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async getUser(req: Req, res: Res) {
    const user = req.user;
    if (!user) return res.status(401).json({ message: 'Não autenticado' });

    try {
      const prisma = await getPrisma();
      const dbUser = await prisma.user.findUnique({ where: { openId: user.id } });
      if (!dbUser) return res.status(404).json({ message: 'Usuário não encontrado' });
      res.json({ id: dbUser.openId, email: dbUser.email, name: dbUser.name, createdAt: dbUser.createdAt });
    } catch (error) {
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async getUsers(req: Req, res: Res) {
    try {
      const prisma = await getPrisma();
      const users = await prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        select: { openId: true, name: true, email: true, role: true, createdAt: true, lastSignedIn: true },
      });
      res.json({ count: users.length, users });
    } catch (error) {
      console.error('Get users error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }
}