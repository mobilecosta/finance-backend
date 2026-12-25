import { verifyToken } from '../lib/auth.js';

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

  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ message: 'Token inválido ou expirado' });
  }

  req.user = { id: payload.id, email: payload.email, role: payload.role, tenantId: payload.tenantId };
  next();
};
