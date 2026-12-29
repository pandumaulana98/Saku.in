import React, { useMemo } from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';
import { useFinance } from '@/contexts/FinanceContext';
import { formatDateID, formatIDR } from '@/lib/format';
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState } from '@/components/ui/primitives';

interface AgendaItem {
  id: string;
  date: string;
  title: string;
  amount: number;
  kind: 'bill' | 'income' | 'debt' | 'goal';
}

export function CalendarPage() {
  const { recurring, debts, goals } = useFinance();

  const agenda = useMemo(() => {
    const items: AgendaItem[] = [];
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    for (const r of recurring) {
      if (!r.is_active) continue;
      items.push({
        id: `rec-${r.id}`,
        date: r.next_due_date,
        title: r.name,
        amount: r.amount,
        kind: r.type === 'income' ? 'income' : 'bill',
      });
    }
    for (const d of debts) {
      if (d.remaining_amount <= 0) continue;
      // If due_day already passed this month, show next month's occurrence
      let year = now.getFullYear();
      let month = now.getMonth(); // 0-indexed
      if (d.due_day < now.getDate()) {
        month += 1;
        if (month > 11) {
          month = 0;
          year += 1;
        }
      }
      const lastDay = new Date(year, month + 1, 0).getDate();
      const day = String(Math.min(lastDay, Math.max(1, d.due_day))).padStart(2, '0');
      const ymNext = `${year}-${String(month + 1).padStart(2, '0')}`;
      items.push({
        id: `debt-${d.id}`,
        date: `${ymNext}-${day}`,
        title: `Cicilan: ${d.creditor_name}`,
        amount: d.monthly_installment,
        kind: 'debt',
      });
    }
    for (const g of goals) {
      if (!g.deadline) continue;
      items.push({
        id: `goal-${g.id}`,
        date: g.deadline,
        title: `Deadline Target: ${g.name}`,
        amount: Math.max(0, Number(g.target_amount) - Number(g.current_amount)),
        kind: 'goal',
      });
    }
    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [recurring, debts, goals]);

  const badgeMap = {
    income: { variant: 'success' as const, label: 'Pemasukan' },
    bill: { variant: 'warning' as const, label: 'Tagihan' },
    debt: { variant: 'danger' as const, label: 'Cicilan' },
    goal: { variant: 'default' as const, label: 'Target' },
  };

  return (
    <div className="space-y-4">
      {agenda.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon className="h-6 w-6" />}
          title="Belum ada agenda keuangan"
          description="Tambahkan transaksi berulang, utang, atau target berdeadline agar tampil otomatis di kalender ini."
        />
      ) : (
        <Card>
          <CardHeader><CardTitle>Agenda Mendatang ({agenda.length})</CardTitle></CardHeader>
          <CardContent className="divide-y divide-border">
            {agenda.map((item) => {
              const meta = badgeMap[item.kind];
              return (
                <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{item.title}</p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatDateID(item.date)}</span>
                      <Badge variant={meta.variant} className="text-[10px] py-0">{meta.label}</Badge>
                    </div>
                  </div>
                  <span className="font-semibold text-sm shrink-0">{formatIDR(item.amount)}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
