import React, { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Target, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/lib/supabase';
import { evaluateGoal } from '@/lib/finance-engine';
import { formatDateID, formatIDR, formatPercent, todayISO } from '@/lib/format';
import { Badge, Button, Card, CardContent, ConfirmModal, EmptyState, Input, Label, Modal, MoneyInput, ProgressBar, Select } from '@/components/ui/primitives';

export function GoalsPage() {
  const { user } = useAuth();
  const { goals, accounts, accountBalances, thisMonthTotals, refreshAll } = useFinance();
  const [open, setOpen] = useState(false);
  const [fundGoal, setFundGoal] = useState<{ id: string; name: string; current: number } | null>(null);
  const [fundAmount, setFundAmount] = useState('');
  const [fundAccountId, setFundAccountId] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [current, setCurrent] = useState('0');
  const [monthly, setMonthly] = useState('0');
  const [deadline, setDeadline] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    const { error } = await supabase.from('savings_goals').insert({
      user_id: user.id,
      name: name.trim(),
      target_amount: Number(target),
      current_amount: Number(current) || 0,
      monthly_contribution: Number(monthly) || 0,
      deadline: deadline || null,
      priority,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Target keuangan ditambahkan.');
    setOpen(false);
    setName('');
    setTarget('');
    setCurrent('0');
    setMonthly('0');
    setDeadline('');
    await refreshAll();
  };

  const handleDelete = async () => {
    if (!supabase || !deleteId) return;
    await supabase.from('savings_goals').delete().eq('id', deleteId);
    setDeleteId(null);
    toast.success('Target dihapus.');
    await refreshAll();
  };

  const handleAddFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user || !fundGoal) return;
    const add = Number(String(fundAmount).replace(/\D/g, ''));
    if (!add || add <= 0) {
      toast.error('Nominal harus lebih dari 0.');
      return;
    }

    const selectedAccountId = fundAccountId || accounts[0]?.id || '';
    const { error } = await supabase
      .from('savings_goals')
      .update({ current_amount: fundGoal.current + add })
      .eq('id', fundGoal.id);
    if (error) {
      toast.error(error.message);
      return;
    }

    // Integrate with chosen account/wallet if selected
    if (selectedAccountId) {
      const accName = accounts.find((a) => a.id === selectedAccountId)?.name ?? 'Dompet Utama';
      await supabase.from('transactions').insert({
        user_id: user.id,
        account_id: selectedAccountId,
        category_name: 'Tabungan',
        name: `Tabungan: ${fundGoal.name}`,
        type: 'expense',
        amount: add,
        transaction_date: todayISO(),
        payment_method: accName,
        notes: `Alokasi ke target ${fundGoal.name}`,
      });
    }

    toast.success('Dana tabungan ditambahkan & saldo akun diperbarui.');
    setFundGoal(null);
    setFundAmount('');
    setFundAccountId('');
    await refreshAll();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{goals.length} target aktif</p>
        <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Tambah</Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="Belum ada target tabungan"
          description="Buat target seperti Dana Darurat, Liburan, Pernikahan, atau Beli Rumah."
          action={<Button onClick={() => setOpen(true)}>Buat Target Pertama</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {goals.map((g) => {
            const ev = evaluateGoal(g, thisMonthTotals.cashFlow);
            const badgeVariant =
              ev.feasibility === 'achieved' || ev.feasibility === 'on_track'
                ? 'success'
                : ev.feasibility === 'at_risk'
                ? 'warning'
                : ev.feasibility === 'unrealistic'
                ? 'danger'
                : 'secondary';
            const labelMap = {
              achieved: 'Tercapai',
              on_track: 'On Track',
              at_risk: 'Berisiko Terlambat',
              unrealistic: 'Tidak Realistis',
              no_deadline: 'Tanpa Deadline',
            };
            return (
              <Card key={g.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">{g.name}</h3>
                      <p className="text-xs text-muted-foreground">
                        Prioritas <span className="capitalize">{g.priority}</span> · Deadline: {g.deadline ? formatDateID(g.deadline) : 'Fleksibel'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={badgeVariant}>{labelMap[ev.feasibility]}</Badge>
                      <button onClick={() => setDeleteId(g.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                  <ProgressBar value={ev.progressPct} colorClass="bg-success" />
                  <div className="flex justify-between text-xs">
                    <span><strong>{formatIDR(g.current_amount)}</strong> / {formatIDR(g.target_amount)}</span>
                    <span className="font-semibold">{formatPercent(ev.progressPct, 0)}</span>
                  </div>
                  <div className="rounded-lg bg-secondary/60 p-2.5 text-xs space-y-1">
                    {ev.requiredMonthly !== null && (
                      <p>Wajib nabung/bln untuk tepat waktu: <strong>{formatIDR(ev.requiredMonthly)}</strong></p>
                    )}
                    <p>Kontribusi saat ini: <strong>{formatIDR(g.monthly_contribution)}/bln</strong></p>
                    {ev.feasibility === 'unrealistic' && (
                      <p className="text-destructive">
                        Kebutuhan bulanan melebihi kapasitas cash flow saat ini atau deadline telah lewat. Perpanjang deadline atau naikkan pemasukan.
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setFundGoal({ id: g.id, name: g.name, current: Number(g.current_amount) });
                      setFundAmount('');
                    }}
                  >
                    + Tambah Dana
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Target Keuangan">
        <form onSubmit={handleAdd} className="space-y-3.5">
          <div className="space-y-1"><Label>Nama Target</Label><Input placeholder="Contoh: Dana Darurat, Liburan" value={name} onChange={(e) => setName(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Target Nominal (Rp)</Label><MoneyInput value={target} onValueChange={setTarget} required /></div>
            <div className="space-y-1"><Label>Terkumpul Saat Ini (Rp)</Label><MoneyInput value={current} onValueChange={setCurrent} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Kontribusi / bulan (Rp)</Label><MoneyInput value={monthly} onValueChange={setMonthly} /></div>
            <div className="space-y-1"><Label>Deadline (opsional)</Label><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></div>
          </div>
          <div className="space-y-1">
            <Label>Prioritas</Label>
            <Select value={priority} onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}>
              <option value="high">Tinggi</option>
              <option value="medium">Sedang</option>
              <option value="low">Rendah</option>
            </Select>
          </div>
          <Button type="submit" className="w-full">Simpan Target</Button>
        </form>
      </Modal>

      <Modal open={Boolean(fundGoal)} onClose={() => setFundGoal(null)} title={`Tambah Dana — ${fundGoal?.name ?? ''}`}>
        <form onSubmit={handleAddFunds} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Ambil dari Akun / Wallet</Label>
            <Select value={fundAccountId || accounts[0]?.id || ''} onChange={(e) => setFundAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatIDR(accountBalances[a.id] ?? 0)})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Nominal Tambahan (Rp)</Label>
            <MoneyInput placeholder="Contoh: 500.000" value={fundAmount} onValueChange={setFundAmount} required autoFocus />
          </div>
          <Button type="submit" className="w-full">Simpan Dana</Button>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Hapus Tabungan"
        description="Yakin mau menghapus target tabungan ini? Tindakan ini tidak bisa dibatalkan."
      />
    </div>
  );
}
