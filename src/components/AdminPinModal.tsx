import React, { useState, useEffect, useRef } from 'react';
import { X, Lock, ShieldCheck, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { CashbackSettings } from '../types/cashback';
import {
  clearAuthFailures,
  getAuthRateLimitState,
  isLegacyDefaultPinOrPass,
  recordAuthFailure,
  resolveAdminPinLevelAsync,
} from '../utils/storage';

interface AdminPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: CashbackSettings;
  onSetupInitialPin?: (newPin: string) => Promise<void>;
  onSuccessUnlock: (level: 'admin' | 'superuser', verifiedPin?: string) => void;
}

export const AdminPinModal: React.FC<AdminPinModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSetupInitialPin,
  onSuccessUnlock,
}) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockRemainingSec, setLockRemainingSec] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const hasSuperUserPinConfigured = Boolean(
    settings.superUserPinHash && settings.superUserPinSalt
  );
  const hasValidConfiguredPin = Boolean(
    (settings.adminPinHash && settings.adminPinSalt) ||
      hasSuperUserPinConfigured ||
      (settings.adminPin &&
        settings.adminPin.trim().length >= 4 &&
        !isLegacyDefaultPinOrPass(settings.adminPin))
  );
  const isFirstRunSetup = !hasValidConfiguredPin && Boolean(onSetupInitialPin);

  useEffect(() => {
    if (!isOpen) return;
    setPin('');
    setConfirmPin('');
    setShowPin(false);
    setIsVerifying(false);
    const currentLimit = getAuthRateLimitState('admin_pin');
    setLockRemainingSec(currentLimit.remainingSeconds);
    setErrorMsg(
      currentLimit.isLocked
        ? `Terlalu banyak percobaan gagal. Coba lagi dalam ${currentLimit.remainingSeconds} detik.`
        : null
    );
    setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || lockRemainingSec <= 0) return;
    const timer = window.setInterval(() => {
      const state = getAuthRateLimitState('admin_pin');
      setLockRemainingSec(state.remainingSeconds);
      if (!state.isLocked) {
        setErrorMsg(null);
      } else {
        setErrorMsg(
          `Terlalu banyak percobaan gagal. Coba lagi dalam ${state.remainingSeconds} detik.`
        );
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, lockRemainingSec]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;

    if (isFirstRunSetup && onSetupInitialPin) {
      const cleanPin = pin.trim();
      if (cleanPin.length < 6) {
        setErrorMsg('Buat PIN Admin minimal 6 karakter atau digit angka agar aman.');
        return;
      }
      if (isLegacyDefaultPinOrPass(cleanPin)) {
        setErrorMsg('Jangan gunakan kombinasi PIN bawaan lama.');
        return;
      }
      if (cleanPin !== confirmPin.trim()) {
        setErrorMsg('Konfirmasi PIN Admin tidak cocok.');
        return;
      }
      setIsVerifying(true);
      try {
        await onSetupInitialPin(cleanPin);
        clearAuthFailures('admin_pin');
        onSuccessUnlock('admin');
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan PIN Admin.');
      } finally {
        setIsVerifying(false);
      }
      return;
    }

    const limitState = getAuthRateLimitState('admin_pin');
    if (limitState.isLocked) {
      setLockRemainingSec(limitState.remainingSeconds);
      setErrorMsg(
        `Terlalu banyak percobaan gagal. Tunggu ${limitState.remainingSeconds} detik sebelum mencoba lagi.`
      );
      return;
    }

    if (!pin.trim()) {
      setErrorMsg('Masukkan PIN Admin terlebih dahulu.');
      return;
    }

    setIsVerifying(true);
    try {
      const level = await resolveAdminPinLevelAsync(pin, settings);
      if (level !== 'invalid') {
        const verifiedInput = pin.trim();
        clearAuthFailures('admin_pin');
        setLockRemainingSec(0);
        setPin('');
        setErrorMsg(null);
        onSuccessUnlock(level, verifiedInput);
        onClose();
      } else {
        const nextLimit = recordAuthFailure('admin_pin');
        setLockRemainingSec(nextLimit.remainingSeconds);
        if (nextLimit.isLocked) {
          setErrorMsg(
            `PIN salah berulang kali. Input dikunci sementara selama ${nextLimit.remainingSeconds} detik.`
          );
        } else {
          const left = Math.max(0, 5 - (nextLimit.failedCount % 5));
          setErrorMsg(`PIN tidak valid. Sisa percobaan sebelum jeda: ${left}x.`);
        }
        setPin('');
        inputRef.current?.focus();
      }
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-70 overflow-y-auto bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full overflow-hidden animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-label={isFirstRunSetup ? 'Atur PIN Admin Baru' : 'Masuk Mode Admin'}
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold leading-tight">
                {isFirstRunSetup ? 'Atur PIN Mode Admin Baru' : 'Masuk ke Mode Admin'}
              </h2>
              <p className="text-[11px] text-slate-300">
                {isFirstRunSetup
                  ? 'PIN akan di-hash terenkripsi sebelum disimpan'
                  : 'Verifikasi PIN Admin atau PIN Super User'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            {isFirstRunSetup ? (
              <>
                Belum ada PIN Admin terenkripsi yang aktif. Tetapkan <strong>PIN Admin baru (min. 6 digit)</strong> untuk mengamankan Mode Admin dari akses tidak sah.
              </>
            ) : (
              <>
                Masukkan <strong>PIN Admin</strong>{hasSuperUserPinConfigured ? <> atau <strong>PIN Super User</strong></> : null} untuk membuka akses penuh ke Dashboard, Master Konsumen, Rekap Faktur, Pengaturan, dan Persetujuan Pembatalan.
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
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {isFirstRunSetup
                ? 'PIN Admin Baru (Min. 6 Digit)'
                : hasSuperUserPinConfigured
                  ? 'PIN Admin / PIN Super User'
                  : 'PIN Keamanan Admin'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="off"
                disabled={lockRemainingSec > 0 || isVerifying}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  if (errorMsg && lockRemainingSec <= 0) setErrorMsg(null);
                }}
                placeholder={isFirstRunSetup ? 'Contoh: 849201' : 'Masukkan PIN rahasia...'}
                className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold tracking-widest disabled:opacity-60 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isFirstRunSetup && (
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Konfirmasi PIN Admin Baru
              </label>
              <input
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="off"
                disabled={isVerifying}
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Ulangi PIN baru..."
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold tracking-widest disabled:opacity-60 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={lockRemainingSec > 0 || isVerifying}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 shadow-xs transition-colors flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isVerifying
                  ? 'Memeriksa...'
                  : lockRemainingSec > 0
                    ? `Tunggu ${lockRemainingSec}s`
                    : isFirstRunSetup
                      ? 'Simpan & Masuk Admin'
                      : 'Buka Mode Admin'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
