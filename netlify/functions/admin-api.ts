import { jsonResponse, verifyUser } from './_shared';

export default async function handler(req: Request) {
  const { user, profile, admin } = await verifyUser(req);
  if (!user || !profile || !admin) {
    return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
  }
  if (profile.role !== 'super_admin' || profile.status !== 'active') {
    return jsonResponse({ error: 'Akses ditolak. Hanya Super Admin.' }, 403);
  }

  const url = new URL(req.url);
  const action = url.searchParams.get('action') || 'overview';

  if (req.method === 'GET' && action === 'overview') {
    // Only aggregate metadata — NO private user financial transactions exposed!
    const [{ data: users }, { data: config }, { data: logs }] = await Promise.all([
      admin
        .from('profiles')
        .select('id, nickname, role, status, recovery_email, ai_monthly_limit, ai_used_this_month, created_at')
        .order('created_at', { ascending: false }),
      admin.from('app_config').select('key, value, updated_at'),
      admin.from('audit_logs').select('id, actor_id, target_user_id, action, metadata, created_at').order('created_at', { ascending: false }).limit(50),
    ]);

    const userList = users ?? [];
    return jsonResponse({
      stats: {
        totalUsers: userList.length,
        activeUsers: userList.filter((u) => u.status === 'active').length,
        suspendedUsers: userList.filter((u) => u.status === 'suspended').length,
        totalAiCallsThisMonth: userList.reduce((acc, u) => acc + (u.ai_used_this_month || 0), 0),
        aiConfigured: Boolean(process.env.AI_API_KEY && process.env.AI_PROVIDER && process.env.AI_PROVIDER !== 'none'),
        aiProvider: process.env.AI_PROVIDER || 'none',
      },
      users: userList,
      config: config ?? [],
      logs: logs ?? [],
    });
  }

  if (req.method === 'POST') {
    let body: {
      action?: string;
      targetUserId?: string;
      status?: 'active' | 'suspended';
      aiMonthlyLimit?: number;
      configKey?: string;
      configValue?: unknown;
    };
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'Payload tidak valid.' }, 400);
    }

    if (body.action === 'set_status' && body.targetUserId && body.status) {
      if (body.targetUserId === user.id) {
        return jsonResponse({ error: 'Super Admin tidak dapat menonaktifkan dirinya sendiri.' }, 400);
      }
      await admin.from('profiles').update({ status: body.status }).eq('id', body.targetUserId);
      await admin.from('audit_logs').insert({
        actor_id: user.id,
        target_user_id: body.targetUserId,
        action: `user_status_${body.status}`,
        metadata: { status: body.status },
      });
      return jsonResponse({ ok: true });
    }

    if (body.action === 'set_ai_limit' && body.targetUserId && typeof body.aiMonthlyLimit === 'number') {
      const limit = Math.max(0, Math.min(100000, Math.floor(body.aiMonthlyLimit)));
      await admin.from('profiles').update({ ai_monthly_limit: limit }).eq('id', body.targetUserId);
      await admin.from('audit_logs').insert({
        actor_id: user.id,
        target_user_id: body.targetUserId,
        action: 'user_ai_limit_updated',
        metadata: { ai_monthly_limit: limit },
      });
      return jsonResponse({ ok: true });
    }

    if (body.action === 'reset_password' && body.targetUserId) {
      const { data: targetProfile } = await admin
        .from('profiles')
        .select('id, role')
        .eq('id', body.targetUserId)
        .maybeSingle();
      if (!targetProfile) {
        return jsonResponse({ error: 'Akun tidak ditemukan.' }, 404);
      }
      if (targetProfile.role === 'super_admin') {
        return jsonResponse({ error: 'Password Super Admin tidak dapat direset lewat panel ini.' }, 403);
      }
      const { error } = await admin.auth.admin.updateUserById(body.targetUserId, { password: 'user123' });
      if (error) return jsonResponse({ error: error.message }, 400);
      await admin.from('audit_logs').insert({
        actor_id: user.id,
        target_user_id: body.targetUserId,
        action: 'user_password_reset',
        metadata: { reset_to_default: true },
      });
      return jsonResponse({ ok: true });
    }

    if (body.action === 'delete_user' && body.targetUserId) {
      if (body.targetUserId === user.id) {
        return jsonResponse({ error: 'Super Admin tidak dapat menghapus dirinya sendiri.' }, 400);
      }
      await admin.from('audit_logs').insert({
        actor_id: user.id,
        target_user_id: body.targetUserId,
        action: 'user_deleted',
        metadata: { deleted_at: new Date().toISOString() },
      });
      const { error } = await admin.auth.admin.deleteUser(body.targetUserId);
      if (error) return jsonResponse({ error: error.message }, 400);
      return jsonResponse({ ok: true });
    }

    if (body.action === 'update_config' && body.configKey) {
      await admin.from('app_config').upsert({
        key: body.configKey,
        value: body.configValue,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      });
      await admin.from('audit_logs').insert({
        actor_id: user.id,
        action: 'app_config_updated',
        metadata: { key: body.configKey, value: body.configValue },
      });
      return jsonResponse({ ok: true });
    }
  }

  return jsonResponse({ error: 'Aksi tidak dikenali.' }, 400);
}
