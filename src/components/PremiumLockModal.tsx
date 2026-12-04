import React, { useState, useEffect } from 'react';
import {
  X,
  Crown,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Copy,
  Check,
  Trash2,
} from 'lucide-react';
import { DeveloperConfig, RedeemedLicense } from '../types/cashback';
import { FEATURE_BY_ID } from '../data/featureRegistry';
import { formatRupiah } from '../utils/cashbackCalculator';
import { redeemActivationCode } from '../utils/storage';

interface PremiumLockModalProps {
  isOpen: boolean;
  onClose: () => void;
  lockedFeatureId?: string | null;
  developerConfig: DeveloperConfig;
  activeLicense: RedeemedLicense | null;
  onActivateLicense: (license: RedeemedLicense) => void;
  onDeactivateLicense: () => void;
}

export const PremiumLockModal: React.FC<PremiumLockModalProps> = ({
  isOpen,
  onClose,
  lockedFeatureId,
  developerConfig,
  activeLicense,
  onActivateLicense,
  onDeactivateLicense,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCodeInput('');
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen, lockedFeatureId]);

  if (!isOpen) return null;

  const targetFeature = lockedFeatureId ? FEATURE_BY_ID[lockedFeatureId] : undefined;
  const activePackages = developerConfig.packages.filter((p) => p.isActive);
  const matchingPackages = targetFeature
    ? activePackages.filter((p) => p.unlockAllPremium || p.featureIds.includes(targetFeature.id))
    : activePackages;
  const displayPackages = matchingPackages.length > 0 ? matchingPackages : activePackages;

  const handleActivateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = redeemActivationCode(codeInput, developerConfig);
    if (res.success === false) {
      setErrorMsg(res.error);
      return;
    }

    onActivateLicense(res.license);
    setSuccessMsg(`Paket "${res.license.packageName}" berhasil diaktifkan! Fitur premium kini terbuka.`);
    setCodeInput('');
  };

  const cleanWaDigits = (developerConfig.developerWhatsapp || '').replace(/\D/g, '');
  const formattedWa = cleanWaDigits.startsWith('0')
    ? '62' + cleanWaDigits.slice(1)
    : cleanWaDigits;

  const handleOpenWhatsAppOrder = (pkgName?: string) => {
    if (!formattedWa) return;
    const text = encodeURIComponent(
      `Halo Developer ${developerConfig.developerName},\nSaya ingin membeli ${
        pkgName ? `paket aktivasi "${pkgName}"` : 'paket aktivasi Premium'
      } untuk membuka fitur${targetFeature ? ` "${targetFeature.name}"` : ' premium'} di aplikasi CashbackPro.`
    );
    const link = document.createElement('a');
    link.href = `https://wa.me/${formattedWa}?text=${text}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyWa = async () => {
    if (!developerConfig.developerWhatsapp) return;
    try {
      await navigator.clipboard.writeText(developerConfig.developerWhatsapp);
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-80 overflow-y-auto bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="premium-lock-title"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="premium-lock-title" className="text-sm sm:text-base font-bold leading-tight truncate">
                {targetFeature ? 'Fitur Premium Terkunci' : 'Aktivasi Paket Premium'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {targetFeature
                  ? targetFeature.name
                  : 'Masukkan kode lisensi resmi dari Developer'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            aria-label="Tutup jendela aktivasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs text-slate-700">
          {/* Locked Feature Notice */}
          {targetFeature && (
            <div className="p-3.5 rounded-xl bg-amber-50/75 border border-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 text-amber-900 font-bold text-xs">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{targetFeature.name}</span>
              </div>
              <p className="text-[11.5px] text-amber-900/90 leading-relaxed">
                {targetFeature.description} Fitur ini ditetapkan sebagai <strong>Fitur Premium</strong> oleh Developer. Beli paket aktivasi dari{' '}
                <strong>{developerConfig.developerName}</strong> untuk membukanya.
              </p>
            </div>
          )}

          {/* Currently Active License */}
          {activeLicense && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">Lisensi Aktif: {activeLicense.packageName}</span>
                </div>
                <div className="text-[11px] text-emerald-800 font-mono tabular-nums mt-0.5">
                  Kode: {activeLicense.code}
                  {activeLicense.expiresAt
                    ? ` · Berlaku s/d ${new Date(activeLicense.expiresAt).toLocaleDateString('id-ID')}`
                    : ' · Aktif Selamanya'}
                </div>
              </div>
              <button
                type="button"
                onClick={onDeactivateLicense}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold flex items-center gap-1 shrink-0 transition-colors"
                title="Lepas kode lisensi di perangkat ini"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Lepas</span>
              </button>
            </div>
          )}

          {/* Activation Code Input Form */}
          <form onSubmit={handleActivateSubmit} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div>
              <label
                htmlFor="license-code-input"
                className="block text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-1.5"
              >
                Masukkan Kode Paket Aktivasi
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="license-code-input"
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.toUpperCase());
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Contoh: DENUDA-PRO-2026"
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold tracking-wider uppercase text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Aktifkan Paket</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 text-[11.5px] font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-[11.5px] font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}
          </form>

          {/* Available Activation Packages List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Daftar Paket Aktivasi Resmi
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {displayPackages.length} Paket Tersedia
              </span>
            </div>

            {displayPackages.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-center text-slate-500">
                Belum ada paket aktivasi aktif yang diterbitkan oleh Developer. Silakan hubungi{' '}
                <strong>{developerConfig.developerName}</strong> secara langsung.
              </div>
            ) : (
              <div className="space-y-2">
                {displayPackages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">{pkg.name}</span>
                        <span className="text-[11px] text-slate-400">&middot;</span>
                        <span className="text-[11px] font-medium text-emerald-700">
                          {pkg.unlockAllPremium
                            ? 'Buka Semua Fitur Premium'
                            : `${pkg.featureIds.length} Fitur Pilihan`}
                        </span>
                      </div>
                      {pkg.description && (
                        <p className="text-[11px] text-slate-500 leading-snug">{pkg.description}</p>
                      )}
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Masa aktif:{' '}
                        <strong className="text-slate-700">
                          {pkg.durationDays ? `${pkg.durationDays} Hari` : 'Selamanya (Lifetime)'}
                        </strong>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="text-sm font-extrabold text-slate-900 font-mono tabular-nums">
                        {formatRupiah(pkg.price)}
                      </div>
                      {formattedWa && (
                        <button
                          type="button"
                          onClick={() => handleOpenWhatsAppOrder(pkg.name)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Pesan Paket</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Developer Contact Info */}
          <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white">
                  Hubungi Developer: {developerConfig.developerName}
                </div>
                <div className="text-[11px] text-slate-300">{developerConfig.developerTitle}</div>
              </div>
              {developerConfig.developerWhatsapp && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyWa}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-mono flex items-center gap-1 transition-colors"
                    title="Salin nomor WhatsApp Developer"
                  >
                    {copiedWa ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{developerConfig.developerWhatsapp}</span>
                  </button>
                  {formattedWa && (
                    <button
                      type="button"
                      onClick={() => handleOpenWhatsAppOrder()}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Chat WA</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {developerConfig.purchaseInstructions}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
