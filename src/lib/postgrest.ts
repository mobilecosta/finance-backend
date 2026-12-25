import { createClient } from '@supabase/supabase-js';

// Configuração para uso do PostgREST (em vez do Supabase)
// Conexão ao banco de dados PostgreSQL local: banco "fluent", usuário "postgres", senha "postgres"
const postgrestUrl = (process.env.POSTGREST_URL || process.env.SUPABASE_URL || '').trim().replace(/^["']|["']$/g, '');
const postgrestKey = (process.env.POSTGREST_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim().replace(/^["']|["']$/g, '');
const postgrestServiceRole = (process.env.POSTGREST_SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE || '').trim().replace(/^["']|["']$/g, '');

if (postgrestUrl && !postgrestKey) {
  console.warn('POSTGREST_URL configured but POSTGREST_ANON_KEY is missing. Auth will fail.');
}

export const postgrest = postgrestUrl && postgrestKey
  ? createClient(postgrestUrl, postgrestKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : ({
      auth: {
        getUser: () => Promise.resolve({ data: { user: null }, error: new Error('PostgREST not configured') }),
        signInWithPassword: () => Promise.resolve({ data: { user: null, session: null }, error: new Error('PostgREST not configured') }),
        signUp: () => Promise.resolve({ data: { user: null, session: null }, error: new Error('PostgREST not configured') }),
        signOut: () => Promise.resolve({ error: null }),
        getSession: () => Promise.resolve({ data: { session: null }, error: null }),
        exchangeCodeForSession: () => Promise.resolve({ data: { session: null, user: null }, error: new Error('PostgREST not configured') }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            single: () => Promise.resolve({ data: null, error: null }),
            order: () => Promise.resolve({ data: [], error: null }),
            maybeSingle: () => Promise.resolve({ data: null, error: null }),
          }),
          order: () => Promise.resolve({ data: [], error: null }),
        }),
        insert: () => Promise.resolve({ data: null, error: null }),
        upsert: () => Promise.resolve({ data: null, error: null }),
        update: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
        delete: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
      }),
      storage: {
        from: () => ({
          upload: () => Promise.resolve({ data: null, error: null }),
          getPublicUrl: () => ({ data: { publicUrl: '' } }),
        }),
      },
    } as any);

// Alias para compatibilidade com código existente que referencia "supabase"
export const supabase = postgrest;