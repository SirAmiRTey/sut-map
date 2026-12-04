'use client';

import React, { useState } from 'react';
import { Lock, ShieldAlert, User } from 'lucide-react';

export function AdminLoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'خطا در ورود به پنل مدیریت.');
        setLoading(false);
        return;
      }
      window.location.assign('/admin');
    } catch {
      setError('خطای ارتباط با سرور.');
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[#090B12] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#38ECFF]/30 bg-[#111522] p-6 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#FF4D97]/40 bg-[#191F33]">
            <Lock className="h-6 w-6 text-[#FF4D97]" />
          </div>
          <h1 className="text-xl font-bold text-[#F4F6FB]">ورود به میزکار مدیریت نقشه</h1>
          <p className="mt-1 text-xs text-[#94A0BE]">
            نقشه تعاملی دانشگاه صنعتی شریف — بخش مدیران
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-lg border border-[#FF6B6B]/40 bg-[#FF6B6B]/10 px-3 py-2.5 text-xs font-medium text-[#FF6B6B]"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-username" className="mb-1.5 block text-xs font-semibold text-[#C4CEE3]">
              نام کاربری
            </label>
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#090B12] px-3 py-2 focus-within:border-[#00E5FF]">
              <User className="h-4 w-4 text-[#94A0BE]" />
              <input
                id="admin-username"
                name="username"
                type="text"
                dir="ltr"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-transparent text-sm text-[#F4F6FB] focus:outline-none"
                placeholder="admin"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-password" className="mb-1.5 block text-xs font-semibold text-[#C4CEE3]">
              رمز عبور
            </label>
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#090B12] px-3 py-2 focus-within:border-[#00E5FF]">
              <Lock className="h-4 w-4 text-[#94A0BE]" />
              <input
                id="admin-password"
                name="password"
                type="password"
                dir="ltr"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-transparent text-sm text-[#F4F6FB] focus:outline-none"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="hud-focus w-full rounded-lg bg-[#B81259] py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#d11767] disabled:opacity-50"
          >
            {loading ? 'در حال بررسی...' : 'ورود به پنل مدیریت'}
          </button>
        </form>
      </div>
    </main>
  );
}
