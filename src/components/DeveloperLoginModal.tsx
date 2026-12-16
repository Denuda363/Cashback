import React, { useState, useEffect, useRef } from 'react';
import { X, Terminal, Lock, User, Eye, EyeOff, AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { DeveloperConfig } from '../types/cashback';
import {
  clearAuthFailures,
  getAuthRateLimitState,
  isDeveloperPasswordConfigured,
  isLegacyDefaultPinOrPass,
  recordAuthFailure,
  verifyDeveloperLoginAsync,
} from '../utils/storage';

interface DeveloperLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  developerConfig: DeveloperConfig;
  canQuickAccessDeveloper?: boolean;
  onSetupInitialPassword?: (username: string, newPassword: string) => Promise<void>;
  onSuccessLogin: (verifiedPassword?: string) => void;
}

export const DeveloperLoginModal: React.FC<DeveloperLoginModalProps> = ({
  isOpen,
  onClose,
  developerConfig,
  canQuickAccessDeveloper = false,
  onSetupInitialPassword,
  onSuccessLogin,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockRemainingSec, setLockRemainingSec] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const userInputRef = useRef<HTMLInputElement>(null);

  const needsInitialPasswordSetup = !isDeveloperPasswordConfigured(developerConfig);

  useEffect(() => {
    if (!isOpen) return;
    setUsername(needsInitialPasswordSetup ? developerConfig.username || 'Denuda' : '');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setIsSubmitting(false);
    const currentLimit = getAuthRateLimitState('developer_login');
    setLockRemainingSec(currentLimit.remainingSeconds);
    setErrorMsg(
      currentLimit.isLocked
        ? `Terlalu banyak percobaan login gagal. Coba lagi dalam ${currentLimit.remainingSeconds} detik.`
        : null
    );
    setTimeout(() => {
      userInputRef.current?.focus();
    }, 60);
  }, [isOpen, needsInitialPasswordSetup, developerConfig.username]);

  useEffect(() => {
    if (!isOpen || lockRemainingSec <= 0) return;
    const timer = window.setInterval(() => {
      const state = getAuthRateLimitState('developer_login');
      setLockRemainingSec(state.remainingSeconds);
      if (!state.isLocked) {
        setErrorMsg(null);
      } else {
        setErrorMsg(
          `Terlalu banyak percobaan login gagal. Coba lagi dalam ${state.remainingSeconds} detik.`
        );
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, lockRemainingSec]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (needsInitialPasswordSetup) {
      if (!canQuickAccessDeveloper || !onSetupInitialPassword) {
        setErrorMsg(
          'Password Developer belum diatur. Hanya akun Google pemilik/developer terverifikasi yang dapat menetapkan password awal.'
        );
        return;
      }
      const cleanUser = username.trim() || developerConfig.username || 'Denuda';
      const cleanPass = password.trim();
      if (cleanUser.length < 3) {
        setErrorMsg('Username Developer minimal 3 karakter.');
        return;
      }
      if (cleanPass.length < 10) {
        setErrorMsg('Password Developer baru minimal 10 karakter kombinasi huruf/angka/simbol.');
        return;
      }
      if (isLegacyDefaultPinOrPass(cleanPass)) {
        setErrorMsg('Password baru tidak boleh menggunakan kombinasi bawaan lama.');
        return;
      }
      if (cleanPass !== confirmPassword.trim()) {
        setErrorMsg('Konfirmasi password tidak cocok.');
        return;
      }
      setIsSubmitting(true);
      try {
        await onSetupInitialPassword(cleanUser, cleanPass);
        clearAuthFailures('developer_login');
        onSuccessLogin(cleanPass);
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan password Developer.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const limitState = getAuthRateLimitState('developer_login');
    if (limitState.isLocked) {
      setLockRemainingSec(limitState.remainingSeconds);
      setErrorMsg(
        `Terlalu banyak percobaan gagal. Tunggu ${limitState.remainingSeconds} detik sebelum mencoba lagi.`
      );
      return;
    }

    if (!username.trim() || !password.trim()) {
      setErrorMsg('Masukkan Username dan Password Developer terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await verifyDeveloperLoginAsync(username, password, developerConfig);
      if (ok) {
        const verifiedPass = password.trim();
        clearAuthFailures('developer_login');
        setLockRemainingSec(0);
        setUsername('');
        setPassword('');
        setErrorMsg(null);
        onSuccessLogin(verifiedPass);
        onClose();
      } else {
        const nextLimit = recordAuthFailure('developer_login');
        setLockRemainingSec(nextLimit.remainingSeconds);
        if (nextLimit.isLocked) {
          setErrorMsg(
            `Kredensial salah berulang kali. Login dikunci sementara selama ${nextLimit.remainingSeconds} detik.`
          );
        } else {
          const left = Math.max(0, 5 - (nextLimit.failedCount % 5));
          setErrorMsg(`Username atau Password Developer tidak valid. Sisa percobaan: ${left}x.`);
        }
        setPassword('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-80 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dev-login-title"
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Terminal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="dev-login-title" className="text-sm font-bold leading-tight truncate">
                {needsInitialPasswordSetup ? 'Atur Password Developer Baru' : 'Login Mode Developer'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {needsInitialPasswordSetup
                  ? 'Pengamanan kredensial pertama kali (terenkripsi)'
                  : 'Kontrol fitur aplikasi & paket aktivasi'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            aria-label="Tutup login developer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            {needsInitialPasswordSetup ? (
              <>
                Password default lama telah dinonaktifkan demi keamanan. Silakan tentukan <strong>password Developer baru (min. 10 karakter)</strong> yang akan disimpan sebagai hash terenkripsi.
              </>
            ) : (
              <>
                Masuk dengan kredensial <strong>Developer</strong> untuk membuka Console Developer, audit keamanan, kontrol fitur, dan paket lisensi.
              </>
            )}
          </p>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="dev-username-input"
              className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Username Developer
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="dev-username-input"
                ref={userInputRef}
                type="text"
                autoComplete="username"
                disabled={lockRemainingSec > 0 || isSubmitting}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errorMsg && lockRemainingSec <= 0) setErrorMsg(null);
                }}
                placeholder="Masukkan username..."
                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 disabled:opacity-60 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="dev-password-input"
              className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              {needsInitialPasswordSetup ? 'Password Developer Baru (Min. 10 Karakter)' : 'Password Developer'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="dev-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete={needsInitialPasswordSetup ? 'new-password' : 'current-password'}
                disabled={lockRemainingSec > 0 || isSubmitting}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg && lockRemainingSec <= 0) setErrorMsg(null);
                }}
                placeholder={needsInitialPasswordSetup ? 'Minimal 10 karakter acak...' : 'Masukkan password...'}
                className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold tracking-wider text-slate-900 disabled:opacity-60 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsInitialPasswordSetup && (
            <div>
              <label
                htmlFor="dev-confirm-password-input"
                className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Konfirmasi Password Baru
              </label>
              <input
                id="dev-confirm-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                disabled={isSubmitting}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Ulangi password baru..."
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold tracking-wider text-slate-900 disabled:opacity-60 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>
          )}

          {!needsInitialPasswordSetup && canQuickAccessDeveloper && (
            <button
              type="button"
              onClick={() => {
                clearAuthFailures('developer_login');
                onSuccessLogin();
                onClose();
              }}
              className="w-full px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Masuk Langsung (Akun Google Pemilik Terverifikasi)</span>
            </button>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={lockRemainingSec > 0 || isSubmitting}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 shadow-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span>
                {isSubmitting
                  ? 'Memproses...'
                  : lockRemainingSec > 0
                    ? `Tunggu ${lockRemainingSec}s`
                    : needsInitialPasswordSetup
                      ? 'Simpan & Masuk'
                      : 'Masuk Developer'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
