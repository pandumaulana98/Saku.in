import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ChevronRight, Compass, Settings, Shield, Wallet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/primitives';

const ITEMS = [
  { to: '/accounts', title: 'Akun & Wallet', desc: 'Rekening bank, e-wallet, cash & transfer antar akun.', icon: Wallet, color: 'text-primary' },
  { to: '/modes', title: 'Mode Keuangan', desc: 'Atur strategi hemat, bebas utang, atau mode survival.', icon: Compass, color: 'text-success' },
  { to: '/reports', title: 'Laporan & Simulasi', desc: 'Skor kesehatan, grafik kategori, simulasi & CSV.', icon: BarChart3, color: 'text-warning' },
  { to: '/settings', title: 'Pengaturan', desc: 'Tema gelap/terang, zona waktu & password.', icon: Settings, color: 'text-muted-foreground' },
];

export function MorePage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'super_admin';

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Menu Lainnya</h1>
        <p className="mt-1 text-sm text-muted-foreground">Fitur tambahan untuk mengelola keuanganmu.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.to} to={item.to} className="group block">
              <Card className="h-full transition-colors group-hover:border-primary/50">
                <CardContent className="flex items-center justify-between gap-4 p-5">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
                      <Icon className={`h-5 w-5 ${item.color}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm leading-tight">{item.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </CardContent>
              </Card>
            </Link>
          );
        })}

        {isAdmin && (
          <Link to="/admin" className="group block sm:col-span-2">
            <Card className="border-primary/40 bg-primary/5 transition-colors group-hover:border-primary">
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Shield className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm leading-tight">Super Admin Console</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Statistik user, status akun, limit AI &amp; audit logs.</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-primary" />
              </CardContent>
            </Card>
          </Link>
        )}
      </div>
    </div>
  );
}
