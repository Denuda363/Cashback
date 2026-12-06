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
  ShoppingBag,
  Clock,
  Smartphone,
  Send,
  RefreshCw,
} from 'lucide-react';
import {
  ActivationPackage,
  DeveloperConfig,
  PackagePurchaseRequest,
  RedeemedLicense,
} from '../types/cashback';
import { FEATURE_BY_ID } from '../data/featureRegistry';
import { formatRupiah } from '../utils/cashbackCalculator';

interface PremiumLockModalProps {
  isOpen: boolean;
  onClose: () => void;
  lockedFeatureId?: string | null;
  developerConfig: DeveloperConfig;
  activeLicense: RedeemedLicense | null;
  currentDeviceId: string;
  currentDeviceLabel: string;
  purchaseRequests: PackagePurchaseRequest[];
  onSubmitPurchaseRequest: (
    pkg: ActivationPackage,
    buyer: { buyerName: string; buyerWhatsapp: string; buyerNote?: string }
  ) => Promise<void>;
  onRedeemCode: (
    code: string
  ) => Promise<{ success: true; license: RedeemedLicense } | { success: false; error: string }>;
  onDeactivateLicense: () => void;
}

export const PremiumLockModal: React.FC<PremiumLockModalProps> = ({
  isOpen,
  onClose,
  lockedFeatureId,
  developerConfig,
  activeLicense,
  currentDeviceId,
  currentDeviceLabel,
  purchaseRequests,
  onSubmitPurchaseRequest,
  onRedeemCode,
  onDeactivateLicense,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [claimingRequestId, setClaimingRequestId] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  // Inline Purchase Request Form State
  const [orderingPkgId, setOrderingPkgId] = useState<string | null>(null);
  const [buyerName, setBuyerName] = useState('');
  const [buyerWhatsapp, setBuyerWhatsapp] = useState('');
  const [buyerNote, setBuyerNote] = useState('');
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderSuccess, setOrderSuccess] = useState<string | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCodeInput('');
      setErrorMsg(null);
      setSuccessMsg(null);
      setOrderingPkgId(null);
      setOrderError(null);
      setOrderSuccess(null);
    }
  }, [isOpen, lockedFeatureId]);

  if (!isOpen) return null;

  const targetFeature = lockedFeatureId ? FEATURE_BY_ID[lockedFeatureId] : undefined;
  const activePackages = developerConfig.packages.filter((p) => p.isActive);
  const matchingPackages = targetFeature
    ? activePackages.filter((p) => p.unlockAllPremium || p.featureIds.includes(targetFeature.id))
    : activePackages;
  const displayPackages = matchingPackages.length > 0 ? matchingPackages : activePackages;

  const myRequests = purchaseRequests.filter(
    (r) =>
      r.deviceId === currentDeviceId ||
      r.status === 'approved' ||
      (r.status === 'claimed' && activeLicense?.purchaseRequestId === r.id)
  );

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmed = codeInput.trim().toUpperCase();
    if (!trimmed) {
      setErrorMsg('Masukkan kode aktivasi terlebih dahulu.');
      return;
    }

    setIsRedeeming(true);
    try {
      const res = await onRedeemCode(trimmed);
      if (res.success === false) {
        setErrorMsg(res.error);
        return;
      }
      setSuccessMsg(
        `Paket "${res.license.packageName}" berhasil diklaim & aktif di seluruh perangkat aplikasi! Kode hanya berlaku 1 kali klaim.`
      );
      setCodeInput('');
    } finally {
      setIsRedeeming(false);
    }
  };

  const handleClaimApprovedRequest = async (req: PackagePurchaseRequest) => {
    if (!req.issuedCode) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setClaimingRequestId(req.id);
    try {
      const res = await onRedeemCode(req.issuedCode);
      if (res.success === false) {
        setErrorMsg(res.error);
        return;
      }
      setSuccessMsg(
        `Kode ${req.issuedCode} berhasil diklaim! Paket "${res.license.packageName}" kini aktif di semua perangkat aplikasi.`
      );
    } finally {
      setClaimingRequestId(null);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent, pkg: ActivationPackage) => {
    e.preventDefault();
    setOrderError(null);
    setOrderSuccess(null);

    if (!buyerName.trim()) {
      setOrderError('Masukkan nama pemesan / nama toko.');
      return;
    }
    if (!buyerWhatsapp.trim()) {
      setOrderError('Masukkan nomor WhatsApp aktif Anda.');
      return;
    }

    setIsSubmittingOrder(true);
    try {
      await onSubmitPurchaseRequest(pkg, {
        buyerName: buyerName.trim(),
        buyerWhatsapp: buyerWhatsapp.trim(),
        buyerNote: buyerNote.trim() || undefined,
      });
      setOrderSuccess(
        `Pengajuan pembelian "${pkg.name}" terkirim! Menunggu ACC Developer untuk menerbitkan kode akses 1x pakai.`
      );
      setOrderingPkgId(null);
      setBuyerName('');
      setBuyerWhatsapp('');
      setBuyerNote('');
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : 'Gagal mengirim pengajuan pembelian. Coba lagi.'
      );
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const cleanWaDigits = (developerConfig.developerWhatsapp || '').replace(/\D/g, '');
  const formattedWa = cleanWaDigits.startsWith('0')
    ? '62' + cleanWaDigits.slice(1)
    : cleanWaDigits;

  const handleOpenWhatsAppOrder = (pkgName?: string) => {
    if (!formattedWa) return;
    const text = encodeURIComponent(
      `Halo Developer ${developerConfig.developerName},\nSaya sudah mengajukan pembelian ${
        pkgName ? `paket "${pkgName}"` : 'paket aktivasi Premium'
      } dari perangkat (${currentDeviceLabel} · ID: ${currentDeviceId}). Mohon ACC pengajuan saya agar kode akses dapat diklaim.`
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
                  : 'Beli paket, tunggu ACC Developer, lalu klaim kode 1x pakai'}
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
          {/* Device Binding Info Strip */}
          <div className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Smartphone className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span>{currentDeviceLabel}</span>
            </span>
            <span className="font-mono text-[10.5px] text-slate-500">
              ID: {currentDeviceId} &middot; 1 Kode = 1x Klaim &middot; Aktif di Semua Perangkat
            </span>
          </div>

          {/* Locked Feature Notice */}
          {targetFeature && (
            <div className="p-3.5 rounded-xl bg-amber-50/75 border border-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 text-amber-900 font-bold text-xs">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{targetFeature.name}</span>
              </div>
              <p className="text-[11.5px] text-amber-900/90 leading-relaxed">
                {targetFeature.description} Fitur ini ditetapkan sebagai <strong>Fitur Premium</strong> oleh Developer. Ajukan pembelian paket di bawah, tunggu ACC Developer, lalu klaim kode akses unik Anda.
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
                title="Lepas kode lisensi dari aplikasi (berlaku di semua perangkat)"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Lepas</span>
              </button>
            </div>
          )}

          {/* My Purchase Requests & One-Click Claim after Developer ACC */}
          {myRequests.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Status Pengajuan Pembelian &amp; Aktivasi
              </h3>
              <div className="space-y-2">
                {myRequests.map((req) => (
                  <div
                    key={req.id}
                    className={`p-3.5 rounded-xl border space-y-2 ${
                      req.status === 'approved'
                        ? 'bg-emerald-50/80 border-emerald-300'
                        : req.status === 'rejected'
                          ? 'bg-rose-50/70 border-rose-200'
                          : req.status === 'claimed'
                            ? 'bg-slate-50 border-slate-200'
                            : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{req.packageName}</div>
                        <div className="text-[11px] text-slate-600">
                          Pemesan: {req.buyerName} &middot; {formatRupiah(req.packagePrice)}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          req.status === 'approved'
                            ? 'text-emerald-700'
                            : req.status === 'rejected'
                              ? 'text-rose-700'
                              : req.status === 'claimed'
                                ? 'text-slate-600'
                                : 'text-amber-700'
                        }`}
                      >
                        {req.status === 'pending' && 'Menunggu ACC'}
                        {req.status === 'approved' && 'Di-ACC · Siap Klaim'}
                        {req.status === 'claimed' && 'Sudah Diklaim'}
                        {req.status === 'rejected' && 'Ditolak'}
                      </span>
                    </div>

                    {req.status === 'pending' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-800 pt-1">
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Menunggu persetujuan ACC dari Developer...</span>
                        </span>
                        {formattedWa && (
                          <button
                            type="button"
                            onClick={() => handleOpenWhatsAppOrder(req.packageName)}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center gap-1 shrink-0"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Konfirmasi WA</span>
                          </button>
                        )}
                      </div>
                    )}

                    {req.status === 'approved' && req.issuedCode && (
                      <div className="p-2.5 rounded-lg bg-white border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-semibold text-emerald-700">
                            Kode Akses Unik (1x Klaim &middot; Sinkron Semua Perangkat):
                          </div>
                          <div className="font-mono font-extrabold text-sm text-slate-900 tracking-wider">
                            {req.issuedCode}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={claimingRequestId === req.id}
                          onClick={() => handleClaimApprovedRequest(req)}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          {claimingRequestId === req.id ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Klaim &amp; Aktifkan</span>
                        </button>
                      </div>
                    )}

                    {req.status === 'claimed' && (
                      <div className="text-[11px] text-slate-500 font-mono">
                        Kode {req.issuedCode} telah diklaim pada{' '}
                        {req.claimedAt ? new Date(req.claimedAt).toLocaleString('id-ID') : '-'}
                      </div>
                    )}

                    {req.status === 'rejected' && req.developerNote && (
                      <div className="text-[11px] text-rose-700 font-medium">
                        Catatan Developer: {req.developerNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Manual Activation Code Input Form */}
          <form onSubmit={handleActivateSubmit} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div>
              <label
                htmlFor="license-code-input"
                className="block text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-1.5"
              >
                Klaim Kode Akses (1x Pakai &middot; Sinkron Cloud)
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
                    placeholder="Contoh: DN-XXXX-XXXX-XXXX"
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold tracking-wider uppercase text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isRedeeming}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {isRedeeming ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{isRedeeming ? 'Memverifikasi...' : 'Klaim & Aktifkan'}</span>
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

          {orderSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{orderSuccess}</span>
            </div>
          )}

          {/* Available Activation Packages List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Beli Paket Aktivasi Resmi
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
              <div className="space-y-2.5">
                {displayPackages.map((pkg) => {
                  const isFormOpen = orderingPkgId === pkg.id;
                  return (
                    <div
                      key={pkg.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                            {' · '}1x Klaim &middot; Aktif di Semua Perangkat
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <div className="text-sm font-extrabold text-slate-900 font-mono tabular-nums">
                            {formatRupiah(pkg.price)}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setOrderingPkgId(isFormOpen ? null : pkg.id);
                              setOrderError(null);
                              setOrderSuccess(null);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                              isFormOpen
                                ? 'bg-slate-200 text-slate-800'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                          >
                            <ShoppingBag className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{isFormOpen ? 'Tutup Form' : 'Beli Paket Ini'}</span>
                          </button>
                        </div>
                      </div>

                      {isFormOpen && (
                        <form
                          onSubmit={(e) => handleSubmitOrder(e, pkg)}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                        >
                          <div className="text-[11px] font-bold text-slate-800">
                            Form Pengajuan Pembelian &rarr; ACC Developer
                          </div>
                          {orderError && (
                            <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                              {orderError}
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={buyerName}
                              onChange={(e) => setBuyerName(e.target.value)}
                              placeholder="Nama Pembeli / Nama Toko *"
                              className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                            <input
                              type="text"
                              value={buyerWhatsapp}
                              onChange={(e) => setBuyerWhatsapp(e.target.value)}
                              placeholder="No. WhatsApp Pembeli *"
                              className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                          <input
                            type="text"
                            value={buyerNote}
                            onChange={(e) => setBuyerNote(e.target.value)}
                            placeholder="Catatan / Bukti transfer singkat (opsional)"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[10.5px] text-slate-500">
                              Setelah di-ACC Developer, kode siap diklaim dan paket aktif di semua perangkat.
                            </span>
                            <button
                              type="submit"
                              disabled={isSubmittingOrder}
                              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                              {isSubmittingOrder ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              <span>{isSubmittingOrder ? 'Mengirim...' : 'Kirim Pengajuan Beli'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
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
