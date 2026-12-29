import React, { useState } from 'react';
import { Target, Wallet } from 'lucide-react';
import { AccountsPage } from '@/pages/AccountsPage';
import { GoalsPage } from '@/pages/GoalsPage';
import { cn } from '@/lib/format';

type WalletTab = 'accounts' | 'savings';

const TABS: Array<{ id: WalletTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'accounts', label: 'Dompet & Akun', icon: Wallet },
  { id: 'savings', label: 'Tabungan', icon: Target },
];

export function WalletPage() {
  const [tab, setTab] = useState<WalletTab>('accounts');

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
        {tab === 'accounts' && <AccountsPage />}
        {tab === 'savings' && <GoalsPage />}
      </div>
    </div>
  );
}
