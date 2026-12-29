import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, Lock, ShieldCheck, User, Mail } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, CardContent, Input, Label } from '@/components/ui/primitives';

export function AuthPage() {
  const { signInWithNickname, registerWithNickname, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim() || !password) {
      toast.error('Nickname dan password wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await signInWithNickname(nickname, password)
          : await registerWithNickname(nickname, password, recoveryEmail || undefined);

      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(mode === 'login' ? 'Berhasil masuk ke Saku.in!' : 'Akun berhasil dibuat!');
        navigate('/');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <img
            src="/logo.png"
            alt="Logo Saku.in"
            className="mx-auto mb-3 h-24 w-auto object-contain"
          />
          <h1 className="text-3xl font-extrabold tracking-tight saku-gradient-text">Saku.in</h1>
          <p className="mt-1 text-sm text-muted-foreground">Saku aman, mental aman.</p>
        </div>

        {!isConfigured && (
          <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-xs text-warning">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">Konfigurasi Supabase belum diisi</p>
                <p className="text-foreground/80">
                  Isi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di file <code>.env</code> serta secret backend di Netlify Functions agar autentikasi &amp; database aktif.
                </p>
              </div>
            </div>
          </div>
        )}

        <Card className="border-border/80 shadow-xl">
          <CardContent className="p-6">
            <div className="mb-5 grid grid-cols-2 rounded-lg bg-secondary p-1">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`rounded-md py-2 text-sm font-medium transition-colors ${
                  mode === 'login' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`rounded-md py-2 text-sm font-medium transition-colors ${
                  mode === 'register' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Daftar
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="nickname">Username</Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="nickname"
                    placeholder="Masukkan username"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="pl-9"
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    placeholder={mode === 'register' ? 'Minimal 8 karakter' : 'Masukkan password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                  />
                </div>
              </div>

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <Label htmlFor="recoveryEmail">Email Pemulihan (Opsional)</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="recoveryEmail"
                      type="email"
                      placeholder="nama@email.com"
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={submitting || !isConfigured}>
                {submitting ? 'Memproses...' : mode === 'login' ? 'Masuk ke Saku.in' : 'Buat Akun Baru'}
              </Button>
            </form>

            <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              <span>Data terisolasi dengan Row Level Security (RLS)</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
