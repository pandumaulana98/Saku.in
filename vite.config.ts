import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function localApiMiddleware(): Plugin {
  return {
    name: 'sakuin-local-api',
    configureServer(server) {
      server.middlewares.use('/api/ai-advisor', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Metode tidak diizinkan.' }));
          return;
        }
        const env = loadEnv('development', process.cwd(), '');
        const apiKey = env.AI_API_KEY || process.env.AI_API_KEY;
        const model = env.AI_MODEL || process.env.AI_MODEL || 'gemini-3.5-flash';

        let raw = '';
        for await (const chunk of req) raw += chunk;
        let body: {
          question?: string;
          strictness?: string;
          summary?: unknown;
          rulesFallbackText?: string;
        } = {};
        try {
          body = JSON.parse(raw || '{}');
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Payload tidak valid.' }));
          return;
        }

        if (!apiKey) {
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              engineMode: 'rules',
              aiConfigured: false,
              reply: body.rulesFallbackText || '',
              tokensUsed: 0,
            })
          );
          return;
        }

        const toneMap: Record<string, string> = {
          supportive: 'Ngobrol pakai bahasa Gen Z yang luwes, santai, pakai "lu/gua", suportif kayak temen deket.',
          firm: 'Ngobrol pakai bahasa Gen Z yang luwes pakai "lu/gua", santai tapi tegas & jujur.',
          strict: 'Ngobrol pakai bahasa Gen Z yang luwes pakai "lu/gua", blak-blakan biar lu kebuka.',
          drill_sergeant: 'Ngobrol pakai bahasa Gen Z yang luwes pakai "lu/gua", semangat tinggi kayak coach.',
        };

        const systemPrompt = [
          'Kamu adalah AI Financial Advisor untuk Saku.in (Bahasa Indonesia).',
          toneMap[body.strictness || 'firm'] || toneMap.firm,
          'ATURAN WAJIB:',
          '1. Gunakan HANYA angka dari ringkasan data finansial yang diberikan. Jangan mengarang saldo atau transaksi.',
          '2. Pakai BAHASA BAYI (super simpel, gampang dimengerti dalam 2 detik). Hindari istilah ribet seperti "cash flow", "savings rate", "defisit", "surplus", "likuiditas", "rasio". Pakai kata sehari-hari kayak "duit masuk", "duit keluar", "sisa duit", "tekor", "duit tabungan".',
          '3. SELALU jawab dalam poin-poin rapi & singkat:',
          '   • Intinya:',
          '   • Angkanya:',
          '   • Bahayanya:',
          '   • Yang Perlu Lu Lakuin:',
          '   • Efeknya:',
        ].join('\n');

        try {
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: `Pertanyaan: ${body.question}\n\nData Aktual:\n${JSON.stringify(body.summary)}`,
                      },
                    ],
                  },
                ],
                generationConfig: {
                  temperature: 0.4,
                  maxOutputTokens: 4096,
                  thinkingConfig: { thinkingBudget: 0 },
                },
              }),
            }
          );
          const data = (await resp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            usageMetadata?: { totalTokenCount?: number };
            error?: { message?: string };
          };
          if (!resp.ok) throw new Error(data?.error?.message || `Gemini HTTP ${resp.status}`);
          const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || body.rulesFallbackText || '';
          const tokensUsed = data.usageMetadata?.totalTokenCount || 0;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ engineMode: 'hybrid_llm', aiConfigured: true, reply, tokensUsed }));
        } catch (err) {
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              engineMode: 'rules',
              aiConfigured: true,
              reply: body.rulesFallbackText || '',
              note: `Gemini error: ${(err as Error).message}`,
            })
          );
        }
      });

      server.middlewares.use('/api/auth-register', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Metode tidak diizinkan.' }));
          return;
        }
        const env = loadEnv('development', process.cwd(), '');
        const url = env.SUPABASE_URL || process.env.SUPABASE_URL;
        const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!url || !serviceKey) {
          res.statusCode = 503;
          res.end(JSON.stringify({ error: 'Konfigurasi server Supabase belum lengkap.' }));
          return;
        }

        let raw = '';
        for await (const chunk of req) raw += chunk;
        let body: { nickname?: string; password?: string; recoveryEmail?: string } = {};
        try {
          body = JSON.parse(raw || '{}');
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Format request tidak valid.' }));
          return;
        }

        const rawNickname = (body.nickname ?? '').trim();
        const normalized = rawNickname.toLowerCase().replace(/[^a-z0-9._-]/g, '');
        const password = body.password ?? '';
        const recoveryEmail = (body.recoveryEmail ?? '').trim() || null;

        if (normalized.length < 3 || normalized.length > 24) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Username harus 3–24 karakter (huruf, angka, titik, underscore, strip).' }));
          return;
        }
        if (password.length < 8) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Password minimal 8 karakter.' }));
          return;
        }

        const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
        const { data: existing } = await admin
          .from('profiles')
          .select('id')
          .eq('nickname_normalized', normalized)
          .maybeSingle();
        if (existing) {
          res.statusCode = 409;
          res.end(JSON.stringify({ error: 'Username sudah digunakan. Silakan pilih username lain.' }));
          return;
        }

        const authEmail = `${normalized}@users.saku.local`;
        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email: authEmail,
          password,
          email_confirm: true,
          user_metadata: { nickname: rawNickname },
        });
        if (createError || !created.user) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: createError?.message ?? 'Gagal membuat akun.' }));
          return;
        }

        const userId = created.user.id;
        const { error: profileError } = await admin.from('profiles').insert({
          id: userId,
          nickname: rawNickname,
          nickname_normalized: normalized,
          auth_email: authEmail,
          recovery_email: recoveryEmail,
          role: 'user',
          status: 'active',
          ai_monthly_limit: 100,
        });
        if (profileError) {
          await admin.auth.admin.deleteUser(userId);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Gagal menyimpan profil pengguna.' }));
          return;
        }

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
        ]);

        res.statusCode = 201;
        res.end(JSON.stringify({ ok: true, authEmail, nickname: rawNickname }));
      });

      server.middlewares.use('/api/admin-api', async (req, res) => {
        const env = loadEnv('development', process.cwd(), '');
        const url = env.SUPABASE_URL || process.env.SUPABASE_URL;
        const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
        const authHeader = req.headers.authorization || '';
        const token = authHeader.replace(/^Bearer\s+/i, '');
        res.setHeader('Content-Type', 'application/json');

        if (!url || !serviceKey || !token) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: 'Autentikasi diperlukan.' }));
          return;
        }
        const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
        const { data: userData } = await admin.auth.getUser(token);
        if (!userData?.user) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: 'Sesi tidak valid.' }));
          return;
        }
        const { data: prof } = await admin.from('profiles').select('id, role, status').eq('id', userData.user.id).maybeSingle();
        if (!prof || prof.role !== 'super_admin' || prof.status !== 'active') {
          res.statusCode = 403;
          res.end(JSON.stringify({ error: 'Akses ditolak. Hanya Super Admin.' }));
          return;
        }

        if (req.method === 'GET') {
          const [{ data: users }, { data: config }, { data: logs }] = await Promise.all([
            admin.from('profiles').select('id, nickname, role, status, recovery_email, ai_monthly_limit, ai_used_this_month, created_at').order('created_at', { ascending: false }),
            admin.from('app_config').select('key, value, updated_at'),
            admin.from('audit_logs').select('id, actor_id, target_user_id, action, metadata, created_at').order('created_at', { ascending: false }).limit(50),
          ]);
          const userList = users ?? [];
          res.end(
            JSON.stringify({
              stats: {
                totalUsers: userList.length,
                activeUsers: userList.filter((u) => u.status === 'active').length,
                suspendedUsers: userList.filter((u) => u.status === 'suspended').length,
                totalAiCallsThisMonth: userList.reduce((acc, u) => acc + (u.ai_used_this_month || 0), 0),
                aiConfigured: Boolean(env.AI_API_KEY),
                aiProvider: env.AI_PROVIDER || 'none',
              },
              users: userList,
              config: config ?? [],
              logs: logs ?? [],
            })
          );
          return;
        }

        if (req.method === 'POST') {
          let raw = '';
          for await (const chunk of req) raw += chunk;
          const body = JSON.parse(raw || '{}');
          if (body.action === 'set_status' && body.targetUserId && body.status) {
            await admin.from('profiles').update({ status: body.status }).eq('id', body.targetUserId);
            await admin.from('audit_logs').insert({ actor_id: prof.id, target_user_id: body.targetUserId, action: `user_status_${body.status}`, metadata: { status: body.status } });
            res.end(JSON.stringify({ ok: true }));
            return;
          }
          if (body.action === 'reset_password' && body.targetUserId) {
            const { data: targetProfile } = await admin.from('profiles').select('id, role').eq('id', body.targetUserId).maybeSingle();
            if (!targetProfile) {
              res.statusCode = 404;
              res.end(JSON.stringify({ error: 'Akun tidak ditemukan.' }));
              return;
            }
            if (targetProfile.role === 'super_admin') {
              res.statusCode = 403;
              res.end(JSON.stringify({ error: 'Password Super Admin tidak dapat direset lewat panel ini.' }));
              return;
            }
            const { error } = await admin.auth.admin.updateUserById(body.targetUserId, { password: 'user123' });
            if (error) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: error.message }));
              return;
            }
            await admin.from('audit_logs').insert({ actor_id: prof.id, target_user_id: body.targetUserId, action: 'user_password_reset', metadata: { reset_to_default: true } });
            res.end(JSON.stringify({ ok: true }));
            return;
          }
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Aksi tidak dikenali.' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiMiddleware()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
});
