import React, { useState, useMemo, useEffect } from 'react';
import { 
  Search, 
  Download, 
  Plus, 
  Edit3, 
  Trash2, 
  Receipt, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  Upload,
  RotateCcw,
  Sparkles,
  Coins,
  Gift,
  Eye,
  Crown
} from 'lucide-react';
import { ClaimStatus, CustomerBenefitType, Invoice, PayoutMethod } from '../types/cashback';
import { formatRupiah, getBenefitLabel, getBenefitBadgeClasses } from '../utils/cashbackCalculator';
import { formatInputTimestamp } from '../utils/storage';
import { useFeatureGate } from '../context/FeatureGateContext';
import { ConfirmDialog } from './ConfirmDialog';
import { PaginationBar } from './PaginationBar';

interface InvoiceListProps {
  invoices: Invoice[];
  onOpenNewInvoice?: () => void;
  onEditInvoice?: (invoice: Invoice) => void;
  onDeleteInvoice?: (invoiceId: string) => void;
  onViewReceipt: (invoice: Invoice) => void;
  onUpdateStatus?: (invoiceId: string, newStatus: ClaimStatus) => void;
  onUpdateInvoiceBenefit?: (invoice: Invoice, nextBenefit: CustomerBenefitType) => void;
  onBulkUpdateInvoiceBenefit?: (invoiceIds: string[], nextBenefit: CustomerBenefitType) => void;
  onExportExcel?: () => void;
  onOpenImportExcel?: () => void;
  onResetAllInvoices?: () => void;
  onOpenDisbursementModal?: (invoice: Invoice) => void;
  initialCustomerFilter?: string;
  onClearCustomerFilter?: () => void;
  isReadOnly?: boolean;
  isSuperUser?: boolean;
}

