import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Database,
  Globe,
  Monitor,
  Play,
  RefreshCw,
  Save,
  Search,
  Terminal,
  Trash2,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import {
  AppErrorLog,
  AppErrorSeverity,
  AppErrorSource,
  AppErrorStatus,
} from '../types/cashback';
import { formatErrorReportForCopy } from '../utils/errorLogger';
import { formatInputTimestamp } from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';

interface DeveloperErrorLogPanelProps {
  errorLogs: AppErrorLog[];
  developerName: string;
  onUpdateErrorLog: (
    logId: string,
    updates: {
      status: AppErrorStatus;
      developerNote: string;
    }
  ) => Promise<void>;
  onDeleteErrorLog: (logId: string) => Promise<void>;
  onClearErrorLogs: (mode: 'resolved' | 'all') => Promise<void>;
  onTriggerTestErrorLog: () => void;
}

const SEVERITY_LABEL: Record<AppErrorSeverity, string> = {
  critical: 'KRITIS',
  error: 'ERROR',
  warning: 'PERINGATAN',
};

const SEVERITY_TEXT_CLASS: Record<AppErrorSeverity, string> = {
  critical: 'text-rose-700 font-extrabold',
  error: 'text-rose-600 font-bold',
  warning: 'text-amber-700 font-bold',
};

const STATUS_LABEL: Record<AppErrorStatus, string> = {
  open: 'Terbuka',
  investigating: 'Investigasi',
  resolved: 'Teratasi',
};

const STATUS_TEXT_CLASS: Record<AppErrorStatus, string> = {
  open: 'text-rose-700 font-semibold',
  investigating: 'text-amber-700 font-semibold',
  resolved: 'text-emerald-700 font-semibold',
};

const SOURCE_LABEL: Record<AppErrorSource, string> = {
  runtime_error: 'Runtime JS',
  unhandled_rejection: 'Promise Gagal',
  react_boundary: 'Crash UI React',
  firestore: 'Database Firestore',
  console_error: 'Console Error',
  network: 'Jaringan / Aset',
  manual_test: 'Uji Diagnostik',
};

