import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowUpRight,
  Plus,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useFinance } from '@/contexts/FinanceContext';
import {
  calculatePeriodTotals,
  filterTransactionsByRange,
  getDateRangeFromPreset,
} from '@/lib/finance-engine';
import { formatDateID, formatDateLongID, formatIDR } from '@/lib/format';
import type { PeriodPreset } from '@/types';
import { Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Skeleton } from '@/components/ui/primitives';

export function DashboardPage() {
  const { profile } = useAuth();
  const {
    loading,
    transactions,
    totalBalance,
    totalDebt,
    dailySafe,
  } = useFinance();

  const [preset, setPreset] = useState<PeriodPreset>('this_month');

  const range = useMemo(() => getDateRangeFromPreset(preset), [preset]);
  const periodTx = useMemo(() => filterTransactionsByRange(transactions, range.start, range.end), [transactions, range]);
  const periodTotals = useMemo(() => calculatePeriodTotals(periodTx), [periodTx]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-60" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Greeting + Clean Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Halo, {profile?.nickname || 'Pengguna'}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{formatDateLongID()}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <div className="grid grid-cols-2 rounded-lg border border-border bg-card p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPreset('this_week')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap ${preset === 'this_week' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              Minggu ini
            </button>
            <button
              type="button"
              onClick={() => setPreset('this_month')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap ${preset === 'this_month' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              Bulan ini
            </button>
          </div>
          <Link to="/transactions" className="w-full sm:w-auto">
            <Button size="sm" className="w-full h-9">
              <Plus className="h-4 w-4" /> Catat
            </Button>
          </Link>
        </div>
      </div>

      {/* 3 Angka Inti */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Saldo</span>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight truncate">{formatIDR(totalBalance)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {totalDebt > 0 ? `Sisa utang ${formatIDR(totalDebt)}` : 'Tidak ada utang aktif'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{preset === 'this_week' ? 'Arus Kas Minggu Ini' : 'Arus Kas Bulan Ini'}</span>
              {periodTotals.cashFlow >= 0 ? (
                <ArrowUpRight className="h-4 w-4 text-success" />
              ) : (
                <ArrowDownRight className="h-4 w-4 text-destructive" />
              )}
            </div>
            <div className="mt-2 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Masuk</span>
                <span className="font-semibold text-success">{formatIDR(periodTotals.income)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Keluar</span>
                <span className="font-semibold text-destructive">{formatIDR(periodTotals.expense)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Batas Aman Harian</span>
              <TrendingUp className="h-4 w-4 text-warning" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-primary truncate">
              {formatIDR(dailySafe.dailySafe)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Sisa {dailySafe.daysRemaining} hari di bulan ini
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Ringkasan CTA ke Modul Insight AI */}
      <Link to="/insight" className="block group">
        <Card className="border-primary/35 bg-primary/5 transition-colors group-hover:border-primary/60">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-primary">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Buka Insight AI</p>
                <p className="truncate text-xs text-muted-foreground">Lihat analisis pengeluaran, pemasukan, tabungan &amp; utang.</p>
              </div>
            </div>
            <Button size="sm" variant="outline" className="shrink-0">Lihat</Button>
          </CardContent>
        </Card>
      </Link>

      {/* Transaksi Terakhir */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle>Transaksi Terakhir</CardTitle>
          <Link to="/transactions" className="text-xs font-medium text-primary hover:underline">
            Lihat semua
          </Link>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="Belum ada transaksi"
              description="Catat pemasukan atau pengeluaran pertamamu di menu Transaksi."
              action={
                <Link to="/transactions">
                  <Button size="sm"><Plus className="h-4 w-4" /> Catat Transaksi Pertama</Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-border">
              {transactions.slice(0, 6).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{tx.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {tx.category_name} · {formatDateID(tx.transaction_date)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-semibold ${
                      tx.type === 'income'
                        ? 'text-success'
                        : tx.type === 'expense'
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                    {formatIDR(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
