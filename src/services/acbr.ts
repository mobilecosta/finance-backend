const ACBR_AUTH_URL = 'https://auth.acbr.api.br/realms/ACBrAPI/protocol/openid-connect/token';
const ACBR_HOM_URL = 'https://hom.acbr.api.br';
const ACBR_PROD_URL = 'https://prod.acbr.api.br';

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

function audienceValues(aud: unknown): string[] {
  if (Array.isArray(aud)) return aud.map((item) => String(item).toLowerCase());
  if (typeof aud === 'string') return [aud.toLowerCase()];
  return [];
}

export function resolveAcbrApiEnvironment(token: string): 'homologacao' | 'producao' | null {
  const audiences = audienceValues(decodeJwtPayload(token)?.aud);
  if (audiences.some((aud) => aud.includes('hom.acbr.api.br'))) return 'homologacao';
  if (audiences.some((aud) => aud.includes('prod.acbr.api.br'))) return 'producao';
  return null;
}

export async function authenticate(clientId: string, clientSecret: string) {
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'empresa nfse',
  });

  const res = await fetch(ACBR_AUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString().replace(/\+/g, '%20'),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Falha na autenticação ACBr: ${text}`);
  }

  return res.json() as Promise<{ access_token: string; expires_in: number }>;
}

export async function proxyRequest(
  path: string,
  token: string,
  options?: {
    method?: string;
    query?: Record<string, string>;
    body?: unknown;
    environment?: string;
  }
) {
  const tokenEnvironment = resolveAcbrApiEnvironment(token);
  const baseUrl =
    tokenEnvironment === 'producao' || (!tokenEnvironment && options?.environment === 'producao')
      ? ACBR_PROD_URL
      : ACBR_HOM_URL;
  let url = `${baseUrl}${path}`;
  if (options?.query) {
    const parts: string[] = [];
    for (const key of Object.keys(options.query)) {
      parts.push(key + '=' + encodeURIComponent(options.query[key]));
    }
    if (parts.length) url += '?' + parts.join('&');
  }

  const method = (options?.method ?? 'GET').toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && options?.body !== undefined && options?.body !== null;

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: hasBody ? JSON.stringify(options.body) : undefined,
  });

  const ct = res.headers.get('content-type');
  let data;
  if (ct?.includes('application/json')) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  if (!res.ok) {
    let msg: string;
    if (typeof data === 'object' && data !== null) {
      if (typeof data.error === 'object' && data.error !== null) {
        const code = data.error.code ? `[${data.error.code}] ` : '';
        msg = `${code}${data.error.message || JSON.stringify(data.error)}`;
      } else if (typeof data.message === 'string') {
        msg = data.message;
      } else if (typeof data.error === 'string') {
        msg = data.error;
      } else {
        msg = JSON.stringify(data);
      }
    } else {
      msg = String(data || `HTTP ${res.status}`);
    }
    console.error('ACBr Proxy Error Details:', JSON.stringify(data, null, 2));
    const error = new Error(msg);
    (error as any).statusCode = res.status;
    (error as any).responseData = data;
    throw error;
  }

  return data;
}
