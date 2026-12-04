import React from 'react';
import { Crown, Ban, KeyRound, Layers } from 'lucide-react';
import { FEATURE_BY_ID } from '../data/featureRegistry';
import { FeatureAccessStatus } from '../types/cashback';

interface FeatureBlockedNoticeProps {
  featureId: string;
  accessStatus: Exclude<FeatureAccessStatus, 'allowed'>;
  developerName?: string;
  onOpenActivateModal?: () => void;
  onBackToFallback?: () => void;
}

export const FeatureBlockedNotice: React.FC<FeatureBlockedNoticeProps> = ({
  featureId,
  accessStatus,
  developerName = 'Denuda',
  onOpenActivateModal,
  onBackToFallback,
}) => {
  const feature = FEATURE_BY_ID[featureId];
  const isPremium = accessStatus === 'locked_premium';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 text-center max-w-xl mx-auto my-6 space-y-4">
      <div
        className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border ${
          isPremium
            ? 'bg-amber-50 text-amber-600 border-amber-200'
            : 'bg-rose-50 text-rose-600 border-rose-200'
        }`}
      >
        {isPremium ? <Crown className="w-6 h-6" /> : <Ban className="w-6 h-6" />}
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {isPremium ? 'Fitur Paket Premium' : 'Fitur Dinonaktifkan Developer'}
        </div>
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
          {feature?.name || 'Halaman Terbatas'}
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
          {isPremium
            ? `Fitur ini ditetapkan sebagai fitur Premium oleh Developer ${developerName}. Silakan beli paket aktivasi dan masukkan kode lisensi untuk membukanya.`
            : `Fitur atau halaman ini saat ini sedang dinonaktifkan sementara oleh Developer ${developerName}.`}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
        {isPremium && onOpenActivateModal && (
          <button
            type="button"
            onClick={onOpenActivateModal}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-4 h-4" />
            <span>Buka dengan Paket Aktivasi</span>
          </button>
        )}
        {onBackToFallback && (
          <button
            type="button"
            onClick={onBackToFallback}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Layers className="w-4 h-4" />
            <span>Kembali ke Halaman Tersedia</span>
          </button>
        )}
      </div>
    </div>
  );
};
