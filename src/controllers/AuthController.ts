import crypto from 'node:crypto';
import { getPrisma } from '../lib/prisma.js';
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

    try {
      const prisma = await getPrisma();
      await ensureDefaultTenant(prisma);

      const existing = await prisma.user.findFirst({ where: { email } });
      if (existing) {
        return res.status(400).json({ message: 'Email já cadastrado' });
      }

      const user = await prisma.user.create({
        data: {
          openId: crypto.randomUUID(),
          tenantId: 1,
          name: fullName || null,
          email,
          loginMethod: 'email',
          passwordHash: hashPassword(password),
        },
      });

      const token = signToken({ id: user.openId, email: user.email, role: user.role, tenantId: user.tenantId });

      res.status(201).json({
        token,
        user: {
          id: user.openId,
          email: user.email,
          name: user.name,
          createdAt: user.createdAt,
        },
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

    try {
      const prisma = await getPrisma();
      await ensureDefaultTenant(prisma);

      const user = await prisma.user.findFirst({ where: { email } });
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ message: 'Credenciais inválidas' });
      }

      await prisma.user.update({
        where: { openId: user.openId },
        data: { lastSignedIn: new Date() },
      });

      const token = signToken({ id: user.openId, email: user.email, role: user.role, tenantId: user.tenantId });

      res.json({
        token,
        user: {
          id: user.openId,
          email: user.email,
          name: user.name,
          createdAt: user.createdAt,
        },
      });
    } catch (error) {
      console.error('Signin error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  async signout(req: Req, res: Res) {
    res.json({ message: 'Logout realizado com sucesso' });
  }

  async callback(req: Req, res: any) {
    res.status(400).json({ message: 'Callback não suportado no auth local' });
  }

  async getUser(req: Req, res: Res) {
    const user = req.user;
    if (!user) return res.status(401).json({ message: 'Não autenticado' });

    try {
      const prisma = await getPrisma();
      const dbUser = await prisma.user.findUnique({ where: { openId: user.id } });
      if (!dbUser) return res.status(404).json({ message: 'Usuário não encontrado' });

      res.json({
        id: dbUser.openId,
        email: dbUser.email,
        name: dbUser.name,
        createdAt: dbUser.createdAt,
      });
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
