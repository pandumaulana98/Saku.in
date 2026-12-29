import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatDateLongID } from '@/lib/format';
import { Button, Modal } from '@/components/ui/primitives';

const BASE_NAV = [
  { to: '/', label: 'Beranda', icon: LayoutDashboard },
  { to: '/insight', label: 'Insight', icon: Sparkles },
  { to: '/wallet', label: 'Dompet', icon: Wallet },
  { to: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { to: '/debts', label: 'Utang', icon: CreditCard },
];

export function AppLayout() {
  const { profile, theme, setTheme, signOut } = useAuth();
  const navigate = useNavigate();
  const isAdmin = profile?.role === 'super_admin';
  const [confirmLogout, setConfirmLogout] = useState(false);

  const navItems = isAdmin
    ? [...BASE_NAV, { to: '/admin', label: 'Super Admin', icon: Shield }]
    : BASE_NAV;

  const handleConfirmLogout = async () => {
    setConfirmLogout(false);
    await signOut();
    navigate('/auth');
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-border lg:bg-card">
        <div className="flex h-16 items-center gap-2.5 border-b border-border px-5">
          <img
            src="/logo.png"
            alt="Logo Saku.in"
            className="h-9 w-9 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="text-base font-extrabold tracking-tight leading-none saku-gradient-text">Saku.in</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground truncate">Saku aman, mental aman.</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom sidebar: Pengaturan terpisah di atas Logout */}
        <div className="border-t border-border p-3 space-y-1.5">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              )
            }
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Pengaturan</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <img
              src="/logo.png"
              alt="Logo Saku.in"
              className="h-7 w-7 object-contain"
            />
            <span className="font-extrabold text-sm saku-gradient-text">Saku.in</span>
          </div>
          <p className="hidden text-xs text-muted-foreground lg:block">
            {formatDateLongID()}
          </p>
          <div className="flex items-center gap-1">
            <NavLink
              to="/settings"
              title="Pengaturan"
              className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden"
            >
              <Settings className="h-4 w-4" />
            </NavLink>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center gap-2 rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
              title="Ganti mode tampilan"
              aria-label="Ganti mode tampilan"
            >
              <span className="text-[11px] font-semibold">
                {theme === 'dark' ? 'Dark' : 'Light'}
              </span>
              <span
                className={`relative flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                  theme === 'dark' ? 'bg-primary' : 'bg-muted-foreground/30'
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full bg-white text-slate-900 shadow-sm transition-transform ${
                    theme === 'dark' ? 'translate-x-4' : 'translate-x-0'
                  }`}
                >
                  {theme === 'dark' ? <Moon className="h-2.5 w-2.5 text-primary" /> : <Sun className="h-2.5 w-2.5 text-amber-500" />}
                </span>
              </span>
            </button>
            <button
              onClick={() => setConfirmLogout(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/15 hover:text-destructive lg:hidden"
              title="Keluar"
              aria-label="Keluar"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Mobile Top Navigation Strip (not at bottom, avoids Netlify badge) */}
        <nav className="sticky top-14 z-20 flex items-center gap-1.5 overflow-x-auto border-b border-border bg-card/95 px-3 py-2 backdrop-blur-md lg:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-secondary/60 text-muted-foreground hover:text-foreground'
                  )
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-12 sm:px-6 sm:py-6 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* Konfirmasi Logout */}
      <Modal open={confirmLogout} onClose={() => setConfirmLogout(false)} title="Konfirmasi Keluar">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Yakin mau keluar dari akun <strong className="text-foreground">{profile?.nickname || 'ini'}</strong>? Tenang, semua datamu tetap tersimpan aman.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmLogout(false)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleConfirmLogout}>
              Ya, Keluar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
