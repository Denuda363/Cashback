import React from 'react';
import { AlertTriangle, RefreshCw, Copy, Check, RotateCcw } from 'lucide-react';
import { AppErrorLog } from '../types/cashback';
import { formatErrorReportForCopy, reportCapturedError } from '../utils/errorLogger';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  capturedLog: AppErrorLog | null;
  errorMessage: string;
  copied: boolean;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      capturedLog: null,
      errorMessage: '',
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kegagalan render tak terduga.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    const log = reportCapturedError({
      source: 'react_boundary',
      severity: 'critical',
      error,
      componentStack: errorInfo?.componentStack || undefined,
      forceBypassCooldown: true,
    });
    this.setState({ capturedLog: log });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleRecoverUI = () => {
    this.setState({
      hasError: false,
      capturedLog: null,
      errorMessage: '',
      copied: false,
    });
  };

  private handleCopyReport = async () => {
    const text = this.state.capturedLog
      ? formatErrorReportForCopy(this.state.capturedLog)
      : `React Crash Error:\n${this.state.errorMessage}`;
    try {
      await navigator.clipboard.writeText(text);
      this.setState({ copied: true });
      setTimeout(() => {
        this.setState({ copied: false });
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const log = this.state.capturedLog;

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold text-slate-900">
                Terjadi Gangguan Tampilan Aplikasi
              </h1>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Sistem otomatis telah merekam detail teknis error ini ke{' '}
                <strong className="text-slate-900">Log Error &amp; Bug Mode Developer</strong>{' '}
                untuk ditindaklanjuti. Data transaksi Anda tetap aman tersimpan.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="font-semibold">Ringkasan Error</span>
              {log?.id && (
                <span className="font-mono tabular-nums text-slate-600">{log.id}</span>
              )}
            </div>
            <p className="font-mono text-xs text-rose-700 break-words">
              {log?.errorName ? `${log.errorName}: ` : ''}
              {this.state.errorMessage}
            </p>
            {log?.suggestedFix && (
              <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-700 leading-relaxed">
                <span className="font-bold text-slate-900">Saran Awal: </span>
                {log.suggestedFix}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Ulang Aplikasi</span>
            </button>

            <button
              type="button"
              onClick={this.handleRecoverUI}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Coba Pulihkan Layar</span>
            </button>

            <button
              type="button"
              onClick={this.handleCopyReport}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ml-auto"
            >
              {this.state.copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Laporan Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Detail Error</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
