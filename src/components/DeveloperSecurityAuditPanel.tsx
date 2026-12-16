import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Database,
  FileWarning,
  HardDrive,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Wrench,
} from 'lucide-react';
import {
  ActivationCodeRecord,
  AppErrorLog,
  CashbackSettings,
  CustomerMaster,
  DeveloperConfig,
  Invoice,
  PackagePurchaseRequest,
} from '../types/cashback';
import {
  FirestoreSecurityProbeResult,
  probeFirestoreSecurityExposure,
} from '../services/firebase';
import {
  clearSensitiveLocalDraftCaches,
  formatInputTimestamp,
  getAuthRateLimitState,
} from '../utils/storage';
import { hashSecretPbkdf2 } from '../utils/cryptoAuth';
import {
  formatBytesReadable,
  formatSecurityAuditReportForCopy,
  generateStrongRandomPassword,
  runSecurityAudit,
  SECURITY_CATEGORY_LABEL,
  SECURITY_SEVERITY_LABEL,
  SecurityCategory,
  SecurityQuickActionId,
  SecuritySeverity,
} from '../utils/securityAuditor';
import { ConfirmDialog } from './ConfirmDialog';

interface DeveloperSecurityAuditPanelProps {
  developerConfig: DeveloperConfig;
  settings: CashbackSettings;
  invoices: Invoice[];
  customers: CustomerMaster[];
  activationCodes: ActivationCodeRecord[];
  purchaseRequests: PackagePurchaseRequest[];
  errorLogs: AppErrorLog[];
  developerBypassLocks: boolean;
  onToggleBypassLocks: (bypass: boolean) => void;
  onUpdateConfig: (nextConfig: DeveloperConfig, toastText?: string) => Promise<void>;
  onJumpToAccountSection: () => void;
}

const SEVERITY_TEXT_CLASS: Record<SecuritySeverity, string> = {
  critical: 'text-rose-700 font-extrabold',
  high: 'text-orange-700 font-extrabold',
  medium: 'text-amber-700 font-bold',
  low: 'text-slate-600 font-semibold',
  secured: 'text-emerald-700 font-bold',
};

