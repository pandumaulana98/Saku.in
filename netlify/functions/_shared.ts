import { createClient } from '@supabase/supabase-js';

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });

export function getAdminSupabase() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function verifyUser(req: Request) {
  const authHeader = req.headers.get('authorization');
  const token = authHeader?.replace(/^Bearer\s+/i, '');
  const admin = getAdminSupabase();
  if (!token || !admin) return { user: null, profile: null, admin };
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return { user: null, profile: null, admin };
  const { data: profile } = await admin
    .from('profiles')
    .select('id, nickname, role, status, ai_monthly_limit, ai_used_this_month')
    .eq('id', data.user.id)
    .maybeSingle();
  return { user: data.user, profile, admin };
}

export function normalizeNickname(input: string) {
  return input.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}
