import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Calculator, Download, HeartPulse } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFinance } from '@/contexts/FinanceContext';
import { runWhatIfSimulation } from '@/lib/finance-engine';
import { downloadCSV, formatIDR, formatIDRCompact, formatPercent, todayISO } from '@/lib/format';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, ProgressBar } from '@/components/ui/primitives';

export function ReportsPage() {
  const {
    transactions,
    thisMonthTotals,
    topCategoriesThisMonth,
    healthScore,
    disciplineScore,
    debts,
    goals,
  } = useFinance();

  const [incomeDelta, setIncomeDelta] = useState('2000000');
  const [expenseDelta, setExpenseDelta] = useState('500000');
  const [extraDebt, setExtraDebt] = useState('0');
  const [saveTarget, setSaveTarget] = useState('3000000');

  const totalGoalRemaining = useMemo(
    () => goals.reduce((acc, g) => acc + Math.max(0, Number(g.target_amount) - Number(g.current_amount)), 0),
    [goals]
  );

  const sim = useMemo(
    () =>
      runWhatIfSimulation({
        baseIncome: thisMonthTotals.income,
        baseExpense: thisMonthTotals.expense,
        incomeDelta: Number(incomeDelta) || 0,
        expenseDelta: Number(expenseDelta) || 0,
        extraDebtPayment: Number(extraDebt) || 0,
        monthlySavingTarget: Number(saveTarget) || 0,
        debts,
        goalRemaining: totalGoalRemaining,
      }),
    [thisMonthTotals, incomeDelta, expenseDelta, extraDebt, saveTarget, debts, totalGoalRemaining]
  );

  const exportReport = () => {
    downloadCSV(
      `sakuin-laporan-${todayISO()}.csv`,
      ['Kategori', 'Pengeluaran Bulan Ini', 'Persentase'],
      topCategoriesThisMonth.map((c) => [c.name, c.amount, `${c.share.toFixed(1)}%`])
    );
    toast.success('Laporan CSV berhasil diunduh.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Laporan &amp; What-If Simulator</h1>
          <p className="text-sm text-muted-foreground">Analisis menyeluruh, skor kesehatan transparan, dan simulasi skenario.</p>
        </div>
        <Button variant="outline" size="sm" onClick={exportReport} disabled={transactions.length === 0}>
          <Download className="h-4 w-4" /> Export Laporan CSV
        </Button>
      </div>

      {/* Financial Health Score Breakdown */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2"><HeartPulse className="h-5 w-5 text-success" /> Financial Health Score Breakdown</CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant={healthScore.total >= 75 ? 'success' : healthScore.total >= 50 ? 'warning' : 'danger'}>
              Health: {healthScore.total}/100
            </Badge>
            <Badge variant="secondary">Discipline: {disciplineScore}/100</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {healthScore.indicators.map((ind) => (
              <div key={ind.key} className="rounded-xl border border-border bg-secondary/40 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{ind.label}</span>
                  <span className="font-bold">{ind.score}</span>
                </div>
                <ProgressBar value={ind.score} colorClass={ind.score >= 75 ? 'bg-success' : ind.score >= 50 ? 'bg-warning' : 'bg-destructive'} />
                <p className="text-[11px] text-muted-foreground">Bobot {ind.weight}% · {ind.note}</p>
              </div>
            ))}
          </div>
          {(healthScore.strengths.length > 0 || healthScore.weaknesses.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-success/25 bg-success/10 p-3">
                <p className="font-semibold text-success mb-1">Faktor Penaik Skor</p>
                {healthScore.strengths.length ? healthScore.strengths.map((s) => <p key={s}>• {s}</p>) : <p className="text-muted-foreground">Belum ada indikator kuat.</p>}
              </div>
              <div className="rounded-lg border border-warning/25 bg-warning/10 p-3">
                <p className="font-semibold text-warning mb-1">Faktor Perlu Ditingkatkan</p>
                {healthScore.weaknesses.length ? healthScore.weaknesses.map((w) => <p key={w}>• {w}</p>) : <p className="text-muted-foreground">Semua indikator dalam kondisi baik.</p>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* What-If Financial Simulator */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="h-5 w-5 text-primary" /> What-If Financial Simulator (Deterministik)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1"><Label>Pemasukan + (Rp/bln)</Label><Input type="number" value={incomeDelta} onChange={(e) => setIncomeDelta(e.target.value)} /></div>
            <div className="space-y-1"><Label>Pangkas Pengeluaran (Rp/bln)</Label><Input type="number" value={expenseDelta} onChange={(e) => setExpenseDelta(e.target.value)} /></div>
            <div className="space-y-1"><Label>Ekstra Bayar Utang (Rp/bln)</Label><Input type="number" value={extraDebt} onChange={(e) => setExtraDebt(e.target.value)} /></div>
            <div className="space-y-1"><Label>Target Nabung (Rp/bln)</Label><Input type="number" value={saveTarget} onChange={(e) => setSaveTarget(e.target.value)} /></div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-3.5">
              <p className="text-xs text-muted-foreground">Perubahan Cash Flow</p>
              <p className={`mt-1 text-lg font-bold ${sim.newCashFlow >= 0 ? 'text-success' : 'text-destructive'}`}>{formatIDR(sim.newCashFlow)}</p>
              <p className="text-[11px] text-muted-foreground">Δ {sim.cashFlowChange >= 0 ? '+' : ''}{formatIDR(sim.cashFlowChange)}</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5">
              <p className="text-xs text-muted-foreground">Savings Rate Baru</p>
              <p className="mt-1 text-lg font-bold text-primary">{formatPercent(sim.newSavingsRate)}</p>
              <p className="text-[11px] text-muted-foreground">Sebelumnya {formatPercent(sim.baseSavingsRate)}</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5">
              <p className="text-xs text-muted-foreground">Estimasi Lunas Utang</p>
              <p className="mt-1 text-lg font-bold">{sim.newDebtMonths === null ? 'N/A' : `${sim.newDebtMonths} bln`}</p>
              <p className="text-[11px] text-muted-foreground">Hemat bunga: {formatIDR(sim.interestSaved)}</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5">
              <p className="text-xs text-muted-foreground">Estimasi Capai Semua Target</p>
              <p className="mt-1 text-lg font-bold">{sim.monthsToGoal === null ? '-' : `${sim.monthsToGoal} bulan`}</p>
              <p className="text-[11px] text-muted-foreground">Sisa target: {formatIDRCompact(totalGoalRemaining)}</p>
            </div>
          </div>

          {sim.risks.length > 0 && (
            <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs space-y-1">
              <p className="font-semibold text-warning">Risiko yang Perlu Diperhatikan</p>
              {sim.risks.map((r, i) => <p key={i}>• {r}</p>)}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Category Breakdown Chart */}
      <Card>
        <CardHeader><CardTitle>Laporan Pengeluaran per Kategori (Bulan Ini)</CardTitle></CardHeader>
        <CardContent className="h-64">
          {topCategoriesThisMonth.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Belum ada data pengeluaran bulan ini.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topCategoriesThisMonth.slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={(v) => formatIDRCompact(v)} />
                <Tooltip formatter={(v: number) => formatIDR(v)} contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} />
                <Bar dataKey="amount" name="Nominal" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