export const DeveloperSecurityAuditPanel: React.FC<DeveloperSecurityAuditPanelProps> = ({
  developerConfig,
  settings,
  invoices,
  customers,
  activationCodes,
  purchaseRequests,
  errorLogs,
  developerBypassLocks,
  onToggleBypassLocks,
  onUpdateConfig,
  onJumpToAccountSection,
}) => {
  const [probeResult, setProbeResult] = useState<FirestoreSecurityProbeResult | null>(null);
  const [isProbing, setIsProbing] = useState(false);
  const [auditTick, setAuditTick] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | SecuritySeverity>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SecurityCategory>('all');
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<'report' | 'snippet' | 'generated_pw' | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
    generatedPassword?: string;
  } | null>(null);
  const [isApplyingAction, setIsApplyingAction] = useState(false);
  const [confirmStrongPasswordModal, setConfirmStrongPasswordModal] = useState(false);

  const runLiveProbe = useCallback(async () => {
    setIsProbing(true);
    try {
      const result = await probeFirestoreSecurityExposure();
      setProbeResult(result);
    } finally {
      setIsProbing(false);
      setAuditTick((prev) => prev + 1);
    }
  }, []);

  useEffect(() => {
    void runLiveProbe();
  }, [runLiveProbe]);

  const auditSnapshot = useMemo(() => {
    const adminRateLimit = getAuthRateLimitState('admin_pin');
    const developerRateLimit = getAuthRateLimitState('developer_login');
    return runSecurityAudit({
      probeResult,
      developerConfig,
      settings,
      invoices,
      customers,
      activationCodes,
      purchaseRequests,
      errorLogs,
      developerBypassLocks,
      adminRateLimit,
      developerRateLimit,
    });
  }, [
    probeResult,
    developerConfig,
    settings,
    invoices,
    customers,
    activationCodes,
    purchaseRequests,
    errorLogs,
    developerBypassLocks,
    auditTick,
  ]);

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditSnapshot.findings.filter((item) => {
      if (severityFilter !== 'all' && item.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.categoryLabel,
        item.summary,
        item.rootCause,
        item.affectedArea.join(' '),
        item.liveEvidence.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [auditSnapshot.findings, searchQuery, severityFilter, categoryFilter]);

  const selectedFinding = useMemo(() => {
    if (filteredFindings.length === 0) return null;
    if (selectedFindingId) {
      const match = filteredFindings.find((f) => f.id === selectedFindingId);
      if (match) return match;
    }
    return filteredFindings[0];
  }, [filteredFindings, selectedFindingId]);

  const handleCopyText = async (
    text: string,
    key: 'report' | 'snippet' | 'generated_pw'
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const executeApplyStrongDevPassword = async () => {
    setConfirmStrongPasswordModal(false);
    setIsApplyingAction(true);
    setActionFeedback(null);
    try {
      const nextPassword = generateStrongRandomPassword(16);
      const hashed = await hashSecretPbkdf2(nextPassword);
      await onUpdateConfig(
        {
          ...developerConfig,
          password: '',
          passwordHash: hashed.hashHex,
          passwordSalt: hashed.saltHex,
          hasPasswordConfigured: true,
          updatedAt: new Date().toISOString(),
        },
        'Password Developer acak 16-karakter (hash PBKDF2-SHA256) berhasil diterapkan & disinkronkan.'
      );
      try {
        await navigator.clipboard.writeText(nextPassword);
      } catch {
        // clipboard optional
      }
      setActionFeedback({
        type: 'ok',
        text: 'Password Developer acak 16-karakter berhasil di-hash & disimpan ke Cloud serta disalin ke clipboard. Segera simpan di pengelola kata sandi Anda.',
        generatedPassword: nextPassword,
      });
      setAuditTick((prev) => prev + 1);
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui password Developer.',
      });
    } finally {
      setIsApplyingAction(false);
    }
  };

  const handleQuickAction = async (actionId: SecurityQuickActionId) => {
    setActionFeedback(null);
    if (actionId === 'rerun_live_probe') {
      await runLiveProbe();
      setActionFeedback({
        type: 'ok',
        text: 'Pemindaian akses Firestore dan pemeriksaan keamanan runtime selesai diperbarui.',
      });
      return;
    }
    if (actionId === 'open_account_settings') {
      onJumpToAccountSection();
      return;
    }
    if (actionId === 'disable_developer_bypass') {
      onToggleBypassLocks(false);
      setActionFeedback({
        type: 'ok',
        text: 'Mode Bypass Developer dimatikan. Aplikasi kini menerapkan penguncian fitur nyata sesuai status lisensi.',
      });
      setAuditTick((prev) => prev + 1);
      return;
    }
    if (actionId === 'clear_sensitive_local_cache') {
      const cleared = clearSensitiveLocalDraftCaches();
      setActionFeedback({
        type: 'ok',
        text:
          cleared > 0
            ? `${cleared} penyimpanan draft sensitif (foto bukti sementara, TTD lokal, draft faktur) berhasil dibersihkan dari browser ini.`
            : 'Tidak ada draft sementara sensitif yang tersisa di browser ini.',
      });
      setAuditTick((prev) => prev + 1);
      return;
    }
    if (actionId === 'apply_strong_dev_password') {
      setConfirmStrongPasswordModal(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Metric Strip (Factual counts, tabular numerals, zero pills) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Area Diperiksa</div>
          <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
            {auditSnapshot.counts.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {auditSnapshot.counts.actionable} perlu penguatan
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-rose-700">Temuan Kritis</div>
          <div className="text-xl font-extrabold text-rose-700 font-mono tabular-nums mt-1">
            {auditSnapshot.counts.critical}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Prioritas perbaikan utama</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-orange-700">Risiko Tinggi</div>
          <div className="text-xl font-extrabold text-orange-700 font-mono tabular-nums mt-1">
            {auditSnapshot.counts.high}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Kontrol akses &amp; PII</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-amber-700">Sedang &amp; Rendah</div>
          <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-1">
            {auditSnapshot.counts.medium + auditSnapshot.counts.low}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {auditSnapshot.counts.secured} area sudah terproteksi
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Uji Live Firestore</div>
          <div
            className={`text-sm font-extrabold mt-1.5 font-mono tabular-nums ${
              !probeResult
                ? 'text-slate-600'
                : probeResult.unauthenticatedReadOpenCount > 0
                  ? 'text-rose-700'
                  : 'text-emerald-700'
            }`}
          >
            {isProbing
              ? 'Memeriksa...'
              : probeResult
                ? probeResult.unauthenticatedReadOpenCount === 0
                  ? '0/5 Terbuka (Terproteksi)'
                  : `${probeResult.unauthenticatedReadOpenCount}/5 Koleksi Terbuka`
                : 'Belum Diuji'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
            {probeResult ? `Latensi ${probeResult.latencyMs} ms · Auth: ${probeResult.hasFirebaseAuthUser ? 'Aktif' : 'Anonim'}` : '-'}
          </div>
        </div>
      </div>

      {/* Live Firestore Probe Collection Status Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <Database className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900">
                Hasil Uji Langsung Aturan &amp; Akses Koleksi Firestore
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {probeResult
                  ? `Terakhir dipindai ${formatInputTimestamp(probeResult.checkedAt)} · Project ${probeResult.projectId} · Sesi Firebase Auth: ${
                      probeResult.hasFirebaseAuthUser ? probeResult.authEmail || 'Aktif' : 'Tidak ada login pengguna (null)'
                    }`
                  : 'Menjalankan pemeriksaan baca non-destruktif terhadap 5 koleksi utama di server Firestore...'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isProbing}
              onClick={runLiveProbe}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`} />
              <span>{isProbing ? 'Memindai...' : 'Pindai Ulang Live'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyText(formatSecurityAuditReportForCopy(auditSnapshot), 'report')}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {copiedKey === 'report' ? (
                <>
                  <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Laporan Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Laporan Audit</span>
                </>
              )}
            </button>
          </div>
        </div>

        {probeResult && probeResult.collections.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-1">
            {probeResult.collections.map((col) => (
              <div
                key={col.collection}
                className={`p-2.5 rounded-lg border text-[11px] ${
                  col.accessibleWithoutAuth
                    ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                    : col.blockedByRules
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-mono font-bold">
                  <span className="truncate">{col.collection}</span>
                  {col.accessibleWithoutAuth ? (
                    <Unlock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                </div>
                <div className="mt-1 text-[10.5px] leading-snug opacity-90">{col.note}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action Feedback Banner */}
      {actionFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            actionFeedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {actionFeedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 min-w-0">
              <div className="font-semibold">{actionFeedback.text}</div>
              {actionFeedback.generatedPassword && (
                <div className="font-mono font-bold text-slate-900 bg-white border border-emerald-200 px-2.5 py-1.5 rounded-lg inline-flex items-center gap-2">
                  <span>Password Baru: {actionFeedback.generatedPassword}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyText(actionFeedback.generatedPassword!, 'generated_pw')}
                    className="text-[11px] font-sans font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                  >
                    {copiedKey === 'generated_pw' ? 'Disalin' : 'Salin'}
                  </button>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 self-end sm:self-center whitespace-nowrap shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Filters Row */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row items-stretch md:items-center gap-2.5 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari celah keamanan, file terdampak, atau solusi..."
            className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'all' | SecuritySeverity)}
          className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700"
        >
          <option value="all">Semua Tingkat Risiko</option>
          <option value="critical">Kritis</option>
          <option value="high">Tinggi</option>
          <option value="medium">Sedang</option>
          <option value="low">Rendah</option>
          <option value="secured">Terproteksi</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | SecurityCategory)}
          className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700"
        >
          <option value="all">Semua Kategori</option>
          {Object.entries(SECURITY_CATEGORY_LABEL).map(([catKey, label]) => (
            <option key={catKey} value={catKey}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Master-Detail Security Inspector */}
      {filteredFindings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto" />
          <div className="text-sm font-bold text-slate-900">Tidak ada temuan pada filter ini</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Coba ubah kata kunci pencarian atau pilih filter &ldquo;Semua Tingkat Risiko&rdquo; untuk meninjau keseluruhan hasil pemeriksaan.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Finding List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-700">
              <span>Daftar Temuan Keamanan ({filteredFindings.length})</span>
              <span className="font-mono tabular-nums text-slate-500">Urut Keparahan</span>
            </div>

            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {filteredFindings.map((item) => {
                const isSelected = selectedFinding?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedFindingId(item.id)}
                    className={`w-full text-left p-3.5 transition-colors block ${
                      isSelected ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span
                        className={
                          isSelected
                            ? item.severity === 'critical'
                              ? 'text-rose-300 font-extrabold'
                              : item.severity === 'high'
                                ? 'text-orange-300 font-extrabold'
                                : item.severity === 'secured'
                                  ? 'text-emerald-300 font-bold'
                                  : 'text-amber-300 font-bold'
                            : SEVERITY_TEXT_CLASS[item.severity]
                        }
                      >
                        {SECURITY_SEVERITY_LABEL[item.severity]} &middot; {item.categoryLabel}
                      </span>
                    </div>

                    <div
                      className={`text-xs font-bold mt-1 leading-snug ${
                        isSelected ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </div>

                    <div
                      className={`text-[11px] mt-1 line-clamp-2 ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {item.statusLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Comprehensive Vulnerability Analysis & Remediation */}
          {selectedFinding && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              {/* Detail Header */}
              <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] flex flex-wrap items-center gap-1.5">
                    <span className={SEVERITY_TEXT_CLASS[selectedFinding.severity]}>
                      {SECURITY_SEVERITY_LABEL[selectedFinding.severity]}
                    </span>
                    <span className="text-slate-300">&middot;</span>
                    <span className="font-semibold text-slate-700">{selectedFinding.categoryLabel}</span>
                    <span className="text-slate-300">&middot;</span>
                    <span className="text-slate-600">{selectedFinding.statusLabel}</span>
                  </div>
                </div>

                <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                  {selectedFinding.title}
                </h3>

                <p className="text-xs text-slate-700 leading-relaxed">{selectedFinding.summary}</p>

                <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-bold text-slate-600">Komponen Terkait:</span>
                  {selectedFinding.affectedArea.map((area, idx) => (
                    <span
                      key={area}
                      className="font-mono text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md"
                    >
                      {area}
                      {idx < selectedFinding.affectedArea.length - 1 ? '' : ''}
                    </span>
                  ))}
                </div>

                {/* Quick Interactive Mitigations */}
                {selectedFinding.quickActions && selectedFinding.quickActions.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
                    {selectedFinding.quickActions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        disabled={isApplyingAction || isProbing}
                        onClick={() => handleQuickAction(act.id)}
                        title={act.description}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                          act.tone === 'danger'
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : act.tone === 'primary'
                              ? 'bg-slate-900 hover:bg-slate-800 text-white'
                              : 'bg-white hover:bg-slate-100 border border-slate-300 text-slate-800'
                        }`}
                      >
                        {act.id === 'apply_strong_dev_password' && <KeyRound className="w-3.5 h-3.5" />}
                        {act.id === 'disable_developer_bypass' && <Lock className="w-3.5 h-3.5" />}
                        {act.id === 'clear_sensitive_local_cache' && <Trash2 className="w-3.5 h-3.5" />}
                        {act.id === 'rerun_live_probe' && <RefreshCw className="w-3.5 h-3.5" />}
                        {act.id === 'open_account_settings' && <Wrench className="w-3.5 h-3.5" />}
                        <span>{act.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Detail Body */}
              <div className="p-4 sm:p-5 space-y-4 text-xs">
                {/* 1. Live Runtime Evidence */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-slate-700" />
                    <span>Bukti Runtime &amp; Kondisi Sistem Saat Ini</span>
                  </div>
                  <ul className="space-y-1.5 text-[11.5px] text-slate-700">
                    {selectedFinding.liveEvidence.map((ev) => (
                      <li key={ev} className="flex items-start gap-2">
                        <span className="text-slate-400 font-mono mt-0.5">&bull;</span>
                        <span className="font-mono text-[11px] break-words">{ev}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Extra LocalStorage key breakdown for PII finding */}
                  {selectedFinding.id === 'sec_pii_localstorage_exposure' &&
                    auditSnapshot.localStorageStats.keysBreakdown.length > 0 && (
                      <div className="mt-2 pt-2.5 border-t border-slate-200 space-y-1.5">
                        <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                          <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                          <span>Rincian Penyimpanan Lokal Browser (localStorage)</span>
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                          {auditSnapshot.localStorageStats.keysBreakdown.map((k) => (
                            <div
                              key={k.key}
                              className="flex items-center justify-between gap-2 text-[11px] font-mono bg-white border border-slate-200 rounded-md px-2.5 py-1"
                            >
                              <span className="truncate text-slate-700">
                                {k.key}
                                {k.containsSensitiveData ? ' (Sensitif)' : ''}
                              </span>
                              <span className="tabular-nums font-bold text-slate-900 shrink-0">
                                {formatBytesReadable(k.bytes)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>

                {/* 2. Technical Root Cause & Impact */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <FileWarning className="w-3.5 h-3.5 text-amber-600" />
                      <span>Akar Penyebab Teknis</span>
                    </div>
                    <p className="text-[11.5px] text-slate-700 leading-relaxed">
                      {selectedFinding.rootCause}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200 space-y-1.5">
                    <div className="font-bold text-rose-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      <span>Dampak Operasional &amp; Bisnis</span>
                    </div>
                    <p className="text-[11.5px] text-rose-950 leading-relaxed">
                      {selectedFinding.businessImpact}
                    </p>
                  </div>
                </div>

                {/* 3. Step-by-step Attack Scenario */}
                <div className="p-3.5 rounded-xl bg-slate-950 text-slate-100 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Skenario Eksploitasi (Cara Celah Bisa Dimanfaatkan)
                  </div>
                  <div className="space-y-1.5 text-[11.5px] text-slate-200 leading-relaxed">
                    {selectedFinding.attackScenario.map((step) => (
                      <div key={step}>{step}</div>
                    ))}
                  </div>
                </div>

                {/* 4. Immediate Mitigation + Best Permanent Solution */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
                    <div className="font-bold text-amber-950 flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-amber-700" />
                      <span>Penanggulangan Segera (Saat Ini)</span>
                    </div>
                    <ol className="space-y-1.5 text-[11.5px] text-amber-950 list-decimal list-inside leading-relaxed">
                      {selectedFinding.immediateMitigation.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                    <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Solusi Permanen Terbaik (Arsitektur Produksi)</span>
                    </div>
                    <ol className="space-y-1.5 text-[11.5px] text-emerald-950 list-decimal list-inside leading-relaxed">
                      {selectedFinding.bestPermanentSolution.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                {/* 5. Copyable Hardened Config / Code Snippet */}
                {selectedFinding.remediationSnippet && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                        <Code2 className="w-3.5 h-3.5 text-slate-700" />
                        <span>{selectedFinding.remediationSnippetTitle || 'Cuplikan Solusi'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(selectedFinding.remediationSnippet!, 'snippet')
                        }
                        className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-[11px] font-semibold text-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        {copiedKey === 'snippet' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="text-emerald-700">Disalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Salin Kode</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-3.5 bg-slate-950 text-emerald-300 font-mono text-[11px] overflow-x-auto max-h-72 overflow-y-auto leading-relaxed">
                      {selectedFinding.remediationSnippet}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Dialog before rotating Developer password */}
      <ConfirmDialog
        isOpen={confirmStrongPasswordModal}
        title="Terapkan Password Developer Acak 16-Karakter?"
        message="Password login Mode Developer saat ini akan langsung diganti dengan kombinasi acak 16 karakter berkeamanan tinggi, disinkronkan ke Cloud, dan disalin ke clipboard. Pastikan Anda mencatat password baru tersebut."
        confirmLabel="Buat & Terapkan Password"
        onConfirm={executeApplyStrongDevPassword}
        onCancel={() => setConfirmStrongPasswordModal(false)}
      />
    </div>
  );
};
