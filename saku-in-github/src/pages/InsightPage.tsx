import React, { useMemo } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  CreditCard,
  ListChecks,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/lib/supabase';
import {
  CATEGORY_REASONABLE_LIMITS,
  generateDetailedInsights,
  getMonthlyReasonableLimit,
} from '@/lib/ai/rules-engine';
import { formatIDR, formatPercent } from '@/lib/format';
import type { FinancialModeType } from '@/types';
import { Badge, Card, CardContent, CardHeader, CardTitle, ProgressBar } from '@/components/ui/primitives';

const MODE_OPTIONS: Array<{ value: FinancialModeType; label: string; mult: number; savePct: number }> = [
  { value: 'balanced', label: 'Seimbang', mult: 1.0, savePct: 15 },
  { value: 'aggressive_saving', label: 'Nabung Ketat', mult: 0.7, savePct: 35 },
  { value: 'debt_free', label: 'Bebas Utang', mult: 0.8, savePct: 20 },
  { value: 'survival', label: 'Bertahan (Hemat)', mult: 0.5, savePct: 5 },
  { value: 'goal_oriented', label: 'Kejar Target', mult: 0.8, savePct: 30 },
];

export function InsightPage() {
  const { user } = useAuth();
  const {
    transactions,
    goals,
    debts,
    thisMonthTotals,
    dailySafe,
    financialMode,
    topCategoriesThisMonth,
    refreshAll,
  } = useFinance();

  const activeMode: FinancialModeType = financialMode?.active_mode ?? 'balanced';
  const modeMeta = MODE_OPTIONS.find((m) => m.value === activeMode) ?? MODE_OPTIONS[0];

  const insights = useMemo(
    () =>
      generateDetailedInsights({
        activeMode,
        monthlyIncome: thisMonthTotals.income,
        monthlyExpense: thisMonthTotals.expense,
        dailySafeToSpend: dailySafe.dailySafe,
        topCategories: topCategoriesThisMonth,
        goals,
        debts,
        transactionCount: transactions.length,
      }),
    [activeMode, thisMonthTotals, dailySafe, topCategoriesThisMonth, goals, debts, transactions.length]
  );

  const categoryCards = useMemo(() => {
    return topCategoriesThisMonth.map((cat) => {
      const baseLimit = getMonthlyReasonableLimit(cat.name);
      const limit = baseLimit !== null ? Math.round(baseLimit * modeMeta.mult) : null;
      const rule = CATEGORY_REASONABLE_LIMITS[cat.name];
      const pct = limit && limit > 0 ? Math.min(100, (cat.amount / limit) * 100) : 0;
      const over = limit !== null && cat.amount > limit ? cat.amount - limit : 0;
      const left = limit !== null && cat.amount <= limit ? limit - cat.amount : 0;
      const status: 'danger' | 'warn' | 'ok' | 'info' =
        limit === null ? 'info' : over > 0 ? 'danger' : pct >= 80 ? 'warn' : 'ok';
      return { name: cat.name, amount: cat.amount, share: cat.share, limit, pct, over, left, status, isDaily: rule?.type === 'daily' };
    });
  }, [topCategoriesThisMonth, modeMeta.mult]);

  const actionChecklist = useMemo(() => {
    const items: string[] = [];
    const overCats = categoryCards.filter((c) => c.status === 'danger');
    if (overCats.length > 0) {
      items.push(`Stop dulu belanja di ${overCats.map((c) => c.name).join(', ')} selama 7 hari ke depan.`);
    }
    const sisa = thisMonthTotals.income - thisMonthTotals.expense;
    if (thisMonthTotals.income > 0 && sisa < (thisMonthTotals.income * modeMeta.savePct) / 100) {
      items.push('Cari 1 peluang penghasilan tambahan (freelance, lembur, atau jual barang nggak kepake).');
    }
    if (goals.length === 0) {
      items.push('Buka menu Dompet → Tabungan dan bikin minimal 1 target tabungan.');
    } else {
      const lowGoal = goals.find((g) => Number(g.current_amount) < Number(g.target_amount));
      if (lowGoal) items.push(`Sisihkan dana kecil ke tabungan ${lowGoal.name} biar progresnya nggak berhenti.`);
    }
    const activeDebts = debts.filter((d) => Number(d.remaining_amount) > 0);
    if (activeDebts.length > 0) {
      items.push(`Pastikan dana cicilan ${activeDebts[0].creditor_name} aman sebelum dipakai buat jajan.`);
    }
    if (dailySafe.dailySafe <= 0) {
      items.push('Jangan jajan apapun dulu yang nggak wajib sampai akhir bulan biar duit lu cukup buat kebutuhan & kewajiban.');
    } else {
      items.push(`Pegang batas jajan harian maksimal ${formatIDR(dailySafe.dailySafe)} supaya akhir bulan tetap aman.`);
    }
    return items;
  }, [categoryCards, thisMonthTotals, modeMeta.savePct, goals, debts, dailySafe.dailySafe]);

  const handleModeChange = async (nextMode: FinancialModeType) => {
    if (!supabase || !user) return;
    const { error } = await supabase
      .from('financial_modes')
      .upsert({ user_id: user.id, active_mode: nextMode }, { onConflict: 'user_id' });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Mode keuangan diperbarui.');
    await refreshAll();
  };

  return (
    <div className="space-y-5">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> Insight Keuangan
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Instan, detail, dan langsung berubah mengikuti mode pilihanmu.</p>
        </div>

        <div className="flex items-center gap-1.5 self-start rounded-lg border border-primary/50 bg-primary/10 px-2.5 h-9 shadow-sm sm:self-auto">
          <Compass className="h-4 w-4 shrink-0 text-primary" />
          <select
            value={activeMode}
            onChange={(e) => handleModeChange(e.target.value as FinancialModeType)}
            className="bg-transparent text-xs font-semibold text-foreground focus:outline-none cursor-pointer pr-1"
            aria-label="Mode Keuangan"
          >
            {MODE_OPTIONS.map((m) => (
              <option key={m.value} value={m.value} className="bg-card text-foreground">
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 1. Arah Mode Aktif */}
      <Card className="border-primary/35 bg-gradient-to-br from-primary/10 via-card to-card">
        <CardContent className="p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-primary">Mode {modeMeta.label}</span>
            <Badge variant="secondary" className="text-[10px]">Target sisa {modeMeta.savePct}%</Badge>
          </div>
          <p className="text-sm leading-relaxed text-foreground">{insights.modeAdvice}</p>
        </CardContent>
      </Card>

      {/* 2. Pemasukan & Sisa Duit */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-success" /> Kondisi Pemasukan
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {insights.income.map((it, idx) => (
            <div
              key={idx}
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm leading-relaxed ${
                it.tone === 'danger'
                  ? 'border-destructive/30 bg-destructive/10 text-destructive'
                  : it.tone === 'warn'
                  ? 'border-warning/30 bg-warning/10 text-warning'
                  : 'border-success/30 bg-success/10 text-foreground'
              }`}
            >
              {it.tone === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-success" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{it.text}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 3. Pengeluaran per Kategori */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" /> Breakdown Pengeluaran Bulan Ini
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {insights.expenses.map((it, idx) => (
            <p
              key={idx}
              className={`text-sm leading-relaxed ${
                it.tone === 'danger' ? 'text-destructive' : it.tone === 'warn' ? 'text-warning' : 'text-muted-foreground'
              }`}
            >
              {it.text}
            </p>
          ))}

          {categoryCards.length > 0 && (
            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              {categoryCards.map((c) => (
                <div key={c.name} className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">{c.name}</span>
                    <Badge
                      variant={
                        c.status === 'danger'
                          ? 'danger'
                          : c.status === 'warn'
                          ? 'warning'
                          : c.status === 'ok'
                          ? 'success'
                          : 'secondary'
                      }
                      className="text-[10px] py-0"
                    >
                      {c.status === 'danger'
                        ? `Kelebihan ${formatIDR(c.over)}`
                        : c.status === 'warn'
                        ? 'Hampir kelebihan'
                        : c.status === 'ok'
                        ? 'Aman'
                        : 'Tanpa batas'}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{formatIDR(c.amount)}</span>
                    <span>{formatPercent(c.share, 0)} dari total</span>
                  </div>
                  {c.limit !== null && (
                    <ProgressBar
                      value={c.pct}
                      colorClass={c.status === 'danger' ? 'bg-destructive' : c.status === 'warn' ? 'bg-warning' : 'bg-success'}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Tabungan & 5. Utang */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Target className="h-4 w-4 text-success" /> Progres Tabungan
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {insights.savings.map((it, idx) => (
              <p key={idx} className="text-xs leading-relaxed text-muted-foreground">{it.text}</p>
            ))}
            {goals.map((g) => {
              const target = Number(g.target_amount) || 0;
              const cur = Number(g.current_amount) || 0;
              const pct = target > 0 ? Math.min(100, Math.round((cur / target) * 100)) : 0;
              return (
                <div key={g.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium truncate">{g.name}</span>
                    <span>{pct}%</span>
                  </div>
                  <ProgressBar value={pct} colorClass="bg-success" />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-warning" /> Pantauan Utang
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {insights.debts.map((it, idx) => (
              <p
                key={idx}
                className={`text-xs leading-relaxed ${it.tone === 'danger' ? 'text-destructive' : 'text-muted-foreground'}`}
              >
                {it.text}
              </p>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* 6. Rencana Aksi 7 Hari Ke Depan */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-primary" /> Yang Perlu Lu Lakuin 7 Hari Ke Depan
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {actionChecklist.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5 rounded-lg bg-secondary/40 px-3 py-2.5 text-sm">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/20 text-[11px] font-bold text-primary">
                  {i + 1}
                </span>
                <span className="text-foreground/95">{step}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
