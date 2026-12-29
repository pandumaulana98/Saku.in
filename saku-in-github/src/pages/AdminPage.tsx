import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Shield, Users, Bot, FileText, KeyRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateID } from '@/lib/format';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Modal, Skeleton } from '@/components/ui/primitives';

interface AdminUserRow {
  id: string;
  nickname: string;
  role: string;
  status: 'active' | 'suspended';
  ai_monthly_limit: number;
  ai_used_this_month: number;
  created_at: string;
}

interface AdminLogRow {
  id: string;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export function AdminPage() {
  const { session, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<{
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    totalAiCallsThisMonth: number;
    aiConfigured: boolean;
    aiProvider: string;
  } | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [logs, setLogs] = useState<AdminLogRow[]>([]);
  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    try {
      const resp = await fetch('/api/admin-api?action=overview', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await resp.json();
      if (!resp.ok) {
        toast.error(data.error || 'Gagal memuat data admin.');
        return;
      }
      setStats(data.stats);
      setUsers(data.users ?? []);
      setLogs(data.logs ?? []);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    load();
  }, [load]);

  if (profile?.role !== 'super_admin') {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <Shield className="mx-auto mb-3 h-10 w-10 text-destructive" />
          <h2 className="text-lg font-bold">Akses Ditolak</h2>
          <p className="mt-1 text-sm text-muted-foreground">Halaman ini hanya dapat diakses oleh Super Admin terverifikasi.</p>
        </CardContent>
      </Card>
    );
  }

  const toggleStatus = async (u: AdminUserRow) => {
    if (!session?.access_token) return;
    const next = u.status === 'active' ? 'suspended' : 'active';
    const resp = await fetch('/api/admin-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ action: 'set_status', targetUserId: u.id, status: next }),
    });
    const data = await resp.json();
    if (!resp.ok) toast.error(data.error || 'Gagal mengubah status.');
    else {
      toast.success(`Status ${u.nickname} diubah ke ${next}.`);
      await load();
    }
  };

  const handleResetPassword = async () => {
    if (!session?.access_token || !resetTarget) return;
    setResetting(true);
    try {
      const resp = await fetch('/api/admin-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ action: 'reset_password', targetUserId: resetTarget.id }),
      });
      const data = await resp.json();
      if (!resp.ok) toast.error(data.error || 'Gagal mereset password.');
      else {
        toast.success(`Password ${resetTarget.nickname} berhasil direset ke "user123".`);
        setResetTarget(null);
        await load();
      }
    } finally {
      setResetting(false);
    }
  };

  if (loading) return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl flex items-center gap-2"><Shield className="h-6 w-6 text-primary" /> Super Admin Console</h1>
        <p className="text-sm text-muted-foreground">Hanya metadata sistem &amp; audit log. Transaksi pribadi pengguna tetap terisolasi.</p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total Pengguna</p><p className="mt-1 text-2xl font-bold">{stats.totalUsers}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Akun Aktif</p><p className="mt-1 text-2xl font-bold text-success">{stats.activeUsers}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Pemakaian AI (bln ini)</p><p className="mt-1 text-2xl font-bold text-primary">{stats.totalAiCallsThisMonth}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Status LLM</p><p className="mt-1 text-sm font-semibold">{stats.aiConfigured ? `Aktif (${stats.aiProvider})` : 'Rules Engine Only'}</p></CardContent></Card>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-4 w-4" /> User Management</CardTitle></CardHeader>
        <CardContent>
          {users.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Data pengguna belum tersedia. Pastikan endpoint <code>/api/admin-api</code> aktif (deploy via GitHub ke Netlify untuk mengaktifkan Netlify Functions).
            </p>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="space-y-3 sm:hidden">
                {users.map((u) => (
                  <div key={u.id} className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm truncate">{u.nickname}</p>
                      <Badge variant={u.status === 'active' ? 'success' : 'danger'}>{u.status}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <Badge variant="secondary">{u.role}</Badge>
                      <span>{formatDateID(u.created_at)}</span>
                    </div>
                    {u.role !== 'super_admin' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Button size="sm" variant="outline" onClick={() => setResetTarget(u)} className="w-full">
                          <KeyRound className="h-3.5 w-3.5" /> Reset PW
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => toggleStatus(u)} className="w-full">
                          {u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-4">Username</th>
                      <th className="py-2 pr-4">Role</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">Daftar</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-4 font-medium">{u.nickname}</td>
                        <td className="py-2.5 pr-4"><Badge variant="secondary">{u.role}</Badge></td>
                        <td className="py-2.5 pr-4"><Badge variant={u.status === 'active' ? 'success' : 'danger'}>{u.status}</Badge></td>
                        <td className="py-2.5 pr-4 text-xs text-muted-foreground">{formatDateID(u.created_at)}</td>
                        <td className="py-2.5 text-right">
                          {u.role !== 'super_admin' && (
                            <div className="inline-flex items-center gap-1.5">
                              <Button size="sm" variant="outline" onClick={() => setResetTarget(u)}>
                                <KeyRound className="h-3.5 w-3.5" /> Reset PW
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => toggleStatus(u)}>
                                {u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4" /> Audit Logs</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-xs">
          {logs.length === 0 ? (
            <p className="text-muted-foreground">Belum ada aktivitas administratif.</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="flex items-center justify-between border-b border-border py-2 last:border-0">
                <div className="flex items-center gap-2">
                  <Bot className="h-3.5 w-3.5 text-primary" />
                  <span className="font-mono">{l.action}</span>
                </div>
                <span className="text-muted-foreground">{formatDateID(l.created_at)}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Modal open={Boolean(resetTarget)} onClose={() => setResetTarget(null)} title="Reset Password Pengguna">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Yakin mau mereset password akun <strong className="text-foreground">{resetTarget?.nickname}</strong> menjadi <code className="rounded bg-secondary px-1.5 py-0.5 text-foreground font-semibold">user123</code>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetTarget(null)} disabled={resetting}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleResetPassword} disabled={resetting}>
              {resetting ? 'Mereset...' : 'Ya, Reset ke user123'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