export const InvoiceList: React.FC<InvoiceListProps> = ({
  invoices,
  onOpenNewInvoice,
  onEditInvoice,
  onDeleteInvoice,
  onViewReceipt,
  onUpdateStatus,
  onUpdateInvoiceBenefit,
  onBulkUpdateInvoiceBenefit,
  onExportExcel,
  onOpenImportExcel,
  onResetAllInvoices,
  onOpenDisbursementModal,
  initialCustomerFilter,
  onClearCustomerFilter,
  isReadOnly = false,
  isSuperUser = false,
}) => {
  const { isVisible, isPremiumLocked, guardFeature } = useFeatureGate();
  const [search, setSearch] = useState(initialCustomerFilter || '');
  const [statusFilter, setStatusFilter] = useState<'all' | ClaimStatus>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'cashback_desc'>('date_desc');
  const [rowsPerPage, setRowsPerPage] = useState<number | 'all'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [deletingInvoice, setDeletingInvoice] = useState<Invoice | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [pendingBulkBenefit, setPendingBulkBenefit] = useState<CustomerBenefitType | null>(null);

  useEffect(() => {
    if (initialCustomerFilter !== undefined) {
      setSearch(initialCustomerFilter);
      setCurrentPage(1);
    }
  }, [initialCustomerFilter]);

  // Filter and sort invoices
  const filteredInvoices = useMemo(() => {
    const list = invoices.filter((inv) => {
      // Search
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = inv.customerName.toLowerCase().includes(q);
        const matchPhone = inv.customerPhone.toLowerCase().includes(q);
        const matchNumber = inv.invoiceNumber.toLowerCase().includes(q);
        const matchDesc = inv.itemsDescription?.toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchNumber && !matchDesc) return false;
      }

      // Status
      if (statusFilter !== 'all' && inv.claimStatus !== statusFilter) {
        return false;
      }

      return true;
    });

    // Sorting
    list.sort((a, b) => {
      if (sortBy === 'date_desc') {
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      }
      if (sortBy === 'date_asc') {
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      }
      if (sortBy === 'amount_desc') {
        return b.purchaseAmount - a.purchaseAmount;
      }
      if (sortBy === 'cashback_desc') {
        return b.cashbackAmount - a.cashbackAmount;
      }
      return 0;
    });

    return list;
  }, [invoices, search, statusFilter, sortBy]);

  const safePage = useMemo(() => {
    if (rowsPerPage === 'all') return 1;
    const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / rowsPerPage));
    return Math.min(Math.max(1, currentPage), totalPages);
  }, [filteredInvoices.length, rowsPerPage, currentPage]);

  const paginatedInvoices = useMemo(() => {
    if (rowsPerPage === 'all') return filteredInvoices;
    const start = (safePage - 1) * rowsPerPage;
    return filteredInvoices.slice(start, start + rowsPerPage);
  }, [filteredInvoices, rowsPerPage, safePage]);

  // Summaries of current filtered view
  const filteredSummary = useMemo(() => {
    const totalSpend = filteredInvoices.reduce((sum, inv) => sum + inv.purchaseAmount, 0);
    const totalCashback = filteredInvoices.reduce((sum, inv) => sum + inv.cashbackAmount, 0);
    return { totalSpend, totalCashback, count: filteredInvoices.length };
  }, [filteredInvoices]);

  // Detect whether all currently displayed invoices already share the same benefit package
  const uniformBenefit = useMemo<CustomerBenefitType | null>(() => {
    if (filteredInvoices.length === 0) return null;
    const resolveBenefit = (inv: Invoice): CustomerBenefitType =>
      inv.benefitType ||
      (inv.getParcel === false
        ? 'cashback_only'
        : inv.cashbackAmount > 0
          ? 'cashback_parcel'
          : 'parcel_only');
    const first = resolveBenefit(filteredInvoices[0]);
    for (let i = 1; i < filteredInvoices.length; i++) {
      if (resolveBenefit(filteredInvoices[i]) !== first) return null;
    }
    return first;
  }, [filteredInvoices]);

  const getStatusBadge = (status: ClaimStatus) => {
    if (status === 'disbursed') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Sudah Cair
        </span>
      );
    }
    if (status === 'ready') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
          <Clock className="w-3 h-3 text-amber-600" /> Siap Dicairkan
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
        <AlertCircle className="w-3 h-3 text-slate-500" /> Menunggu Klaim
      </span>
    );
  };

  const getPayoutLabel = (_method?: PayoutMethod) => {
    return 'Tunai (Cash)';
  };

  return (
    <div className="space-y-4">

      {isReadOnly && (
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 flex items-center gap-2 text-xs text-slate-700">
          <Eye className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            <strong>Mode Lihat Saja (Petugas)</strong> — Anda dapat mencari, melihat rincian, dan mencetak struk faktur. Penambahan, edit, ubah paket, maupun hapus faktur hanya tersedia pada Mode Admin.
          </span>
        </div>
      )}
      
      {/* Top Header & Actions */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Rekap Data Faktur & Cashback Konsumen
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isReadOnly
                ? 'Daftar catatan faktur pembelian konsumen beserta detail kalkulasi cashback transparan'
                : 'Kelola seluruh catatan faktur pembelian konsumen beserta detail kalkulasi cashback transparan'}
            </p>
          </div>

          {!isReadOnly && (
            <div className="flex flex-wrap items-center gap-2">
              {onOpenImportExcel && isVisible('med_import_invoices') && (
                <button
                  onClick={onOpenImportExcel}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                  title="Import data faktur dari Excel (.xlsx)"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Excel</span>
                  {isPremiumLocked('med_import_invoices') && <Crown className="w-3.5 h-3.5 text-amber-600" />}
                </button>
              )}
              {onExportExcel && isVisible('med_export_excel') && (
                <button
                  onClick={onExportExcel}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                  {isPremiumLocked('med_export_excel') && <Crown className="w-3.5 h-3.5 text-amber-600" />}
                </button>
              )}
              {onResetAllInvoices && isVisible('med_settings_danger_zone') && invoices.length > 0 && (
                <button
                  type="button"
                  onClick={() => guardFeature('med_settings_danger_zone', () => setIsResetConfirmOpen(true))}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
                  title="Reset dan hapus seluruh data faktur transaksi"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Faktur</span>
                  {isPremiumLocked('med_settings_danger_zone') && <Crown className="w-3.5 h-3.5 text-amber-600" />}
                </button>
              )}
              {onOpenNewInvoice && isVisible('med_invoice_crud') && (
                <button
                  onClick={onOpenNewInvoice}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Input Faktur Baru</span>
                  {isPremiumLocked('med_invoice_crud') && <Crown className="w-3.5 h-3.5 text-amber-200" />}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Filters Bar */}
        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
          
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari no. faktur / nama / HP..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
            />
            {initialCustomerFilter && (
              <button
                onClick={() => {
                  setSearch('');
                  setCurrentPage(1);
                  if (onClearCustomerFilter) onClearCustomerFilter();
                }}
                className="absolute right-2 top-2 text-[10px] bg-slate-200 hover:bg-slate-300 px-1.5 py-0.5 rounded text-slate-700"
              >
                Reset
              </button>
            )}
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | ClaimStatus);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
            >
              <option value="all">Semua Status Pencairan</option>
              <option value="disbursed">Sudah Dicairkan</option>
              <option value="ready">Siap Dicairkan</option>
              <option value="pending">Menunggu Klaim</option>
            </select>
          </div>

          {/* Sort Option */}
          <div>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as any);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
            >
              <option value="date_desc">Tanggal Terbaru</option>
              <option value="date_asc">Tanggal Terlama</option>
              <option value="cashback_desc">Cashback Tertinggi</option>
              <option value="amount_desc">Nilai Belanja Tertinggi</option>
            </select>
          </div>

        </div>

        {/* Filter Summary Strip */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
          <div className="flex items-center gap-2">
            <span>Menampilkan <strong>{filteredSummary.count}</strong> dari {invoices.length} faktur</span>
            {search && <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">Filter: "{search}"</span>}
          </div>
          <div className="flex items-center gap-4 font-mono tabular-nums text-xs">
            <span>Total Belanja: <strong className="text-slate-800">{formatRupiah(filteredSummary.totalSpend)}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Total Cashback: <strong className="text-emerald-700 font-bold">{formatRupiah(filteredSummary.totalCashback)}</strong></span>
          </div>
        </div>

        {/* Bulk Benefit Package Setting Controls */}
        {!isReadOnly && onBulkUpdateInvoiceBenefit && isVisible('mic_bulk_benefit_update') && filteredInvoices.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-slate-800">
                Pengaturan Paket Diterima Konsumen
              </span>
              <span className="text-[11px] text-slate-500">
                ({filteredInvoices.length} faktur tampil)
              </span>
              {isPremiumLocked('mic_bulk_benefit_update') && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                  <Crown className="w-2.5 h-2.5" /> Premium
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => guardFeature('mic_bulk_benefit_update', () => setPendingBulkBenefit('cashback_parcel'))}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  uniformBenefit === 'cashback_parcel'
                    ? 'bg-purple-600 text-white border-purple-700 shadow-xs'
                    : 'bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100'
                }`}
              >
                <Sparkles className={`w-3.5 h-3.5 shrink-0 ${uniformBenefit === 'cashback_parcel' ? 'text-white' : 'text-purple-600'}`} />
                <span>Semua Cashback + Parcel</span>
              </button>

              <button
                type="button"
                onClick={() => guardFeature('mic_bulk_benefit_update', () => setPendingBulkBenefit('cashback_only'))}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  uniformBenefit === 'cashback_only'
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <Coins className={`w-3.5 h-3.5 shrink-0 ${uniformBenefit === 'cashback_only' ? 'text-white' : 'text-emerald-600'}`} />
                <span>Semua Cashback</span>
              </button>

              <button
                type="button"
                onClick={() => guardFeature('mic_bulk_benefit_update', () => setPendingBulkBenefit('parcel_only'))}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  uniformBenefit === 'parcel_only'
                    ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                    : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <Gift className={`w-3.5 h-3.5 shrink-0 ${uniformBenefit === 'parcel_only' ? 'text-white' : 'text-amber-600'}`} />
                <span>Semua Parcel</span>
              </button>
            </div>
          </div>
        )}

      </div>

      {/* Mobile Card View (Minimalist & Thumb Friendly) */}
      <div className="md:hidden space-y-2.5">
        {filteredInvoices.length === 0 ? (
          <div className="p-8 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
            <p className="text-sm font-semibold text-slate-700">Tidak ada faktur ditemukan</p>
            <p className="text-xs text-slate-400 mt-1">Coba sesuaikan kata kunci atau filter status.</p>
          </div>
        ) : (
          paginatedInvoices.map((inv) => (
            <div key={inv.id} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5">
              {/* Header: Customer Name & Status */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{inv.customerName}</h3>
                    {(() => {
                      const bType: CustomerBenefitType =
                        inv.benefitType ||
                        (inv.getParcel === false
                          ? 'cashback_only'
                          : inv.cashbackAmount > 0
                            ? 'cashback_parcel'
                            : 'parcel_only');
                      const bClasses = getBenefitBadgeClasses(bType);
                      if (!isReadOnly && onUpdateInvoiceBenefit && isVisible('med_customer_benefit_override')) {
                        if (isPremiumLocked('med_customer_benefit_override')) {
                          return (
                            <button
                              type="button"
                              onClick={() => guardFeature('med_customer_benefit_override')}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${bClasses.bg} ${bClasses.border}`}
                              title="Fitur Ubah Paket (Premium)"
                            >
                              <span>{getBenefitLabel(bType)}</span>
                              <Crown className="w-2.5 h-2.5 text-amber-600" />
                            </button>
                          );
                        }
                        return (
                          <select
                            value={bType}
                            onChange={(e) =>
                              onUpdateInvoiceBenefit(inv, e.target.value as CustomerBenefitType)
                            }
                            aria-label={`Ubah paket diterima untuk ${inv.invoiceNumber}`}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border cursor-pointer focus:outline-hidden ${bClasses.bg} ${bClasses.border}`}
                          >
                            <option value="cashback_parcel">Cashback + Parsel</option>
                            <option value="cashback_only">Cashback Saja</option>
                            <option value="parcel_only">Parcel Saja</option>
                          </select>
                        );
                      }
                      return (
                        <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full border inline-flex items-center gap-1 ${bClasses.bg} ${bClasses.border}`}>
                          <span className={`w-1 h-1 rounded-full ${bClasses.dot}`} />
                          {getBenefitLabel(bType)}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5 mt-0.5">
                    <span className="font-semibold text-slate-700">{inv.invoiceNumber}</span>
                    <span>·</span>
                    <span>{inv.date}</span>
                  </div>
                  {isSuperUser && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-amber-800">
                      {formatInputTimestamp(inv.createdAt) && (
                        <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                          <Clock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                          Input: {formatInputTimestamp(inv.createdAt)}
                        </span>
                      )}
                      {inv.claimStatus === 'disbursed' && formatInputTimestamp(inv.disbursedAt) && (
                        <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-800 px-1.5 py-0.5 rounded">
                          <Clock className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                          Cair: {formatInputTimestamp(inv.disbursedAt)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="shrink-0">
                  {getStatusBadge(inv.claimStatus)}
                </div>
              </div>

              {/* Spend & Cashback Summary Box */}
              <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50 rounded-lg text-xs font-mono tabular-nums">
                <div>
                  <span className="text-[10px] text-slate-500 font-sans block">Nilai Belanja</span>
                  <span className="font-semibold text-slate-800">{formatRupiah(inv.purchaseAmount)}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 font-sans block">Cashback ({inv.cashbackPercentage}%)</span>
                  <span className="font-bold text-emerald-700 text-sm">{formatRupiah(inv.cashbackAmount)}</span>
                </div>
              </div>

              {/* Description */}
              {inv.itemsDescription && (
                <p className="text-[11px] text-slate-600 truncate">
                  <span className="font-medium text-slate-500">Ket:</span> {inv.itemsDescription}
                </p>
              )}

              {/* Mobile Actions */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                {isVisible('med_single_receipt') ? (
                  <button
                    onClick={() => onViewReceipt(inv)}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 rounded-lg transition-colors"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Struk</span>
                    {isPremiumLocked('med_single_receipt') && <Crown className="w-3 h-3 text-amber-600" />}
                  </button>
                ) : (
                  <span />
                )}

                {!isReadOnly && (
                  <div className="flex items-center gap-1">
                    {inv.claimStatus !== 'disbursed' && isVisible('med_disbursement_process') && (onOpenDisbursementModal || onUpdateStatus) && (
                      <button
                        onClick={() =>
                          onOpenDisbursementModal
                            ? onOpenDisbursementModal(inv)
                            : onUpdateStatus?.(inv.id, 'disbursed')
                        }
                        className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg inline-flex items-center gap-1"
                      >
                        <span>Cairkan</span>
                        {isPremiumLocked('med_disbursement_process') && <Crown className="w-3 h-3 text-amber-600" />}
                      </button>
                    )}
                    {onEditInvoice && isVisible('med_invoice_crud') && (
                      <button
                        onClick={() => onEditInvoice(inv)}
                        className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg inline-flex items-center gap-0.5"
                        title="Edit Faktur"
                      >
                        <Edit3 className="w-4 h-4" />
                        {isPremiumLocked('med_invoice_crud') && <Crown className="w-3 h-3 text-amber-600" />}
                      </button>
                    )}
                    {onDeleteInvoice && isVisible('med_invoice_crud') && (
                      <button
                        onClick={() => guardFeature('med_invoice_crud', () => setDeletingInvoice(inv))}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-0.5"
                        title="Hapus Faktur"
                      >
                        <Trash2 className="w-4 h-4" />
                        {isPremiumLocked('med_invoice_crud') && <Crown className="w-3 h-3 text-amber-600" />}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Main Table (hidden on mobile, visible on tablet & desktop) */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">No. Faktur</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Konsumen</th>
                <th className="py-3 px-3 text-center">Paket Diterima</th>
                <th className="py-3 px-4">Keterangan Barang</th>
                <th className="py-3 px-4 text-right">Nilai Belanja</th>
                <th className="py-3 px-4 text-center">% Rate</th>
                <th className="py-3 px-4 text-right">Nilai Cashback</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <p className="text-sm font-semibold text-slate-600">Tidak ada faktur ditemukan</p>
                    <p className="text-xs text-slate-400 mt-1">Coba sesuaikan kata kunci pencarian atau filter status Anda.</p>
                  </td>
                </tr>
              ) : (
                paginatedInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                    
                    {/* Invoice Number */}
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>

                    {/* Date */}
                    <td className="py-3 px-4 text-slate-600 font-mono tabular-nums whitespace-nowrap">
                      <div>{inv.date}</div>
                      {isSuperUser && (
                        <div className="mt-0.5 space-y-0.5">
                          {formatInputTimestamp(inv.createdAt) && (
                            <div className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                              <span>Input: {formatInputTimestamp(inv.createdAt)}</span>
                            </div>
                          )}
                          {inv.claimStatus === 'disbursed' && formatInputTimestamp(inv.disbursedAt) && (
                            <div className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded flex items-center gap-1 w-fit">
                              <Clock className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                              <span>Cair: {formatInputTimestamp(inv.disbursedAt)}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Customer */}
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{inv.customerName}</div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {inv.customerPhone}
                      </div>
                    </td>

                    {/* Benefit Package */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {(() => {
                        const bType: CustomerBenefitType =
                          inv.benefitType ||
                          (inv.getParcel === false
                            ? 'cashback_only'
                            : inv.cashbackAmount > 0
                              ? 'cashback_parcel'
                              : 'parcel_only');
                        const bClasses = getBenefitBadgeClasses(bType);
                        if (!isReadOnly && onUpdateInvoiceBenefit && isVisible('med_customer_benefit_override')) {
                          if (isPremiumLocked('med_customer_benefit_override')) {
                            return (
                              <button
                                type="button"
                                onClick={() => guardFeature('med_customer_benefit_override')}
                                title="Fitur Ubah Paket (Premium)"
                                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shadow-2xs inline-flex items-center gap-1 ${bClasses.bg} ${bClasses.border}`}
                              >
                                <span>{getBenefitLabel(bType)}</span>
                                <Crown className="w-2.5 h-2.5 text-amber-600" />
                              </button>
                            );
                          }
                          return (
                            <select
                              value={bType}
                              onChange={(e) =>
                                onUpdateInvoiceBenefit(inv, e.target.value as CustomerBenefitType)
                              }
                              title="Ubah paket yang diterima (Cashback + Parsel / Cashback Saja / Parcel Saja)"
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shadow-2xs cursor-pointer focus:outline-hidden focus:ring-1 focus:ring-emerald-500 ${bClasses.bg} ${bClasses.border}`}
                            >
                              <option value="cashback_parcel">Cashback + Parsel</option>
                              <option value="cashback_only">Cashback Saja</option>
                              <option value="parcel_only">Parcel Saja</option>
                            </select>
                          );
                        }
                        return (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 shadow-2xs ${bClasses.bg} ${bClasses.border}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${bClasses.dot}`} />
                            {getBenefitLabel(bType)}
                          </span>
                        );
                      })()}
                    </td>

                    {/* Description */}
                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-xs text-slate-800 font-medium truncate" title={inv.itemsDescription || 'Faktur Pembelian'}>
                        {inv.itemsDescription || '-'}
                      </div>
                    </td>

                    {/* Purchase Amount */}
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 font-medium whitespace-nowrap">
                      {formatRupiah(inv.purchaseAmount)}
                    </td>

                    {/* Cashback % */}
                    <td className="py-3 px-4 text-center font-mono tabular-nums font-semibold text-slate-700 whitespace-nowrap">
                      {inv.cashbackPercentage}%
                    </td>

                    {/* Cashback Amount */}
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                      {formatRupiah(inv.cashbackAmount)}
                    </td>

                    {/* Claim Status & Quick Toggle */}
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <div className="inline-flex flex-col items-center gap-1">
                        {getStatusBadge(inv.claimStatus)}
                        {!isReadOnly && inv.claimStatus !== 'disbursed' && isVisible('med_disbursement_process') && (onOpenDisbursementModal || onUpdateStatus) ? (
                          <button
                            onClick={() => onOpenDisbursementModal ? onOpenDisbursementModal(inv) : onUpdateStatus?.(inv.id, 'disbursed')}
                            className="text-[10px] text-emerald-700 hover:underline font-semibold inline-flex items-center gap-0.5"
                            title="Proses serah terima cashback dengan bukti foto & tanda tangan"
                          >
                            <span>Proses Cair</span>
                            {isPremiumLocked('med_disbursement_process') && <Crown className="w-2.5 h-2.5 text-amber-600" />}
                          </button>
                        ) : inv.claimStatus === 'disbursed' ? (
                          <span className="text-[10px] text-slate-400">
                            {getPayoutLabel(inv.payoutMethod)}
                          </span>
                        ) : null}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {isVisible('med_single_receipt') && (
                          <button
                            onClick={() => onViewReceipt(inv)}
                            title="Cetak & Bagikan Bukti Struk Transparan"
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors inline-flex items-center gap-0.5"
                          >
                            <Receipt className="w-4 h-4" />
                            {isPremiumLocked('med_single_receipt') && <Crown className="w-3 h-3 text-amber-600" />}
                          </button>
                        )}
                        {!isReadOnly && onEditInvoice && isVisible('med_invoice_crud') && (
                          <button
                            onClick={() => onEditInvoice(inv)}
                            title="Edit Faktur"
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors inline-flex items-center gap-0.5"
                          >
                            <Edit3 className="w-4 h-4" />
                            {isPremiumLocked('med_invoice_crud') && <Crown className="w-3 h-3 text-amber-600" />}
                          </button>
                        )}
                        {!isReadOnly && onDeleteInvoice && isVisible('med_invoice_crud') && (
                          <button
                            onClick={() => guardFeature('med_invoice_crud', () => setDeletingInvoice(inv))}
                            title="Hapus Faktur"
                            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors inline-flex items-center gap-0.5"
                          >
                            <Trash2 className="w-4 h-4" />
                            {isPremiumLocked('med_invoice_crud') && <Crown className="w-3 h-3 text-amber-600" />}
                          </button>
                        )}
                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      <PaginationBar
        totalItems={filteredInvoices.length}
        rowsPerPage={rowsPerPage}
        currentPage={safePage}
        onChangeRowsPerPage={(rows) => {
          setRowsPerPage(rows);
          setCurrentPage(1);
        }}
        onChangePage={setCurrentPage}
        itemLabel="faktur"
      />

      {/* Admin-only confirmation modals */}
      {!isReadOnly && (
        <>
          {/* Delete Confirmation Modal */}
          <ConfirmDialog
            isOpen={deletingInvoice !== null}
            title="Hapus Data Faktur"
            message={`Yakin ingin menghapus faktur ${deletingInvoice?.invoiceNumber} (${deletingInvoice?.customerName})? Faktur akan dihapus permanen dari sistem dan cloud.`}
            confirmLabel="Ya, Hapus Faktur"
            onConfirm={() => {
              if (deletingInvoice && onDeleteInvoice) {
                onDeleteInvoice(deletingInvoice.id);
                setDeletingInvoice(null);
              }
            }}
            onCancel={() => setDeletingInvoice(null)}
          />

          {/* Reset All Invoices Confirmation Dialog */}
          <ConfirmDialog
            isOpen={isResetConfirmOpen}
            title="Reset Seluruh Data Faktur?"
            message={`Apakah Anda yakin ingin mereset dan menghapus seluruh ${invoices.length} faktur transaksi? Tindakan ini akan mengosongkan semua riwayat faktur transaksi dari sistem & database cloud. Data Master Konsumen akan tetap aman.`}
            confirmLabel="Ya, Reset Semua Faktur"
            cancelLabel="Batal"
            isDestructive={true}
            onConfirm={() => {
              setIsResetConfirmOpen(false);
              if (onResetAllInvoices) onResetAllInvoices();
            }}
            onCancel={() => setIsResetConfirmOpen(false)}
          />

          {/* Bulk Benefit Package Change Confirmation Dialog */}
          <ConfirmDialog
            isOpen={pendingBulkBenefit !== null}
            title="Atur Paket Diterima Konsumen?"
            message={
              pendingBulkBenefit === 'parcel_only'
                ? `Ubah paket diterima menjadi "Parcel Saja" untuk ${filteredInvoices.length} faktur yang tampil? Nilai nominal cashback pada faktur tersebut akan otomatis menjadi Rp 0 karena konsumen hanya menerima parcel.`
                : pendingBulkBenefit === 'cashback_only'
                  ? `Ubah paket diterima menjadi "Cashback Saja" (tanpa parcel) untuk ${filteredInvoices.length} faktur yang tampil? Nominal cashback akan otomatis dihitung sesuai aturan aktif.`
                  : `Ubah paket diterima menjadi "Cashback + Parsel" untuk ${filteredInvoices.length} faktur yang tampil? Nominal cashback akan otomatis dihitung sesuai aturan aktif.`
            }
            confirmLabel="Ya, Terapkan ke Semua"
            cancelLabel="Batal"
            isDestructive={false}
            onConfirm={() => {
              if (pendingBulkBenefit && onBulkUpdateInvoiceBenefit) {
                onBulkUpdateInvoiceBenefit(
                  filteredInvoices.map((inv) => inv.id),
                  pendingBulkBenefit
                );
              }
              setPendingBulkBenefit(null);
            }}
            onCancel={() => setPendingBulkBenefit(null)}
          />
        </>
      )}
    </div>
  );
};
