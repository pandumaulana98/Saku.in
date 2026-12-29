import React, { useState } from 'react';
import { toast } from 'sonner';
import { PieChart, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/lib/supabase';
import { endOfMonthISO, formatDateID, formatIDR, formatPercent, startOfMonthISO } from '@/lib/format';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, Label, Modal, MoneyInput, ProgressBar, Select } from '@/components/ui/primitives';

export function BudgetsPage() {
  const { user } = useAuth();
  const { budgetStatuses, dailySafe, categories, refreshAll } = useFinance();
  const [open, setOpen] = useState(false);
  const [categoryName, setCategoryName] = useState('Makanan');
  const [limit, setLimit] = useState('');
  const [periodType, setPeriodType] = useState<'weekly' | 'monthly' | 'custom'>('monthly');
  const [startDate, setStartDate] = useState(startOfMonthISO());
  const [endDate, setEndDate] = useState(endOfMonthISO());

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    if (!startDate || !endDate) {
      toast.error('Tanggal mulai dan selesai wajib diisi.');
      return;
    }
    if (endDate < startDate) {
      toast.error('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    const { error } = await supabase.from('budgets').insert({
      user_id: user.id,
      category_name: categoryName,
      period_type: periodType,
      amount_limit: Number(limit),
      start_date: startDate,
      end_date: endDate,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Budget berhasil dibuat.');
    setOpen(false);
    setLimit('');
    await refreshAll();
  };

  const handleDelete = async (id: string) => {
    if (!supabase || !confirm('Hapus budget ini?')) return;
    await supabase.from('budgets').delete().eq('id', id);
    toast.success('Budget dihapus.');
    await refreshAll();
  };

  const expenseCategories = Array.from(new Set(categories.filter((c) => c.type === 'expense').map((c) => c.name)));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Aman belanja hari ini: <strong className="text-primary">{formatIDR(dailySafe.dailySafe)}</strong>
        </p>
        <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Tambah</Button>
      </div>

      {budgetStatuses.length === 0 ? (
        <EmptyState
          icon={<PieChart className="h-6 w-6" />}
          title="Belum ada anggaran"
          description="Buat batas pengeluaran per kategori seperti Makanan, Transportasi, atau Hiburan."
          action={<Button onClick={() => setOpen(true)}>Buat Budget Pertama</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {budgetStatuses.map((b) => (
            <Card key={b.budget.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold">{b.budget.category_name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {formatDateID(b.budget.start_date)} – {formatDateID(b.budget.end_date)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={b.status === 'exceeded' ? 'danger' : b.status === 'warning' ? 'warning' : 'success'}>
                      {formatPercent(b.usagePct, 0)}
                    </Badge>
                    <button onClick={() => handleDelete(b.budget.id)} className="text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <ProgressBar
                  value={b.usagePct}
                  colorClass={b.status === 'exceeded' ? 'bg-destructive' : b.status === 'warning' ? 'bg-warning' : 'bg-success'}
                />
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div><span className="text-muted-foreground block">Terpakai</span><strong>{formatIDR(b.spent)}</strong></div>
                  <div><span className="text-muted-foreground block">Limit</span><strong>{formatIDR(b.budget.amount_limit)}</strong></div>
                  <div><span className="text-muted-foreground block">Sisa</span><strong className={b.remaining >= 0 ? 'text-success' : 'text-destructive'}>{formatIDR(b.remaining)}</strong></div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Prediksi akhir periode: <strong className="text-foreground">{formatIDR(b.projectedEndSpend)}</strong>
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Buat Budget Baru">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Kategori</Label>
            <Select value={categoryName} onChange={(e) => setCategoryName(e.target.value)}>
              {(expenseCategories.length ? expenseCategories : ['Makanan', 'Transportasi', 'Tagihan', 'Hiburan', 'Belanja', 'Kesehatan', 'Lainnya']).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Batas Anggaran (Rp)</Label>
            <MoneyInput value={limit} onValueChange={setLimit} required />
          </div>
          <div className="space-y-1.5">
            <Label>Periode</Label>
            <Select value={periodType} onChange={(e) => setPeriodType(e.target.value as 'weekly' | 'monthly' | 'custom')}>
              <option value="weekly">Mingguan</option>
              <option value="monthly">Bulanan</option>
              <option value="custom">Custom</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Mulai</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (val && endDate && endDate < val) setEndDate(val);
                }}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Selesai</Label>
              <Input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>
          <Button type="submit" className="w-full">Simpan Budget</Button>
        </form>
      </Modal>
    </div>
  );
}
