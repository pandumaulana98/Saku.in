import { createClient } from '@supabase/supabase-js';
import { getAdminSupabase, jsonResponse, normalizeNickname } from './_shared';

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;

export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);
  }
  const admin = getAdminSupabase();
  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!admin || !supabaseUrl || !anonKey) {
    return jsonResponse({ error: 'Konfigurasi server Supabase belum lengkap.' }, 503);
  }

  let body: { nickname?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Format request tidak valid.' }, 400);
  }

  const normalized = normalizeNickname(body.nickname ?? '');
  const password = body.password ?? '';
  if (!normalized || !password) {
    return jsonResponse({ error: 'Nickname dan password wajib diisi.' }, 400);
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const since = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString();

  // Rate limit check
  const { count } = await admin
    .from('auth_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('nickname_normalized', normalized)
    .eq('succeeded', false)
    .gte('created_at', since);

  if ((count ?? 0) >= MAX_FAILED_ATTEMPTS) {
    return jsonResponse(
      { error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${WINDOW_MINUTES} menit.` },
      429
    );
  }

  const { data: profile } = await admin
    .from('profiles')
    .select('id, nickname, auth_email, role, status')
    .eq('nickname_normalized', normalized)
    .maybeSingle();

  if (!profile) {
    await admin.from('auth_attempts').insert({ nickname_normalized: normalized, ip_address: ip, succeeded: false });
    return jsonResponse({ error: 'Nickname atau password salah.' }, 401);
  }

  if (profile.status !== 'active') {
    return jsonResponse({ error: 'Akun kamu sedang dinonaktifkan. Hubungi administrator.' }, 403);
  }

  const anonClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: signInData, error: signInError } = await anonClient.auth.signInWithPassword({
    email: profile.auth_email,
    password,
  });

  if (signInError || !signInData.session) {
    await admin.from('auth_attempts').insert({ nickname_normalized: normalized, ip_address: ip, succeeded: false });
    return jsonResponse({ error: 'Nickname atau password salah.' }, 401);
  }

  await admin.from('auth_attempts').insert({ nickname_normalized: normalized, ip_address: ip, succeeded: true });

  return jsonResponse({
    session: signInData.session,
    profile: {
      id: profile.id,
      nickname: profile.nickname,
      role: profile.role,
      status: profile.status,
    },
  });
}
