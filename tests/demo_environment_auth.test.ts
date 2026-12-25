import http from 'node:http';
import { adminRequestHeaders, ensureDemoAuthUser, isJwtServiceKey, readServiceRole, resolveDemoLoginEmail } from '../src/services/demoEnvironment.js';

const JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature';
const SECRET = 'sb_secret_examplekey';

describe('demo environment Supabase admin auth', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('mantém o login demo e usa um e-mail válido no Auth', () => {
    expect(resolveDemoLoginEmail('demo')).toBe('demo@financepro.app');
    expect(resolveDemoLoginEmail(' Demo ')).toBe('demo@financepro.app');
    expect(resolveDemoLoginEmail('pessoa@email.com')).toBe('pessoa@email.com');
  });

  it('reconhece a chave legada de service role como JWT', () => {
    expect(isJwtServiceKey(JWT)).toBe(true);
    expect(isJwtServiceKey(SECRET)).toBe(false);
  });

  it('envia a chave JWT como Bearer e apikey', () => {
    expect(adminRequestHeaders(JWT)).toEqual({
      apikey: JWT,
      Authorization: `Bearer ${JWT}`,
      'Content-Type': 'application/json',
    });
  });

  it('envia a chave secreta opaca só em apikey, sem Bearer', () => {
    expect(adminRequestHeaders(SECRET)).toEqual({
      apikey: SECRET,
      'Content-Type': 'application/json',
    });
  });

  it('prefere a chave JWT quando a chave secreta opaca também está configurada', () => {
    process.env.SUPABASE_SERVICE_ROLE = SECRET;
    process.env.SUPABASE_SERVICE_ROLE_KEY = JWT;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_KEY;
    delete process.env.SUPABASE_SECRET_KEYS;

    expect(readServiceRole()).toBe(JWT);
  });

  it('remove o prefixo Bearer gravado por engano na variável', () => {
    process.env.SUPABASE_SERVICE_ROLE = `Bearer ${JWT}`;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_KEY;
    delete process.env.SUPABASE_SECRET_KEYS;

    expect(readServiceRole()).toBe(JWT);
  });

  it('lista e cria o usuário demo com a chave secreta só no header apikey', async () => {
    const seen: Array<{ authorization: string | undefined; apikey: string | undefined; method: string | undefined; email?: string }> = [];
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        const body = raw ? JSON.parse(raw) as { email?: string } : {};
        seen.push({
          authorization: req.headers.authorization,
          apikey: typeof req.headers.apikey === 'string' ? req.headers.apikey : undefined,
          method: req.method,
          ...(typeof body.email === 'string' ? { email: body.email } : {}),
        });
        if (req.headers.authorization) {
          res.writeHead(401, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ msg: 'This endpoint requires a valid Bearer token' }));
          return;
        }
        if (req.method === 'GET') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ users: [] }));
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: 'demo-user-id' }));
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Servidor de teste sem porta.');

    process.env.SUPABASE_URL = `http://127.0.0.1:${address.port}`;
    process.env.SUPABASE_SERVICE_ROLE = SECRET;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_KEY;
    delete process.env.SUPABASE_SECRET_KEYS;

    try {
      await expect(ensureDemoAuthUser()).resolves.toEqual({ userId: 'demo-user-id', created: true });
      expect(seen).toEqual([
        { authorization: undefined, apikey: SECRET, method: 'GET' },
        { authorization: undefined, apikey: SECRET, method: 'POST', email: 'demo@financepro.app' },
      ]);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });
});
