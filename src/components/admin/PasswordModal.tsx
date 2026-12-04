'use client';

import React, { useState } from 'react';
import { KeyRound, X } from 'lucide-react';

interface PasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export function PasswordModal({ open, onClose }: PasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (newPassword.length < 8) {
      setError('رمز عبور جدید باید حداقل ۸ کاراکتر باشد.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('رمز عبور جدید و تکرار آن یکسان نیستند.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'خطا در تغییر رمز عبور.');
        return;
      }
      setSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 900);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="تغییر رمز عبور"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#38ECFF]/30 bg-[#111522] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#38ECFF]" />
            <h2 className="text-base font-bold text-[#F4F6FB]">تغییر رمز عبور</h2>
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
        {success && (
          <div className="mb-3 rounded-lg border border-[#34E89E]/40 bg-[#34E89E]/10 px-3 py-2 text-xs text-[#34E89E]">
            رمز عبور با موفقیت تغییر کرد.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="pw-current" className="mb-1 block text-xs text-[#C4CEE3]">
              رمز عبور فعلی
            </label>
            <input
              id="pw-current"
              type="password"
              dir="ltr"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#090B12] px-3 py-2 text-sm text-[#F4F6FB]"
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="mb-1 block text-xs text-[#C4CEE3]">
              رمز عبور جدید (حداقل ۸ کاراکتر)
            </label>
            <input
              id="pw-new"
              type="password"
              dir="ltr"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#090B12] px-3 py-2 text-sm text-[#F4F6FB]"
            />
          </div>
          <div>
            <label htmlFor="pw-confirm" className="mb-1 block text-xs text-[#C4CEE3]">
              تکرار رمز عبور جدید
            </label>
            <input
              id="pw-confirm"
              type="password"
              dir="ltr"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#090B12] px-3 py-2 text-sm text-[#F4F6FB]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#191F33] px-3.5 py-2 text-xs text-[#C4CEE3]"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-[#B81259] px-4 py-2 text-xs font-bold text-white hover:bg-[#d11767]"
            >
              {loading ? 'در حال ثبت...' : 'ثبت رمز جدید'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
