import { jsonResponse, verifyUser } from './_shared';

interface AdvisorRequest {
  question: string;
  strictness: 'supportive' | 'firm' | 'strict' | 'drill_sergeant';
  summary: {
    totalBalance: number;
    monthlyIncome: number;
    monthlyExpense: number;
    savingsRate: number;
    totalDebt: number;
    netWorth: number;
    dailySafeToSpend: number;
    healthScore: number;
    disciplineScore: number;
    topCategories: Array<{ name: string; amount: number; share: number }>;
    budgetAlerts: Array<{ category: string; usagePct: number; remaining: number }>;
    transactionCount: number;
    activeMode: string;
  };
  rulesFallbackText: string;
}

const TONE_MAP: Record<AdvisorRequest['strictness'], string> = {
  supportive: 'Ngobrol pakai bahasa Gen Z yang luwes, santai, pakai "lu/gua", suportif banget kayak temen deket yang ngerti finansial, tapi tetep akurat.',
  firm: 'Ngobrol pakai bahasa Gen Z yang luwes pakai "lu/gua", santai tapi tegas & jujur apa adanya, langsung ke inti.',
  strict: 'Ngobrol pakai bahasa Gen Z yang luwes pakai "lu/gua", blak-blakan & disiplin tinggi biar lu sadar kondisi asli, tapi tetep asik dan nggak ngerendahin.',
  drill_sergeant: 'Ngobrol pakai bahasa Gen Z yang luwes pakai "lu/gua", energi tinggi kayak coach yang ngegas biar lu gerak sekarang, tapi tetep aman & nggak toxic.',
};

export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);
  }

  const { user, profile, admin } = await verifyUser(req);
  if (!user || !profile || !admin) {
    return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
  }
  if (profile.status !== 'active') {
    return jsonResponse({ error: 'Akun tidak aktif.' }, 403);
  }

  let body: AdvisorRequest;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Payload tidak valid.' }, 400);
  }

  const provider = (process.env.AI_PROVIDER ?? 'none').toLowerCase();
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey || provider === 'none') {
    return jsonResponse({
      engineMode: 'rules',
      aiConfigured: false,
      reply: body.rulesFallbackText,
      tokensUsed: 0,
      note: 'AI LLM belum dikonfigurasi di server. Respons ini dihasilkan 100% oleh Deterministic Financial Rules Engine.',
    });
  }

  if (profile.ai_used_this_month >= profile.ai_monthly_limit) {
    return jsonResponse(
      {
        engineMode: 'rules',
        aiConfigured: true,
        quotaExceeded: true,
        reply: body.rulesFallbackText,
        note: 'Kuota AI bulanan kamu sudah habis. Beralih otomatis ke Rules Engine.',
      },
      200
    );
  }

  const systemPrompt = [
    'Kamu adalah AI Financial Advisor untuk Saku.in (Bahasa Indonesia).',
    TONE_MAP[body.strictness] ?? TONE_MAP.firm,
    'ATURAN WAJIB:',
    '1. Gunakan HANYA angka dari ringkasan data finansial yang diberikan. Jangan mengarang saldo, transaksi, atau perhitungan baru.',
    '2. Pakai BAHASA BAYI (super simpel, gampang banget dimengerti dalam 2 detik). HINDARI istilah ribet seperti "cash flow", "savings rate", "defisit", "surplus", "likuiditas", "alokasi", "rasio". Ganti jadi kata sehari-hari kayak "duit masuk", "duit keluar", "sisa duit", "tekor", "duit tabungan".',
    '3. Jika data kurang (transactionCount < 3), bilang jujur datanya belum cukup dan kasih langkah gampang buat mulai.',
    '4. SELALU jawab dalam bentuk poin-poin singkat & rapi:',
    '   • Intinya:',
    '   • Angkanya:',
    '   • Bahayanya:',
    '   • Yang Perlu Lu Lakuin:',
    '   • Efeknya:',
    '5. Jangan menyarankan penghematan yang mengorbankan kebutuhan dasar atau keselamatan.',
  ].join('\n');

  const userPrompt = `Pertanyaan: ${body.question}\n\nRingkasan Data Aktual (dari Financial Engine):\n${JSON.stringify(body.summary)}`;

  let reply = '';
  let tokensUsed = 0;

  try {
    if (provider === 'openai') {
      const model = process.env.AI_MODEL || 'gpt-4o-mini';
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 600,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || 'OpenAI error');
      reply = data.choices?.[0]?.message?.content ?? body.rulesFallbackText;
      tokensUsed = data.usage?.total_tokens ?? 0;
    } else if (provider === 'gemini') {
      const model = process.env.AI_MODEL || 'gemini-3.5-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 4096,
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || 'Gemini error');
      reply = data.candidates?.[0]?.content?.parts?.[0]?.text ?? body.rulesFallbackText;
      tokensUsed = data.usageMetadata?.totalTokenCount ?? 0;
    } else {
      return jsonResponse({
        engineMode: 'rules',
        aiConfigured: false,
        reply: body.rulesFallbackText,
        note: `Provider "${provider}" belum didukung. Menggunakan Rules Engine.`,
      });
    }

    await admin
      .from('profiles')
      .update({ ai_used_this_month: profile.ai_used_this_month + 1 })
      .eq('id', profile.id);

    return jsonResponse({
      engineMode: 'hybrid_llm',
      aiConfigured: true,
      reply,
      tokensUsed,
    });
  } catch (err) {
    return jsonResponse({
      engineMode: 'rules',
      aiConfigured: true,
      reply: body.rulesFallbackText,
      tokensUsed: 0,
      note: `LLM sedang bermasalah, beralih ke Rules Engine: ${(err as Error).message}`,
    });
  }
}
