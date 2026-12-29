import React, { useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeftRight, Plus, Trash2, Wallet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/lib/supabase';
import { formatIDR, todayISO } from '@/lib/format';
import type { AccountType } from '@/types';
import { Badge, Button, Card, CardContent, ConfirmModal, EmptyState, Input, Label, Modal, MoneyInput, Select } from '@/components/ui/primitives';

const ACCOUNT_TYPES: Array<{ value: AccountType; label: string }> = [
  { value: 'cash', label: 'Cash / Tunai' },
  { value: 'bank', label: 'Bank (BCA/Mandiri/BNI/dll)' },
  { value: 'ewallet', label: 'E-Wallet (GoPay/OVO/DANA)' },
  { value: 'savings', label: 'Tabungan' },
  { value: 'emergency_fund', label: 'Dana Darurat' },
  { value: 'investment', label: 'Investasi' },
];

const BASIC_COLORS = [
  { hex: '#6366f1', name: 'Ungu' },
  { hex: '#3b82f6', name: 'Biru' },
  { hex: '#06b6d4', name: 'Cyan' },
  { hex: '#10b981', name: 'Hijau' },
  { hex: '#f59e0b', name: 'Emas' },
  { hex: '#f97316', name: 'Oranye' },
  { hex: '#ec4899', name: 'Pink' },
  { hex: '#ef4444', name: 'Merah' },
];

export function AccountsPage() {
  const { user } = useAuth();
  const { accounts, accountBalances, totalBalance, refreshAll } = useFinance();
  const [openAdd, setOpenAdd] = useState(false);
  const [openTransfer, setOpenTransfer] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [initialBalance, setInitialBalance] = useState('0');
  const [color, setColor] = useState('#6366f1');

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(todayISO());
  const [transferNote, setTransferNote] = useState('');

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    const initBal = Number(String(initialBalance).replace(/\D/g, '')) || 0;
    const cleanName = name.trim();
    const { data: createdAcc, error } = await supabase
      .from('accounts')
      .insert({
        user_id: user.id,
        name: cleanName,
        type,
        initial_balance: 0,
        color,
        icon: 'wallet',
      })
      .select('id')
      .single();
    if (error || !createdAcc) {
      toast.error(error?.message || 'Gagal menambah akun.');
      return;
    }

    if (initBal > 0) {
      await supabase.from('transactions').insert({
        user_id: user.id,
        account_id: createdAcc.id,
        category_name: 'Saldo Awal',
        name: `Saldo awal: ${cleanName}`,
        type: 'income',
        amount: initBal,
        transaction_date: todayISO(),
        payment_method: cleanName,
        notes: `Saldo awal saat membuat akun ${cleanName}`,
      });
    }

    toast.success(initBal > 0 ? 'Akun ditambahkan & saldo awal tercatat di Transaksi.' : 'Akun berhasil ditambahkan.');
    setOpenAdd(false);
    setName('');
    setInitialBalance('0');
    await refreshAll();
  };

  const handleDelete = async () => {
    if (!supabase || !deleteId) return;
    const { error } = await supabase.from('accounts').delete().eq('id', deleteId);
    setDeleteId(null);
    if (error) {
      toast.error('Tidak dapat menghapus akun yang masih memiliki transaksi.');
      return;
    }
    toast.success('Akun dihapus.');
    await refreshAll();
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    if (!fromId || !toId || fromId === toId) {
      toast.error('Pilih dua akun yang berbeda.');
      return;
    }
    const amt = Number(transferAmount);
    if (!amt || amt <= 0) {
      toast.error('Nominal transfer harus lebih dari 0.');
      return;
    }
    const fromName = accounts.find((a) => a.id === fromId)?.name ?? 'Akun';
    const toName = accounts.find((a) => a.id === toId)?.name ?? 'Akun';
    const { error } = await supabase.from('transactions').insert({
      user_id: user.id,
      account_id: fromId,
      to_account_id: toId,
      category_name: 'Transfer',
      name: `Transfer ${fromName} → ${toName}`,
      type: 'transfer',
      amount: amt,
      transaction_date: transferDate,
      payment_method: 'Transfer',
      notes: transferNote || null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Transfer tercatat (tidak dihitung sebagai income/expense).');
    setOpenTransfer(false);
    setTransferAmount('');
    setTransferNote('');
    await refreshAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Akun &amp; Wallet</h1>
          <p className="text-sm text-muted-foreground">Total saldo aktif: <span className="font-semibold text-foreground">{formatIDR(totalBalance)}</span></p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setOpenTransfer(true)} disabled={accounts.length < 2}>
            <ArrowLeftRight className="h-4 w-4" /> Transfer
          </Button>
          <Button onClick={() => setOpenAdd(true)}>
            <Plus className="h-4 w-4" /> Tambah Akun
          </Button>
        </div>
      </div>

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="Belum ada akun keuangan"
          description="Tambahkan rekening bank, e-wallet, cash, atau dana darurat untuk mulai melacak saldo."
          action={<Button onClick={() => setOpenAdd(true)}>Tambah Akun Pertama</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => (
            <Card key={acc.id} className="relative overflow-hidden">
              <div className="h-1.5 w-full" style={{ backgroundColor: acc.color }} />
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold">{acc.name}</h3>
                    <Badge variant="secondary" className="mt-1 capitalize">
                      {acc.type.replace('_', ' ')}
                    </Badge>
                  </div>
                  <button
                    onClick={() => setDeleteId(acc.id)}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title="Hapus akun"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-4 text-2xl font-bold">{formatIDR(accountBalances[acc.id] ?? 0)}</p>
                <p className="mt-1 text-xs text-muted-foreground">Saldo awal: {formatIDR(acc.initial_balance)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal open={openAdd} onClose={() => setOpenAdd(false)} title="Tambah Akun Baru">
        <form onSubmit={handleAddAccount} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nama Akun</Label>
            <Input placeholder="Contoh: BCA Utama, GoPay, Cash" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Jenis Akun</Label>
            <Select value={type} onChange={(e) => setType(e.target.value as AccountType)}>
              {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Saldo Awal (Rp)</Label>
            <MoneyInput value={initialBalance} onValueChange={setInitialBalance} />
          </div>
          <div className="space-y-1.5">
            <Label>Warna</Label>
            <div className="grid grid-cols-4 gap-2">
              {BASIC_COLORS.map((c) => {
                const active = color === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setColor(c.hex)}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-all ${
                      active ? 'border-foreground bg-secondary ring-1 ring-foreground' : 'border-border bg-background hover:bg-secondary/60'
                    }`}
                  >
                    <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: c.hex }} />
                    <span className="truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <Button type="submit" className="w-full">Simpan Akun</Button>
        </form>
      </Modal>

      <Modal open={openTransfer} onClose={() => setOpenTransfer(false)} title="Transfer Antar Akun">
        <form onSubmit={handleTransfer} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Dari Akun</Label>
            <Select value={fromId} onChange={(e) => setFromId(e.target.value)} required>
              <option value="">Pilih akun sumber</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({formatIDR(accountBalances[a.id] ?? 0)})</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Ke Akun</Label>
            <Select value={toId} onChange={(e) => setToId(e.target.value)} required>
              <option value="">Pilih akun tujuan</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Nominal (Rp)</Label>
            <MoneyInput value={transferAmount} onValueChange={setTransferAmount} required />
          </div>
          <div className="space-y-1.5">
            <Label>Tanggal</Label>
            <Input type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Catatan (opsional)</Label>
            <Input value={transferNote} onChange={(e) => setTransferNote(e.target.value)} />
          </div>
          <Button type="submit" className="w-full">Catat Transfer</Button>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Hapus Akun"
        description="Yakin mau menghapus akun ini? Pastikan tidak ada transaksi yang masih terkait."
      />
    </div>
  );
}
