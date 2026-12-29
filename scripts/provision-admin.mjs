// ==============================================================================
// SAKU.IN — PROVISIONING SUPER ADMIN (SERVER-SIDE ONLY)
// Jalankan: npm run provision-admin
// Pastikan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPER_ADMIN_NICKNAME,
// dan SUPER_ADMIN_PASSWORD sudah diset di environment variable.
// ==============================================================================
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const nickname = process.env.SUPER_ADMIN_NICKNAME;
const password = process.env.SUPER_ADMIN_PASSWORD;
const recoveryEmail = process.env.SUPER_ADMIN_RECOVERY_EMAIL || null;

if (!supabaseUrl || !serviceKey || !nickname || !password) {
  console.error('Error: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPER_ADMIN_NICKNAME, dan SUPER_ADMIN_PASSWORD wajib diisi.');
  process.exit(1);
}

if (password.length < 8) {
  console.error('Error: SUPER_ADMIN_PASSWORD minimal 8 karakter.');
  process.exit(1);
}

const normalized = nickname.trim().toLowerCase();
const authEmail = `${normalized}@users.saku.local`;

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: existingProfile } = await admin
    .from('profiles')
    .select('id, role')
    .eq('nickname_normalized', normalized)
    .maybeSingle();

  let userId = existingProfile?.id;

  if (!userId) {
    // Check if auth user already exists (e.g. profile insert previously failed)
    const { data: listData } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const existingAuthUser = listData?.users?.find((u) => u.email?.toLowerCase() === authEmail);
    if (existingAuthUser) {
      userId = existingAuthUser.id;
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) throw new Error(`Gagal memperbarui password admin: ${error.message}`);
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email: authEmail,
        password,
        email_confirm: true,
        user_metadata: { nickname: nickname.trim() },
      });
      if (error || !data.user) {
        throw new Error(`Gagal membuat user auth: ${error?.message}`);
      }
      userId = data.user.id;
    }
  } else {
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) throw new Error(`Gagal memperbarui password admin: ${error.message}`);
  }

  const { error: profileError } = await admin.from('profiles').upsert({
    id: userId,
    nickname: nickname.trim(),
    nickname_normalized: normalized,
    auth_email: authEmail,
    recovery_email: recoveryEmail,
    role: 'super_admin',
    status: 'active',
    ai_monthly_limit: 9999,
  });

  if (profileError) throw new Error(`Gagal upsert profile: ${profileError.message}`);

  await admin.from('user_preferences').upsert({ user_id: userId, theme: 'dark' });
  await admin.from('financial_modes').upsert({ user_id: userId, active_mode: 'balanced' });
  await admin.from('financial_settings').upsert({ user_id: userId });

  await admin.from('audit_logs').insert({
    actor_id: userId,
    target_user_id: userId,
    action: 'super_admin_provisioned',
    metadata: { nickname: normalized },
  });

  console.log(`Super Admin "${nickname.trim()}" berhasil diprovisioning (ID: ${userId}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
