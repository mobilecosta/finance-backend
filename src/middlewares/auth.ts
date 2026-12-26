import { postgrest } from '../lib/postgrest.js';
import { verifyToken } from '../lib/auth.js';

const postgrestEnabled =
  process.env.POSTGREST_ENABLED === 'true' ||
  (!!process.env.POSTGREST_URL && !!process.env.POSTGREST_ANON_KEY);

const auth = postgrest.auth as any;

type Req = {
  headers: { authorization?: string };
  body?: any;
  user?: any;
};

type Res = {
  status(code: number): Res;
  json(body: any): void;
  setHeader(name: string, value: string): void;
};

type Next = (err?: any) => void;

export const authMiddleware = async (req: Req, res: Res, next: Next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: 'Token não fornecido' });
  }

  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.split(' ')[1]?.trim();

  if (!token || token === 'undefined' || token === 'null') {
    return res.status(401).json({ message: 'Token não fornecido' });
  }

  try {
    if (postgrestEnabled) {
      // Auth local via JWT
      const payload = verifyToken(token);
      if (!payload) {
        return res.status(401).json({ message: 'Token inválido ou expirado' });
      }
      req.user = { id: payload.sub, email: payload.email };
      return next();
    }

    // Supabase Auth
    const { data: { user }, error } = await auth.getUser(token);
    if (error || !user) {
      return res.status(401).json({ message: 'Token inválido ou expirado' });
    }
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Erro na autenticação' });
  }
};