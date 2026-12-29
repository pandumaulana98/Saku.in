import React, { useState } from 'react';
import { Calendar, CreditCard } from 'lucide-react';
import { DebtsPage } from '@/pages/DebtsPage';
import { CalendarPage } from '@/pages/CalendarPage';
import { cn } from '@/lib/format';

type PlanTab = 'debts' | 'calendar';

const TABS: Array<{ id: PlanTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'debts', label: 'Utang', icon: CreditCard },
  { id: 'calendar', label: 'Kalender', icon: Calendar },
];

export function PlanPage() {
  const [tab, setTab] = useState<PlanTab>('debts');

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 rounded-xl border border-border bg-card p-1.5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div>
        {tab === 'debts' && <DebtsPage />}
        {tab === 'calendar' && <CalendarPage />}
      </div>
    </div>
  );
}
