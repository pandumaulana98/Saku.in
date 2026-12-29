import React, { useState } from 'react';
import { toast } from 'sonner';
import { Settings } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import type { AIStrictness, ThemeMode } from '@/types';
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select } from '@/components/ui/primitives';

export function SettingsPage() {
  const { profile, preferences, theme, setTheme, updatePreferences } = useAuth();
  const [aiStrictness, setAiStrictness] = useState<AIStrictness>(preferences?.ai_strictness ?? 'firm');
  const [timezone, setTimezone] = useState(preferences?.timezone ?? 'Asia/Jakarta');
  const [notifyBudget, setNotifyBudget] = useState(preferences?.notify_budget ?? true);
  const [notifyBills, setNotifyBills] = useState(preferences?.notify_bills ?? true);
  const [notifyGoals, setNotifyGoals] = useState(preferences?.notify_goals ?? true);
  const [newPassword, setNewPassword] = useState('');

  const handleSavePrefs = async () => {
    const res = await updatePreferences({
      ai_strictness: aiStrictness,
      timezone,
      notify_budget: notifyBudget,
      notify_bills: notifyBills,
      notify_goals: notifyGoals,
    });
    if (res.error) toast.error(res.error);
    else toast.success('Preferensi tersimpan di database.');
  };

  const handleChangePassword = async () => {
    if (!supabase) return;
    if (newPassword.length < 8) {
      toast.error('Password baru minimal 8 karakter.');
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) toast.error(error.message);
    else {
      toast.success('Password berhasil diperbarui.');
      setNewPassword('');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl flex items-center gap-2"><Settings className="h-5 w-5 text-primary" /> Pengaturan</h1>
        <p className="text-sm text-muted-foreground">Preferensi tersimpan di database dan sinkron antar perangkat.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Profil Akun</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label>Username</Label><Input value={profile?.nickname ?? ''} disabled /></div>
          <div className="space-y-1"><Label>Email Pemulihan</Label><Input value={profile?.recovery_email ?? 'Belum diisi'} disabled /></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Tampilan, AI &amp; Notifikasi</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Tema</Label>
              <Select value={theme} onChange={(e) => setTheme(e.target.value as ThemeMode)}>
                <option value="dark">Dark (Default)</option>
                <option value="light">Light</option>
                <option value="system">System</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Zona Waktu</Label>
              <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
              </Select>
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={notifyBudget} onChange={(e) => setNotifyBudget(e.target.checked)} /> Peringatan budget hampir habis / terlampaui</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={notifyBills} onChange={(e) => setNotifyBills(e.target.checked)} /> Pengingat tagihan &amp; cicilan</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={notifyGoals} onChange={(e) => setNotifyGoals(e.target.checked)} /> Peringatan target tertinggal</label>
          </div>
          <Button onClick={handleSavePrefs}>Simpan Preferensi</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Ubah Password</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Input type="password" placeholder="Password baru (min. 8 karakter)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <Button variant="outline" onClick={handleChangePassword} className="shrink-0">Update Password</Button>
        </CardContent>
      </Card>
    </div>
  );
}
