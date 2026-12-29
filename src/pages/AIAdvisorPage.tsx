import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Bot, Send, Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/lib/supabase';
import { answerWithRulesEngine, type FinancialSummarySnapshot } from '@/lib/ai/rules-engine';
import type { AIMessage, AIStrictness } from '@/types';
import { Badge, Button, Card, CardContent, Input, Select } from '@/components/ui/primitives';

const QUICK_PROMPTS = [
  'Berapa maksimal uang yang bisa saya habiskan setiap hari?',
  'Kategori apa yang paling banyak menghabiskan uang saya?',
  'Bagaimana cara melunasi utang lebih cepat?',
  'Apakah kondisi keuangan saya sehat?',
];

export function AIAdvisorPage() {
  const { user, session, preferences, updatePreferences } = useAuth();
  const {
    totalBalance,
    thisMonthTotals,
    totalDebt,
    netWorth,
    dailySafe,
    healthScore,
    disciplineScore,
    topCategoriesThisMonth,
    budgetStatuses,
    transactions,
    financialMode,
  } = useFinance();

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [engineBadge, setEngineBadge] = useState<'rules' | 'hybrid_llm'>('rules');
  const [strictness, setStrictness] = useState<AIStrictness>(() => {
    try {
      const saved = localStorage.getItem('sakuin_ai_character') as AIStrictness | null;
      return saved ?? preferences?.ai_strictness ?? 'firm';
    } catch {
      return preferences?.ai_strictness ?? 'firm';
    }
  });

  useEffect(() => {
    if (preferences?.ai_strictness) setStrictness(preferences.ai_strictness);
  }, [preferences?.ai_strictness]);

  const handleCharacterChange = async (val: AIStrictness) => {
    setStrictness(val);
    const res = await updatePreferences({ ai_strictness: val });
    const labelMap: Record<AIStrictness, string> = {
      supportive: 'Ramah & Mendukung',
      firm: 'Tegas & Objektif',
      strict: 'Disiplin Ketat',
      drill_sergeant: 'Pelatih Keras',
    };
    if (res.error) {
      toast.info(`Karakter AI diubah ke ${labelMap[val]} (lokal).`);
    } else {
      toast.success(`Karakter AI diubah ke ${labelMap[val]}.`);
    }
  };

  const summary: FinancialSummarySnapshot = useMemo(
    () => ({
      totalBalance,
      monthlyIncome: thisMonthTotals.income,
      monthlyExpense: thisMonthTotals.expense,
      savingsRate: thisMonthTotals.savingsRate,
      totalDebt,
      netWorth,
      dailySafeToSpend: dailySafe.dailySafe,
      healthScore: healthScore.total,
      disciplineScore,
      topCategories: topCategoriesThisMonth,
      budgetAlerts: budgetStatuses.map((b) => ({
        category: b.budget.category_name,
        usagePct: b.usagePct,
        remaining: b.remaining,
      })),
      transactionCount: transactions.length,
      activeMode: financialMode?.active_mode ?? 'balanced',
    }),
    [totalBalance, thisMonthTotals, totalDebt, netWorth, dailySafe, healthScore, disciplineScore, topCategoriesThisMonth, budgetStatuses, transactions.length, financialMode]
  );

  useEffect(() => {
    if (!supabase || !user) return;
    (async () => {
      const { data: convs } = await supabase
        .from('ai_conversations')
        .select('id')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (convs && convs[0]) {
        setConversationId(convs[0].id);
        const { data: msgs } = await supabase
          .from('ai_messages')
          .select('*')
          .eq('conversation_id', convs[0].id)
          .order('created_at', { ascending: true });
        setMessages((msgs ?? []) as AIMessage[]);
      }
    })();
  }, [user]);

  const sendQuestion = async (question: string) => {
    const q = question.trim();
    if (!q || sending || !user) return;
    setSending(true);
    setInput('');

    const fallbackText = answerWithRulesEngine(q, summary, strictness);

    try {
      let convId = conversationId;
      if (!convId && supabase) {
        const { data: created } = await supabase
          .from('ai_conversations')
          .insert({ user_id: user.id, title: q.slice(0, 50) })
          .select('id')
          .single();
        if (created) {
          convId = created.id;
          setConversationId(convId);
        }
      }

      if (supabase && convId) {
        const { data: userMsg } = await supabase
          .from('ai_messages')
          .insert({ user_id: user.id, conversation_id: convId, role: 'user', content: q, engine_mode: 'rules', tokens_used: 0 })
          .select('*')
          .single();
        if (userMsg) setMessages((prev) => [...prev, userMsg as AIMessage]);
      }

      let reply = '';
      let mode: 'rules' | 'hybrid_llm' = 'hybrid_llm';
      let tokensUsed = 0;

      if (session?.access_token) {
        try {
          const resp = await fetch('/api/ai-advisor', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ question: q, strictness, summary, rulesFallbackText: '' }),
          });
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && data.engineMode === 'hybrid_llm' && data.reply) {
            reply = data.reply;
            mode = 'hybrid_llm';
            tokensUsed = data.tokensUsed || 0;
          } else {
            mode = 'rules';
            reply = data.note
              ? `Gemini lagi belum bisa dihubungi (${data.note}). Coba kirim ulang sebentar lagi ya.`
              : 'Gemini lagi sibuk atau belum terhubung. Coba kirim ulang sebentar lagi ya.';
          }
        } catch {
          mode = 'rules';
          reply = 'Koneksi ke Gemini lagi bermasalah atau kena traffic. Coba kirim ulang sebentar lagi ya.';
        }
      } else {
        mode = 'rules';
        reply = 'Sesi login belum siap. Coba refresh halaman lalu kirim ulang ya.';
      }

      setEngineBadge(mode);
      if (supabase && convId) {
        const { data: aiMsg } = await supabase
          .from('ai_messages')
          .insert({
            user_id: user.id,
            conversation_id: convId,
            role: 'assistant',
            content: reply,
            engine_mode: mode,
            tokens_used: tokensUsed,
          })
          .select('*')
          .single();
        if (aiMsg) setMessages((prev) => [...prev, aiMsg as AIMessage]);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-11rem)] flex-col gap-4 lg:h-[calc(100vh-8rem)]">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl flex items-center gap-2">
            <Bot className="h-6 w-6 text-primary" /> AI Financial Advisor
          </h1>
          <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant={engineBadge === 'hybrid_llm' ? 'success' : 'secondary'}>
              {engineBadge === 'hybrid_llm' ? 'Hybrid LLM Aktif' : 'Rules Engine Aktif'}
            </Badge>
            <span>Semua angka dihitung oleh Financial Engine.</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground whitespace-nowrap">Karakter AI:</span>
          <Select
            value={strictness}
            onChange={(e) => handleCharacterChange(e.target.value as AIStrictness)}
            className="h-9 w-44"
          >
            <option value="supportive">Ramah &amp; Mendukung</option>
            <option value="firm">Tegas &amp; Objektif</option>
            <option value="strict">Disiplin Ketat</option>
            <option value="drill_sergeant">Pelatih Keras</option>
          </Select>
        </div>
      </div>

      <Card className="flex flex-1 flex-col overflow-hidden">
        <CardContent className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <p className="font-semibold">Tanyakan kondisi keuanganmu</p>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  Saya hanya menjawab berdasarkan data aktualmu di database (Finding · Evidence · Risk · Recommendation · Expected Impact).
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-xl">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendQuestion(p)}
                    className="rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs hover:bg-secondary"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap sm:max-w-[75%] ${
                    m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground'
                  }`}
                >
                  {m.content.replace(/\*\*/g, '')}
                  {m.role === 'assistant' && (
                    <div className="mt-1.5 text-[10px] opacity-70">
                      {m.engine_mode === 'hybrid_llm' ? 'Gemini AI' : 'Status Layanan'}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-secondary px-4 py-2.5 text-sm text-muted-foreground">
                Gemini lagi mikir...
              </div>
            </div>
          )}
        </CardContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="flex gap-2 border-t border-border p-3"
        >
          <Input
            placeholder="Tulis pertanyaan tentang keuanganmu..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <Button type="submit" disabled={sending || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </Card>
    </div>
  );
}
