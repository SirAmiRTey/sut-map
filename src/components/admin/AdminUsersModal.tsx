'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, X } from 'lucide-react';

interface AdminUserRow {
  id: number;
  username: string;
  role: 'superadmin' | 'editor';
  isActive: boolean;
  lastLoginAt: string | null;
}

interface AdminUsersModalProps {
  open: boolean;
  currentAdminId: number;
  onClose: () => void;
}

export function AdminUsersModal({ open, currentAdminId, onClose }: AdminUsersModalProps) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'editor' | 'superadmin'>('editor');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadUsers = useCallback(async () => {
    const res = await fetch('/api/admin/users');
    if (res.ok) {
      const json = (await res.json()) as { users: AdminUserRow[] };
      setUsers(json.users);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setError(null);
      void loadUsers();
    }
  }, [loadUsers, open]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, role }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'خطا در ساخت حساب مدیر.');
        return;
      }
      setUsername('');
      setPassword('');
      await loadUsers();
    } finally {
      setLoading(false);
    }
  };

  const toggleActive = async (user: AdminUserRow) => {
    setError(null);
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !user.isActive }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'خطا در تغییر وضعیت حساب.');
      return;
    }
    await loadUsers();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="مدیریت همکاران ادمین"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-[#38ECFF]/30 bg-[#111522] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#38ECFF]" />
            <h3 className="text-sm font-bold text-[#F4F6FB]">مدیریت حساب‌های ادمین</h3>
          </div>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#191F33] text-[#C4CEE3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-[#FF6B6B]/40 bg-[#FF6B6B]/10 px-3 py-2 text-xs text-[#FF6B6B]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="mb-4 grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#090B12] p-3 sm:grid-cols-3">
          <input
            type="text"
            dir="ltr"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="username"
            className="font-telemetry rounded-lg border border-white/15 bg-[#111522] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
          />
          <input
            type="password"
            dir="ltr"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="رمز (حداقل ۸)"
            className="rounded-lg border border-white/15 bg-[#111522] px-2.5 py-1.5 text-xs text-[#F4F6FB]"
          />
          <div className="flex gap-1.5">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'editor' | 'superadmin')}
              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#111522] px-2 py-1.5 text-xs text-[#F4F6FB]"
            >
              <option value="editor">ویرایشگر</option>
              <option value="superadmin">مدیر کل</option>
            </select>
            <button
              type="submit"
              disabled={loading}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-[#00E5FF] px-2.5 py-1.5 text-xs font-bold text-[#07090F]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>افزودن</span>
            </button>
          </div>
        </form>

        <ul className="max-h-60 space-y-1.5 overflow-y-auto">
          {users.map((u) => (
            <li
              key={u.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#191F33]/60 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span dir="ltr" className="font-telemetry font-bold text-[#F4F6FB]">
                  {u.username}
                </span>
                <span className="rounded bg-[#07090F] px-1.5 py-0.5 text-[10px] text-[#38ECFF]">
                  {u.role}
                </span>
                {!u.isActive && (
                  <span className="rounded bg-[#FF6B6B]/15 px-1.5 py-0.5 text-[10px] text-[#FF6B6B]">
                    غیرفعال
                  </span>
                )}
              </div>
              {u.id !== currentAdminId && (
                <button
                  type="button"
                  onClick={() => void toggleActive(u)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                    u.isActive
                      ? 'bg-[#FF6B6B]/15 text-[#FF6B6B] hover:bg-[#FF6B6B]/25'
                      : 'bg-[#34E89E]/15 text-[#34E89E] hover:bg-[#34E89E]/25'
                  }`}
                >
                  {u.isActive ? 'غیرفعال‌کردن' : 'فعال‌سازی'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
