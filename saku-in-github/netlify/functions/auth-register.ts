import { getAdminSupabase, jsonResponse, normalizeNickname } from './_shared';

const DEFAULT_CATEGORIES = [
  { name: 'Gaji', type: 'income', icon: 'briefcase', color: '#10b981', is_essential: false },
  { name: 'Freelance', type: 'income', icon: 'laptop', color: '#14b8a6', is_essential: false },
  { name: 'Bonus', type: 'income', icon: 'gift', color: '#22c55e', is_essential: false },
  { name: 'Makanan', type: 'expense', icon: 'utensils', color: '#f59e0b', is_essential: true },
  { name: 'Transportasi', type: 'expense', icon: 'car', color: '#3b82f6', is_essential: true },
  { name: 'Tagihan', type: 'expense', icon: 'zap', color: '#ef4444', is_essential: true },
  { name: 'Tempat Tinggal', type: 'expense', icon: 'home', color: '#8b5cf6', is_essential: true },
  { name: 'Kesehatan', type: 'expense', icon: 'heart', color: '#ec4899', is_essential: true },
  { name: 'Hiburan', type: 'expense', icon: 'film', color: '#a855f7', is_essential: false },
  { name: 'Belanja', type: 'expense', icon: 'shopping-bag', color: '#f97316', is_essential: false },
  { name: 'Pendidikan', type: 'expense', icon: 'book', color: '#06b6d4', is_essential: false },
  { name: 'Lainnya', type: 'expense', icon: 'tag', color: '#64748b', is_essential: false },
];

export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);
  }
  const admin = getAdminSupabase();
  if (!admin) {
    return jsonResponse(
      { error: 'Konfigurasi server Supabase belum lengkap (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).' },
      503
    );
  }

  let body: { nickname?: string; password?: string; recoveryEmail?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Format request tidak valid.' }, 400);
  }

  const rawNickname = (body.nickname ?? '').trim();
  const normalized = normalizeNickname(rawNickname);
  const password = body.password ?? '';
  const recoveryEmail = (body.recoveryEmail ?? '').trim() || null;

  if (normalized.length < 3 || normalized.length > 24) {
    return jsonResponse({ error: 'Nickname harus 3–24 karakter (huruf, angka, titik, underscore, strip).' }, 400);
  }
  if (password.length < 8) {
    return jsonResponse({ error: 'Password minimal 8 karakter.' }, 400);
  }
  if (recoveryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) {
    return jsonResponse({ error: 'Format email pemulihan tidak valid.' }, 400);
  }

  // Check if registration is enabled
  const { data: allowCfg } = await admin
    .from('app_config')
    .select('value')
    .eq('key', 'allow_registration')
    .maybeSingle();
  if (allowCfg && allowCfg.value === false) {
    return jsonResponse({ error: 'Pendaftaran akun baru sedang ditutup sementara oleh admin.' }, 403);
  }

  const { data: existing } = await admin
    .from('profiles')
    .select('id')
    .eq('nickname_normalized', normalized)
    .maybeSingle();
  if (existing) {
    return jsonResponse({ error: 'Nickname sudah digunakan. Silakan pilih nickname lain.' }, 409);
  }

  const authEmail = `${normalized}@users.saku.local`;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: authEmail,
    password,
    email_confirm: true,
    user_metadata: { nickname: rawNickname },
  });

  if (createError || !created.user) {
    return jsonResponse({ error: createError?.message ?? 'Gagal membuat akun.' }, 400);
  }

  const userId = created.user.id;
  const { data: limitCfg } = await admin
    .from('app_config')
    .select('value')
    .eq('key', 'default_ai_monthly_limit')
    .maybeSingle();
  const defaultLimit = typeof limitCfg?.value === 'number' ? limitCfg.value : 100;

  const { error: profileError } = await admin.from('profiles').insert({
    id: userId,
    nickname: rawNickname,
    nickname_normalized: normalized,
    auth_email: authEmail,
    recovery_email: recoveryEmail,
    role: 'user', // NEVER allow client to specify role
    status: 'active',
    ai_monthly_limit: defaultLimit,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    return jsonResponse({ error: 'Gagal menyimpan profil pengguna.' }, 500);
  }

  // Initialize user defaults (1 default wallet so user can record transactions immediately, no dummy transactions)
  await Promise.all([
    admin.from('user_preferences').insert({ user_id: userId, theme: 'dark' }),
    admin.from('financial_modes').insert({ user_id: userId, active_mode: 'balanced' }),
    admin.from('financial_settings').insert({ user_id: userId }),
    admin.from('accounts').insert({
      user_id: userId,
      name: 'Dompet Utama',
      type: 'cash',
      initial_balance: 0,
      color: '#6366f1',
      icon: 'wallet',
    }),
    admin.from('transaction_categories').insert(
      DEFAULT_CATEGORIES.map((c) => ({ ...c, user_id: userId, is_system_default: true }))
    ),
  ]);

  return jsonResponse({ ok: true, authEmail, nickname: rawNickname }, 201);
}
