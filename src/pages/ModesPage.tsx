import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Compass } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/lib/supabase';
import { evaluateModeFeasibility } from '@/lib/finance-engine';
import type { FinancialModeType } from '@/types';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label } from '@/components/ui/primitives';

const MODES: Array<{ id: FinancialModeType; title: string; desc: string; defaultSaveRate: number }> = [
  { id: 'balanced', title: 'Balanced Mode', desc: 'Seimbang antara kebutuhan pokok, tabungan, hiburan, dan kewajiban.', defaultSaveRate: 20 },
  { id: 'aggressive_saving', title: 'Aggressive Saving', desc: 'Maksimalisasi savings rate dan pengawasan ketat pengeluaran non-esensial.', defaultSaveRate: 40 },
  { id: 'debt_free', title: 'Debt-Free Mode', desc: 'Prioritas penuh pada pelunasan utang lewat Snowball atau Avalanche.', defaultSaveRate: 15 },
  { id: 'survival', title: 'Survival Mode', desc: 'Likuiditas & kebutuhan dasar utama untuk kondisi keuangan terbatas.', defaultSaveRate: 5 },
  { id: 'goal_oriented', title: 'Goal-Oriented Mode', desc: 'Alokasi terarah untuk mengejar satu atau lebih target spesifik dengan deadline.', defaultSaveRate: 30 },
];

export function ModesPage() {
  const { user } = useAuth();
  const { financialMode, thisMonthTotals, totalDebt, refreshAll } = useFinance();

  const [activeMode, setActiveMode] = useState<FinancialModeType>(financialMode?.active_mode ?? 'balanced');
  const [targetSaveRate, setTargetSaveRate] = useState(String(financialMode?.target_saving_rate ?? 20));
  const [maxExpense, setMaxExpense] = useState(financialMode?.max_monthly_expense ? String(financialMode.max_monthly_expense) : '');
  const [maxEntertainment, setMaxEntertainment] = useState(financialMode?.max_entertainment_budget ? String(financialMode.max_entertainment_budget) : '');
  const [targetDebtPay, setTargetDebtPay] = useState(financialMode?.target_debt_payment ? String(financialMode.target_debt_payment) : '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (financialMode) {
      setActiveMode(financialMode.active_mode);
      setTargetSaveRate(String(financialMode.target_saving_rate));
      setMaxExpense(financialMode.max_monthly_expense ? String(financialMode.max_monthly_expense) : '');
      setMaxEntertainment(financialMode.max_entertainment_budget ? String(financialMode.max_entertainment_budget) : '');
      setTargetDebtPay(financialMode.target_debt_payment ? String(financialMode.target_debt_payment) : '');
    }
  }, [financialMode]);

  const feasibility = evaluateModeFeasibility(
    {
      user_id: user?.id ?? '',
      active_mode: activeMode,
      target_saving_rate: Number(targetSaveRate) || 0,
      max_monthly_expense: maxExpense ? Number(maxExpense) : null,
      max_entertainment_budget: maxEntertainment ? Number(maxEntertainment) : null,
      target_debt_payment: targetDebtPay ? Number(targetDebtPay) : null,
      priority_categories: financialMode?.priority_categories ?? ['Makanan', 'Tagihan', 'Transportasi'],
    },
    thisMonthTotals.income,
    thisMonthTotals.expense,
    totalDebt
  );

  const handleSave = async () => {
    if (!supabase || !user) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('financial_modes').upsert(
        {
          user_id: user.id,
          active_mode: activeMode,
          target_saving_rate: Number(targetSaveRate) || 0,
          max_monthly_expense: maxExpense ? Number(maxExpense) : null,
          max_entertainment_budget: maxEntertainment ? Number(maxEntertainment) : null,
          target_debt_payment: targetDebtPay ? Number(targetDebtPay) : null,
        },
        { onConflict: 'user_id' }
      );
      if (error) toast.error(error.message);
      else {
        toast.success('Mode keuangan diperbarui.');
        await refreshAll();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Financial Modes</h1>
        <p className="text-sm text-muted-foreground">Pilih dan kustomisasi strategi keuangan sesuai kondisimu saat ini.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODES.map((m) => {
          const selected = activeMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setActiveMode(m.id);
                setTargetSaveRate(String(m.defaultSaveRate));
              }}
              className={`rounded-xl border p-4 text-left transition-all ${
                selected ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-card hover:border-primary/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{m.title}</span>
                {selected && <Badge>Aktif</Badge>}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{m.desc}</p>
            </button>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Compass className="h-4 w-4 text-primary" /> Kustomisasi Parameter Mode</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Target Savings Rate (%)</Label>
              <Input type="number" min="0" max="90" value={targetSaveRate} onChange={(e) => setTargetSaveRate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Maks. Pengeluaran Bulanan (Rp)</Label>
              <Input type="number" min="0" value={maxExpense} onChange={(e) => setMaxExpense(e.target.value)} placeholder="Opsional" />
            </div>
            <div className="space-y-1.5">
              <Label>Batas Hiburan (Rp)</Label>
              <Input type="number" min="0" value={maxEntertainment} onChange={(e) => setMaxEntertainment(e.target.value)} placeholder="Opsional" />
            </div>
            <div className="space-y-1.5">
              <Label>Target Bayar Utang / bln (Rp)</Label>
              <Input type="number" min="0" value={targetDebtPay} onChange={(e) => setTargetDebtPay(e.target.value)} placeholder="Opsional" />
            </div>
          </div>

          <div className={`rounded-xl border p-3.5 text-xs space-y-1 ${feasibility.feasible ? 'border-success/30 bg-success/10 text-success' : 'border-warning/30 bg-warning/10 text-warning'}`}>
            <div className="flex items-center gap-2 font-semibold">
              {feasibility.feasible ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
              {feasibility.feasible ? 'Mode realistis berdasarkan arus kas saat ini.' : 'Catatan Kelayakan Mode'}
            </div>
            {feasibility.warnings.map((w, i) => <p key={i} className="text-foreground/85">• {w}</p>)}
          </div>

          <Button onClick={handleSave} disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Mode Keuangan'}</Button>
        </CardContent>
      </Card>
    </div>
  );
}