export const DeveloperErrorLogPanel: React.FC<DeveloperErrorLogPanelProps> = ({
  errorLogs,
  developerName,
  onUpdateErrorLog,
  onDeleteErrorLog,
  onClearErrorLogs,
  onTriggerTestErrorLog,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AppErrorStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | AppErrorSeverity>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | AppErrorSource>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [draftStatus, setDraftStatus] = useState<AppErrorStatus>('open');
  const [draftNote, setDraftNote] = useState('');
  const [isSavingAction, setIsSavingAction] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'full' | 'stack' | null>(null);
  const [confirmClearMode, setConfirmClearMode] = useState<'resolved' | 'all' | null>(null);
  const [deletingLog, setDeletingLog] = useState<AppErrorLog | null>(null);

  const stats = useMemo(() => {
    let open = 0;
    let investigating = 0;
    let resolved = 0;
    let totalOccurrences = 0;
    for (const log of errorLogs) {
      totalOccurrences += log.occurrenceCount || 1;
      if (log.status === 'resolved') resolved += 1;
      else if (log.status === 'investigating') investigating += 1;
      else open += 1;
    }
    return {
      total: errorLogs.length,
      open,
      investigating,
      resolved,
      totalOccurrences,
    };
  }, [errorLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return errorLogs.filter((log) => {
      if (statusFilter !== 'all' && log.status !== statusFilter) return false;
      if (severityFilter !== 'all' && log.severity !== severityFilter) return false;
      if (sourceFilter !== 'all' && log.source !== sourceFilter) return false;
      if (!q) return true;
      const hay = [
        log.id,
        log.errorName,
        log.message,
        log.stack || '',
        log.componentStack || '',
        log.deviceLabel,
        log.deviceId,
        log.activeTab || '',
        log.firestorePath || '',
        log.suggestedFix,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [errorLogs, searchQuery, statusFilter, severityFilter, sourceFilter]);

  const selectedLog = useMemo(() => {
    if (filteredLogs.length === 0) return null;
    if (selectedId) {
      const found = filteredLogs.find((item) => item.id === selectedId);
      if (found) return found;
    }
    return filteredLogs[0];
  }, [filteredLogs, selectedId]);

  useEffect(() => {
    if (!selectedLog) return;
    setDraftStatus(selectedLog.status);
    setDraftNote(selectedLog.developerNote || '');
    setActionFeedback(null);
  }, [selectedLog?.id, selectedLog?.status, selectedLog?.developerNote]);

  const handleCopyText = async (text: string, key: 'full' | 'stack') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1700);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveStatusAndNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLog) return;
    setIsSavingAction(true);
    setActionFeedback(null);
    try {
      await onUpdateErrorLog(selectedLog.id, {
        status: draftStatus,
        developerNote: draftNote.trim(),
      });
      setActionFeedback({
        type: 'ok',
        text: `Status (${STATUS_LABEL[draftStatus]}) & catatan penanganan tersimpan oleh ${developerName}.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pembaruan log.',
      });
    } finally {
      setIsSavingAction(false);
    }
  };

  const handleQuickResolve = async (targetStatus: AppErrorStatus) => {
    if (!selectedLog) return;
    setDraftStatus(targetStatus);
    setIsSavingAction(true);
    setActionFeedback(null);
    try {
      await onUpdateErrorLog(selectedLog.id, {
        status: targetStatus,
        developerNote: draftNote.trim(),
      });
      setActionFeedback({
        type: 'ok',
        text: `Kasus ditandai sebagai "${STATUS_LABEL[targetStatus]}".`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status.',
      });
    } finally {
      setIsSavingAction(false);
    }
  };

  const formatTime = (iso?: string) => {
    if (!iso) return '-';
    return formatInputTimestamp(iso) || iso;
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Total Kasus Unik</div>
          <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
            {stats.totalOccurrences} total kejadian
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Belum Ditangani</div>
          <div className="text-xl font-extrabold text-rose-700 font-mono tabular-nums mt-1">
            {stats.open}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Perlu analisa / perbaikan</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Sedang Investigasi</div>
          <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-1">
            {stats.investigating}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Dalam proses penanggulangan</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Sudah Teratasi</div>
          <div className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
            {stats.resolved}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Ditandai selesai</div>
        </div>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari pesan error, nama error, stack trace, path Firestore, atau perangkat..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div className="grid grid-cols-3 sm:flex sm:items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | AppErrorStatus)}
              className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
              aria-label="Filter status error"
            >
              <option value="all">Semua Status</option>
              <option value="open">Terbuka</option>
              <option value="investigating">Investigasi</option>
              <option value="resolved">Teratasi</option>
            </select>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | AppErrorSeverity)}
              className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
              aria-label="Filter tingkat keparahan"
            >
              <option value="all">Semua Tingkat</option>
              <option value="critical">Kritis</option>
              <option value="error">Error</option>
              <option value="warning">Peringatan</option>
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | AppErrorSource)}
              className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
              aria-label="Filter sumber error"
            >
              <option value="all">Semua Sumber</option>
              <option value="react_boundary">Crash UI React</option>
              <option value="runtime_error">Runtime JS</option>
              <option value="unhandled_rejection">Promise Gagal</option>
              <option value="firestore">Database Firestore</option>
              <option value="console_error">Console Error</option>
              <option value="network">Jaringan / Aset</option>
              <option value="manual_test">Uji Diagnostik</option>
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[11px] text-slate-500">
            Menampilkan{' '}
            <strong className="text-slate-900 font-mono tabular-nums">
              {filteredLogs.length}
            </strong>{' '}
            dari{' '}
            <strong className="text-slate-900 font-mono tabular-nums">{errorLogs.length}</strong>{' '}
            log error &middot; Perekam otomatis aktif untuk Runtime, Promise, React UI, &amp; Firestore
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onTriggerTestErrorLog();
                setActionFeedback({
                  type: 'ok',
                  text: 'Simulasi uji diagnostik (non-error, status Teratasi) berhasil direkam & disinkronkan.',
                });
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Play className="w-3.5 h-3.5 text-emerald-400" />
              <span>Simulasi Uji Log</span>
            </button>

            {stats.resolved > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearMode('resolved')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Hapus Teratasi ({stats.resolved})</span>
              </button>
            )}

            {errorLogs.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearMode('all')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Kosongkan Log</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Empty States or Master-Detail Inspector */}
      {errorLogs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            Belum Ada Error atau Bug Tercatat
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Setiap crash React, error runtime JavaScript, kegagalan Promise, maupun error
            database Firestore dari perangkat manapun akan terekam otomatis di sini beserta panduan
            penanggulangannya.
          </p>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <Bug className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">
            Tidak ada log error yang cocok dengan filter atau kata kunci pencarian.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setSeverityFilter('all');
              setSourceFilter('all');
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Master List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredLogs.map((log) => {
              const isSelected = selectedLog?.id === log.id;
              return (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedId(log.id)}
                  className={`w-full text-left p-3.5 transition-colors space-y-1.5 ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'bg-white hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span
                        className={
                          isSelected
                            ? log.severity === 'warning'
                              ? 'text-amber-300 font-bold'
                              : 'text-rose-300 font-bold'
                            : SEVERITY_TEXT_CLASS[log.severity]
                        }
                      >
                        {SEVERITY_LABEL[log.severity]}
                      </span>
                      <span className={isSelected ? 'text-slate-500' : 'text-slate-300'}>
                        &middot;
                      </span>
                      <span className={isSelected ? 'text-slate-300' : 'text-slate-500'}>
                        {SOURCE_LABEL[log.source]}
                      </span>
                      <span className={isSelected ? 'text-slate-500' : 'text-slate-300'}>
                        &middot;
                      </span>
                      <span
                        className={
                          isSelected
                            ? log.status === 'resolved'
                              ? 'text-emerald-300 font-semibold'
                              : log.status === 'investigating'
                                ? 'text-amber-300 font-semibold'
                                : 'text-rose-300 font-semibold'
                            : STATUS_TEXT_CLASS[log.status]
                        }
                      >
                        {STATUS_LABEL[log.status]}
                      </span>
                    </div>

                    <span
                      className={`font-mono tabular-nums font-bold shrink-0 ${
                        isSelected ? 'text-emerald-300' : 'text-slate-700'
                      }`}
                    >
                      &times;{log.occurrenceCount || 1}
                    </span>
                  </div>

                  <div
                    className={`text-xs font-bold truncate ${
                      isSelected ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {log.errorName}
                  </div>

                  <p
                    className={`text-[11px] line-clamp-2 break-words leading-snug ${
                      isSelected ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {log.message}
                  </p>

                  <div
                    className={`flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums pt-0.5 ${
                      isSelected ? 'text-slate-400' : 'text-slate-400'
                    }`}
                  >
                    <span className="truncate font-sans">
                      {log.deviceLabel} &middot; {log.activeTab || 'utama'}
                    </span>
                    <span className="shrink-0">{formatTime(log.lastOccurredAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Detailed Diagnostic Inspector */}
          {selectedLog && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              {/* Top Diagnostic Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className={SEVERITY_TEXT_CLASS[selectedLog.severity]}>
                      {SEVERITY_LABEL[selectedLog.severity]}
                    </span>
                    <span className="text-slate-300">&middot;</span>
                    <span className="text-slate-600 font-medium">
                      {SOURCE_LABEL[selectedLog.source]}
                    </span>
                    <span className="text-slate-300">&middot;</span>
                    <span className={STATUS_TEXT_CLASS[selectedLog.status]}>
                      {STATUS_LABEL[selectedLog.status]}
                    </span>
                    <span className="text-slate-300">&middot;</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      Terjadi {selectedLog.occurrenceCount || 1}x
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 break-words">
                    {selectedLog.errorName}
                  </h3>
                  <div className="text-[11px] font-mono text-slate-400 break-all">
                    ID: {selectedLog.id}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(formatErrorReportForCopy(selectedLog), 'full')
                    }
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'full' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Laporan Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Laporan</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeletingLog(selectedLog)}
                    className="p-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-600 transition-colors"
                    title="Hapus log error ini"
                    aria-label="Hapus log error ini"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Feedback banner */}
              {actionFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                    actionFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {actionFeedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{actionFeedback.text}</span>
                </div>
              )}

              {/* Exact Error Message */}
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Pesan Error Detail
                </div>
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 text-xs font-mono text-rose-900 break-words whitespace-pre-wrap">
                  {selectedLog.message}
                </div>
              </div>

              {/* Automated Root Cause & Remediation Guide */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
                  <Wrench className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Analisa Penyebab &amp; Saran Penanggulangan</span>
                </div>
                <p className="text-xs text-amber-950 leading-relaxed">
                  {selectedLog.suggestedFix}
                </p>
              </div>

              {/* Environment & App Context Grid */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Konteks Perangkat &amp; Eksekusi Aplikasi
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                      <Monitor className="w-3 h-3" /> Perangkat &amp; Viewport
                    </div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {selectedLog.deviceLabel}{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        ({selectedLog.viewport})
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                      {selectedLog.deviceId}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                      {selectedLog.isOnline ? (
                        <Wifi className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <WifiOff className="w-3 h-3 text-rose-600" />
                      )}
                      Lokasi Fitur &amp; Koneksi
                    </div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      Tab: {selectedLog.activeTab || '-'} &middot; Role:{' '}
                      {selectedLog.appRole || '-'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Status Jaringan:{' '}
                      <span
                        className={
                          selectedLog.isOnline
                            ? 'text-emerald-700 font-semibold'
                            : 'text-rose-700 font-semibold'
                        }
                      >
                        {selectedLog.isOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500">
                      Pertama Terjadi
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5 text-[11px]">
                      {formatTime(selectedLog.firstOccurredAt)}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500">
                      Terakhir Terjadi
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5 text-[11px]">
                      {formatTime(selectedLog.lastOccurredAt)}
                    </div>
                  </div>

                  {(selectedLog.firestoreOperation || selectedLog.firestorePath) && (
                    <div className="sm:col-span-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                        <Database className="w-3 h-3" /> Operasi &amp; Path Firestore
                      </div>
                      <div className="font-mono text-[11px] text-slate-800 mt-0.5 break-all">
                        {(selectedLog.firestoreOperation || 'UNKNOWN').toUpperCase()} &rarr;{' '}
                        {selectedLog.firestorePath || '-'}
                      </div>
                    </div>
                  )}

                  <div className="sm:col-span-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                      <Globe className="w-3 h-3" /> URL &amp; Browser User-Agent
                    </div>
                    <div className="font-mono text-[10px] text-slate-700 break-all">
                      {selectedLog.appUrl || '-'}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 break-all">
                      {selectedLog.userAgent}
                    </div>
                  </div>
                </div>
              </div>

              {/* Stack Trace & Component Stack */}
              {(selectedLog.stack || selectedLog.componentStack) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5" />
                      <span>Stack Trace &amp; Jejak Komponen</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          [selectedLog.stack, selectedLog.componentStack]
                            .filter(Boolean)
                            .join('\n\n--- COMPONENT STACK ---\n'),
                          'stack'
                        )
                      }
                      className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
                    >
                      {copiedKey === 'stack' ? (
                        <>
                          <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Stack Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Stack</span>
                        </>
                      )}
                    </button>
                  </div>

                  {selectedLog.stack && (
                    <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-56 leading-relaxed whitespace-pre-wrap break-all">
                      {selectedLog.stack}
                    </pre>
                  )}

                  {selectedLog.componentStack && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        React Component Stack
                      </div>
                      <pre className="p-3 rounded-xl bg-slate-900 text-emerald-200 font-mono text-[11px] overflow-x-auto max-h-44 leading-relaxed whitespace-pre-wrap break-all">
                        {selectedLog.componentStack}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {/* Developer Resolution Workflow & Notes */}
              <form
                onSubmit={handleSaveStatusAndNote}
                className="pt-3 border-t border-slate-100 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-900">
                    Status Penanganan &amp; Catatan Developer
                  </label>
                  <div className="flex items-center gap-1.5">
                    {(['open', 'investigating', 'resolved'] as AppErrorStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleQuickResolve(st)}
                        disabled={isSavingAction}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                          draftStatus === st
                            ? st === 'resolved'
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : st === 'investigating'
                                ? 'bg-amber-600 border-amber-600 text-white'
                                : 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {STATUS_LABEL[st]}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Tulis akar masalah yang ditemukan, commit/perbaikan yang diterapkan, atau instruksi verifikasi..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-500">
                    {selectedLog.resolvedAt
                      ? `Ditandai teratasi oleh ${selectedLog.resolvedBy || developerName} pada ${formatTime(selectedLog.resolvedAt)}`
                      : 'Perubahan status & catatan disinkronkan ke seluruh sesi Developer.'}
                  </div>
                  <button
                    type="submit"
                    disabled={isSavingAction}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    {isSavingAction ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Simpan Catatan &amp; Status</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Confirm Delete Single Log */}
      <ConfirmDialog
        isOpen={Boolean(deletingLog)}
        title="Hapus Log Error Ini?"
        message={`Log "${deletingLog?.errorName}" akan dihapus dari riwayat diagnosa lokal & Cloud.`}
        confirmLabel="Hapus Log"
        isDestructive
        onConfirm={async () => {
          if (deletingLog) {
            await onDeleteErrorLog(deletingLog.id);
            setDeletingLog(null);
          }
        }}
        onCancel={() => setDeletingLog(null)}
      />

      {/* Confirm Clear Logs */}
      <ConfirmDialog
        isOpen={Boolean(confirmClearMode)}
        title={
          confirmClearMode === 'resolved'
            ? 'Hapus Semua Log yang Sudah Teratasi?'
            : 'Kosongkan Seluruh Log Error & Bug?'
        }
        message={
          confirmClearMode === 'resolved'
            ? `Sebanyak ${stats.resolved} log berstatus Teratasi akan dibersihkan dari daftar.`
            : `Seluruh ${errorLogs.length} log error dan bug akan dihapus dari daftar lokal & Cloud.`
        }
        confirmLabel={confirmClearMode === 'resolved' ? 'Hapus Teratasi' : 'Kosongkan Semua'}
        isDestructive
        onConfirm={async () => {
          if (confirmClearMode) {
            await onClearErrorLogs(confirmClearMode);
            setConfirmClearMode(null);
          }
        }}
        onCancel={() => setConfirmClearMode(null)}
      />
    </div>
  );
};
