import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  UploadCloud,
  AlertCircle,
  Check,
} from 'lucide-react';
import { CashbackSettings, CustomerMaster, Invoice } from '../types/cashback';
import {
  DatabaseProvider,
  getActiveDatabaseProvider,
  getSupabaseConfig,
  migrateAllDataToSupabase,
  probeSupabaseStatus,
  setActiveDatabaseProvider,
  switchGlobalDatabaseProvider,
  SUPABASE_PROJECT_ID,
} from '../services/database';
import type { SupabaseProbeResult } from '../services/supabase';
import { SUPABASE_SCHEMA_SQL } from '../services/supabaseSchema';
import {
  loadActiveRedeemedLicense,
  loadStoredActivationCodes,
  loadStoredCancelRequests,
  loadStoredDeveloperConfig,
  loadStoredNotifications,
  loadStoredPurchaseRequests,
} from '../utils/storage';
import { loadStoredErrorLogs } from '../utils/errorLogger';

interface SupabaseDatabasePanelProps {
  invoices: Invoice[];
  customers: CustomerMaster[];
  settings: CashbackSettings;
}

export const SupabaseDatabasePanel: React.FC<SupabaseDatabasePanelProps> = ({
  invoices,
  customers,
  settings,
}) => {
  const [activeProvider, setActiveProvider] = useState<DatabaseProvider>(() =>
    getActiveDatabaseProvider()
  );
  const [isProbing, setIsProbing] = useState(false);
  const [probe, setProbe] = useState<SupabaseProbeResult | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const supabaseCfg = getSupabaseConfig();

  const handleCheckSupabase = async () => {
    setIsProbing(true);
    setFeedback(null);
    try {
      const res = await probeSupabaseStatus();
      setProbe(res);
      if (res.ready) {
        setFeedback({
          type: 'ok',
          text: `Supabase terhubung (${res.latencyMs} ms). Semua ${res.existingTables.length} tabel siap digunakan.`,
        });
      } else if (res.missingTables.length > 0) {
        setFeedback({
          type: 'err',
          text: `Koneksi berhasil, tetapi ${res.missingTables.length} tabel belum dibuat. Klik "Salin SQL Schema" lalu jalankan di Supabase SQL Editor.`,
        });
      } else {
        setFeedback({
          type: 'err',
          text: res.errorMessage || 'Supabase belum dapat dijangkau.',
        });
      }
    } catch (e) {
      setFeedback({
        type: 'err',
        text: e instanceof Error ? e.message : 'Gagal memeriksa koneksi Supabase.',
      });
    } finally {
      setIsProbing(false);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopiedSql(true);
      setFeedback({
        type: 'ok',
        text: 'SQL Schema disalin. Buka Supabase Dashboard -> SQL Editor -> Paste -> Run.',
      });
      window.setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      setFeedback({
        type: 'err',
        text: 'Gagal menyalin otomatis. Anda juga dapat mengambil isi file supabase/schema.sql.',
      });
    }
  };

  const handleMigrateToSupabase = async () => {
    setIsMigrating(true);
    setFeedback(null);
    try {
      const res = await probeSupabaseStatus();
      setProbe(res);
      if (!res.ready) {
        setFeedback({
          type: 'err',
          text: 'Jalankan SQL Schema di Supabase SQL Editor terlebih dahulu sebelum migrasi data.',
        });
        return;
      }

      const result = await migrateAllDataToSupabase({
        invoices,
        customers,
        settings,
        cancelRequests: loadStoredCancelRequests(),
        notifications: loadStoredNotifications(),
        developerConfig: loadStoredDeveloperConfig(),
        activeLicense: loadActiveRedeemedLicense(),
        purchaseRequests: loadStoredPurchaseRequests(),
        activationCodes: loadStoredActivationCodes(),
        errorLogs: loadStoredErrorLogs(),
      });

      setFeedback({
        type: 'ok',
        text: `Migrasi selesai: ${result.invoicesCount} faktur, ${result.customersCount} konsumen, ${result.notificationsCount} notifikasi, dan ${result.cancelRequestsCount} pengajuan batal tersimpan ke Supabase.`,
      });
    } catch (e) {
      setFeedback({
        type: 'err',
        text: e instanceof Error ? e.message : 'Gagal memigrasikan data ke Supabase.',
      });
    } finally {
      setIsMigrating(false);
    }
  };

  const handleSwitchProvider = async (next: DatabaseProvider) => {
    if (next === activeProvider || isSwitching) return;
    setIsSwitching(true);
    setFeedback(null);
    try {
      setActiveDatabaseProvider(next);
      setActiveProvider(next);
      const syncRes = await switchGlobalDatabaseProvider(next);
      if (syncRes.syncedGlobally) {
        setFeedback({
          type: 'ok',
          text: `Database utama diubah ke ${next === 'supabase' ? 'Supabase PostgreSQL' : 'Firebase Firestore'} untuk semua perangkat. Memuat ulang...`,
        });
      } else {
        setFeedback({
          type: 'err',
          text: `Aktif di perangkat ini (${next === 'supabase' ? 'Supabase' : 'Firebase'}), tetapi gagal menyiarkan ke perangkat lain: ${syncRes.errorMessage || 'Periksa koneksi Supabase'}. Memuat ulang...`,
        });
      }
      window.setTimeout(() => {
        window.location.reload();
      }, 650);
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">
              Pilih Database Utama (Firebase / Supabase)
            </h3>
            <p className="text-xs text-slate-500">
              Supabase Project: <span className="font-mono font-semibold text-slate-700">{SUPABASE_PROJECT_ID}</span>
              {' · '}
              <span className="font-mono text-[11px]">{supabaseCfg.url}</span>
            </p>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
            activeProvider === 'supabase'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          Aktif: {activeProvider === 'supabase' ? 'Supabase PostgreSQL' : 'Firebase Firestore'}
        </span>
      </div>

      {/* Provider Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => void handleSwitchProvider('supabase')}
          disabled={isSwitching}
          className={`p-3 rounded-xl border text-left transition-all disabled:opacity-60 ${
            activeProvider === 'supabase'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
              : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Supabase PostgreSQL</span>
            {activeProvider === 'supabase' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          </div>
          <p
            className={`text-[11px] mt-1 ${
              activeProvider === 'supabase' ? 'text-emerald-50' : 'text-slate-500'
            }`}
          >
            Otomatis sinkron ke semua perangkat. Cepat &amp; kuota lega untuk banyak pengguna.
          </p>
        </button>

        <button
          type="button"
          onClick={() => void handleSwitchProvider('firebase')}
          disabled={isSwitching}
          className={`p-3 rounded-xl border text-left transition-all disabled:opacity-60 ${
            activeProvider === 'firebase'
              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
              : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Firebase Firestore</span>
            {activeProvider === 'firebase' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          </div>
          <p
            className={`text-[11px] mt-1 ${
              activeProvider === 'firebase' ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            Database bawaan dengan cache offline multi-tab.
          </p>
        </button>
      </div>

      {/* Supabase Setup Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={() => void handleCheckSupabase()}
          disabled={isProbing}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`} />
          <span>{isProbing ? 'Memeriksa...' : 'Cek Koneksi & Tabel'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopySql()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
        >
          {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedSql ? 'SQL Disalin!' : 'Salin SQL Schema'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleMigrateToSupabase()}
          disabled={isMigrating}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
        >
          <UploadCloud className={`w-3.5 h-3.5 ${isMigrating ? 'animate-pulse' : ''}`} />
          <span>{isMigrating ? 'Memigrasikan...' : 'Migrasi Data ke Supabase'}</span>
        </button>
      </div>

      {probe && (
        <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          Status tabel: <strong className="text-slate-900">{probe.existingTables.length} siap</strong>
          {probe.missingTables.length > 0 && (
            <>
              {' · '}
              <strong className="text-rose-700">{probe.missingTables.length} belum dibuat</strong>{' '}
              ({probe.missingTables.join(', ')})
            </>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2 text-xs rounded-lg border px-3 py-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </section>
  );
};
