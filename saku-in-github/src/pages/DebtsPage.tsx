import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CreditCard, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/lib/supabase';
import { formatDateID, formatIDR, todayISO } from '@/lib/format';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ConfirmModal, EmptyState, Input, Label, Modal, MoneyInput, ProgressBar, Select } from '@/components/ui/primitives';

export function DebtsPage() {
  const { user } = useAuth();
  const { debts, debtPayments, accounts, totalDebt, refreshAll } = useFinance();
  const [openAdd, setOpenAdd] = useState(false);
  const [openPay, setOpenPay] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [creditor, setCreditor] = useState('');
  const [initialAmt, setInitialAmt] = useState('');
  const [remainingAmt, setRemainingAmt] = useState('');
  const [interest, setInterest] = useState('0');
  const [installment, setInstallment] = useState('');
  const [dueDay, setDueDay] = useState('10');

  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayISO());
  const [payAccount, setPayAccount] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    const initVal = Number(initialAmt);
    const remVal = remainingAmt ? Number(remainingAmt) : initVal;
    const { error } = await supabase.from('debts').insert({
      user_id: user.id,
      creditor_name: creditor.trim(),
      initial_amount: initVal,
      remaining_amount: remVal,
      annual_interest_rate: Number(interest) || 0,
      monthly_installment: Number(installment) || 0,
      due_day: Math.min(31, Math.max(1, Number(dueDay) || 1)),
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Utang berhasil dicatat.');
    setOpenAdd(false);
    setCreditor('');
    setInitialAmt('');
    setRemainingAmt('');
    setInstallment('');
    await refreshAll();
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user || !openPay) return;
    const debt = debts.find((d) => d.id === openPay);
    if (!debt) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;

    const { error } = await supabase.from('debt_payments').insert({
      user_id: user.id,
      debt_id: debt.id,
      amount: amt,
      payment_date: payDate,
      account_id: payAccount || null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }

    const nextRemaining = Math.max(0, Number(debt.remaining_amount) - amt);
    await supabase.from('debts').update({ remaining_amount: nextRemaining }).eq('id', debt.id);

    toast.success('Pembayaran cicilan tercatat.');
    setOpenPay(null);
    setPayAmount('');
    await refreshAll();
  };

  const handleDelete = async () => {
    if (!supabase || !deleteId) return;
    await supabase.from('debts').delete().eq('id', deleteId);
    setDeleteId(null);
    toast.success('Data utang dihapus.');
    await refreshAll();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Utang</h1>
          <p className="text-sm text-muted-foreground">Total sisa: <strong className="text-foreground">{formatIDR(totalDebt)}</strong></p>
        </div>
        <Button size="sm" onClick={() => setOpenAdd(true)}><Plus className="h-4 w-4" /> Tambah</Button>
      </div>

      {debts.length === 0 ? (
        <EmptyState icon={<CreditCard className="h-6 w-6" />} title="Tidak ada utang aktif" description="Mantap! Jika memiliki cicilan/pinjaman, catat di sini agar masuk perhitungan Safe-to-Spend dan simulasi pelunasan." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {debts.map((d) => {
            const paid = Math.max(0, Number(d.initial_amount) - Number(d.remaining_amount));
            const pct = d.initial_amount > 0 ? (paid / d.initial_amount) * 100 : 0;
            const history = debtPayments.filter((p) => p.debt_id === d.id);
            return (
              <Card key={d.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">{d.creditor_name}</h3>
                      <p className="text-xs text-muted-foreground">Bunga {d.annual_interest_rate}%/thn · Jatuh tempo tgl {d.due_day}</p>
                    </div>
                    <button onClick={() => setDeleteId(d.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Sisa</span>
                    <strong className={d.remaining_amount <= 0 ? 'text-success' : 'text-foreground'}>{formatIDR(d.remaining_amount)}</strong>
                  </div>
                  <ProgressBar value={pct} colorClass={d.remaining_amount <= 0 ? 'bg-success' : 'bg-warning'} />
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Cicilan: {formatIDR(d.monthly_installment)}/bln</span>
                    <span>Terbayar: {pct.toFixed(0)}%</span>
                  </div>
                  {d.remaining_amount > 0 && (
                    <Button size="sm" variant="outline" className="w-full" onClick={() => { setOpenPay(d.id); setPayAmount(String(d.monthly_installment || '')); }}>
                      Catat Pembayaran
                    </Button>
                  )}
                  {history.length > 0 && (
                    <div className="border-t border-border pt-2 space-y-1 text-xs">
                      <p className="font-medium text-muted-foreground">Riwayat ({history.length})</p>
                      {history.slice(0, 3).map((p) => (
                        <div key={p.id} className="flex justify-between">
                          <span>{formatDateID(p.payment_date)}</span>
                          <span className="text-success font-medium">{formatIDR(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={openAdd} onClose={() => setOpenAdd(false)} title="Tambah Utang / Cicilan">
        <form onSubmit={handleAdd} className="space-y-3.5">
          <div className="space-y-1"><Label>Nama Kreditur</Label><Input placeholder="Contoh: KTA Bank, Cicilan Motor" value={creditor} onChange={(e) => setCreditor(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Total Utang Awal (Rp)</Label><MoneyInput value={initialAmt} onValueChange={setInitialAmt} required /></div>
            <div className="space-y-1"><Label>Sisa Saat Ini (Rp)</Label><MoneyInput value={remainingAmt} onValueChange={setRemainingAmt} placeholder="Kosong = sama awal" /></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1"><Label>Bunga %/thn</Label><Input type="number" step="0.1" min="0" value={interest} onChange={(e) => setInterest(e.target.value)} /></div>
            <div className="space-y-1"><Label>Cicilan/bln</Label><MoneyInput value={installment} onValueChange={setInstallment} required /></div>
            <div className="space-y-1"><Label>Tgl Tempo</Label><Input type="number" min="1" max="31" value={dueDay} onChange={(e) => setDueDay(e.target.value)} /></div>
          </div>
          <Button type="submit" className="w-full">Simpan Utang</Button>
        </form>
      </Modal>

      <Modal open={Boolean(openPay)} onClose={() => setOpenPay(null)} title="Catat Pembayaran Cicilan">
        <form onSubmit={handlePay} className="space-y-3.5">
          <div className="space-y-1"><Label>Nominal Bayar (Rp)</Label><MoneyInput value={payAmount} onValueChange={setPayAmount} required /></div>
          <div className="space-y-1"><Label>Tanggal Bayar</Label><Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required /></div>
          <div className="space-y-1">
            <Label>Sumber Akun (opsional)</Label>
            <Select value={payAccount} onChange={(e) => setPayAccount(e.target.value)}>
              <option value="">Tidak ditautkan</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </div>
          <Button type="submit" className="w-full">Simpan Pembayaran</Button>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Hapus Data Utang"
        description="Yakin mau menghapus data utang beserta riwayat pembayarannya?"
      />
    </div>
  );
}
