import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, Pencil, Plus, Repeat, Search, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import { supabase } from '@/lib/supabase';
import { downloadCSV, formatDateID, formatIDR, todayISO } from '@/lib/format';
import type { RecurrenceFrequency, Transaction, TransactionType } from '@/types';
import { Badge, Button, Card, CardContent, ConfirmModal, EmptyState, Input, Label, Modal, MoneyInput, Select } from '@/components/ui/primitives';

const EXPENSE_CATEGORIES = ['Makan', 'Jajan', 'Transport', 'Tagihan', 'Belanja', 'Liburan', 'Hiburan', 'Kesehatan', 'Rumah / Kos', 'Lainnya'];
const INCOME_CATEGORIES = ['Gaji', 'Bonus', 'Freelance', 'Hadiah', 'Lainnya'];

export function TransactionsPage() {
  const { user } = useAuth();
  const { accounts, categories, transactions, recurring, refreshAll } = useFinance();

  const [tab, setTab] = useState<'list' | 'recurring'>('list');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'amount_desc' | 'amount_asc'>('date_desc');

  // Add modal (super simple: Nama, Nominal, Kategori, Metode Pembayaran, Catatan — tanpa tanggal)
  const [openAdd, setOpenAdd] = useState(false);

  const [txName, setTxName] = useState('');
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Makan');
  const [txAccountId, setTxAccountId] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [savingTx, setSavingTx] = useState(false);
  const [deleteTxId, setDeleteTxId] = useState<string | null>(null);

  // Edit modal (tanggal baru bisa diedit di sini setelah transaksi jadi)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<TransactionType>('expense');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState('Lainnya');
  const [editDate, setEditDate] = useState(todayISO());
  const [editAccountId, setEditAccountId] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [openRec, setOpenRec] = useState(false);
  const [recName, setRecName] = useState('');
  const [recType, setRecType] = useState<'income' | 'expense'>('expense');
  const [recAmount, setRecAmount] = useState('');
  const [recFreq, setRecFreq] = useState<RecurrenceFrequency>('monthly');
  const [recDue, setRecDue] = useState(todayISO());
  const [recCategory, setRecCategory] = useState('Tagihan');
  const [recAccount, setRecAccount] = useState('');
  const [recIsBill, setRecIsBill] = useState(true);

  const filtered = useMemo(() => {
    let list = [...transactions];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.category_name.toLowerCase().includes(q) ||
          (t.notes ?? '').toLowerCase().includes(q)
      );
    }
    if (catFilter !== 'all') list = list.filter((t) => t.category_name === catFilter);
    if (typeFilter !== 'all') list = list.filter((t) => t.type === typeFilter);
    if (sortBy === 'amount_desc') list.sort((a, b) => Number(b.amount) - Number(a.amount));
    else if (sortBy === 'amount_asc') list.sort((a, b) => Number(a.amount) - Number(b.amount));
    else list.sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
    return list;
  }, [transactions, search, catFilter, typeFilter, sortBy]);

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) {
      toast.error('Sesi login belum siap. Coba refresh halaman.');
      return;
    }
    const cleanName = txName.trim();
    const numericAmount = Number(String(txAmount).replace(/\D/g, ''));
    if (!cleanName) {
      toast.error('Nama transaksi wajib diisi.');
      return;
    }
    if (!numericAmount || numericAmount <= 0) {
      toast.error('Nominal harus lebih dari 0.');
      return;
    }

    setSavingTx(true);
    try {
      let accountId = txAccountId || accounts[0]?.id;

      // Auto-create Dompet Utama ONLY if user truly has zero accounts in DB
      if (!accountId) {
        const { data: existingAccs } = await supabase
          .from('accounts')
          .select('id')
          .eq('user_id', user.id)
          .order('created_at', { ascending: true })
          .limit(1);
        if (existingAccs && existingAccs[0]) {
          accountId = existingAccs[0].id;
        } else {
          const { data: createdAcc, error: accErr } = await supabase
            .from('accounts')
            .insert({ user_id: user.id, name: 'Dompet Utama', type: 'cash', initial_balance: 0, color: '#6366f1', icon: 'wallet' })
            .select('id')
            .single();
          if (accErr || !createdAcc) {
            toast.error(accErr?.message ?? 'Gagal membuat akun default.');
            return;
          }
          accountId = createdAcc.id;
        }
      }

      const selectedAccountName = accounts.find((a) => a.id === accountId)?.name || 'Dompet Utama';

      const { error } = await supabase.from('transactions').insert({
        user_id: user.id,
        account_id: accountId,
        category_name: txCategory || (txType === 'income' ? 'Gaji' : 'Makan'),
        name: cleanName,
        type: txType,
        amount: numericAmount,
        transaction_date: todayISO(),
        payment_method: selectedAccountName,
        notes: txNotes.trim() || null,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success('Transaksi tersimpan.');
      setOpenAdd(false);
      setTxName('');
      setTxAmount('');
      setTxCategory(txType === 'income' ? 'Gaji' : 'Makan');
      setTxNotes('');
      await refreshAll();
    } catch (err) {
      toast.error((err as Error).message || 'Gagal menyimpan transaksi.');
    } finally {
      setSavingTx(false);
    }
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setEditName(tx.name);
    setEditType(tx.type === 'transfer' ? 'expense' : tx.type);
    setEditAmount(String(tx.amount));
    setEditCategory(tx.category_name);
    setEditDate(tx.transaction_date);
    setEditAccountId(tx.account_id);
    setEditNotes(tx.notes ?? '');
  };

  const handleUpdateTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !editingTx) return;
    const accName = accounts.find((a) => a.id === editAccountId)?.name ?? editingTx.payment_method;
    const { error } = await supabase
      .from('transactions')
      .update({
        name: editName.trim(),
        type: editingTx.type === 'transfer' ? 'transfer' : editType,
        amount: Number(editAmount),
        category_name: editCategory,
        transaction_date: editDate,
        account_id: editAccountId || editingTx.account_id,
        payment_method: accName,
        notes: editNotes.trim() || null,
      })
      .eq('id', editingTx.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Transaksi diperbarui.');
    setEditingTx(null);
    await refreshAll();
  };

  const handleDeleteTx = async () => {
    if (!supabase || !deleteTxId) return;
    const { error } = await supabase.from('transactions').delete().eq('id', deleteTxId);
    setDeleteTxId(null);
    if (error) toast.error(error.message);
    else {
      toast.success('Transaksi dihapus.');
      await refreshAll();
    }
  };

  const handleSaveRec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    const accountId = recAccount || accounts[0]?.id;
    if (!accountId) {
      toast.error('Buat minimal 1 akun terlebih dahulu.');
      return;
    }
    const { error } = await supabase.from('recurring_transactions').insert({
      user_id: user.id,
      account_id: accountId,
      name: recName.trim(),
      type: recType,
      category_name: recCategory,
      amount: Number(recAmount),
      frequency: recFreq,
      next_due_date: recDue,
      is_bill: recIsBill,
      is_active: true,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Transaksi berulang ditambahkan.');
    setOpenRec(false);
    setRecName('');
    setRecAmount('');
    await refreshAll();
  };

  const handleExportCSV = () => {
    downloadCSV(
      `sakuin-transaksi-${todayISO()}.csv`,
      ['Tanggal', 'Nama', 'Tipe', 'Kategori', 'Nominal', 'Metode', 'Catatan'],
      filtered.map((t) => [t.transaction_date, t.name, t.type, t.category_name, t.amount, t.payment_method, t.notes ?? ''])
    );
    toast.success('CSV berhasil diunduh.');
  };

  const uniqueCategories = Array.from(new Set(categories.map((c) => c.name)));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Transaksi</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{transactions.length} transaksi tercatat</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCSV} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {tab === 'list' ? (
            <Button size="sm" onClick={() => setOpenAdd(true)}><Plus className="h-4 w-4" /> Tambah</Button>
          ) : (
            <Button size="sm" onClick={() => setOpenRec(true)}><Repeat className="h-4 w-4" /> Jadwal Berulang</Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-border pb-2">
        <button
          onClick={() => setTab('list')}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary'}`}
        >
          Daftar Transaksi
        </button>
        <button
          onClick={() => setTab('recurring')}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === 'recurring' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary'}`}
        >
          Berulang ({recurring.length})
        </button>
      </div>

      {tab === 'list' ? (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Cari nama, kategori, catatan..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">Semua Tipe</option>
              <option value="income">Pemasukan</option>
              <option value="expense">Pengeluaran</option>
              <option value="transfer">Transfer</option>
            </Select>
            <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'date_desc' | 'amount_desc' | 'amount_asc')}>
              <option value="date_desc">Terbaru</option>
              <option value="amount_desc">Nominal Terbesar</option>
              <option value="amount_asc">Nominal Terkecil</option>
            </Select>
          </div>
          {uniqueCategories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => setCatFilter('all')} className={`rounded-full px-3 py-1 text-xs ${catFilter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}>Semua</button>
              {uniqueCategories.map((c) => (
                <button key={c} onClick={() => setCatFilter(c)} className={`rounded-full px-3 py-1 text-xs ${catFilter === c ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}>{c}</button>
              ))}
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyState icon={<Search className="h-6 w-6" />} title="Belum ada transaksi" description="Catat pemasukan atau pengeluaran pertamamu, atau gunakan Smart Input di atas." />
          ) : (
            <div className="space-y-2.5">
              {filtered.map((tx) => (
                <Card key={tx.id}>
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-sm sm:text-base">{tx.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <Badge variant="secondary" className="text-[10px] py-0">{tx.category_name}</Badge>
                        <span>{formatDateID(tx.transaction_date)}</span>
                        <span>· {tx.payment_method}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`mr-1 font-semibold text-sm sm:text-base ${tx.type === 'income' ? 'text-success' : tx.type === 'expense' ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄ '}{formatIDR(tx.amount)}
                      </span>
                      <button
                        onClick={() => openEditModal(tx)}
                        className="rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                        title="Edit transaksi & tanggal"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTxId(tx.id)}
                        className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title="Hapus transaksi"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {recurring.length === 0 ? (
            <div className="sm:col-span-2">
              <EmptyState icon={<Repeat className="h-6 w-6" />} title="Belum ada transaksi berulang" description="Tambahkan gaji, cicilan, atau tagihan rutin agar masuk perhitungan Daily Safe-to-Spend." />
            </div>
          ) : (
            recurring.map((r) => (
              <Card key={r.id}>
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-semibold">{r.name}</p>
                    <p className="text-xs text-muted-foreground capitalize">{r.frequency} · Jatuh tempo {formatDateID(r.next_due_date)}</p>
                    <Badge variant={r.is_bill ? 'warning' : 'secondary'} className="mt-1">{r.is_bill ? 'Tagihan' : r.category_name}</Badge>
                  </div>
                  <p className={`font-bold ${r.type === 'income' ? 'text-success' : 'text-destructive'}`}>{formatIDR(r.amount)}</p>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Modal Tambah Transaksi — Sederhana: Nama, Nominal, Kategori, Metode Pembayaran, Catatan */}
      <Modal open={openAdd} onClose={() => setOpenAdd(false)} title="Tambah Transaksi">
        <form onSubmit={handleSaveTx} noValidate className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={txType === 'expense' ? 'destructive' : 'outline'}
              onClick={() => {
                setTxType('expense');
                if (INCOME_CATEGORIES.includes(txCategory)) setTxCategory('Makan');
              }}
            >
              Pengeluaran
            </Button>
            <Button
              type="button"
              variant={txType === 'income' ? 'success' : 'outline'}
              onClick={() => {
                setTxType('income');
                if (EXPENSE_CATEGORIES.includes(txCategory)) setTxCategory('Gaji');
              }}
            >
              Pemasukan
            </Button>
          </div>
          <div className="space-y-1.5">
            <Label>Nama</Label>
            <Input placeholder="Contoh: Makan siang, Kopi, Gaji" value={txName} onChange={(e) => setTxName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Nominal (Rp)</Label>
            <MoneyInput placeholder="Contoh: 1.000.000" value={txAmount} onValueChange={setTxAmount} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Kategori</Label>
              <Select value={txCategory} onChange={(e) => setTxCategory(e.target.value)}>
                {(txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{txType === 'income' ? 'Masuk ke Akun' : 'Bayar pakai Akun'}</Label>
              <Select value={txAccountId || accounts[0]?.id || ''} onChange={(e) => setTxAccountId(e.target.value)}>
                {accounts.length === 0 ? (
                  <option value="">Dompet Utama</option>
                ) : (
                  accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)
                )}
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Catatan</Label>
            <Input placeholder="Kosongkan jika tidak ada" value={txNotes} onChange={(e) => setTxNotes(e.target.value)} />
          </div>
          <p className="text-[11px] text-muted-foreground">Tanggal otomatis memakai hari ini ({formatDateID(todayISO())}). Bisa diubah lewat tombol Edit setelah disimpan.</p>
          <Button type="submit" className="w-full" disabled={savingTx}>
            {savingTx ? 'Menyimpan...' : 'Simpan Transaksi'}
          </Button>
        </form>
      </Modal>

      {/* Modal Edit Transaksi — Tanggal bisa diubah di sini */}
      <Modal open={Boolean(editingTx)} onClose={() => setEditingTx(null)} title="Edit Transaksi">
        <form onSubmit={handleUpdateTx} className="space-y-4">
          {editingTx?.type !== 'transfer' && (
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={editType === 'expense' ? 'destructive' : 'outline'} onClick={() => setEditType('expense')}>Pengeluaran</Button>
              <Button type="button" variant={editType === 'income' ? 'success' : 'outline'} onClick={() => setEditType('income')}>Pemasukan</Button>
            </div>
          )}
          <div className="space-y-1.5"><Label>Nama</Label><Input value={editName} onChange={(e) => setEditName(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Nominal (Rp)</Label><MoneyInput value={editAmount} onValueChange={setEditAmount} required /></div>
            <div className="space-y-1.5"><Label>Tanggal</Label><Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} required /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{editType === 'income' ? 'Masuk ke Akun' : 'Bayar pakai Akun'}</Label>
              <Select value={editAccountId || accounts[0]?.id || ''} onChange={(e) => setEditAccountId(e.target.value)}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Kategori</Label>
              <Select value={editCategory} onChange={(e) => setEditCategory(e.target.value)}>
                {Array.from(new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, ...uniqueCategories])).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Catatan</Label>
            <Input placeholder="Kosongkan jika tidak ada" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          </div>
          <Button type="submit" className="w-full">Simpan Perubahan</Button>
        </form>
      </Modal>

      {/* Modal Recurring */}
      <Modal open={openRec} onClose={() => setOpenRec(false)} title="Tambah Transaksi Berulang">
        <form onSubmit={handleSaveRec} className="space-y-3.5">
          <div className="space-y-1"><Label>Nama</Label><Input placeholder="Contoh: Internet IndiHome, Gaji" value={recName} onChange={(e) => setRecName(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Tipe</Label>
              <Select value={recType} onChange={(e) => setRecType(e.target.value as 'income' | 'expense')}>
                <option value="expense">Pengeluaran</option>
                <option value="income">Pemasukan</option>
              </Select>
            </div>
            <div className="space-y-1"><Label>Nominal (Rp)</Label><MoneyInput value={recAmount} onValueChange={setRecAmount} required /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Frekuensi</Label>
              <Select value={recFreq} onChange={(e) => setRecFreq(e.target.value as RecurrenceFrequency)}>
                <option value="daily">Harian</option>
                <option value="weekly">Mingguan</option>
                <option value="monthly">Bulanan</option>
                <option value="yearly">Tahunan</option>
              </Select>
            </div>
            <div className="space-y-1"><Label>Jatuh Tempo Berikutnya</Label><Input type="date" value={recDue} onChange={(e) => setRecDue(e.target.value)} required /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Kategori</Label><Input value={recCategory} onChange={(e) => setRecCategory(e.target.value)} /></div>
            <div className="space-y-1">
              <Label>Akun</Label>
              <Select value={recAccount || accounts[0]?.id || ''} onChange={(e) => setRecAccount(e.target.value)}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={recIsBill} onChange={(e) => setRecIsBill(e.target.checked)} />
            Tandai sebagai tagihan wajib
          </label>
          <Button type="submit" className="w-full">Simpan Jadwal</Button>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTxId)}
        onClose={() => setDeleteTxId(null)}
        onConfirm={handleDeleteTx}
        title="Hapus Transaksi"
        description="Yakin mau menghapus transaksi ini? Saldo akun akan otomatis disesuaikan."
      />
    </div>
  );
}
